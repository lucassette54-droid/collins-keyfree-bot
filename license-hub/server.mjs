import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {register,login,validateSession,requestDeviceReset,Failure} from './auth.mjs';
import {bootstrapSchema} from './schema-init.mjs';
import {collectBackup,encryptBackup,decryptBackup,restoreBackup} from './backup.mjs';
import {validProduct,products,newKey,sha,encrypt,decrypt,secureEqual,token,checkToken,digestPassword} from './security.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const SCHEMA='collins_hub_private';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8'};
const files=new Map([['/admin','admin.html'],['/admin.html','admin.html'],['/admin.js','admin.js'],['/admin.css','admin.css'],['/','index.html'],['/index.html','index.html'],['/app.js','app.js'],['/styles.css','styles.css']]);
const attempts=new Map();
const baseHeaders={
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
 'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
 'Content-Security-Policy':"default-src 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"
};
const send=(res,status,data,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data));};
function throttle(req,limit=15){const ip=req.socket.remoteAddress||'unknown',key=ip+':'+(req.url||'');const now=Date.now();const old=attempts.get(key);const x=(!old||old.until<=now)?{n:0,until:now+60_000}:old;x.n++;attempts.set(key,x);if(attempts.size>5000)for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);if(x.n>limit)throw new Failure(429,'RATE_LIMIT','Muitas tentativas.');}
async function body(req){if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new Failure(415,'JSON_ONLY');const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>30000)throw new Failure(413,'BODY_TOO_LARGE');chunks.push(c);}let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Failure(400,'INVALID_JSON');}if(!data||typeof data!=='object'||Array.isArray(data))throw new Failure(400,'INVALID_JSON');return data;}
async function rawUpload(req,limit=40*1024*1024){
 const chunks=[];let size=0;
 for await(const chunk of req){
  size+=chunk.length;
  if(size>limit)throw new Failure(413,'BACKUP_TOO_LARGE');
  chunks.push(chunk);
 }
 return Buffer.concat(chunks);
}
function sameOrigin(req){const o=req.headers.origin;if(!o)return true;try{return new URL(o).host===req.headers.host && new URL(o).protocol==='https:' || (new URL(o).host===req.headers.host && process.env.NODE_ENV!=='production'&&new URL(o).protocol==='http:');}catch{return false;}}
const cookieVal=req=>{const s=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('collins_admin='));return s?.slice('collins_admin='.length)||'';};
function adminIdentity(req){const p=checkToken(cookieVal(req),process.env.ADMIN_SESSION_SECRET);return p?.product==='roblox_remote'&&p.admin===true?true:false;}
function requireAdmin(req){if(!adminIdentity(req))throw new Failure(401,'ADMIN_LOGIN_REQUIRED','Entre com seu token administrativo.');}
function checkProd(p){if(!validProduct(p))throw new Failure(400,'PRODUCT_REQUIRED','Escolha um jogo válido.');return p;}
function checkAdminConfig(){if(!process.env.ADMIN_TOKEN||process.env.ADMIN_TOKEN.length<32||!process.env.ADMIN_SESSION_SECRET||process.env.ADMIN_SESSION_SECRET.length<32)throw new Failure(503,'ADMIN_NOT_CONFIGURED','Configure os segredos do administrador no Render.');}
function maskErr(e){const safe=e instanceof Failure;return {status:safe?e.status:500,body:{ok:false,error:safe?e.code:'INTERNAL_ERROR',message:safe?e.message:'Erro interno. Confira a configuração do servidor.'}};}
async function audit(pool,p,id,act,details={}){await pool.query(`INSERT INTO ${SCHEMA}.audit(product,key_id,action,details) VALUES($1,$2,$3,$4)`,[p,id||null,act,JSON.stringify(details)]);}
export async function adminAction(pool,b){
 const product=checkProd(b.product),id=Number(b.id),action=String(b.action||'');
 if(!Number.isSafeInteger(id)||id<1)throw new Failure(400,'INVALID_ID');
 const db=await pool.connect();try{
  await db.query('BEGIN');
  const r=await db.query(`SELECT k.id,k.product,k.expires_at,k.revoked_at,k.activated_at,k.duration_seconds,a.id AS account_id FROM ${SCHEMA}.keys k LEFT JOIN ${SCHEMA}.accounts a ON a.key_id=k.id WHERE k.id=$1 AND k.product=$2 FOR UPDATE OF k`,[id,product]);
  if(!r.rowCount)throw new Failure(404,'NOT_FOUND');const row=r.rows[0];
  if(action==='revoke')await db.query(`UPDATE ${SCHEMA}.keys SET revoked_at=now() WHERE id=$1`,[id]);
  else if(action==='unban')await db.query(`UPDATE ${SCHEMA}.keys SET revoked_at=NULL WHERE id=$1`,[id]);
  else if(action==='reset-device'){
   if(!row.account_id)throw new Failure(409,'NO_ACCOUNT');
   await db.query(`UPDATE ${SCHEMA}.accounts SET hwid_hash=NULL WHERE id=$1`,[row.account_id]);
   await db.query(`UPDATE ${SCHEMA}.reset_requests SET state='approved',decided_at=now() WHERE account_id=$1 AND state='pending'`,[row.account_id]);
  }
  else if(action==='rename'){
   const label=String(b.label||'').trim();if(!label||label.length>100)throw new Failure(400,'INVALID_LABEL');
   await db.query(`UPDATE ${SCHEMA}.keys SET label=$2 WHERE id=$1`,[id,label]);
  }
  else if(action==='extend'||action==='set-expiry'||action==='no-expiry'){
   if(action==='no-expiry')throw new Failure(400,'NO_INFINITE_KEYS','Keys sem prazo não são suportadas nesta versão.');
   const hours=Number(b.hours);if(!Number.isSafeInteger(hours)||hours<1||hours>87600)throw new Failure(400,'INVALID_HOURS');
   if(action==='extend'){
    if(!row.activated_at&&row.duration_seconds+hours*3600>315360000)throw new Failure(400,'DURATION_LIMIT');
    if(row.activated_at)await db.query(`UPDATE ${SCHEMA}.keys SET expires_at=GREATEST(expires_at,now())+$2*interval '1 hour' WHERE id=$1`,[id,hours]);
    else await db.query(`UPDATE ${SCHEMA}.keys SET duration_seconds=duration_seconds+$2*3600 WHERE id=$1 AND duration_seconds+$2*3600<=315360000`,[id,hours]);
   }else if(row.activated_at)await db.query(`UPDATE ${SCHEMA}.keys SET expires_at=now()+$2*interval '1 hour' WHERE id=$1`,[id,hours]);
   else await db.query(`UPDATE ${SCHEMA}.keys SET duration_seconds=$2*3600 WHERE id=$1`,[id,hours]);
  }
  else if(action==='delete'){
   if(row.account_id)throw new Failure(409,'BOUND_KEY','Não é permitido excluir key vinculada; use Banir.');
   await db.query(`DELETE FROM ${SCHEMA}.keys WHERE id=$1`,[id]);
  }else throw new Failure(400,'ACTION_UNSUPPORTED','Ação não permitida.');
  await db.query(`INSERT INTO ${SCHEMA}.audit(product,key_id,action,details) VALUES($1,$2,$3,$4)`,[product,id,action,JSON.stringify({hours:b.hours||null})]);
  await db.query('COMMIT');return {ok:true};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
export async function adminAccountAction(pool,b){
 const product=checkProd(b.product),id=Number(b.id),action=String(b.action||'');
 if(!Number.isSafeInteger(id)||id<1)throw new Failure(400,'INVALID_ACCOUNT_ID');
 if(!['rename','set-password','reset-device'].includes(action))throw new Failure(400,'ACTION_UNSUPPORTED');
 let username=null,hash=null;
 if(action==='rename'){
  username=String(b.username||'').trim().toLowerCase();
  if(!/^[a-z0-9_.-]{3,40}$/.test(username))throw new Failure(400,'INVALID_USERNAME','Nome de usuário inválido.');
 }
 if(action==='set-password'){
  if(typeof b.password!=='string'||b.password.length<8||b.password.length>128)throw new Failure(400,'INVALID_PASSWORD','A senha precisa ter de 8 a 128 caracteres.');
  hash=digestPassword(b.password);
 }
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const q=await db.query('SELECT a.id,a.username,a.key_id FROM '+SCHEMA+'.accounts a WHERE a.id=$1 AND a.product=$2 FOR UPDATE',[id,product]);
  if(!q.rowCount)throw new Failure(404,'ACCOUNT_NOT_FOUND');
  const old=q.rows[0];
  if(action==='rename')await db.query('UPDATE '+SCHEMA+'.accounts SET username=$2 WHERE id=$1',[id,username]);
  else if(action==='set-password')await db.query('UPDATE '+SCHEMA+'.accounts SET password_hash=$2 WHERE id=$1',[id,hash]);
  else{
   await db.query('UPDATE '+SCHEMA+'.accounts SET hwid_hash=NULL WHERE id=$1',[id]);
   await db.query("UPDATE "+SCHEMA+".reset_requests SET state='approved',decided_at=now() WHERE account_id=$1 AND state='pending'",[id]);
  }
  const event=action==='rename'?'account_rename':action==='set-password'?'account_password_reset':'account_device_reset';
  await db.query('INSERT INTO '+SCHEMA+'.audit(product,key_id,action,details) VALUES($1,$2,$3,$4)',[product,old.key_id,event,JSON.stringify(action==='rename'?{from:old.username,to:username}:{account_id:id})]);
  await db.query('COMMIT');
  return {ok:true,action,accountId:id};
 }catch(e){
  await db.query('ROLLBACK').catch(()=>{});
  if(e.code==='23505')throw new Failure(409,'USERNAME_USED','Este usuário já existe neste produto.');
  throw e;
 }finally{db.release();}
}
export async function issueKeys(pool,b,secret){
 const product=checkProd(b.product),count=Number(b.count),hours=Number(b.hours),label=String(b.label||'').trim();
 if(!Number.isSafeInteger(count)||count<1||count>100||!Number.isSafeInteger(hours)||hours<1||hours>87600||label.length>100)
  throw new Failure(400,'INVALID_INPUT','Máximo 100 keys por lote; validade de 1 até 87.600 horas.');
 const db=await pool.connect(),out=[];
 try{
  await db.query('BEGIN');
  // Every generation operation has a durable batch identity, even when its
  // label and validity are identical to those of another generation.
  const batch=await db.query('INSERT INTO '+SCHEMA+'.batches(product,label,duration_seconds,issued_count) VALUES($1,$2,$3,$4) RETURNING id',[product,label,hours*3600,count]);
  const batchId=batch.rows[0].id;
  for(let j=0;j<count;j++){
   const key=newKey(),h=sha(key),enc=encrypt(key,secret);
   const r=await db.query('INSERT INTO '+SCHEMA+'.keys(product,key_hash,key_ciphertext,label,duration_seconds,batch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[product,h,enc,label,hours*3600,batchId]);
   out.push({id:r.rows[0].id,key});
  }
  await db.query('INSERT INTO '+SCHEMA+".audit(product,action,details) VALUES($1,'generate',$2)",[product,JSON.stringify({batchId,count,hours,label})]);
  await db.query('COMMIT');
  return {ok:true,product,batchId,keys:out};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
// The purge operation never accepts scope="all" or a list of products.
// It removes accounts (and their HWID reset requests) before deleting keys,
// while preserving audit records. The expected counts prevent stale previews.
export async function purgeProductKeys(pool,b){
 const product=checkProd(b.product),expectedKeys=Number(b.expectedKeys),expectedAccounts=Number(b.expectedAccounts);
 if(b.confirm!=='EXCLUIR '+product||!Number.isSafeInteger(expectedKeys)||expectedKeys<1||!Number.isSafeInteger(expectedAccounts)||expectedAccounts<0)
  throw new Failure(400,'PURGE_CONFIRMATION_REQUIRED','Confirme o produto e os totais antes de excluir.');
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  await db.query('LOCK TABLE '+SCHEMA+'.keys, '+SCHEMA+'.accounts, '+SCHEMA+'.reset_requests, '+SCHEMA+'.batches IN SHARE ROW EXCLUSIVE MODE');
  const keyCount=Number((await db.query('SELECT count(*)::integer AS n FROM '+SCHEMA+'.keys WHERE product=$1',[product])).rows[0].n);
  const accountCount=Number((await db.query('SELECT count(*)::integer AS n FROM '+SCHEMA+'.accounts WHERE product=$1',[product])).rows[0].n);
  if(keyCount!==expectedKeys||accountCount!==expectedAccounts)
   throw new Failure(409,'PURGE_STALE_PREVIEW','As quantidades mudaram. Confira novamente antes de excluir.');
  const accounts=await db.query('DELETE FROM '+SCHEMA+'.accounts WHERE product=$1',[product]);
  const keys=await db.query('DELETE FROM '+SCHEMA+'.keys WHERE product=$1',[product]);
  const batches=await db.query('DELETE FROM '+SCHEMA+'.batches WHERE product=$1',[product]);
  if(keys.rowCount!==keyCount||accounts.rowCount!==accountCount)throw Error('PURGE_COUNT_MISMATCH');
  await db.query('INSERT INTO '+SCHEMA+".audit(product,action,details) VALUES($1,'purge_product_keys',$2)",[product,JSON.stringify({deletedKeys:keyCount,deletedAccounts:accountCount,deletedBatches:batches.rowCount})]);
  await db.query('COMMIT');
  return {ok:true,product,deletedKeys:keyCount,deletedAccounts:accountCount,deletedBatches:batches.rowCount};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
export function createHandler(pool,{scope=process.env.PRODUCT_SCOPE||'admin',encSecret=process.env.KEY_ENC_SECRET||'',authSecret=process.env.AUTH_SECRET||''}={}){
 return async(req,res)=>{
  for(const [k,v] of Object.entries(baseHeaders))res.setHeader(k,v);
  let pathname;try{pathname=new URL(req.url,'http://local').pathname;}catch{return send(res,400,{ok:false,error:'INVALID_URL'});}
  try{
   if(req.method==='GET'&&pathname==='/health')return send(res,200,{ok:true,service:'collins-license-hub',scope,databaseConfigured:!!pool});
   if(req.method==='GET'&&files.has(pathname)){
    const name=files.get(pathname);if(scope==='admin'?!name.startsWith('admin'):name.startsWith('admin'))throw new Failure(404,'NOT_FOUND');
    const content=await readFile(join(root,'public',name));res.writeHead(200,{'Content-Type':mime[name.slice(name.lastIndexOf('.'))]||'text/plain','Cache-Control':'no-store'});return res.end(content);
   }
   if(req.method==='GET'&&pathname==='/api/site')return send(res,200,{ok:true,scope,products:scope==='admin'?products:[scope]});
   if(!sameOrigin(req)&&req.method!=='GET')throw new Failure(403,'ORIGIN_MISMATCH');
   if(!pool)throw new Failure(503,'DATABASE_NOT_CONFIGURED','Configure DATABASE_URL no Render; o login permanece bloqueado até lá.');
   if(scope!=='admin'){
    if(!validProduct(scope))throw new Failure(503,'PRODUCT_NOT_CONFIGURED');
    if(req.method==='POST'&&['/v1/login','/v1/register'].includes(pathname)){
      throttle(req,pathname==='/v1/register'?7:15);const b=await body(req);
      // The service's PRODUCT_SCOPE, not the supplied product, controls licensing.
      if(pathname==='/v1/register'){
       await register(pool,scope,b,authSecret);
       // Desktop clients expect the exact body {"ok":true}.
       return send(res,201,{ok:true});
      }
      const out=await login(pool,scope,b,authSecret);
      // WinHTTP desktop client expects session first, then expiresAt.
      return send(res,200,{ok:true,session:out.accessToken,expiresAt:out.expiresAt,accessToken:out.accessToken,product:out.product,username:out.username});
     }
     if(req.method==='POST'&&pathname==='/v1/validate'){
      throttle(req,30);const b=await body(req);return send(res,200,await validateSession(pool,scope,b.accessToken||b.session,authSecret));
     }
     if(req.method==='POST'&&pathname==='/v1/session/verify'){
      throttle(req,30);const b=await body(req);
      const out=await validateSession(pool,scope,b.session,authSecret);
      return send(res,200,{ok:true,session:b.session,expiresAt:new Date(out.expiresAt).toISOString()});
     }
     if(req.method==='POST'&&pathname==='/v1/device-reset-requests'){
      throttle(req,7);const b=await body(req);
      await requestDeviceReset(pool,scope,b);
      return send(res,202,{ok:true});
     }
     throw new Failure(404,'NOT_FOUND');
   }
   if(req.method==='POST'&&pathname==='/api/admin/session'){
    throttle(req,7);checkAdminConfig();const b=await body(req);
    if(!secureEqual(b.token,process.env.ADMIN_TOKEN))throw new Failure(401,'INVALID_ADMIN_TOKEN','Token incorreto.');
    // Remember the login with a signed HttpOnly cookie, never persist the raw admin token in JS storage.
    const remember=b.remember===true;
    const maxAge=remember?30*24*60*60:8*60*60;
    const signed=token({product:'roblox_remote',admin:true,exp:Date.now()+maxAge*1000},process.env.ADMIN_SESSION_SECRET);
    const secure=(process.env.NODE_ENV==='production'||req.headers['x-forwarded-proto']==='https')?'; Secure':'';
    return send(res,200,{ok:true,remembered:remember}, {'Set-Cookie':`collins_admin=${signed}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAge}${secure}`});
   }
   if(req.method==='POST'&&pathname==='/api/admin/logout')return send(res,200,{ok:true},{'Set-Cookie':'collins_admin=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0'});
   requireAdmin(req);
   if(req.method==='GET'&&pathname==='/api/admin/backup'){
    throttle(req,8);
    const ciphertext=encryptBackup(await collectBackup(pool),encSecret);
    const filename='collins-keys-'+new Date().toISOString().slice(0,10)+'.enc';
    res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store',
      'Content-Disposition':'attachment; filename="'+filename+'"',
      'Content-Length':ciphertext.length});
    return res.end(ciphertext);
   }
   if(req.method==='POST'&&pathname==='/api/admin/restore'){
    throttle(req,3);
    if(process.env.ENABLE_RESTORE!=='true')throw new Failure(403,'RESTORE_DISABLED','Habilite ENABLE_RESTORE=true somente no banco novo vazio.');
    if(req.headers['x-collins-restore']!=='empty-target-confirmed')throw new Failure(400,'RESTORE_CONFIRMATION_REQUIRED');
    let counts;
    try{counts=await restoreBackup(pool,decryptBackup(await rawUpload(req),encSecret));}
    catch(e){console.error('COLLINS_RESTORE_REJECTED',e?.message||'unknown');throw new Failure(409,'RESTORE_FAILED','Arquivo inválido, segredo diferente ou banco de destino não está vazio.');}
    return send(res,200,{ok:true,restored:counts});
   }
   if(req.method==='GET'&&pathname==='/api/admin/accounts'){
    const raw=new URL(req.url,'http://local').searchParams.get('product');
    const product=raw&&raw!=='all'?checkProd(raw):null;
    const q=await pool.query('SELECT a.id,a.product,a.key_id,a.username,(a.hwid_hash IS NOT NULL) AS hwid_bound,a.created_at,a.last_login_at,k.label AS license_label,k.expires_at,k.revoked_at FROM '+SCHEMA+'.accounts a JOIN '+SCHEMA+'.keys k ON k.id=a.key_id AND k.product=a.product WHERE ($1::text IS NULL OR a.product=$1) ORDER BY a.id DESC LIMIT 3000',[product]);
    return send(res,200,{ok:true,accounts:q.rows});
   }
   if(req.method==='POST'&&pathname==='/api/admin/accounts/action'){
    throttle(req,120);const b=await body(req);return send(res,200,await adminAccountAction(pool,b));
   }
   if(req.method==='GET'&&pathname==='/api/admin/activity'){
    const raw=new URL(req.url,'http://local').searchParams.get('product');
    const product=raw&&raw!=='all'?checkProd(raw):null;
    const q=await pool.query('SELECT id,product,key_id,action,created_at,details FROM '+SCHEMA+'.audit WHERE ($1::text IS NULL OR product=$1) ORDER BY id DESC LIMIT 200',[product]);
    return send(res,200,{ok:true,events:q.rows});
   }
   if(req.method==='POST'&&pathname==='/api/admin/keys/bulk'){
    throttle(req,80);
    const b=await body(req),product=checkProd(b.product);
    const allow=['revoke','unban','rename','extend','set-expiry','reset-device','delete'];
    if(!allow.includes(b.action)||!Array.isArray(b.ids)||!b.ids.length||b.ids.length>100||b.ids.some(id=>!Number.isSafeInteger(id)||id<1)||new Set(b.ids).size!==b.ids.length)
     throw new Failure(400,'INVALID_BULK_REQUEST','Selecione até 100 IDs únicos e uma operação válida.');
    let done=0;const errors=[];
    for(const id of b.ids){
     try{await adminAction(pool,{product,id,action:b.action,label:b.label,hours:b.hours});done++;}
     catch(e){errors.push({id,error:e instanceof Failure?e.code:'INTERNAL_ERROR'});}
    }
    return send(res,200,{ok:errors.length===0,done,failed:errors.length,errors});
   }
   if(req.method==='GET'&&pathname==='/api/admin/batches'){
    const param=new URL(req.url,'http://local').searchParams.get('product');
    const product=param&&param!=='all'?checkProd(param):null;
    const q=await pool.query(
     "SELECT b.id,b.product,b.label,b.duration_seconds,b.issued_count,b.created_at, "+
     "count(k.id)::integer AS remaining, "+
     "count(k.id) FILTER (WHERE k.activated_at IS NULL AND k.revoked_at IS NULL)::integer AS unused, "+
     "count(k.id) FILTER (WHERE k.activated_at IS NOT NULL AND k.revoked_at IS NULL AND k.expires_at>now())::integer AS active, "+
     "count(k.id) FILTER (WHERE k.revoked_at IS NOT NULL)::integer AS revoked, "+
     "count(k.id) FILTER (WHERE k.revoked_at IS NULL AND k.expires_at<=now())::integer AS expired "+
     "FROM "+SCHEMA+".batches b LEFT JOIN "+SCHEMA+".keys k ON k.batch_id=b.id "+
     "WHERE ($1::text IS NULL OR b.product=$1) "+
     "GROUP BY b.id ORDER BY b.id DESC LIMIT 1500",[product]);
    const legacy=await pool.query(
     "SELECT k.product,k.duration_seconds,TO_CHAR(k.created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day, "+
     "COUNT(*)::integer AS remaining, "+
     "COUNT(*) FILTER (WHERE k.activated_at IS NULL AND k.revoked_at IS NULL)::integer AS unused, "+
     "COUNT(*) FILTER (WHERE k.activated_at IS NOT NULL AND k.revoked_at IS NULL AND k.expires_at>now())::integer AS active, "+
     "COUNT(*) FILTER (WHERE k.revoked_at IS NOT NULL)::integer AS revoked, "+
     "COUNT(*) FILTER (WHERE k.revoked_at IS NULL AND k.expires_at<=now())::integer AS expired "+
     "FROM "+SCHEMA+".keys k WHERE k.batch_id IS NULL AND ($1::text IS NULL OR k.product=$1) "+
     "GROUP BY k.product,k.duration_seconds,TO_CHAR(k.created_at AT TIME ZONE 'UTC','YYYY-MM-DD') "+
     "ORDER BY day DESC LIMIT 1200",[product]);
    return send(res,200,{ok:true,batches:q.rows,legacyGroups:legacy.rows,limit:1500});
   }
   if(req.method==='GET'&&pathname==='/api/admin/batches/keys'){
    throttle(req,200);
    const params=new URL(req.url,'http://local').searchParams;
    const batchId=Number(params.get('batchId')),page=Number(params.get('page')||0);
    if(!Number.isSafeInteger(batchId)||batchId<1||!Number.isSafeInteger(page)||page<0||page>100000)
     throw new Failure(400,'INVALID_BATCH_PAGE');
    const q=await pool.query(
     'SELECT k.id,k.product,k.label,k.duration_seconds,k.created_at,k.activated_at,k.expires_at,k.revoked_at,k.last_login_at,k.batch_id,a.username,(a.hwid_hash IS NOT NULL) AS hwid_bound,k.key_ciphertext FROM '+
     SCHEMA+'.keys k LEFT JOIN '+SCHEMA+'.accounts a ON a.key_id=k.id WHERE k.batch_id=$1 ORDER BY k.id DESC LIMIT 100 OFFSET $2',
     [batchId,page*100]);
    return send(res,200,{ok:true,keys:q.rows.map(({key_ciphertext,...row})=>({...row,key:decrypt(key_ciphertext,encSecret)})),page,hasMore:q.rows.length===100});
   }
   if(req.method==='GET'&&pathname==='/api/admin/batches/legacy-keys'){
    throttle(req,200);
    const params=new URL(req.url,'http://local').searchParams,product=checkProd(params.get('product'));
    const durationSeconds=Number(params.get('duration')),page=Number(params.get('page')||0),day=params.get('day');
    if(!Number.isSafeInteger(durationSeconds)||durationSeconds<60||durationSeconds>315360000||
       !/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!Number.isSafeInteger(page)||page<0||page>100000)
     throw new Failure(400,'INVALID_BATCH_PAGE');
    const q=await pool.query(
     'SELECT k.id,k.product,k.label,k.duration_seconds,k.created_at,k.activated_at,k.expires_at,k.revoked_at,k.last_login_at,k.batch_id,a.username,(a.hwid_hash IS NOT NULL) AS hwid_bound,k.key_ciphertext FROM '+
     SCHEMA+".keys k LEFT JOIN "+SCHEMA+".accounts a ON a.key_id=k.id "+
     "WHERE k.product=$1 AND k.batch_id IS NULL AND k.duration_seconds=$2 "+
     "AND TO_CHAR(k.created_at AT TIME ZONE 'UTC','YYYY-MM-DD')=$3 "+
     'ORDER BY k.id DESC LIMIT 100 OFFSET $4',[product,durationSeconds,day,page*100]);
    return send(res,200,{ok:true,keys:q.rows.map(({key_ciphertext,...row})=>({...row,key:decrypt(key_ciphertext,encSecret)})),page,hasMore:q.rows.length===100});
   }
   if(req.method==='GET'&&pathname==='/api/admin/keys/purge-preview'){
    const product=checkProd(new URL(req.url,'http://local').searchParams.get('product'));
    const [keys,accounts]=await Promise.all([
     pool.query('SELECT count(*)::integer AS n FROM '+SCHEMA+'.keys WHERE product=$1',[product]),
     pool.query('SELECT count(*)::integer AS n FROM '+SCHEMA+'.accounts WHERE product=$1',[product])
    ]);
    return send(res,200,{ok:true,product,keys:keys.rows[0].n,accounts:accounts.rows[0].n});
   }
   if(req.method==='POST'&&pathname==='/api/admin/keys/purge'){
    throttle(req,3);
    return send(res,200,await purgeProductKeys(pool,await body(req)));
   }
   if(req.method==='GET'&&pathname==='/api/admin/stats'){
    const q=await pool.query(`SELECT product,count(*)::integer AS total,count(*) FILTER(WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now()))::integer AS active,count(*) FILTER(WHERE activated_at IS NOT NULL)::integer AS bound FROM ${SCHEMA}.keys GROUP BY product`);
    const resets=await pool.query(`SELECT count(*)::integer AS pending FROM ${SCHEMA}.reset_requests WHERE state='pending'`);
    return send(res,200,{ok:true,groups:q.rows,pending:resets.rows[0]?.pending||0});
   }
   if(req.method==='GET'&&pathname==='/api/admin/licenses'){
    const product=checkProd(new URL(req.url,'http://local').searchParams.get('product'));
    const q=await pool.query(`SELECT k.id,k.product,k.label,k.duration_seconds,k.created_at,k.activated_at,k.expires_at,k.revoked_at,k.last_login_at,k.batch_id,a.username,(a.hwid_hash IS NOT NULL) AS hwid_bound,k.key_ciphertext FROM ${SCHEMA}.keys k LEFT JOIN ${SCHEMA}.accounts a ON a.key_id=k.id WHERE k.product=$1 ORDER BY k.id DESC LIMIT 2000`,[product]);
    return send(res,200,{ok:true,licenses:q.rows.map(({key_ciphertext,...r})=>({...r,key:decrypt(key_ciphertext,encSecret)}))});
   }
   if(req.method==='GET'&&pathname==='/api/admin/resets'){
    const state=new URL(req.url,'http://local').searchParams.get('state')||'pending';
    if(!['pending','approved','rejected','all'].includes(state))throw new Failure(400,'INVALID_RESET_STATE');
    const q=await pool.query('SELECT r.id,r.created_at,r.decided_at,r.state,a.username,a.product,k.id AS key_id FROM '+SCHEMA+'.reset_requests r JOIN '+SCHEMA+'.accounts a ON a.id=r.account_id JOIN '+SCHEMA+".keys k ON k.id=a.key_id WHERE ($1::text='all' OR r.state=$1) ORDER BY r.id DESC LIMIT 300",[state]);
    return send(res,200,{ok:true,requests:q.rows});
   }
   if(req.method==='POST'&&pathname==='/api/admin/keys'){const b=await body(req);return send(res,201,await issueKeys(pool,b,encSecret));}
   if(req.method==='POST'&&pathname==='/api/admin/action'){const b=await body(req);return send(res,200,await adminAction(pool,b));}
   if(req.method==='POST'&&pathname==='/api/admin/reset'){
    const b=await body(req),id=Number(b.id);if(!Number.isSafeInteger(id)||id<=0||!['approved','rejected'].includes(b.state))throw new Failure(400,'INVALID_RESET');
    const db=await pool.connect();try{await db.query('BEGIN');const q=await db.query(`SELECT r.id,r.account_id,r.state,a.key_id FROM ${SCHEMA}.reset_requests r JOIN ${SCHEMA}.accounts a ON a.id=r.account_id WHERE r.id=$1 FOR UPDATE OF r`,[id]);if(!q.rowCount||q.rows[0].state!=='pending')throw new Failure(404,'RESET_NOT_FOUND');if(b.state==='approved')await db.query(`UPDATE ${SCHEMA}.accounts SET hwid_hash=NULL WHERE id=$1`,[q.rows[0].account_id]);await db.query(`UPDATE ${SCHEMA}.reset_requests SET state=$2,decided_at=now() WHERE id=$1`,[id,b.state]);await db.query(`INSERT INTO ${SCHEMA}.audit(key_id,action) VALUES($1,$2)`,[q.rows[0].key_id,'reset_'+b.state]);await db.query('COMMIT');}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}return send(res,200,{ok:true});
   }
   throw new Failure(404,'NOT_FOUND');
  }catch(e){if(!(e instanceof Failure))console.error('COLLINS_HUB_ERROR',e?.code||e?.name||'unknown');const x=maskErr(e);return send(res,x.status,x.body);}
 };
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 let pool=null;
 if(process.env.DATABASE_URL){const {Pool}=await import('pg');pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DB_SSL==='disable'?false:{rejectUnauthorized:true},connectionTimeoutMillis:7500,max:6});}
 if(pool&&process.env.AUTO_MIGRATE_DB==='true'&&process.env.PRODUCT_SCOPE==='admin'){
   const sql=await readFile(join(root,'sql','001_hub.sql'),'utf8');
   await bootstrapSchema(pool,sql);
   console.log('COLLINS_HUB_SCHEMA_READY');
 }
 const srv=http.createServer(createHandler(pool));srv.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log(`COLLINS_HUB_READY scope=${process.env.PRODUCT_SCOPE||'admin'} databaseConfigured=${!!pool}`));
 for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{srv.close();void pool?.end();});
}
