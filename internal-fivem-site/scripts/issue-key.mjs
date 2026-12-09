// Run this OWNER-ONLY script in a trusted shell; do not expose as public API.
import {generateInternalKey,hashKey} from '../src/security.mjs';
if (!process.env.DATABASE_URL) throw Error('DATABASE_URL ausente.');
const {Pool}=await import('pg');
const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DB_SSL==='disable'?false:{rejectUnauthorized:true}});
try {
  const key=generateInternalKey();
  await pool.query(`INSERT INTO collins_private.licenses
    (key_hash, product, label, duration_interval, expires_at)
    VALUES($1, 'fivem', 'INTERNAL FIVEM', interval '1 hour', NULL)`, [hashKey(key)]);
  console.log('Key Internal criada (mostrar e salvar uma vez):\n'+key);
} finally {await pool.end();}
