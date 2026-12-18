// Restricted one-time encrypted backup import for Collins admin-only staging.
// Source KEY_ENC_SECRET must be supplied as Cloudflare secret MIGRATION_SOURCE_KEY, NEVER as API payload.
import {inspectBackup,copyBackupToD1,MigrationError} from "../../../cloudflare/migration.mjs";
const te=new TextEncoder(), td=new TextDecoder();
const json=(status,data)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"}});
function b64(x){return btoa(String.fromCharCode(...x)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function decode(s){return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))}
async function allowed(req,env){
 const cookie=(req.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("collins_admin="));
 const [payload,sig,...other]=cookie?.slice(14).split(".")||[];
 if(!payload||!sig||other.length||payload.length>1024||!env.ADMIN_SESSION_SECRET)return false;
 const k=await crypto.subtle.importKey("raw",te.encode(env.ADMIN_SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const expected=b64(new Uint8Array(await crypto.subtle.sign("HMAC",k,te.encode(payload))));
 let diff=sig.length^expected.length;
 for(let i=0;i<Math.max(sig.length,expected.length);i++)diff|=(sig.charCodeAt(i)||0)^(expected.charCodeAt(i)||0);
 if(diff)return false;
 try{const p=JSON.parse(td.decode(decode(payload)));return p.admin===true&&Number(p.exp)>Date.now();}catch{return false}
}
export async function onRequest({request:req,env}){
 try{
  const url=new URL(req.url);
  if(req.method!=="POST")return json(405,{ok:false,error:"POST_ONLY"});
  if(req.headers.get("origin")!==url.origin)return json(403,{ok:false,error:"ORIGIN_MISMATCH"});
  if(!(await allowed(req,env)))return json(401,{ok:false,error:"ADMIN_LOGIN_REQUIRED"});
  if(!env.DB)return json(503,{ok:false,error:"DATABASE_NOT_CONFIGURED"});
  const contentType=req.headers.get("content-type")||"";
  if(!contentType.startsWith("application/json"))return json(415,{ok:false,error:"JSON_ONLY"});
  if(Number(req.headers.get("content-length")||0)>4*1024*1024)return json(413,{ok:false,error:"BACKUP_TOO_LARGE"});
  const raw=await req.text();
  if(raw.length>4*1024*1024)return json(413,{ok:false,error:"BACKUP_TOO_LARGE"});
  let b;try{b=JSON.parse(raw)}catch{return json(400,{ok:false,error:"INVALID_JSON"})}
  if(!b||!["preview","import"].includes(b.action))return json(400,{ok:false,error:"ACTION_REQUIRED"});
  if(!env.MIGRATION_SOURCE_KEY)return json(503,{ok:false,error:"MIGRATION_SOURCE_KEY_NOT_CONFIGURED"});
  const details=await inspectBackup(b.backup,env.MIGRATION_SOURCE_KEY);
  if(b.action==="preview")return json(200,{ok:true,counts:details.counts,accountsCanCopy:details.accountsCanCopy,warning:details.warning,createdAt:details.snapshot.createdAt,production:false});
  if(b.confirm!=="IMPORTAR COLLINS PARA D1")return json(400,{ok:false,error:"CONFIRMATION_REQUIRED"});
  return json(200,await copyBackupToD1(env,details));
 }catch(e){
  if(e instanceof MigrationError)return json(e.status,{ok:false,error:e.code,message:e.message});
  console.error("COLLINS_MIGRATION_ERR",String(e?.name||"error"));
  return json(500,{ok:false,error:"INTERNAL_ERROR"});
 }
}
