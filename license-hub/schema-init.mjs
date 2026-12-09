// Initialize only the dedicated Collins database. An advisory lock prevents
// simultaneous startup migrations from racing across Render instances.
export async function bootstrapSchema(pool,sql){
  if(!pool?.connect||typeof sql!=='string'||!sql.trim())
    throw Error('Configuração de migração inválida');
  const db=await pool.connect();
  let locked=false;
  try{
    await db.query('SELECT pg_advisory_lock($1::bigint)',[987612301]);
    locked=true;
    await db.query(sql);
  }finally{
    if(locked)try{
      await db.query('SELECT pg_advisory_unlock($1::bigint)',[987612301]);
    }finally{db.release();}
    else db.release();
  }
}
