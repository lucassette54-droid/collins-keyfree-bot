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
export const STOCK_CATEGORIES=Object.freeze([{id:'external_fivem',label:'External FiveM'},{id:'external_ff',label:'External FF'},{id:'internal_fivem',label:'Internal FiveM'}]);
export const isCategory=value=>STOCK_CATEGORIES.some(c=>c.id===value);
export const categoryLabel=value=>STOCK_CATEGORIES.find(c=>c.id===value)?.label||'Desconhecida';
export function classifyLicense(license){
  const product=String(license?.product||'').toLowerCase();
  const label=String(license?.label||'').trim().toUpperCase();
  if(product==='external'||(product==='fivem'&&label.startsWith('EXTERNAL FIVEM')))return 'external_fivem';
  if(product==='freefire')return 'external_ff';
  if(product==='fivem')return 'internal_fivem';
  return null;
}
export const CATEGORY_SQL=`CASE WHEN l.product='external' OR (l.product='fivem' AND upper(btrim(l.label)) LIKE 'EXTERNAL FIVEM%') THEN 'external_fivem' WHEN l.product='freefire' THEN 'external_ff' WHEN l.product='fivem' THEN 'internal_fivem' ELSE NULL END`;
export const keyHash=key=>crypto.createHash('sha256').update(key).digest('hex');
export function cipherTools(secret) {
  const key=Buffer.from(secret||'','base64'); if(key.length!==32)throw Error('STOCK_ENCRYPTION_KEY precisa conter 32 bytes em base64.');
  return {
    seal(value){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv), data=Buffer.concat([c.update(value,'utf8'),c.final()]);return [iv,c.getAuthTag(),data].map(x=>x.toString('base64url')).join('.');},
    open(value){const [i,t,d,...extra]=String(value).split('.'); if(!i||!t||!d||extra.length)throw Error('Estoque inválido'); const dec=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(i,'base64url')); dec.setAuthTag(Buffer.from(t,'base64url'));return Buffer.concat([dec.update(Buffer.from(d,'base64url')),dec.final()]).toString('utf8');}
  };
}
export async function addStock(pool,keys,cipher,expectedBucket=null){
  if(expectedBucket!==null&&!isCategory(expectedBucket))throw Error('Categoria inválida.');
  const result={added:0,restored:0,cooling:0,expiredUnstocked:0,unknown:0,revoked:0,assigned:0,alreadyStocked:0,incompatibleOther:0,wrongCategory:0,
    byCategory:{external_fivem:0,external_ff:0,internal_fivem:0}};
  const db=await pool.connect();
  try{
    await db.query('BEGIN');
    for(const key of keys){
      const r=await db.query(`SELECT l.id,l.product,l.label,l.revoked_at,
        (l.expires_at IS NOT NULL AND l.expires_at<=now()) AS license_expired,
        EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id) AS assigned,
        EXISTS(SELECT 1 FROM keyfree_private.stock s WHERE s.license_id=l.id) AS stocked,
        (SELECT s.issued_to FROM keyfree_private.stock s WHERE s.license_id=l.id) AS issued_to,
        -- Only an unexpired key claim prevents return to stock.
        -- The user's next_at cooldown is independent and must stay in claims.
        EXISTS(SELECT 1 FROM keyfree_private.claims c WHERE c.license_id=l.id
          AND l.expires_at>now()) AS active_claim
        FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l`,[keyHash(key)]);
      if(!r.rowCount){result.unknown++;continue;}
      const lic=r.rows[0];
      if(lic.revoked_at){result.revoked++;continue;}
      if(lic.assigned){result.assigned++;continue;}
      const bucket=classifyLicense(lic);
      if(!bucket){result.incompatibleOther++;continue;}
      if(expectedBucket&&bucket!==expectedBucket){result.wrongCategory++;continue;}
      if(lic.stocked){
        // Reimport immediately once the one-hour license expires.
        // The previous holder's two-hour next_at cooldown remains untouched.
        // Never recycle active or account-bound licenses.
        if(lic.active_claim || (lic.issued_to && !lic.license_expired)){
          result.cooling++;continue;
        }
        if(!lic.license_expired){result.alreadyStocked++;continue;}
        const restored=await db.query(`UPDATE keyfree_private.stock s
          SET cipher=$2,issued_to=NULL,issued_at=NULL,added_at=now()
          WHERE s.license_id=$1
            AND EXISTS(SELECT 1 FROM collins_private.licenses l WHERE l.id=s.license_id
              AND l.revoked_at IS NULL AND l.expires_at<=now())
            AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=s.license_id)
            AND NOT EXISTS(SELECT 1 FROM keyfree_private.claims c
              JOIN collins_private.licenses l2 ON l2.id=c.license_id
              WHERE c.license_id=s.license_id AND l2.expires_at>now())
          RETURNING license_id`,[lic.id,cipher.seal(key)]);
        if(!restored.rowCount){result.cooling++;continue;}
        const expiry=await db.query(`UPDATE collins_private.licenses
          SET expires_at=NULL WHERE id=$1 AND revoked_at IS NULL AND expires_at<=now()
          RETURNING id`,[lic.id]);
        if(expiry.rowCount!==1)throw Error('A licença mudou durante a reposição; transação cancelada.');
        // Preserve the previous user's cooldown, but expire the old DM.
        await db.query(`UPDATE keyfree_private.claims SET key_dm_delete_after=now()
          WHERE license_id=$1 AND key_dm_message_id IS NOT NULL`,[lic.id]);
        result.restored++;result.byCategory[bucket]++;continue;
      }
      // An expired license absent from stock is not automatically reactivated.
      if(lic.license_expired){result.expiredUnstocked++;continue;}
      const inserted=await db.query('INSERT INTO keyfree_private.stock(license_id,cipher) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING license_id',[lic.id,cipher.seal(key)]);
      if(inserted.rowCount){
        const reset=await db.query(`UPDATE collins_private.licenses
          SET expires_at=NULL,duration_interval=interval '1 hour'
          WHERE id=$1 AND revoked_at IS NULL
            AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=$1)
          RETURNING id`,[lic.id]);
        if(reset.rowCount!==1)throw Error('Não foi possível preparar a key para ativação.');
        result.added++;result.byCategory[bucket]++;
      }else result.alreadyStocked++;
    }
    await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}

export async function getStockCounts(pool){
  const counts=Object.fromEntries(STOCK_CATEGORIES.map(c=>[c.id,{available:0,issued:0}]));
  const r=await pool.query(`SELECT ${CATEGORY_SQL} AS bucket,
    count(*) FILTER(WHERE s.issued_to IS NULL AND l.revoked_at IS NULL
      AND l.expires_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id)) AS available,
    count(*) FILTER(WHERE s.issued_to IS NOT NULL) AS issued
    FROM keyfree_private.stock s JOIN collins_private.licenses l ON l.id=s.license_id GROUP BY 1`);
  for(const row of r.rows)if(counts[row.bucket]){
    counts[row.bucket]={available:Number(row.available),issued:Number(row.issued)};
  }
  return counts;
}

export async function claim(pool,user,cipher,bucket='external_fivem'){
  if(!/^[0-9]{15,21}$/.test(user))throw Error('Usuário inválido.');
  if(!isCategory(bucket))throw Error('Categoria inválida.');
  const c=await pool.connect();
  try{
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[user]);
    const current=await c.query(`SELECT s.cipher,l.expires_at AS activated_expires_at,GREATEST(c.next_at,c.issued_at + interval '2 hours') AS next_at,
      (l.id IS NOT NULL AND l.revoked_at IS NULL AND s.issued_to=c.discord_user AND (l.expires_at IS NULL OR l.expires_at>now())) AS usable,
      ${CATEGORY_SQL} AS bucket
      FROM keyfree_private.claims c JOIN keyfree_private.stock s ON s.license_id=c.license_id
      LEFT JOIN collins_private.licenses l ON l.id=c.license_id
      WHERE c.discord_user=$1 FOR UPDATE OF c`,[user]);
    if(current.rowCount){
      const row=current.rows[0];
      if(row.usable&&row.activated_expires_at===null){
        await c.query('COMMIT');return {kind:'pending_activation',bucket:row.bucket};
      }
      if(row.usable&&new Date(row.activated_expires_at)>new Date()){
        if(row.bucket!==bucket){await c.query('COMMIT');return {kind:'active_other',bucket:row.bucket,expiresAt:row.activated_expires_at};}
        const key=cipher.open(row.cipher);await c.query('COMMIT');
        return {kind:'existing',key,bucket,expiresAt:row.activated_expires_at};
      }
      if(new Date(row.next_at)>new Date()){await c.query('COMMIT');return {kind:'cooldown',nextAt:row.next_at};}
    }
    const stock=await c.query(`SELECT s.license_id,s.cipher FROM keyfree_private.stock s
      JOIN collins_private.licenses l ON l.id=s.license_id
      WHERE s.issued_to IS NULL AND l.revoked_at IS NULL
      AND l.expires_at IS NULL
      AND ${CATEGORY_SQL}=$1
      AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id)
      ORDER BY s.added_at FOR UPDATE OF s,l SKIP LOCKED LIMIT 1`,[bucket]);
    if(!stock.rowCount){await c.query('COMMIT');return {kind:'empty'};}
    const row=stock.rows[0],key=cipher.open(row.cipher);
    const prepared=await c.query(`UPDATE collins_private.licenses SET expires_at=NULL,duration_interval=interval '1 hour'
      WHERE id=$1 AND revoked_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=$1)
      RETURNING id`,[row.license_id]);
    if(prepared.rowCount!==1)throw Error('Licença indisponível para emissão.');
    await c.query('UPDATE keyfree_private.stock SET issued_to=$1,issued_at=now() WHERE license_id=$2',[user,row.license_id]);
    await c.query(`INSERT INTO keyfree_private.claims(discord_user,license_id,issued_at,expires_at,next_at)
      VALUES($1,$2,now(),'infinity'::timestamptz,now()+interval '2 hours')
      ON CONFLICT(discord_user) DO UPDATE SET license_id=excluded.license_id,issued_at=excluded.issued_at,
      expires_at=excluded.expires_at,next_at=excluded.next_at`,[user,row.license_id]);
    await c.query('COMMIT');return {kind:'new',key,bucket,licenseId:row.license_id,expiresAt:null};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export async function recover(pool,user,cipher){
  const r=await pool.query(`SELECT s.cipher,l.expires_at,${CATEGORY_SQL} AS bucket
    FROM keyfree_private.claims c
    JOIN keyfree_private.stock s ON s.license_id=c.license_id
    JOIN collins_private.licenses l ON l.id=c.license_id
    WHERE c.discord_user=$1 AND s.issued_to=$1 AND l.revoked_at IS NULL
      AND (l.expires_at IS NULL OR l.expires_at>now())`,[user]);
  if(!r.rowCount||!isCategory(r.rows[0].bucket))return null;
  return {kind:r.rows[0].expires_at?'existing':'pending_activation',key:cipher.open(r.rows[0].cipher),bucket:r.rows[0].bucket,expiresAt:r.rows[0].expires_at};
}

/**
 * Atomically permit at most one explicit /resgatar DM per minute for each
 * still-active claim. A click on the Generate button cannot trigger this resend.
 */
export async function reserveResend(pool,userId){
  if(!/^[0-9]{15,21}$/.test(String(userId)))return false;
  const result=await pool.query(
    "UPDATE keyfree_private.claims SET last_resent_at=now() WHERE discord_user=$1 AND expires_at>now() AND (last_resent_at IS NULL OR last_resent_at<=now()-interval '1 minute') RETURNING discord_user",
    [userId]
  );
  return result.rowCount>0;
}
