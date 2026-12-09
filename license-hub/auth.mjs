import {digestPassword,verifyPassword,sha,validateIdentity,token,checkToken} from './security.mjs';
const S='collins_hub_private';
export class Failure extends Error{constructor(status,code,message){super(message||code);this.status=status;this.code=code;}}
export async function register(pool,product,input,signingSecret){
 let u;try{u=validateIdentity(input,true);}catch(e){throw new Failure(400,e.message,'Verifique usuário, senha (8+), dispositivo e key.');}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const key=await db.query(`SELECT id,revoked_at,activated_at FROM ${S}.keys WHERE product=$1 AND key_hash=$2 FOR UPDATE`,[product,sha(u.key)]);
  if(!key.rowCount||key.rows[0].revoked_at||key.rows[0].activated_at)throw new Failure(409,'KEY_UNAVAILABLE','Key inválida, já utilizada ou pertencente a outro jogo.');
  const used=await db.query(`SELECT 1 FROM ${S}.accounts WHERE product=$1 AND username=$2`,[product,u.username]);
  if(used.rowCount)throw new Failure(409,'USERNAME_USED','Nome de usuário indisponível.');
  const account=await db.query(`INSERT INTO ${S}.accounts(product,key_id,username,password_hash,hwid_hash) VALUES($1,$2,$3,$4,$5) RETURNING id`,[product,key.rows[0].id,u.username,digestPassword(u.password),u.hwidHash]);
  const license=await db.query(`UPDATE ${S}.keys SET activated_at=now(),expires_at=now()+duration_seconds*interval '1 second' WHERE id=$1 AND product=$2 AND activated_at IS NULL RETURNING expires_at`,[key.rows[0].id,product]);
  if(!license.rowCount)throw new Failure(409,'KEY_UNAVAILABLE','Key já utilizada.');
  await db.query(`INSERT INTO ${S}.audit(product,key_id,action) VALUES($1,$2,'register')`,[product,key.rows[0].id]);
  await db.query('COMMIT');
  return {ok:true,registered:true,product,expiresAt:license.rows[0].expires_at};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
export async function login(pool,product,input,signingSecret){
 let u;try{u=validateIdentity(input,false);}catch(e){throw new Failure(400,e.message,'Dados inválidos.');}
 const found=await pool.query(`SELECT a.id,a.password_hash,a.hwid_hash,k.id AS key_id,k.revoked_at,k.expires_at FROM ${S}.accounts a JOIN ${S}.keys k ON k.id=a.key_id AND k.product=a.product WHERE a.product=$1 AND a.username=$2 LIMIT 1`,[product,u.username]);
 // Do not reveal which part of authentication failed.
 if(!found.rowCount||!verifyPassword(u.password,found.rows[0].password_hash))throw new Failure(401,'INVALID_CREDENTIALS','Usuário ou senha inválidos.');
 const r=found.rows[0];
 if(r.revoked_at)throw new Failure(403,'REVOKED','Licença bloqueada.');
 if(!r.expires_at||new Date(r.expires_at).getTime()<=Date.now())throw new Failure(403,'EXPIRED','Key vencida.');
 if(r.hwid_hash&&r.hwid_hash!==u.hwidHash){
  await pool.query(`INSERT INTO ${S}.reset_requests(account_id,state) VALUES($1,'pending') ON CONFLICT(account_id,state) DO NOTHING`,[r.id]).catch(()=>{});
  throw new Failure(403,'hwid_mismatch','Dispositivo diferente. Solicite reset no painel.');
 }
 const expiresAt=new Date(r.expires_at).toISOString();
 const bind=await pool.query(`UPDATE ${S}.accounts SET last_login_at=now(),hwid_hash=COALESCE(hwid_hash,$2) WHERE id=$1 RETURNING hwid_hash`,[r.id,u.hwidHash]);
 if(!bind.rowCount||bind.rows[0].hwid_hash!==u.hwidHash)throw new Failure(403,'hwid_mismatch','Outro dispositivo já está vinculado.');
 await pool.query(`UPDATE ${S}.keys SET last_login_at=now() WHERE id=$1`,[r.key_id]);
 return {ok:true,product,username:u.username,expiresAt,lifetime:false,accessToken:token({aid:r.id,kid:r.key_id,product,exp:Math.min(Date.now()+15*60_000,new Date(expiresAt).getTime())},signingSecret)};
}
export async function requestDeviceReset(pool,product,input){
 let u;try{u=validateIdentity(input,false);}catch{throw new Failure(400,'INVALID_IDENTITY','Dados de login ou dispositivo inválidos.');}
 const q=await pool.query('SELECT a.id,a.password_hash,a.hwid_hash,k.revoked_at,k.expires_at FROM '+S+'.accounts a JOIN '+S+'.keys k ON k.id=a.key_id AND k.product=a.product WHERE a.product=$1 AND a.username=$2 LIMIT 1',[product,u.username]);
 if(!q.rowCount||!verifyPassword(u.password,q.rows[0].password_hash))throw new Failure(401,'INVALID_CREDENTIALS','Usuário ou senha inválidos.');
 const row=q.rows[0];
 if(row.revoked_at||!row.expires_at||new Date(row.expires_at).getTime()<=Date.now())throw new Failure(403,'LICENSE_INACTIVE','Licença bloqueada ou vencida.');
 if(row.hwid_hash&&row.hwid_hash!==u.hwidHash)
  await pool.query("INSERT INTO "+S+".reset_requests(account_id,state) VALUES($1,'pending') ON CONFLICT DO NOTHING",[row.id]);
 return {ok:true};
}
export async function validateSession(pool,product,bearer,secret){const data=checkToken(bearer,secret);if(!data||data.product!==product)throw new Failure(401,'INVALID_SESSION');const db=await pool.query(`SELECT id,expires_at,revoked_at FROM ${S}.keys WHERE id=$1 AND product=$2`,[data.kid,product]);if(!db.rowCount||db.rows[0].revoked_at||new Date(db.rows[0].expires_at).getTime()<=Date.now())throw new Failure(403,'EXPIRED');return {ok:true,product,expiresAt:db.rows[0].expires_at};}
