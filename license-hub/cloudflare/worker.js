
const enc = new TextEncoder();
const dec = new TextDecoder();
const PRODUCTS = ['roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid','spoofer_rob_run'];
const validProduct = x => PRODUCTS.includes(x);
class Failure extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
function bytesToHex(bytes) { let s = ''; for (const b of bytes) s += b.toString(16).padStart(2, '0'); return s; }
function hexToBytes(hex) { const out = new Uint8Array(hex.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16); return out; }
function b64urlEncode(bytes) { let bin = ''; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlDecode(str) { let s = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
async function sha256bytes(data) { return new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data)); }
async function sha256hex(data) { return bytesToHex(await sha256bytes(data)); }
function secureEqualStr(a, b) { const x = enc.encode(String(a || '')), y = enc.encode(String(b || '')); if (x.length !== y.length || x.length === 0) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; }
function normalizeKey(s) { const v = String(s || '').trim().toUpperCase(); return /^COLL-[A-F0-9]{24,32}$/.test(v) ? v : null; }

// ---- scrypt pure JS (compat Node crypto.scryptSync defaults N=16384,r=8,p=1) ----
function salsa208Core(words) {
  const x = new Uint32Array(words);
  const rot = (v, n) => (v << n) | (v >>> (32 - n));
  for (let i = 8; i > 0; i -= 2) {
    x[4] ^= rot((x[0] + x[12]) | 0, 7); x[8] ^= rot((x[4] + x[0]) | 0, 9); x[12] ^= rot((x[8] + x[4]) | 0, 13); x[0] ^= rot((x[12] + x[8]) | 0, 18);
    x[9] ^= rot((x[5] + x[1]) | 0, 7); x[13] ^= rot((x[9] + x[5]) | 0, 9); x[1] ^= rot((x[13] + x[9]) | 0, 13); x[5] ^= rot((x[1] + x[13]) | 0, 18);
    x[14] ^= rot((x[10] + x[6]) | 0, 7); x[2] ^= rot((x[14] + x[10]) | 0, 9); x[6] ^= rot((x[2] + x[14]) | 0, 13); x[10] ^= rot((x[6] + x[2]) | 0, 18);
    x[3] ^= rot((x[15] + x[11]) | 0, 7); x[7] ^= rot((x[3] + x[15]) | 0, 9); x[11] ^= rot((x[7] + x[3]) | 0, 13); x[15] ^= rot((x[11] + x[7]) | 0, 18);
    x[1] ^= rot((x[0] + x[3]) | 0, 7); x[2] ^= rot((x[1] + x[0]) | 0, 9); x[3] ^= rot((x[2] + x[1]) | 0, 13); x[0] ^= rot((x[3] + x[2]) | 0, 18);
    x[6] ^= rot((x[5] + x[4]) | 0, 7); x[7] ^= rot((x[6] + x[5]) | 0, 9); x[4] ^= rot((x[7] + x[6]) | 0, 13); x[5] ^= rot((x[4] + x[7]) | 0, 18);
    x[11] ^= rot((x[10] + x[9]) | 0, 7); x[8] ^= rot((x[11] + x[10]) | 0, 9); x[9] ^= rot((x[8] + x[11]) | 0, 13); x[10] ^= rot((x[9] + x[8]) | 0, 18);
    x[12] ^= rot((x[15] + x[14]) | 0, 7); x[13] ^= rot((x[12] + x[15]) | 0, 9); x[14] ^= rot((x[13] + x[12]) | 0, 13); x[15] ^= rot((x[14] + x[13]) | 0, 18);
  }
  for (let i = 0; i < 16; i++) words[i] = (words[i] + x[i]) >>> 0;
}
function blockMix(B, wordsPerBlock) {
  const blocks = B.length / 16;
  const out = new Uint32Array(B.length);
  const X = new Uint32Array(B.subarray(B.length - 16));
  const tmp = new Uint32Array(16);
  const Y = [];
  for (let i = 0; i < blocks; i++) {
    for (let j = 0; j < 16; j++) tmp[j] = X[j] ^ B[i * 16 + j];
    salsa208Core(tmp);
    X.set(tmp);
    Y.push(new Uint32Array(tmp));
  }
  let pos = 0;
  for (let i = 0; i < blocks; i += 2) { out.set(Y[i], pos); pos += 16; }
  for (let i = 1; i < blocks; i += 2) { out.set(Y[i], pos); pos += 16; }
  return out;
}
function bytesToWordsLE(bytes) { const w = new Uint32Array(bytes.length / 4); const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); for (let i = 0; i < w.length; i++) w[i] = dv.getUint32(i * 4, true); return w; }
function wordsToBytesLE(words) { const b = new Uint8Array(words.length * 4); const dv = new DataView(b.buffer); for (let i = 0; i < words.length; i++) dv.setUint32(i * 4, words[i], true); return b; }
async function pbkdf2Sha256(passwordBytes, saltBytes, iterations, dkLen) {
  const key = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' }, key, dkLen * 8);
  return new Uint8Array(bits);
}
async function scryptBytes(passwordStr, saltBytes, N, r, p, dkLen) {
  const pw = enc.encode(passwordStr);
  const B = bytesToWordsLE(await pbkdf2Sha256(pw, saltBytes, 1, p * 128 * r));
  const blockWords = 32 * r;
  for (let pi = 0; pi < p; pi++) {
    const chunk = B.slice(pi * blockWords, (pi + 1) * blockWords);
    const V = new Array(N);
    let X = chunk;
    for (let i = 0; i < N; i++) { V[i] = X; X = blockMix(X, blockWords); }
    for (let i = 0; i < N; i++) {
      const last = X.subarray(X.length - 16);
      const j = (last[0] % N) >>> 0;
      const T = new Uint32Array(X.length);
      for (let k = 0; k < X.length; k++) T[k] = X[k] ^ V[j][k];
      X = blockMix(T, blockWords);
    }
    B.set(X, pi * blockWords);
  }
  return pbkdf2Sha256(pw, wordsToBytesLE(B), 1, dkLen);
}
export async function digestPassword(password, saltHex) {
  if (typeof password !== 'string' || password.length < 1 || password.length > 128 || password.includes('\0')) throw new Error('PASSWORD_LENGTH');
  const salt = saltHex || bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await scryptBytes(password, enc.encode(salt), 16384, 8, 1, 64);
  return 'scrypt$' + salt + '$' + bytesToHex(hash);
}
export async function verifyPassword(candidate, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !/^[a-f0-9]{32}$/.test(parts[1]) || !/^[a-f0-9]{128}$/.test(parts[2])) return false;
  if (typeof candidate !== 'string' || candidate.length < 1 || candidate.length > 128 || candidate.includes('\0')) return false;
  const x = await scryptBytes(candidate, enc.encode(parts[1]), 16384, 8, 1, 64);
  const y = hexToBytes(parts[2]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

// ---- token (HMAC-SHA256, formato identico ao Node) ----
async function hmacB64url(secret, dataStr) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(dataStr));
  return b64urlEncode(new Uint8Array(sig));
}
async function makeToken(payload, secret) {
  if (!secret || String(secret).length < 32) throw new Error('AUTH_SECRET_MISSING');
  const b = b64urlEncode(enc.encode(JSON.stringify(payload)));
  return b + '.' + await hmacB64url(secret, b);
}
async function checkToken(value, secret) {
  if (!secret || String(secret).length < 32) return null;
  const parts = String(value || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = await hmacB64url(secret, parts[0]);
  if (!secureEqualStr(parts[1], expected)) return null;
  try {
    const p = JSON.parse(dec.decode(b64urlDecode(parts[0])));
    if (!p || !Number.isFinite(p.exp) || p.exp <= Date.now() || !validProduct(p.product)) return null;
    return p;
  } catch { return null; }
}
function parseDbDate(s) {
  if (s == null) return NaN;
  const str = String(s);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:/.test(str)) return Date.parse(str.replace(' ', 'T') + 'Z');
  return Date.parse(str);
}
function toISO(s) { const t = parseDbDate(s); return Number.isFinite(t) ? new Date(t).toISOString() : s; }
async function validateIdentity(input, needKey = false) {
  const { username, password, device, key } = input || {};
  const user = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!user || user.length > 64 || /[\u0000-\u001f\u007f]/u.test(user)) throw new Error('INVALID_USERNAME');
  if (typeof password !== 'string' || password.length < 1 || password.length > 128 || password.includes('\0')) throw new Error('INVALID_PASSWORD');
  const hwid = String(device || '');
  if (!/^[a-zA-Z0-9._:=-]{8,256}$/.test(hwid)) throw new Error('INVALID_DEVICE');
  if (needKey && !normalizeKey(key)) throw new Error('INVALID_KEY');
  return { username: user, password, hwidHash: await sha256hex(hwid), key: needKey ? normalizeKey(key) : undefined };
}
async function registerFn(env, product, input) {
  let u; try { u = await validateIdentity(input, true); } catch (e) { throw new Failure(400, e.message, 'Verifique usuário, senha (1 a 128 caracteres), dispositivo e key.'); }
  const DB = env.DB;
  const keyHash = await sha256hex(u.key);
  const keyRow = await DB.prepare('SELECT id, revoked_at, activated_at FROM keys WHERE product = ? AND key_hash = ?').bind(product, keyHash).first();
  if (!keyRow) throw new Failure(409, 'KEY_UNAVAILABLE', 'Key inválida ou pertencente a outro jogo.');
  if (keyRow.revoked_at) throw new Failure(403, 'KEY_REVOKED', 'Esta key está bloqueada. Fale com o suporte.');
  if (keyRow.activated_at) {
    const existing = await DB.prepare('SELECT id, password_hash FROM accounts WHERE product = ? AND key_id = ? AND username = ?').bind(product, keyRow.id, u.username).first();
    if (!existing || !(await verifyPassword(u.password, existing.password_hash)))
      throw new Failure(409, 'KEY_ALREADY_ACTIVATED', 'Esta key já foi ativada. Use o usuário e a senha originais da conta vinculada; a key não pode ser cadastrada em outra conta.');
    return await loginFn(env, product, input);
  }
  const used = await DB.prepare('SELECT 1 AS x FROM accounts WHERE product = ? AND username = ?').bind(product, u.username).first();
  if (used) throw new Failure(409, 'USERNAME_USED', 'Nome de usuário indisponível.');
  const pwHash = await digestPassword(u.password);
  const now = new Date();
  const expires = new Date(now.getTime() + 0); // placeholder replaced below using key duration
  const keyFull = await DB.prepare('SELECT duration_seconds FROM keys WHERE id = ?').bind(keyRow.id).first();
  expires.setTime(now.getTime() + Number(keyFull.duration_seconds) * 1000);
  const expiresISO = expires.toISOString();
  const batch = await DB.batch([
    DB.prepare('INSERT INTO accounts(product,key_id,username,password_hash,hwid_hash) VALUES(?,?,?,?,?)').bind(product, keyRow.id, u.username, pwHash, u.hwidHash),
    DB.prepare('UPDATE keys SET activated_at = ?, expires_at = ? WHERE id = ? AND product = ? AND activated_at IS NULL').bind(now.toISOString(), expiresISO, keyRow.id, product),
    DB.prepare("INSERT INTO audit(product,key_id,action,details) VALUES(?,?,?,?)").bind(product, keyRow.id, 'register', '{}')
  ]);
  if (!batch[1].meta || batch[1].meta.changes !== 1) throw new Failure(409, 'KEY_UNAVAILABLE', 'Key já utilizada.');
  return { ok: true, registered: true, product, expiresAt: expiresISO };
}
async function loginFn(env, product, input) {
  let u; try { u = await validateIdentity(input, false); } catch (e) { throw new Failure(400, e.message, 'Dados inválidos.'); }
  const DB = env.DB;
  const r = await DB.prepare('SELECT a.id,a.password_hash,a.hwid_hash,a.blocked_hwid_hash,a.session_generation,k.id AS key_id,k.revoked_at,k.expires_at FROM accounts a JOIN keys k ON k.id = a.key_id AND k.product = a.product WHERE a.product = ? AND a.username = ? LIMIT 1').bind(product, u.username).first();
  if (!r || !(await verifyPassword(u.password, r.password_hash))) throw new Failure(401, 'INVALID_CREDENTIALS', 'Usuário ou senha inválidos.');
  if (r.revoked_at) throw new Failure(403, 'REVOKED', 'Licença bloqueada.');
  const expMs = parseDbDate(r.expires_at);
  if (!r.expires_at || !Number.isFinite(expMs) || expMs <= Date.now()) throw new Failure(403, 'EXPIRED', 'Key vencida.');
  if (r.blocked_hwid_hash && r.blocked_hwid_hash === u.hwidHash) throw new Failure(403, 'DEVICE_REPLACED', 'Este PC foi removido no reset. Entre no PC novo ou solicite liberação do antigo.');
  if (r.hwid_hash && r.hwid_hash !== u.hwidHash) {
    const pend = await DB.prepare("SELECT 1 AS x FROM reset_requests WHERE account_id = ? AND state = 'pending' LIMIT 1").bind(r.id).first();
    if (!pend) await DB.prepare("INSERT INTO reset_requests(account_id,state) VALUES(?,'pending')").bind(r.id).run();
    throw new Failure(403, 'hwid_mismatch', 'Dispositivo diferente. Solicite reset no painel.');
  }
  const bind = await DB.prepare('UPDATE accounts SET last_login_at = ?, hwid_hash = COALESCE(hwid_hash, ?), blocked_hwid_hash = CASE WHEN hwid_hash IS NULL THEN NULL ELSE blocked_hwid_hash END WHERE id = ? AND (hwid_hash IS NULL OR hwid_hash = ?) AND blocked_hwid_hash IS NOT ? RETURNING hwid_hash, session_generation').bind(new Date().toISOString(), u.hwidHash, r.id, u.hwidHash, u.hwidHash).first();
  if (!bind) throw new Failure(403, 'DEVICE_BIND_CONFLICT', 'O dispositivo mudou durante o login. Confira o estado no painel.');
  if (bind.hwid_hash !== u.hwidHash) throw new Failure(403, 'hwid_mismatch', 'Outro dispositivo já está vinculado.');
  await DB.prepare('UPDATE keys SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), r.key_id).run();
  const gen = Number(bind.session_generation ?? r.session_generation ?? 0);
  const accessToken = await makeToken({ aid: r.id, kid: r.key_id, product, gen, exp: Math.min(Date.now() + 15 * 60_000, expMs) }, env.AUTH_SECRET);
  return { ok: true, product, username: u.username, keyId: Number(r.key_id), expiresAt: new Date(expMs).toISOString(), lifetime: false, accessToken };
}
async function requestDeviceResetFn(env, product, input) {
  let u; try { u = await validateIdentity(input, false); } catch { throw new Failure(400, 'INVALID_IDENTITY', 'Dados de login ou dispositivo inválidos.'); }
  const q = await env.DB.prepare('SELECT a.id,a.password_hash,a.hwid_hash,k.revoked_at,k.expires_at FROM accounts a JOIN keys k ON k.id = a.key_id AND k.product = a.product WHERE a.product = ? AND a.username = ? LIMIT 1').bind(product, u.username).first();
  if (!q || !(await verifyPassword(u.password, q.password_hash))) throw new Failure(401, 'INVALID_CREDENTIALS', 'Usuário ou senha inválidos.');
  if (q.revoked_at || !q.expires_at || parseDbDate(q.expires_at) <= Date.now()) throw new Failure(403, 'LICENSE_INACTIVE', 'Licença bloqueada ou vencida.');
  if (q.hwid_hash && q.hwid_hash !== u.hwidHash) {
    const pend = await env.DB.prepare("SELECT 1 AS x FROM reset_requests WHERE account_id = ? AND state = 'pending' LIMIT 1").bind(q.id).first();
    if (!pend) await env.DB.prepare("INSERT INTO reset_requests(account_id,state) VALUES(?,'pending')").bind(q.id).run();
  }
  return { ok: true };
}
async function validateSessionFn(env, product, bearer, secret) {
  const data = await checkToken(bearer, secret);
  if (!data || data.product !== product || !Number.isSafeInteger(Number(data.aid))) throw new Failure(401, 'INVALID_SESSION');
  const row = await env.DB.prepare('SELECT k.expires_at, k.revoked_at, (SELECT session_generation FROM accounts WHERE key_id = k.id AND product = k.product AND id = ?) AS session_generation FROM keys k WHERE k.id = ? AND k.product = ?').bind(data.aid, data.kid, product).first();
  if (!row || row.revoked_at || parseDbDate(row.expires_at) <= Date.now()) throw new Failure(403, 'EXPIRED');
  if (row.session_generation === null || row.session_generation === undefined || Number(data.gen ?? 0) !== Number(row.session_generation ?? 0)) throw new Failure(401, 'INVALID_SESSION', 'Sessão anterior invalidada após reset ou troca de senha.');
  return { ok: true, product, expiresAt: row.expires_at };
}
let signingCache = null;
async function getSigning(env) {
  if (signingCache) return signingCache;
  const pem = String(env.LICENSE_SIGNING_PRIVATE_KEY || '').trim();
  if (!pem) throw new Failure(503, 'SIGNING_NOT_CONFIGURED', 'Assinatura de licenca nao configurada.');
  const derB64 = pem.replace(/-----BEGIN PRIVATE KEY-----/g, '').replace(/-----END PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = b64urlDecodeLoose(derB64);
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  let spkiB64 = String(env.PUBLIC_KEY_SPKI_B64 || '');
  if (!spkiB64) {
    const jwk = await crypto.subtle.exportKey('jwk', await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']));
    const prefix = hexToBytes('3059301306072a8648ce3d020106082a8648ce3d030107034200');
    const point = new Uint8Array(65); point[0] = 4; point.set(b64urlDecode(jwk.x), 1); point.set(b64urlDecode(jwk.y), 33);
    const spki = new Uint8Array(prefix.length + point.length); spki.set(prefix, 0); spki.set(point, prefix.length);
    spkiB64 = b64urlEncode(spki).replace(/-/g, '+').replace(/_/g, '/');
    while (spkiB64.length % 4) spkiB64 += '=';
  }
  const spkiDer = b64urlDecodeLoose(spkiB64);
  const fingerprint = await sha256hex(spkiDer);
  const pemPub = '-----BEGIN PUBLIC KEY-----\n' + spkiB64.replace(/\s+/g, '').match(/.{1,64}/g).join('\n') + '\n-----END PUBLIC KEY-----\n';
  signingCache = { key, publicKeyPem: pemPub, fingerprint };
  return signingCache;
}
function b64urlDecodeLoose(s) {
  let t = String(s || '').replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/=]+$/.test(t) && !/[-_]/.test(t)) return b64urlDecode(t.replace(/\+/g, '-').replace(/\//g, '_'));
  return b64urlDecode(t);
}
async function signPayload(env, payloadStr) {
  const info = await getSigning(env);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, info.key, enc.encode(payloadStr));
  return bytesToHex(new Uint8Array(sig));
}
const attempts = new Map();
function throttle(id, limit) {
  const now = Date.now();
  const old = attempts.get(id);
  const x = (!old || old.until <= now) ? { n: 0, until: now + 60000 } : old;
  x.n++; attempts.set(id, x);
  if (x.n > limit) throw new Failure(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Aguarde um minuto.');
}
const BASE_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" };
function jsonResp(status, data, extra = {}) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...BASE_HEADERS, ...extra } }); }
async function readJson(req) {
  if (!String(req.headers.get('content-type') || '').startsWith('application/json')) throw new Failure(415, 'JSON_ONLY');
  const text = await req.text();
  if (text.length > 65536) throw new Failure(413, 'BODY_TOO_LARGE');
  try { return JSON.parse(text || '{}'); } catch { throw new Failure(400, 'INVALID_JSON'); }
}
export default {
  async fetch(request, env) {
    const scope = String(env.PRODUCT_SCOPE || 'spoofer_rob_run');
    let pathname;
    try { pathname = new URL(request.url).pathname; } catch { return jsonResp(400, { ok: false, error: 'INVALID_URL' }); }
    try {
      if (request.method === 'GET' && pathname === '/health') {
        try {
          const found = await env.DB.prepare("SELECT value FROM schema_meta WHERE key = ?").bind('version').first();
          if (!found) throw new Error('schema_meta missing');
          return jsonResp(200, { ok: true, service: 'collins-license-staging', scope, databaseConfigured: true, schemaVersion: found.value, production: false });
        } catch { return jsonResp(503, { ok: false, error: 'DATABASE_NOT_READY', production: false }); }
      }
      if (request.method === 'GET' && pathname === '/api/site') return jsonResp(200, { ok: true, scope, products: [scope] });
      if (!env.DB) throw new Failure(503, 'DATABASE_NOT_CONFIGURED', 'Configure o binding D1 DB no Worker.');
      if (!validProduct(scope)) throw new Failure(503, 'PRODUCT_NOT_CONFIGURED');
      const ip = request.headers.get('cf-connecting-ip') || 'unknown';
      if (request.method === 'GET' && pathname === '/v2/public-key') {
        const info = await getSigning(env);
        return jsonResp(200, { ok: true, product: scope, algorithm: 'ECDSA-P256-SHA256', signatureFormat: 'ieee-p1363', publicKey: info.publicKeyPem, fingerprint: info.fingerprint });
      }
      if (request.method === 'POST' && pathname === '/v2/login') {
        throttle(ip + ':/v2/login', 15);
        const b = await readJson(request);
        if (typeof b.challenge !== 'string' || !/^[a-f0-9]{64}$/.test(b.challenge)) throw new Failure(400, 'INVALID_CHALLENGE');
        const out = await loginFn(env, scope, b);
        const expiresAt = new Date(parseDbDate(out.expiresAt)).toISOString();
        const signedPayload = JSON.stringify({ v: 1, product: scope, keyId: out.keyId, expiresAt, challenge: b.challenge, session: out.accessToken });
        const signature = await signPayload(env, signedPayload);
        return jsonResp(200, { ok: true, session: out.accessToken, expiresAt, product: out.product, username: out.username, keyId: out.keyId, challenge: b.challenge, signedPayload, signatureAlgorithm: 'ECDSA-P256-SHA256', signatureFormat: 'ieee-p1363', signature });
      }
      if (request.method === 'POST' && pathname === '/v2/validate') {
        throttle(ip + ':/v2/validate', 30);
        const b = await readJson(request);
        if (typeof b.challenge !== 'string' || !/^[a-f0-9]{64}$/.test(b.challenge)) throw new Failure(400, 'INVALID_CHALLENGE');
        if (typeof b.session !== 'string' || b.session.length > 4096) throw new Failure(401, 'INVALID_SESSION');
        const out = await validateSessionFn(env, scope, b.session, env.AUTH_SECRET);
        const signedPayload = JSON.stringify({ v: 1, product: scope, expiresAt: toISO(out.expiresAt), challenge: b.challenge, sessionSha256: await sha256hex(b.session) });
        const signature = await signPayload(env, signedPayload);
        return jsonResp(200, { ok: true, product: scope, signedPayload, signatureAlgorithm: 'ECDSA-P256-SHA256', signatureFormat: 'ieee-p1363', signature });
      }
      if (request.method === 'POST' && (pathname === '/v1/login' || pathname === '/v1/register')) {
        throttle(ip + ':' + pathname, pathname === '/v1/register' ? 7 : 15);
        const b = await readJson(request);
        if (pathname === '/v1/register') { await registerFn(env, scope, b); return jsonResp(201, { ok: true }); }
        const out = await loginFn(env, scope, b);
        return jsonResp(200, { ok: true, session: out.accessToken, expiresAt: out.expiresAt, accessToken: out.accessToken, product: out.product, username: out.username });
      }
      if (request.method === 'POST' && pathname === '/v1/validate') {
        throttle(ip + ':/v1/validate', 30);
        const b = await readJson(request);
        return jsonResp(200, await validateSessionFn(env, scope, b.accessToken || b.session, env.AUTH_SECRET));
      }
      if (request.method === 'POST' && pathname === '/v1/session/verify') {
        throttle(ip + ':/v1/session/verify', 30);
        const b = await readJson(request);
        const out = await validateSessionFn(env, scope, b.session, env.AUTH_SECRET);
        return jsonResp(200, { ok: true, session: b.session, expiresAt: toISO(out.expiresAt) });
      }
      if (request.method === 'POST' && pathname === '/v1/device-reset-requests') {
        throttle(ip + ':/v1/device-reset-requests', 7);
        const b = await readJson(request);
        await requestDeviceResetFn(env, scope, b);
        return jsonResp(202, { ok: true });
      }
      throw new Failure(404, 'NOT_FOUND');
    } catch (e) {
      if (e instanceof Failure) return jsonResp(e.status, { ok: false, error: e.code, message: e.message });
      return jsonResp(500, { ok: false, error: 'INTERNAL_ERROR', message: 'Erro interno. Confira a configuração do servidor.' });
    }
  }
};
