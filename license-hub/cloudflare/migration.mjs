// ONE-TIME Render -> Cloudflare D1 encrypted migration, staging only.
// Never permit incomplete restoration of activated accounts from legacy backup-v1.
const enc = new TextEncoder(), dec = new TextDecoder();
const tables = {
 keys:["id","product","key_hash","key_ciphertext","label","duration_seconds","batch_id","issued_duration_seconds","created_at","activated_at","expires_at","revoked_at","last_login_at"],
 accounts:["id","product","key_id","username","password_hash","hwid_hash","created_at","last_login_at"],
 reset_requests:["id","account_id","state","created_at","decided_at"],
 audit:["id","product","key_id","action","created_at","details"]
};
const accountColumnsV2=["id","product","key_id","username","password_hash","hwid_hash","blocked_hwid_hash","device_reset_at","session_generation","created_at","last_login_at"];
const products = new Set(["roblox_remote","freefire","freefire_external","fivem_internal","fivem_external","fivem_paid","spoofer_rob_run"]);
export class MigrationError extends Error{constructor(status,code,message){super(message||code);this.status=status;this.code=code;}}
const error=(status,code,message)=>{throw new MigrationError(status,code,message)};
const fromB64=s=>Uint8Array.from(atob(String(s).replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const toB64=a=>btoa(String.fromCharCode(...a)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");
const fromHex=s=>Uint8Array.from(s.match(/.{2}/g),b=>parseInt(b,16));
function keyBytes(secret,name){
 if(!/^[a-f0-9]{64}$/i.test(String(secret||"")))error(503,name+"_NOT_CONFIGURED","O segredo de criptografia não foi configurado.");
 return fromHex(secret);
}
async function key(secret){return crypto.subtle.importKey("raw",keyBytes(secret,"MIGRATION_KEY"),{name:"AES-GCM"},false,["encrypt","decrypt"])}
async function decrypt(cipherText, secret){
 try{
  const obj=typeof cipherText==="string"?JSON.parse(cipherText):cipherText;
  if(!obj||!obj.nonce||!obj.tag||!obj.payload)error(400,"INVALID_BACKUP");
  const iv=fromB64(obj.nonce),tag=fromB64(obj.tag),ct=fromB64(obj.payload);
  if(iv.length!==12||tag.length!==16||ct.length>4*1024*1024)error(413,"BACKUP_TOO_LARGE");
  const b=new Uint8Array(ct.length+tag.length);b.set(ct);b.set(tag,ct.length);
  return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv},await key(secret),b));
 }catch(e){if(e instanceof MigrationError)throw e;error(409,"BACKUP_DECRYPT_FAILED","Backup inválido ou segredo de origem incorreto.");}
}
async function decryptKeyBlob(blob,secret){
 try{
  const parts=String(blob).split(".");
  if(parts.length!==3)throw Error("FORMAT");
  const iv=fromB64(parts[0]),tag=fromB64(parts[1]),ct=fromB64(parts[2]);
  if(iv.length!==12||tag.length!==16)throw Error("TAG");
  const b=new Uint8Array(ct.length+tag.length);b.set(ct);b.set(tag,ct.length);
  return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv},await key(secret),b));
 }catch{error(409,"KEY_DECRYPT_FAILED","Uma key criptografada não corresponde ao segredo do Render.");}
}
async function encryptKeyBlob(plain,secret){
 const iv=crypto.getRandomValues(new Uint8Array(12)),buf=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(secret),enc.encode(plain)));
 return [toB64(iv),toB64(buf.slice(-16)),toB64(buf.slice(0,-16))].join(".");
}
function strictId(v){if(typeof v==="number")return Number.isSafeInteger(v)&&v>0;return typeof v==="string"&&/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v));}
function sameKeys(obj,cols){return Object.keys(obj).sort().join(",")===cols.slice().sort().join(",")}
export async function inspectBackup(envelope,sourceSecret){
 const plain=await decrypt(envelope,sourceSecret);
 if(plain.length>3*1024*1024)error(413,"BACKUP_TOO_LARGE");
 let b;try{b=JSON.parse(plain)}catch{error(409,"BACKUP_INVALID_JSON")}
 if(!["collins-license-snapshot-v1","collins-license-snapshot-v2"].includes(b?.format)||!b.rows||typeof b.rows!=="object")error(409,"BACKUP_FORMAT_INVALID");
 if(!sameKeys(b.rows,Object.keys(tables)))error(409,"BACKUP_TABLES_MISMATCH");
 const counts={};let total=0;
 for(const [table,cols] of Object.entries(tables)){
  if(!Array.isArray(b.rows[table]))error(409,"BACKUP_ROWS_INVALID");
  counts[table]=b.rows[table].length;total+=counts[table];
  if(total>10000)error(413,"BACKUP_TOO_MANY_ROWS");
  for(const row of b.rows[table]){
   if(!row||typeof row!=="object"||!strictId(row.id))error(409,"BACKUP_ID_INVALID");
   const legacy=table==="keys"&&sameKeys(row,cols.filter(x=>!["batch_id","issued_duration_seconds"].includes(x)));
   const accepted=table==="accounts"?sameKeys(row,b.format==="collins-license-snapshot-v2"?accountColumnsV2:cols):sameKeys(row,cols)||legacy;
   if(!accepted)error(409,"BACKUP_COLUMNS_INVALID");
  }
 }
 const ids=new Set();
 for(const row of b.rows.keys){
  if(ids.has(row.id)||!products.has(row.product)||!/^[a-f0-9]{64}$/.test(row.key_hash)||!Number.isSafeInteger(row.duration_seconds)||row.duration_seconds<60||row.duration_seconds>315360000)
   error(409,"BACKUP_KEY_INVALID");
  ids.add(row.id);
 }
 // Old Render snapshots omit session_generation, blocked_hwid_hash, device_reset_at.
 // Refuse importing activated accounts because doing so could bypass HWID reset security.
 const accountsCanCopy=b.format==="collins-license-snapshot-v2"||(counts.accounts===0&&counts.reset_requests===0);
 if(b.format==="collins-license-snapshot-v2"){
  const keyProducts=new Map(b.rows.keys.map(k=>[k.id,k.product])),accountIds=new Set();
  for(const a of b.rows.accounts){
   if(accountIds.has(a.id)||keyProducts.get(a.key_id)!==a.product||!products.has(a.product)||!Number.isSafeInteger(Number(a.session_generation))||Number(a.session_generation)<0)
    error(409,"BACKUP_ACCOUNT_INVALID");
   accountIds.add(a.id);
  }
  for(const reset of b.rows.reset_requests)if(!accountIds.has(reset.account_id))error(409,"BACKUP_RESET_INVALID");
 }
 return {snapshot:b,counts,accountsCanCopy,warning:accountsCanCopy?null:"BACKUP_V1_MISSING_ACCOUNT_SECURITY_FIELDS"};
}
export async function copyBackupToD1(env,inspection){
 const b=inspection.snapshot;
 if(!inspection.accountsCanCopy)error(409,"BACKUP_V1_MISSING_ACCOUNT_SECURITY_FIELDS","O backup antigo não preserva estados de segurança das contas. Exporte no formato completo antes de migrar usuários ativados.");
 if(!env.MIGRATION_ENABLED||env.MIGRATION_ENABLED!=="yes")error(403,"MIGRATION_DISABLED","Importação desativada. Ative apenas durante a migração.");
 if(!env.KEY_ENC_SECRET)error(503,"DESTINATION_KEY_NOT_CONFIGURED");
 const old=env.MIGRATION_SOURCE_KEY, current=env.KEY_ENC_SECRET;
 keyBytes(old,"MIGRATION_SOURCE_KEY");keyBytes(current,"KEY_ENC_SECRET");
 const db=env.DB;
 const existing=await db.prepare("SELECT (SELECT COUNT(*) FROM keys) AS keys,(SELECT COUNT(*) FROM accounts) AS accounts,(SELECT COUNT(*) FROM reset_requests) AS resets,(SELECT COUNT(*) FROM audit) AS audit").first();
 if(Object.values(existing||{}).some(x=>Number(x)!==0))error(409,"TARGET_NOT_EMPTY","O banco de destino contém registros; importação cancelada.");
 const statements=[];
 const keys=[];
 for(const row of b.rows.keys){
  const clear=await decryptKeyBlob(row.key_ciphertext,old);
  if(!/^COLL-[A-F0-9]{24,32}$/.test(clear))error(409,"BACKUP_KEY_INVALID");
  const digest=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(clear))));
  if(digest!==row.key_hash)error(409,"BACKUP_HASH_MISMATCH");
  const encrypted=await encryptKeyBlob(clear,current);
  keys.push({...row,key_ciphertext:encrypted,batch_id:row.batch_id??null,issued_duration_seconds:row.issued_duration_seconds??row.duration_seconds});
 }
 function append(table,rows,columns){
  for(let i=0;i<rows.length;i+=7){
   const chunk=rows.slice(i,i+7);
   const sql="INSERT INTO "+table+"("+columns.join(",")+") VALUES "+chunk.map(()=>"("+columns.map(()=>"?").join(",")+")").join(",");
   const values=[];
   for(const row of chunk)for(const col of columns){
    const v=row[col]??null;
    values.push(typeof v==="object"?JSON.stringify(v):v);
   }
   statements.push(db.prepare(sql).bind(...values));
  }
 }
 append("keys",keys,tables.keys);
 if(b.format==="collins-license-snapshot-v2"){
  append("accounts",b.rows.accounts,accountColumnsV2);
  append("reset_requests",b.rows.reset_requests,tables.reset_requests);
 }
 append("audit",b.rows.audit,tables.audit);
 statements.push(db.prepare("INSERT INTO schema_meta(key,value) VALUES(?,?)").bind("real_keys_imported_at",new Date().toISOString()));
 statements.push(db.prepare("INSERT INTO schema_meta(key,value) VALUES(?,?)").bind("real_keys_import_counts",JSON.stringify(inspection.counts)));
 // D1 batch is transactional: either the entire empty-target import commits, or it rolls back.
 try{await db.batch(statements)}catch{error(409,"MIGRATION_WRITE_FAILED","Falha na importação D1. Nenhum corte para produção deve ser realizado.");}
 const after=await db.prepare("SELECT COUNT(*) AS n FROM keys").first();
 if(Number(after?.n)!==inspection.counts.keys)error(500,"MIGRATION_COUNT_MISMATCH","Contagem divergente. Mantenha o Render.");
 return {ok:true,staging:true,counts:inspection.counts,production:false};
}
