import { cleanUsername, validDevice, validKey, validPassword, hashKey, hashPassword, checkPassword, isInternalLicense } from './security.mjs';

export class ApiError extends Error {
  constructor(status, code, publicMessage) {
    super(publicMessage);
    this.status = status;
    this.code = code;
  }
}
const invalidCredentials = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Usuário, senha ou dispositivo inválido.');
const internalCondition = `l.product='fivem' AND upper(btrim(coalesce(l.label,''))) NOT LIKE 'EXTERNAL FIVEM%'`;

/** Registration is atomic and pins the key to exactly one Internal account. */
export async function registerInternal(pool, payload) {
  let username;
  try { username = cleanUsername(payload?.username); }
  catch { throw new ApiError(400, 'INVALID_USERNAME', 'Usuário inválido. Use letras, números, ponto, traço ou _.'); }
  if (!validPassword(payload?.password)) throw new ApiError(400, 'WEAK_PASSWORD', 'Senha precisa ter entre 10 e 128 caracteres.');
  if (!validDevice(payload?.device)) throw new ApiError(400, 'DEVICE_REQUIRED', 'Hash do dispositivo inválido; utilize o loader Internal.');
  if (!validKey(payload?.key)) throw new ApiError(400, 'INVALID_KEY', 'Informe uma key válida.');
  const keyDigest = hashKey(payload.key);
  const passwordDigest = await hashPassword(payload.password);
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    // Lock the actual license, preventing simultaneous key claims.
    const lic = await db.query(`SELECT l.id,l.product,l.label,l.expires_at,l.revoked_at,
      l.duration_interval FROM collins_private.licenses l
      WHERE l.key_hash=$1 FOR UPDATE OF l`, [keyDigest]);
    if (!lic.rowCount || !isInternalLicense(lic.rows[0])) {
      throw new ApiError(409, 'KEY_NOT_INTERNAL', 'Essa key não é uma licença Internal FiveM disponível.');
    }
    const license = lic.rows[0];
    if (license.revoked_at || (license.expires_at && new Date(license.expires_at) <= new Date())) {
      throw new ApiError(409, 'KEY_UNAVAILABLE', 'Key revogada ou expirada.');
    }
    const prior = await db.query(`SELECT
      EXISTS(SELECT 1 FROM internal_key_private.accounts WHERE license_id=$1) AS internal_used,
      EXISTS(SELECT 1 FROM collins_private.accounts WHERE license_id=$1) AS legacy_used,
      EXISTS(SELECT 1 FROM keyfree_private.stock WHERE license_id=$1) AS other_reserved`, [license.id]);
    if (prior.rows[0].internal_used || prior.rows[0].legacy_used || prior.rows[0].other_reserved) {
      throw new ApiError(409, 'KEY_ALREADY_USED', 'Essa key já está vinculada a uma conta ou reserva.');
    }
    const created = await db.query(`INSERT INTO internal_key_private.accounts
      (username,password_hash,device_hash,license_id)
      VALUES($1,$2,$3,$4) RETURNING username,license_id`,
      [username, passwordDigest, payload.device.toLowerCase(), license.id]);
    // The DB trigger activates only Internal license on first registration.
    const expiry = await db.query(`SELECT expires_at FROM collins_private.licenses
      WHERE id=$1 AND ${internalCondition.replaceAll('l.', '')}`, [license.id]);
    if (!expiry.rowCount || !expiry.rows[0].expires_at) throw new Error('Ativação da licença não confirmada.');
    await db.query('COMMIT');
    return { ok: true, product: 'internal_fivem', username: created.rows[0].username,
      expiresAt: new Date(expiry.rows[0].expires_at).toISOString() };
  } catch(error) {
    await db.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') throw new ApiError(409, 'ALREADY_REGISTERED', 'Usuário ou key já cadastrados.');
    throw error;
  } finally { db.release(); }
}

/** Login never authenticates against collins_private.accounts (External/legacy). */
export async function loginInternal(pool, payload) {
  let username;
  try { username = cleanUsername(payload?.username); } catch { throw invalidCredentials(); }
  if (typeof payload?.password !== 'string' || !validDevice(payload?.device)) throw invalidCredentials();
  const q = await pool.query(`SELECT a.id,a.password_hash,a.device_hash,
    l.product,l.label,l.revoked_at,l.expires_at
    FROM internal_key_private.accounts a
    JOIN collins_private.licenses l ON l.id=a.license_id
    WHERE a.username=$1 AND ${internalCondition}`, [username]);
  if (!q.rowCount) throw invalidCredentials();
  const account = q.rows[0];
  if (!(await checkPassword(payload.password,account.password_hash))) throw invalidCredentials();
  if (account.device_hash !== payload.device.toLowerCase()) throw invalidCredentials();
  if (account.revoked_at || !account.expires_at || new Date(account.expires_at) <= new Date()) {
    throw new ApiError(401,'KEY_EXPIRED','A licença Internal está expirada ou revogada.');
  }
  await pool.query(`UPDATE internal_key_private.accounts SET last_login=now() WHERE id=$1`, [account.id]);
  return { ok:true, product:'internal_fivem', username, expiresAt:new Date(account.expires_at).toISOString() };
}
