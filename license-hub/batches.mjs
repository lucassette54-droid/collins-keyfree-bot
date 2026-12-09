// Scoped license batch analytics and guarded product-only purge.
const S='collins_hub_private';
export class PurgeError extends Error{
 constructor(status,code,message){super(message||code);this.status=status;this.code=code;}
}
const countsSQL=
 'SELECT (SELECT count(*)::integer FROM '+S+'.keys WHERE product=$1) AS total,'+
 ' (SELECT count(*)::integer FROM '+S+'.accounts WHERE product=$1) AS accounts,'+
 ' (SELECT count(*)::integer FROM '+S+'.reset_requests r JOIN '+S+'.accounts a ON a.id=r.account_id WHERE a.product=$1) AS resets';
export async function previewPurge(pool,product){
 const q=await pool.query(countsSQL,[product]);
 const total=Number(q.rows[0]?.total||0),accounts=Number(q.rows[0]?.accounts||0),resets=Number(q.rows[0]?.resets||0);
 return {product,total,accounts,resets,confirmation:'EXCLUIR '+product.toUpperCase()};
}
export async function purgeProduct(pool,product,body){
 if(body.confirmation!=='EXCLUIR '+product.toUpperCase())
  throw new PurgeError(400,'CONFIRMATION_REQUIRED','Digite a frase exata de confirmação.');
 if(!Number.isSafeInteger(body.expectedTotal)||body.expectedTotal<1)
  throw new PurgeError(400,'INVALID_EXPECTED_TOTAL','Atualize a prévia antes de excluir.');
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  // Prevent concurrent inserts and changes to dependent accounts during the purge.
  await db.query('LOCK TABLE '+S+'.keys, '+S+'.accounts, '+S+'.reset_requests IN SHARE ROW EXCLUSIVE MODE');
  const info=await db.query(countsSQL,[product]),counts=info.rows[0]||{};
  const total=Number(counts.total)||0,accounts=Number(counts.accounts)||0,resets=Number(counts.resets)||0;
  if(total!==body.expectedTotal||!total)
   throw new PurgeError(409,'PURGE_PREVIEW_STALE','As quantidades mudaram. Atualize a prévia e confirme novamente.');
  const delResets=await db.query('DELETE FROM '+S+'.reset_requests r USING '+S+'.accounts a WHERE r.account_id=a.id AND a.product=$1',[product]);
  const delAccounts=await db.query('DELETE FROM '+S+'.accounts WHERE product=$1',[product]);
  const delKeys=await db.query('DELETE FROM '+S+'.keys WHERE product=$1',[product]);
  if(delKeys.rowCount!==total||delAccounts.rowCount!==accounts||delResets.rowCount!==resets)
   throw new PurgeError(409,'PURGE_COUNT_MISMATCH','Os registros mudaram durante a exclusão.');
  await db.query('INSERT INTO '+S+'.audit(product,action,details) VALUES($1,$2,$3)',[product,'purge_product',JSON.stringify({deletedKeys:total,deletedAccounts:accounts,deletedResetRequests:resets})]);
  await db.query('COMMIT');
  return {product,deletedKeys:total,deletedAccounts:accounts,deletedResetRequests:resets};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}
 finally{db.release();}
}
export async function getLots(pool){
 const sql='SELECT k.product,k.batch_id::text AS batch_id,'+
  ' coalesce(k.issued_duration_seconds,k.duration_seconds)::integer AS duration_seconds,'+
  " CASE WHEN k.batch_id IS NULL THEN date_trunc('day',k.created_at) ELSE NULL END AS legacy_day,"+
  ' min(k.created_at) AS generated_at,min(k.label) AS label,'+
  ' count(*)::integer AS total,'+
  ' count(*) FILTER (WHERE k.activated_at IS NULL AND k.revoked_at IS NULL)::integer AS available,'+
  ' count(*) FILTER (WHERE k.activated_at IS NOT NULL)::integer AS activated,'+
  ' count(*) FILTER (WHERE k.revoked_at IS NOT NULL)::integer AS revoked,'+
  ' count(*) FILTER (WHERE k.revoked_at IS NULL AND k.expires_at IS NOT NULL AND k.expires_at <= now())::integer AS expired,'+
  ' count(*) FILTER (WHERE k.revoked_at IS NULL AND k.activated_at IS NOT NULL AND k.expires_at > now())::integer AS active,'+
  ' min(k.expires_at) FILTER (WHERE k.expires_at IS NOT NULL) AS earliest_expiry,'+
  ' max(k.expires_at) FILTER (WHERE k.expires_at IS NOT NULL) AS latest_expiry'+
  ' FROM '+S+'.keys k'+
  ' GROUP BY k.product,k.batch_id,coalesce(k.issued_duration_seconds,k.duration_seconds),'+
  " CASE WHEN k.batch_id IS NULL THEN date_trunc('day',k.created_at) ELSE NULL END"+
  ' ORDER BY min(k.created_at) DESC LIMIT 5001';
 const q=await pool.query(sql);
 return q.rows;
}
