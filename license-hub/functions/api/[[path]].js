// Collins Cloudflare Pages admin API (staging only). The bot/client login is intentionally NOT deployed.
const PRODUCTS = new Set(["roblox_remote","freefire","freefire_external","fivem_internal","fivem_external","fivem_paid","spoofer_rob_run"]);
const encoder = new TextEncoder();
const common = {"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const json = (status,data,extra={}) => new Response(JSON.stringify(data),{status,headers:{...common,...extra}});
class Problem extends Error { constructor(status,code,message){super(message||code);this.status=status;this.code=code;} }
const fail=(s,c,m)=>{throw new Problem(s,c,m);};
function product(x){if(!PRODUCTS.has(x))fail(400,"PRODUCT_REQUIRED","Selecione um produto válido.");return x;}
function equal(a,b){if(typeof a!=="string"||typeof b!=="string")return false;let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function b64(x){return btoa(String.fromCharCode(...x)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function ub64(s){return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));}
function hex(x){return Array.from(x,b=>b.toString(16).padStart(2,"0")).join("");}
function fromHex(x){return Uint8Array.from(x.match(/.{2}/g)||[],b=>parseInt(b,16));}
async function hmac(secret,value){
  const k=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC",k,encoder.encode(value))));
}
async function loginSession(secret,remember){
  const age=remember?30*86400:8*3600;
  const p=b64(encoder.encode(JSON.stringify({admin:true,exp:Date.now()+age*1000})));
  return {token:p+"."+await hmac(secret,p),age};
}
async function authorized(request,env){
  const c=(request.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("collins_admin="));
  if(!c||!env.ADMIN_SESSION_SECRET)return false;
  const [p,s,...rest]=c.substring(14).split(".");
  if(!p||!s||rest.length||p.length>1024)return false;
  if(!equal(s,await hmac(env.ADMIN_SESSION_SECRET,p)))return false;
  try{const j=JSON.parse(new TextDecoder().decode(ub64(p)));return j.admin===true&&Number(j.exp)>Date.now();}catch{return false;}
}
async function body(request){
  if(!(request.headers.get("content-type")||"").startsWith("application/json"))fail(415,"JSON_ONLY");
  if(Number(request.headers.get("content-length")||0)>30000)fail(413,"BODY_TOO_LARGE");
  const t=await request.text();if(t.length>30000)fail(413,"BODY_TOO_LARGE");
  try{const x=JSON.parse(t);if(x&&typeof x==="object"&&!Array.isArray(x))return x;}catch{}
  fail(400,"INVALID_JSON");
}
function listQuery(db,sql,...params){return db.prepare(sql).bind(...params).all().then(x=>x.results||[]);}
async function audit(db,p,k,act,details={}){return db.prepare("INSERT INTO audit(product,key_id,action,details) VALUES(?,?,?,?)").bind(p,k||null,act,JSON.stringify(details)).run();}
function getIp(req){return req.headers.get("CF-Connecting-IP")||"unknown";}
const attempts=new Map();
function throttle(req,limit=7){
  const now=Date.now(),k=getIp(req);
  if(attempts.size>2000){for(const [n,v] of attempts)if(v.until<now)attempts.delete(n);}
  const x=attempts.get(k);const next=x&&x.until>now?x:{count:0,until:now+60000};next.count++;attempts.set(k,next);
  if(next.count>limit)fail(429,"RATE_LIMIT","Muitas tentativas; tente novamente depois.");
}
async function cipherKey(env){
  const s=String(env.KEY_ENC_SECRET||"");
  if(!/^[0-9a-f]{64}$/i.test(s))fail(503,"KEY_ENC_SECRET_MISSING","Configure KEY_ENC_SECRET no Cloudflare.");
  return crypto.subtle.importKey("raw",fromHex(s),{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function encryptKey(env,plain){
  const k=await cipherKey(env),iv=crypto.getRandomValues(new Uint8Array(12));
  const out=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},k,encoder.encode(plain)));
  const tag=out.slice(-16),ct=out.slice(0,-16);
  return [b64(iv),b64(tag),b64(ct)].join(".");
}
async function decryptKey(env,encoded){
  const k=await cipherKey(env),parts=String(encoded||"").split(".");
  if(parts.length!==3)fail(503,"KEY_FORMAT_INVALID");
  try{
    const iv=ub64(parts[0]),tag=ub64(parts[1]),ct=ub64(parts[2]);
    const data=new Uint8Array(ct.length+tag.length);data.set(ct);data.set(tag,ct.length);
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv},k,data));
  }catch{fail(503,"KEY_DECRYPT_FAILED","O segredo de criptografia não corresponde às keys existentes.");}
}
async function issueKeys(env,b){
  const p=product(b.product),count=Number(b.count),hours=Number(b.hours),label=String(b.label||"").trim();
  if(!Number.isSafeInteger(count)||count<1||count>20||!Number.isSafeInteger(hours)||hours<1||hours>87600||label.length>100)
    fail(400,"INVALID_INPUT","No Cloudflare de testes gere até 20 keys por lote, de 1 a 87.600 horas.");
  const batchId=crypto.randomUUID(),entries=[],queries=[];
  for(let i=0;i<count;i++){
    const key="COLL-"+hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase();
    const digest=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(key))));
    const encrypted=await encryptKey(env,key);
    entries.push(key);
    queries.push(env.DB.prepare("INSERT INTO keys(product,key_hash,key_ciphertext,label,duration_seconds,batch_id,issued_duration_seconds) VALUES(?,?,?,?,?,?,?) RETURNING id").bind(p,digest,encrypted,label,hours*3600,batchId,hours*3600));
  }
  queries.push(env.DB.prepare("INSERT INTO audit(product,action,details) VALUES(?,?,?)").bind(p,"generate",JSON.stringify({count,hours,label,batchId})));
  const saved=await env.DB.batch(queries);
  return {ok:true,product:p,batchId,keys:entries.map((key,i)=>({id:saved[i].results?.[0]?.id,key}))};
}
async function updateKey(env,b){
  const p=product(b.product),id=Number(b.id),act=String(b.action||"");
  if(!Number.isSafeInteger(id)||id<1)fail(400,"INVALID_ID");
  const k=await env.DB.prepare("SELECT * FROM keys WHERE id=? AND product=?").bind(id,p).first();
  if(!k)fail(404,"NOT_FOUND");
  const db=env.DB, stm=[];
  if(act==="revoke")stm.push(db.prepare("UPDATE keys SET revoked_at=CURRENT_TIMESTAMP WHERE id=? AND product=?").bind(id,p));
  else if(act==="unban")stm.push(db.prepare("UPDATE keys SET revoked_at=NULL WHERE id=? AND product=?").bind(id,p));
  else if(act==="rename"){
    const label=String(b.label||"").trim();if(!label||label.length>100)fail(400,"INVALID_LABEL");
    stm.push(db.prepare("UPDATE keys SET label=? WHERE id=? AND product=?").bind(label,id,p));
  }else if(act==="extend"||act==="set-expiry"){
    const hours=Number(b.hours);
    if(!Number.isSafeInteger(hours)||hours<1||hours>87600)fail(400,"INVALID_HOURS");
    if(k.activated_at){
      const prev=act==="extend"?Math.max(Date.now(),Date.parse(k.expires_at)||0):Date.now();
      stm.push(db.prepare("UPDATE keys SET expires_at=? WHERE id=? AND product=?").bind(new Date(prev+hours*3600000).toISOString(),id,p));
    }else{
      const secs=act==="extend"?Number(k.duration_seconds)+hours*3600:hours*3600;
      if(secs>315360000)fail(400,"DURATION_LIMIT");
      stm.push(db.prepare("UPDATE keys SET duration_seconds=? WHERE id=? AND product=?").bind(secs,id,p));
    }
  }else if(act==="delete"){
    const linked=await db.prepare("SELECT 1 FROM accounts WHERE key_id=?").bind(id).first();
    if(linked)fail(409,"BOUND_KEY","Não é possível excluir uma key vinculada a uma conta.");
    stm.push(db.prepare("DELETE FROM keys WHERE id=? AND product=?").bind(id,p));
  }else if(act==="reset-device"){
    const a=await db.prepare("SELECT id,hwid_hash,blocked_hwid_hash FROM accounts WHERE key_id=? AND product=?").bind(id,p).first();
    if(!a)fail(409,"NO_ACCOUNT");
    const mode=b.mode||"reuse";if(!["reuse","switch"].includes(mode))fail(400,"INVALID_RESET_MODE");
    const blocked=mode==="switch"?(a.hwid_hash||a.blocked_hwid_hash):null;
    stm.push(db.prepare("UPDATE accounts SET hwid_hash=NULL,blocked_hwid_hash=?,device_reset_at=CURRENT_TIMESTAMP,session_generation=session_generation+1 WHERE id=?").bind(blocked,id===null?0:a.id));
    stm.push(db.prepare("UPDATE reset_requests SET state='approved',decided_at=CURRENT_TIMESTAMP WHERE account_id=? AND state='pending'").bind(a.id));
  }else fail(400,"ACTION_UNSUPPORTED","Ação indisponível neste ambiente de testes.");
  stm.push(db.prepare("INSERT INTO audit(product,key_id,action,details) VALUES(?,?,?,?)").bind(p,id,act,JSON.stringify({hours:b.hours||null,mode:b.mode||null})));
  await db.batch(stm);
  return {ok:true};
}
async function accountAction(env,b){
  const p=product(b.product),id=Number(b.id),act=String(b.action||"");
  if(!Number.isSafeInteger(id)||id<1)fail(400,"INVALID_ACCOUNT_ID");
  const a=await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND product=?").bind(id,p).first();
  if(!a)fail(404,"ACCOUNT_NOT_FOUND");
  const db=env.DB,stm=[];
  if(act==="rename"){
    const username=String(b.username||"").trim().toLowerCase();
    if(!username||username.length>64||/[\u0000-\u001f\u007f]/.test(username))fail(400,"INVALID_USERNAME");
    stm.push(db.prepare("UPDATE accounts SET username=? WHERE id=? AND product=?").bind(username,id,p));
  }else if(act==="reset-device"){
    const mode=b.mode||"reuse";if(!["reuse","switch"].includes(mode))fail(400,"INVALID_RESET_MODE");
    const blocked=mode==="switch"?(a.hwid_hash||a.blocked_hwid_hash):null;
    stm.push(db.prepare("UPDATE accounts SET hwid_hash=NULL,blocked_hwid_hash=?,device_reset_at=CURRENT_TIMESTAMP,session_generation=session_generation+1 WHERE id=?").bind(blocked,id));
    stm.push(db.prepare("UPDATE reset_requests SET state='approved',decided_at=CURRENT_TIMESTAMP WHERE account_id=? AND state='pending'").bind(id));
  }else fail(501,"PASSWORD_MIGRATION_PENDING","Troca de senha será habilitada após testes de compatibilidade com scrypt.");
  stm.push(db.prepare("INSERT INTO audit(product,key_id,action,details) VALUES(?,?,?,?)").bind(p,a.key_id,"account_"+act,JSON.stringify({account_id:id})));
  try{await db.batch(stm);}catch(e){if(String(e?.message||"").includes("UNIQUE"))fail(409,"USERNAME_USED");throw e;}
  return {ok:true,action:act,accountId:id};
}
async function resetAction(env,b){
  const id=Number(b.id),state=b.state;
  if(!Number.isSafeInteger(id)||id<1||!["approved","rejected"].includes(state))fail(400,"INVALID_RESET");
  const r=await env.DB.prepare("SELECT r.*,a.key_id,a.product FROM reset_requests r JOIN accounts a ON a.id=r.account_id WHERE r.id=?").bind(id).first();
  if(!r||r.state!=="pending")fail(404,"RESET_NOT_FOUND");
  const stm=[];
  if(state==="approved")stm.push(env.DB.prepare("UPDATE accounts SET hwid_hash=NULL,blocked_hwid_hash=NULL,device_reset_at=CURRENT_TIMESTAMP,session_generation=session_generation+1 WHERE id=?").bind(r.account_id));
  stm.push(env.DB.prepare("UPDATE reset_requests SET state=?,decided_at=CURRENT_TIMESTAMP WHERE id=? AND state='pending'").bind(state,id));
  stm.push(env.DB.prepare("INSERT INTO audit(product,key_id,action,details) VALUES(?,?,?,?)").bind(r.product,r.key_id,"reset_"+state,JSON.stringify({account_id:r.account_id})));
  await env.DB.batch(stm);
  return {ok:true};
}
async function dispatch(req,env){
  const u=new URL(req.url),path=u.pathname,method=req.method;
  if(!path.startsWith("/api/admin/"))fail(404,"NOT_FOUND");
  if(!env.DB)fail(503,"DATABASE_NOT_CONFIGURED");
  if(method!=="GET"&&method!=="POST")fail(405,"METHOD_NOT_ALLOWED");
  if(method==="POST"&&req.headers.get("origin")&&new URL(req.headers.get("origin")).origin!==u.origin)fail(403,"ORIGIN_MISMATCH");
  if(method==="POST"&&path==="/api/admin/session"){
    throttle(req);
    if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32||!env.ADMIN_SESSION_SECRET||env.ADMIN_SESSION_SECRET.length<32)
      fail(503,"ADMIN_NOT_CONFIGURED","Configure os segredos no Cloudflare.");
    const b=await body(req);
    if(!equal(b.token,env.ADMIN_TOKEN))fail(401,"INVALID_ADMIN_TOKEN","Token administrativo incorreto.");
    const signed=await loginSession(env.ADMIN_SESSION_SECRET,b.remember===true);
    return json(200,{ok:true,remembered:b.remember===true},{"set-cookie":"collins_admin="+signed.token+"; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age="+signed.age});
  }
  if(method==="POST"&&path==="/api/admin/logout")return json(200,{ok:true},{"set-cookie":"collins_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"});
  if(!(await authorized(req,env)))fail(401,"ADMIN_LOGIN_REQUIRED","Entre com seu token administrativo.");
  if(method==="GET"&&path==="/api/admin/stats"){
    const groups=await listQuery(env.DB,"SELECT product,COUNT(*) AS total,SUM(CASE WHEN revoked_at IS NULL AND (expires_at IS NULL OR strftime('%s',expires_at)>strftime('%s','now')) THEN 1 ELSE 0 END) AS active,SUM(CASE WHEN activated_at IS NOT NULL THEN 1 ELSE 0 END) AS bound FROM keys GROUP BY product");
    const pend=await env.DB.prepare("SELECT COUNT(*) AS pending FROM reset_requests WHERE state='pending'").first();
    return json(200,{ok:true,groups,pending:pend?.pending||0});
  }
  if(method==="GET"&&path==="/api/admin/licenses"){
    const p=product(u.searchParams.get("product"));
    const rows=await listQuery(env.DB,"SELECT k.*,a.username,(a.hwid_hash IS NOT NULL) AS hwid_bound,(a.blocked_hwid_hash IS NOT NULL) AS awaiting_new_device,a.device_reset_at FROM keys k LEFT JOIN accounts a ON a.key_id=k.id WHERE k.product=? ORDER BY k.id DESC LIMIT 2000",p);
    const licenses=[];
    for(const x of rows){const {key_ciphertext,...rest}=x;licenses.push({...rest,hwid_bound:!!x.hwid_bound,awaiting_new_device:!!x.awaiting_new_device,key:await decryptKey(env,key_ciphertext)});}
    return json(200,{ok:true,licenses});
  }
  if(method==="GET"&&path==="/api/admin/accounts"){
    const p=u.searchParams.get("product"),filter=p&&p!=="all"?product(p):null;
    const rows=await listQuery(env.DB,"SELECT a.id,a.product,a.key_id,a.username,(a.hwid_hash IS NOT NULL) AS hwid_bound,a.created_at,a.last_login_at,a.device_reset_at,(a.blocked_hwid_hash IS NOT NULL) AS awaiting_new_device,k.label AS license_label,k.expires_at,k.revoked_at FROM accounts a JOIN keys k ON k.id=a.key_id AND k.product=a.product WHERE (? IS NULL OR a.product=?) ORDER BY a.id DESC LIMIT 3000",filter,filter);
    return json(200,{ok:true,accounts:rows.map(r=>({...r,hwid_bound:!!r.hwid_bound,awaiting_new_device:!!r.awaiting_new_device}))});
  }
  if(method==="GET"&&path==="/api/admin/activity"){
    const p=u.searchParams.get("product"),filter=p&&p!=="all"?product(p):null;
    const events=await listQuery(env.DB,"SELECT id,product,key_id,action,created_at,details FROM audit WHERE (? IS NULL OR product=?) ORDER BY id DESC LIMIT 200",filter,filter);
    return json(200,{ok:true,events:events.map(e=>({...e,details:typeof e.details==="string"?JSON.parse(e.details):e.details}))});
  }
  if(method==="GET"&&path==="/api/admin/resets"){
    const state=u.searchParams.get("state")||"pending";
    if(!["pending","approved","rejected","all"].includes(state))fail(400,"INVALID_RESET_STATE");
    const requests=await listQuery(env.DB,"SELECT r.id,r.created_at,r.decided_at,r.state,a.username,a.product,k.id AS key_id FROM reset_requests r JOIN accounts a ON a.id=r.account_id JOIN keys k ON k.id=a.key_id WHERE (?='all' OR r.state=?) ORDER BY r.id DESC LIMIT 300",state,state);
    return json(200,{ok:true,requests});
  }
  if(method==="GET"&&path==="/api/admin/lots"){
    const lots=await listQuery(env.DB,"SELECT product,batch_id,COALESCE(issued_duration_seconds,duration_seconds) AS duration_seconds,MIN(created_at) AS generated_at,MIN(label) AS label,COUNT(*) AS total,SUM(CASE WHEN activated_at IS NULL AND revoked_at IS NULL THEN 1 ELSE 0 END) AS available,SUM(CASE WHEN activated_at IS NOT NULL THEN 1 ELSE 0 END) AS activated,SUM(CASE WHEN revoked_at IS NOT NULL THEN 1 ELSE 0 END) AS revoked,SUM(CASE WHEN revoked_at IS NULL AND expires_at IS NOT NULL AND strftime('%s',expires_at)<=strftime('%s','now') THEN 1 ELSE 0 END) AS expired,SUM(CASE WHEN revoked_at IS NULL AND activated_at IS NOT NULL AND strftime('%s',expires_at)>strftime('%s','now') THEN 1 ELSE 0 END) AS active,MIN(expires_at) AS earliest_expiry,MAX(expires_at) AS latest_expiry FROM keys GROUP BY product,batch_id,COALESCE(issued_duration_seconds,duration_seconds),CASE WHEN batch_id IS NULL THEN date(created_at) ELSE NULL END ORDER BY MIN(created_at) DESC LIMIT 5001");
    return json(200,{ok:true,lots:lots.slice(0,5000),hasMore:lots.length>5000});
  }
  if(method==="GET"&&path==="/api/admin/keys/purge-preview"){
    const p=product(u.searchParams.get("product"));
    const count=await env.DB.prepare("SELECT (SELECT count(*) FROM keys WHERE product=?) AS total,(SELECT count(*) FROM accounts WHERE product=?) AS accounts,(SELECT count(*) FROM reset_requests r JOIN accounts a ON a.id=r.account_id WHERE a.product=?) AS resets").bind(p,p,p).first();
    return json(200,{ok:true,product:p,...count,confirmation:"EXCLUIR "+p.toUpperCase()});
  }
  if(method==="POST"&&path==="/api/admin/keys")return json(201,await issueKeys(env,await body(req)));
  if(method==="POST"&&path==="/api/admin/action")return json(200,await updateKey(env,await body(req)));
  if(method==="POST"&&path==="/api/admin/accounts/action")return json(200,await accountAction(env,await body(req)));
  if(method==="POST"&&path==="/api/admin/reset")return json(200,await resetAction(env,await body(req)));
  if(method==="POST"&&path==="/api/admin/keys/bulk"){
    const b=await body(req);
    if(!Array.isArray(b.ids)||b.ids.length<1||b.ids.length>20||new Set(b.ids).size!==b.ids.length)fail(400,"INVALID_BULK_REQUEST","Máximo 20 keys por operação neste ambiente.");
    const errors=[];let done=0;
    for(const id of b.ids){try{await updateKey(env,{...b,id});done++;}catch(e){errors.push({id,error:e.code||"INTERNAL_ERROR"});}}
    return json(200,{ok:errors.length===0,done,failed:errors.length,errors});
  }
  // Dangerous or not yet portable operations fail closed. In particular, no bulk purge or fake backups.
  if(path==="/api/admin/backup"||path==="/api/admin/restore"||path==="/api/admin/keys/purge")
    fail(501,"NOT_PORTED","Backup, restauração e exclusão em massa serão habilitados após testes de integridade.");
  fail(404,"NOT_FOUND");
}
export async function onRequest(context){
  try{return await dispatch(context.request,context.env);}
  catch(e){if(e instanceof Problem)return json(e.status,{ok:false,error:e.code,message:e.message});
    console.error("COLLINS_PAGES_STAGING_ERROR",String(e?.name||"error"));
    return json(500,{ok:false,error:"INTERNAL_ERROR",message:"Falha na API de testes."});}
}
