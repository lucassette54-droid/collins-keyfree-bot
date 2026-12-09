import crypto from 'node:crypto';
export const OWNER_ID='1360135039786029149';
export const CHANNEL_ID='1579604618659495936';
export const KEY_RE=/^COLL-[A-F0-9]{24}$/;
export function parseKeys(text) {
  if(typeof text!=='string'||Buffer.byteLength(text)>256000) throw Error('Arquivo grande demais.');
  const keys=[...new Set(text.split(/\r?\n/).map(x=>x.trim().toUpperCase()).filter(Boolean))];
  if(!keys.length || keys.length>1000 || keys.some(k=>!KEY_RE.test(k))) throw Error('Use uma key COLL- por linha, no máximo 1000.');
  return keys;
}
export function parseStockInput(text) {
  if(typeof text!=='string'||Buffer.byteLength(text)>256000)throw Error('Arquivo grande demais.');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim().toUpperCase()).filter(Boolean);
  if(!lines.length||lines.length>1000)throw Error('Informe de 1 a 1000 keys, uma por linha.');
  const seen=new Set(),keys=[];let invalid=0,repeated=0;
  for(const line of lines){
    if(!KEY_RE.test(line)){invalid++;continue;}
    if(seen.has(line)){repeated++;continue;}
    seen.add(line);keys.push(line);
  }
  return {keys,invalid,repeated};
}
export const keyHash=key=>crypto.createHash('sha256').update(key).digest('hex');
export function cipherTools(secret) {
  const key=Buffer.from(secret||'','base64'); if(key.length!==32)throw Error('STOCK_ENCRYPTION_KEY precisa conter 32 bytes em base64.');
  return {
    seal(value){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv), data=Buffer.concat([c.update(value,'utf8'),c.final()]);return [iv,c.getAuthTag(),data].map(x=>x.toString('base64url')).join('.');},
    open(value){const [i,t,d,...extra]=String(value).split('.'); if(!i||!t||!d||extra.length)throw Error('Estoque inválido'); const dec=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(i,'base64url')); dec.setAuthTag(Buffer.from(t,'base64url'));return Buffer.concat([dec.update(Buffer.from(d,'base64url')),dec.final()]).toString('utf8');}
  };
}
export async function addStock(pool,keys,cipher) {
  const db=await pool.connect();
  const result={added:0,unknown:0,revoked:0,incompatible:0,incompatibleFivem:0,incompatibleFreefire:0,incompatibleOther:0,assigned:0,alreadyStocked:0};
  try {
    await db.query('BEGIN');
    for(const key of keys){
      const r=await db.query(`SELECT l.id,l.product,l.revoked_at,
        EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id) AS assigned
        FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l`,[keyHash(key)]);
      if(!r.rowCount){result.unknown++;continue;}
      const license=r.rows[0];
      if(license.revoked_at){result.revoked++;continue;}
      if(license.product!=='external'){
        result.incompatible++;
        if(license.product==='fivem')result.incompatibleFivem++;
        else if(license.product==='freefire')result.incompatibleFreefire++;
        else result.incompatibleOther++;
        continue;
      }
      if(license.assigned){result.assigned++;continue;}
      const inserted=await db.query('INSERT INTO keyfree_private.stock(license_id,cipher) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING license_id',[license.id,cipher.seal(key)]);
      if(inserted.rowCount)result.added++;else result.alreadyStocked++;
    }
    await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');throw e}finally{db.release();}
}

export async function claim(pool,user,cipher) {
  if(!/^[0-9]{15,21}$/.test(user))throw Error('Usuário inválido.');
  const c=await pool.connect(); try {await c.query('BEGIN'); await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[user]);
    const current=await c.query(`SELECT s.cipher,c.expires_at,GREATEST(c.next_at,c.expires_at + interval '2 hours') AS next_at,(l.id IS NOT NULL AND l.revoked_at IS NULL AND l.product='external' AND (l.expires_at IS NULL OR l.expires_at>now())) AS usable FROM keyfree_private.claims c JOIN keyfree_private.stock s ON s.license_id=c.license_id LEFT JOIN collins_private.licenses l ON l.id=c.license_id WHERE c.discord_user=$1 FOR UPDATE OF c`,[user]);
    if(current.rowCount){const row=current.rows[0]; if(row.usable && new Date(row.expires_at)>new Date()){const key=cipher.open(row.cipher);await c.query('COMMIT');return {kind:'existing',key,expiresAt:row.expires_at};} if(new Date(row.next_at)>new Date()){await c.query('COMMIT');return {kind:'cooldown',nextAt:row.next_at};}}
    const stock=await c.query(`SELECT s.license_id,s.cipher FROM keyfree_private.stock s JOIN collins_private.licenses l ON l.id=s.license_id WHERE s.issued_to IS NULL AND l.revoked_at IS NULL AND l.product='external' AND NOT EXISTS (SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id) ORDER BY s.added_at FOR UPDATE OF s,l SKIP LOCKED LIMIT 1`);
    if(!stock.rowCount){await c.query('COMMIT');return {kind:'empty'};} const row=stock.rows[0], key=cipher.open(row.cipher);
    const dates=await c.query(`UPDATE collins_private.licenses SET expires_at=now()+interval '1 hour' WHERE id=$1 RETURNING expires_at`,[row.license_id]);
    await c.query('UPDATE keyfree_private.stock SET issued_to=$1,issued_at=now() WHERE license_id=$2',[user,row.license_id]);
    await c.query(`INSERT INTO keyfree_private.claims(discord_user,license_id,issued_at,expires_at,next_at) VALUES($1,$2,now(),now()+interval '1 hour',now()+interval '3 hours') ON CONFLICT(discord_user) DO UPDATE SET license_id=excluded.license_id,issued_at=excluded.issued_at,expires_at=excluded.expires_at,next_at=excluded.next_at`,[user,row.license_id]);
    await c.query('COMMIT');return {kind:'new',key,expiresAt:dates.rows[0].expires_at};
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}

export async function recover(pool,user,cipher) {
  const r=await pool.query("SELECT s.cipher,c.expires_at FROM keyfree_private.claims c JOIN keyfree_private.stock s ON s.license_id=c.license_id JOIN collins_private.licenses l ON l.id=c.license_id WHERE c.discord_user=$1 AND c.expires_at>now() AND l.revoked_at IS NULL AND l.product='external' AND l.expires_at>now()",[user]);
  return r.rowCount?{kind:'existing',key:cipher.open(r.rows[0].cipher),expiresAt:r.rows[0].expires_at}:null;
}
