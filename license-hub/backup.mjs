import crypto from 'node:crypto';

const S='collins_hub_private';
const LIMIT=25*1024*1024;
export const COLUMNS={
 keys:['id','product','key_hash','key_ciphertext','label','duration_seconds','batch_id','issued_duration_seconds','created_at','activated_at','expires_at','revoked_at','last_login_at'],
 accounts:['id','product','key_id','username','password_hash','hwid_hash','created_at','last_login_at'],
 reset_requests:['id','account_id','state','created_at','decided_at'],
 audit:['id','product','key_id','action','created_at','details']
};
const entries=Object.entries(COLUMNS);
const legacyKeyColumns=COLUMNS.keys.filter(key=>key!=='batch_id'&&key!=='issued_duration_seconds');
const hasExactColumns=(row,columns)=>Object.keys(row).sort().join(',')===[...columns].sort().join(',');
const countRows=rows=>Object.fromEntries(Object.entries(rows).map(([name,list])=>[name,list.length]));
const checkSecret=secret=>{
 if(!/^[a-f0-9]{64}$/i.test(String(secret||'')))throw Error('BACKUP_SECRET_INVALID');
 return Buffer.from(secret,'hex');
};
export async function collectBackup(pool){
 const client=await pool.connect();
 try{
  await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const rows={};
  for(const [table,columns] of entries){
   const q=await client.query('SELECT '+columns.join(',')+' FROM '+S+'.'+table+' ORDER BY id ASC');
   rows[table]=q.rows;
  }
  await client.query('COMMIT');
  return {format:'collins-license-snapshot-v1',createdAt:new Date().toISOString(),rows};
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}
 finally{client.release();}
}
export function encryptBackup(snapshot,secret){
 const raw=Buffer.from(JSON.stringify(snapshot),'utf8');
 if(raw.length>LIMIT)throw Error('BACKUP_TOO_LARGE');
 const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',checkSecret(secret),iv);
 const payload=Buffer.concat([cipher.update(raw),cipher.final()]);
 const result=Buffer.from(JSON.stringify({format:'collins-encrypted-v1',nonce:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),payload:payload.toString('base64url')}));
 if(result.length>LIMIT*2)throw Error('BACKUP_TOO_LARGE');
 return result;
}
export function decryptBackup(bytes,secret){
 const content=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
 if(content.length>LIMIT*2)throw Error('BACKUP_TOO_LARGE');
 let file;try{file=JSON.parse(content.toString('utf8'));}catch{throw Error('BACKUP_INVALID_FORMAT');}
 if(file?.format!=='collins-encrypted-v1'||typeof file.nonce!=='string'||typeof file.tag!=='string'||typeof file.payload!=='string')
  throw Error('BACKUP_INVALID_FORMAT');
 const iv=Buffer.from(file.nonce,'base64url'),tag=Buffer.from(file.tag,'base64url'),ciphertext=Buffer.from(file.payload,'base64url');
 if(iv.length!==12||tag.length!==16||ciphertext.length>LIMIT)throw Error('BACKUP_INVALID_FORMAT');
 let snapshot;
 try{
  const decipher=crypto.createDecipheriv('aes-256-gcm',checkSecret(secret),iv);
  decipher.setAuthTag(tag);
  snapshot=JSON.parse(Buffer.concat([decipher.update(ciphertext),decipher.final()]).toString('utf8'));
 }catch{throw Error('BACKUP_DECRYPT_FAILED');}
 validateBackup(snapshot);
 return snapshot;
}
export function validateBackup(snapshot){
 if(snapshot?.format!=='collins-license-snapshot-v1'||!snapshot.rows||typeof snapshot.rows!=='object'||Array.isArray(snapshot.rows))
  throw Error('BACKUP_SCHEMA_MISMATCH');
 const actual=Object.keys(snapshot.rows).sort().join(',');
 if(actual!==Object.keys(COLUMNS).sort().join(','))throw Error('BACKUP_SCHEMA_MISMATCH');
 let total=0;
 for(const [table,columns] of entries){
  const rows=snapshot.rows[table];
  if(!Array.isArray(rows))throw Error('BACKUP_SCHEMA_MISMATCH');
  total+=rows.length;
  if(total>300000)throw Error('BACKUP_TOO_MANY_ROWS');
  for(const row of rows){
   if(!row||typeof row!=='object'||Array.isArray(row)||(!hasExactColumns(row,columns)&&!(table==='keys'&&hasExactColumns(row,legacyKeyColumns))))
    throw Error('BACKUP_ROW_MISMATCH');
  }
 }
 return countRows(snapshot.rows);
}
export async function restoreBackup(pool,snapshot){
 const counts=validateBackup(snapshot),client=await pool.connect();
 try{
  await client.query('BEGIN');
  // Prevent concurrent restores from entering the same empty database.
  await client.query('SELECT pg_advisory_xact_lock($1::bigint)',[987612302]);
  for(const [table] of entries){
   const q=await client.query('SELECT COUNT(*)::bigint AS n FROM '+S+'.'+table);
   if(BigInt(q.rows[0].n)!==0n)throw Error('TARGET_NOT_EMPTY');
  }
  for(const [table,columns] of entries){
   const rows=snapshot.rows[table];
   for(let start=0;start<rows.length;start+=100){
    const chunk=rows.slice(start,start+100),values=[];
    const tuples=chunk.map(row=>'('+columns.map(key=>{values.push(table==='keys'&&key==='issued_duration_seconds'&&row[key]===undefined?row.duration_seconds:(row[key]===undefined?null:row[key]));return String.fromCharCode(36)+values.length;}).join(',')+')');
    await client.query('INSERT INTO '+S+'.'+table+'('+columns.join(',')+') VALUES '+tuples.join(','),values);
   }
   await client.query("SELECT setval(pg_get_serial_sequence('"+S+'.'+table+"','id'),GREATEST(COALESCE((SELECT MAX(id) FROM "+S+'.'+table+"),0),1),(SELECT COUNT(*)>0 FROM "+S+'.'+table+"))");
   const check=await client.query('SELECT COUNT(*)::bigint AS n FROM '+S+'.'+table);
   if(BigInt(check.rows[0].n)!==BigInt(rows.length))throw Error('RESTORE_COUNT_MISMATCH');
  }
  await client.query('COMMIT');
  return counts;
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}
 finally{client.release();}
}
+values.length;}).join(',')+')');
    await client.query('INSERT INTO '+S+'.'+table+'('+columns.join(',')+') VALUES '+tuples.join(','),values);
   }
   await client.query("SELECT setval(pg_get_serial_sequence('"+S+'.'+table+"','id'),GREATEST(COALESCE((SELECT MAX(id) FROM "+S+'.'+table+"),0),1),(SELECT COUNT(*)>0 FROM "+S+'.'+table+"))");
   const check=await client.query('SELECT COUNT(*)::bigint AS n FROM '+S+'.'+table);
   if(BigInt(check.rows[0].n)!==BigInt(rows.length))throw Error('RESTORE_COUNT_MISMATCH');
  }
  await client.query('COMMIT');
  return counts;
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}
 finally{client.release();}
}
