// Cloudflare migration export v2: full account security state, read-only snapshot.
// The existing v1 backup and restore format are intentionally unchanged.
const SCHEMA="collins_hub_private";
export const FULL_COLUMNS={
 keys:["id","product","key_hash","key_ciphertext","label","duration_seconds","batch_id","issued_duration_seconds","created_at","activated_at","expires_at","revoked_at","last_login_at"],
 accounts:["id","product","key_id","username","password_hash","hwid_hash","blocked_hwid_hash","device_reset_at","session_generation","created_at","last_login_at"],
 reset_requests:["id","account_id","state","created_at","decided_at"],
 audit:["id","product","key_id","action","created_at","details"]
};
export async function collectBackupFull(pool){
 const client=await pool.connect();
 try{
  await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const rows={};
  for(const [table,columns] of Object.entries(FULL_COLUMNS)){
   const result=await client.query("SELECT "+columns.join(",")+" FROM "+SCHEMA+"."+table+" ORDER BY id ASC");
   rows[table]=result.rows;
  }
  await client.query("COMMIT");
  return {format:"collins-license-snapshot-v2",createdAt:new Date().toISOString(),rows};
 }catch(e){await client.query("ROLLBACK").catch(()=>{});throw e}
 finally{client.release()}
}
