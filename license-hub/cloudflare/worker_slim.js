const ASSETS_B64 = {"index.html": "PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0icHQtQlIiPjxoZWFkPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+PHRpdGxlPkNvbGxpbnMgfCBBY2Vzc288L3RpdGxlPjxsaW5rIHJlbD0ic3R5bGVzaGVldCIgaHJlZj0iL3N0eWxlcy5jc3MiPjxzY3JpcHQgc3JjPSIvYXBwLmpzIiBkZWZlcj48L3NjcmlwdD48L2hlYWQ+PGJvZHk+PG1haW4gY2xhc3M9InNoZWxsIj48c2VjdGlvbiBjbGFzcz0icGFuZWwiPjxkaXYgY2xhc3M9ImJhZGdlIj5DIC8gQ09MTElOUyBDT05UUk9MPC9kaXY+PGgxIGlkPSJoZWFkaW5nIj5MaWNlbsOnYXMgQ29sbGluczwvaDE+PHAgaWQ9InN1YnRpdGxlIj5DYWRhc3RybyBlIGxvZ2luIHNlZ3Vyb3MgcGFyYSBvIHNldSBwcm9kdXRvLjwvcD48ZGl2IGNsYXNzPSJzd2l0Y2giPjxidXR0b24gaWQ9ImxvZ2luVGFiIiBjbGFzcz0iYWN0aXZlIiB0eXBlPSJidXR0b24iPkVudHJhcjwvYnV0dG9uPjxidXR0b24gaWQ9InJlZ2lzdGVyVGFiIiB0eXBlPSJidXR0b24iPkF0aXZhciBrZXk8L2J1dHRvbj48L2Rpdj48Zm9ybSBpZD0iYXV0aEZvcm0iIGF1dG9jb21wbGV0ZT0ib24iPjxsYWJlbD5Vc3XDoXJpbzxpbnB1dCBpZD0idXNlcm5hbWUiIG5hbWU9InVzZXJuYW1lIiBtaW5sZW5ndGg9IjMiIG1heGxlbmd0aD0iNDAiIGF1dG9jb21wbGV0ZT0idXNlcm5hbWUiIHJlcXVpcmVkPjwvbGFiZWw+PGxhYmVsPlNlbmhhPGlucHV0IGlkPSJwYXNzd29yZCIgbmFtZT0icGFzc3dvcmQiIHR5cGU9InBhc3N3b3JkIiBtaW5sZW5ndGg9IjgiIG1heGxlbmd0aD0iMTI4IiBhdXRvY29tcGxldGU9ImN1cnJlbnQtcGFzc3dvcmQiIHJlcXVpcmVkPjwvbGFiZWw+PGxhYmVsPklkZW50aWZpY2Fkb3IgZG8gZGlzcG9zaXRpdm88aW5wdXQgaWQ9ImRldmljZSIgbmFtZT0iZGV2aWNlIiBtaW5sZW5ndGg9IjgiIG1heGxlbmd0aD0iMjU2IiBwbGFjZWhvbGRlcj0iSFdJRCBkbyBsb2FkZXIiIHJlcXVpcmVkPjwvbGFiZWw+PGxhYmVsIGlkPSJrZXlXcmFwIiBjbGFzcz0iaGlkZGVuIj5LZXkgZGUgYXRpdmHDp8OjbzxpbnB1dCBpZD0ia2V5IiBuYW1lPSJrZXkiIHBsYWNlaG9sZGVyPSJDT0xMLS4uLiIgYXV0b2NvbXBsZXRlPSJvZmYiPjwvbGFiZWw+PGJ1dHRvbiB0eXBlPSJzdWJtaXQiIGNsYXNzPSJzdWJtaXQiIGlkPSJzdWJtaXQiPkVudHJhcjwvYnV0dG9uPjwvZm9ybT48ZGl2IGlkPSJtZXNzYWdlIiByb2xlPSJzdGF0dXMiIGFyaWEtbGl2ZT0icG9saXRlIj48L2Rpdj48c21hbGw+TyBwcmF6byBkYSBrZXkgY29tZcOnYSBzb21lbnRlIHF1YW5kbyBvIGNhZGFzdHJvIMOpIGNvbmNsdcOtZG8uIEtleXMgZGUgb3V0cm9zIGpvZ29zIG7Do28gZnVuY2lvbmFtIGFxdWkuPC9zbWFsbD48L3NlY3Rpb24+PC9tYWluPjwvYm9keT48L2h0bWw+Cg==", "app.js": "KCgpPT57J3VzZSBzdHJpY3QnO2xldCBtb2RlPSdsb2dpbicsc2NvcGU9Jyc7Y29uc3QgJD1pZD0+ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpO2NvbnN0IGxhYmVscz17cm9ibG94X3JlbW90ZTonUmVtb3RlIC8gUm9ibG94JyxmcmVlZmlyZTonRnJlZSBGaXJlJyxmaXZlbV9pbnRlcm5hbDonSW50ZXJuYWwgRml2ZU0nLGZpdmVtX2V4dGVybmFsOidGaXZlTSBFeHRlcm5hbCBGcmVlJyxmaXZlbV9wYWlkOidGaXZlTSBQYWdvJyxmcmVlZmlyZV9leHRlcm5hbDonRnJlZSBGaXJlIEV4dGVybmFsJyxzcG9vZmVyX3JvYl9ydW46J1NQT09GRVIgUk9CIFJVTid9OwpmdW5jdGlvbiBmbGlwKG5leHQpe21vZGU9bmV4dDskKCdsb2dpblRhYicpLmNsYXNzTGlzdC50b2dnbGUoJ2FjdGl2ZScsbW9kZT09PSdsb2dpbicpOyQoJ3JlZ2lzdGVyVGFiJykuY2xhc3NMaXN0LnRvZ2dsZSgnYWN0aXZlJyxtb2RlPT09J3JlZ2lzdGVyJyk7JCgna2V5V3JhcCcpLmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsbW9kZT09PSdsb2dpbicpOyQoJ2tleScpLnJlcXVpcmVkPW1vZGU9PT0ncmVnaXN0ZXInOyQoJ3N1Ym1pdCcpLnRleHRDb250ZW50PW1vZGU9PT0nbG9naW4nPydFbnRyYXInOidDYWRhc3RyYXIgZSBhdGl2YXIga2V5JzskKCdwYXNzd29yZCcpLmF1dG9jb21wbGV0ZT1tb2RlPT09J2xvZ2luJz8nY3VycmVudC1wYXNzd29yZCc6J25ldy1wYXNzd29yZCc7JCgnbWVzc2FnZScpLnRleHRDb250ZW50PScnO30KJCgnbG9naW5UYWInKS5vbmNsaWNrPSgpPT5mbGlwKCdsb2dpbicpOyQoJ3JlZ2lzdGVyVGFiJykub25jbGljaz0oKT0+ZmxpcCgncmVnaXN0ZXInKTsKZmV0Y2goJy9hcGkvc2l0ZScpLnRoZW4ocj0+ci5qc29uKCkpLnRoZW4oZD0+e3Njb3BlPWQuc2NvcGU7JCgnaGVhZGluZycpLnRleHRDb250ZW50PSdDT0xMSU5TICcrKGxhYmVsc1tzY29wZV18fCdMaWNlbsOnYXMnKTtkb2N1bWVudC50aXRsZT0obGFiZWxzW3Njb3BlXXx8J0NvbGxpbnMnKSsnIHwgQ29sbGlucyc7JCgnc3VidGl0bGUnKS50ZXh0Q29udGVudD0nTG9naW4gZXhjbHVzaXZvIHBhcmEgJysobGFiZWxzW3Njb3BlXXx8c2NvcGUpKycuJzt9KS5jYXRjaCgoKT0+e30pOwokKCdhdXRoRm9ybScpLmFkZEV2ZW50TGlzdGVuZXIoJ3N1Ym1pdCcsYXN5bmMgZT0+e2UucHJldmVudERlZmF1bHQoKTskKCdzdWJtaXQnKS5kaXNhYmxlZD10cnVlO2NvbnN0IG1zZz0kKCdtZXNzYWdlJyk7bXNnLmNsYXNzTGlzdC5yZW1vdmUoJ2Vycm9yJyk7bXNnLnRleHRDb250ZW50PSdWZXJpZmljYW5kby4uLic7dHJ5e2NvbnN0IGRhdGE9e3VzZXJuYW1lOiQoJ3VzZXJuYW1lJykudmFsdWUscGFzc3dvcmQ6JCgncGFzc3dvcmQnKS52YWx1ZSxkZXZpY2U6JCgnZGV2aWNlJykudmFsdWV9O2lmKG1vZGU9PT0ncmVnaXN0ZXInKWRhdGEua2V5PSQoJ2tleScpLnZhbHVlO2NvbnN0IHI9YXdhaXQgZmV0Y2goJy92MS8nKyhtb2RlPT09J3JlZ2lzdGVyJz8ncmVnaXN0ZXInOidsb2dpbicpLHttZXRob2Q6J1BPU1QnLGhlYWRlcnM6eydDb250ZW50LVR5cGUnOidhcHBsaWNhdGlvbi9qc29uJ30sYm9keTpKU09OLnN0cmluZ2lmeShkYXRhKX0pO2NvbnN0IHJlc3VsdD1hd2FpdCByLmpzb24oKTtpZighci5vayl0aHJvdyBFcnJvcihyZXN1bHQubWVzc2FnZXx8cmVzdWx0LmVycm9yfHwnRmFsaGEgbm8gc2Vydmlkb3InKTttc2cudGV4dENvbnRlbnQ9bW9kZT09PSdyZWdpc3Rlcic/J0tleSBhdGl2YWRhLiBBIHZhbGlkYWRlIGNvbWXDp291IGFnb3JhLiBGYcOnYSBsb2dpbi4nOidBY2Vzc28gYXV0b3JpemFkby4gVmFsaWRhZGUgYXTDqSAnK25ldyBEYXRlKHJlc3VsdC5leHBpcmVzQXQpLnRvTG9jYWxlU3RyaW5nKCdwdC1CUicpO2lmKG1vZGU9PT0ncmVnaXN0ZXInKWZsaXAoJ2xvZ2luJyk7fWNhdGNoKGVycil7bXNnLnRleHRDb250ZW50PWVyci5tZXNzYWdlO21zZy5jbGFzc0xpc3QuYWRkKCdlcnJvcicpO31maW5hbGx5eyQoJ3N1Ym1pdCcpLmRpc2FibGVkPWZhbHNlO319KTtmbGlwKCdsb2dpbicpO30pKCk7Cg==", "styles.css": "Kntib3gtc2l6aW5nOmJvcmRlci1ib3h9Ym9keXttYXJnaW46MDttaW4taGVpZ2h0OjEwMHZoO2JhY2tncm91bmQ6cmFkaWFsLWdyYWRpZW50KGNpcmNsZSBhdCAxNSUgMTAlLCMyMzMzNGQsdHJhbnNwYXJlbnQgNDIlKSwjMDkwZTE3O2NvbG9yOiNlZGYyZjg7Zm9udDoxNXB4LzEuNSBJbnRlcixzeXN0ZW0tdWksc2Fucy1zZXJpZn0uc2hlbGx7bWluLWhlaWdodDoxMDB2aDtkaXNwbGF5OmdyaWQ7cGxhY2UtaXRlbXM6Y2VudGVyO3BhZGRpbmc6MjBweH0ucGFuZWx7d2lkdGg6bWluKDQ3MHB4LDEwMCUpO3BhZGRpbmc6MzZweDtiYWNrZ3JvdW5kOiMxMjFhMjg7Ym9yZGVyOjFweCBzb2xpZCAjMmEzNzRhO2JvcmRlci1yYWRpdXM6MThweDtib3gtc2hhZG93OjAgMjhweCA5MHB4ICMwMDA5fS5iYWRnZXtjb2xvcjojYzhhYjcyO2ZvbnQtc2l6ZToxMXB4O2xldHRlci1zcGFjaW5nOi4yZW07Zm9udC13ZWlnaHQ6OTAwfWgxe2ZvbnQtc2l6ZTozNHB4O21hcmdpbjoxNHB4IDAgM3B4fXAsc21hbGx7Y29sb3I6Izk0YTNiOH1zbWFsbHtmb250LXNpemU6MTFweDtkaXNwbGF5OmJsb2NrO21hcmdpbi10b3A6MThweH0uc3dpdGNoe2Rpc3BsYXk6ZmxleDtnYXA6OHB4O21hcmdpbjoyNHB4IDB9LnN3aXRjaCBidXR0b257ZmxleDoxO3BhZGRpbmc6MTJweDtiYWNrZ3JvdW5kOiMwYjEyMjE7Y29sb3I6IzljYWJjMTtib3JkZXI6MXB4IHNvbGlkICMzMDQwNTc7Ym9yZGVyLXJhZGl1czo5cHg7Y3Vyc29yOnBvaW50ZXJ9LnN3aXRjaCBidXR0b24uYWN0aXZle2JhY2tncm91bmQ6I2M4YWI3Mjtib3JkZXItY29sb3I6I2M4YWI3Mjtjb2xvcjojMTQxYTIwO2ZvbnQtd2VpZ2h0OjgwMH1mb3Jte2Rpc3BsYXk6Z3JpZDtnYXA6MTZweH1sYWJlbHtkaXNwbGF5OmdyaWQ7Z2FwOjdweDtmb250LXdlaWdodDo3MDA7Zm9udC1zaXplOjEycHh9aW5wdXR7cGFkZGluZzoxM3B4IDEycHg7YmFja2dyb3VuZDojMGExMzIxO2NvbG9yOiNmZmY7Ym9yZGVyOjFweCBzb2xpZCAjMzU0NTVjO2JvcmRlci1yYWRpdXM6OXB4O2ZvbnQ6aW5oZXJpdH1pbnB1dDpmb2N1c3tvdXRsaW5lOjFweCBzb2xpZCAjYzhhYjcyfS5zdWJtaXR7cGFkZGluZzoxNHB4O2JhY2tncm91bmQ6I2M4YWI3Mjtjb2xvcjojMTcxNzE5O2JvcmRlcjowO2JvcmRlci1yYWRpdXM6OXB4O2ZvbnQtd2VpZ2h0OjgwMDtjdXJzb3I6cG9pbnRlcjttYXJnaW4tdG9wOjZweH0uaGlkZGVue2Rpc3BsYXk6bm9uZX0jbWVzc2FnZXttYXJnaW4tdG9wOjE2cHg7bWluLWhlaWdodDoyNnB4O2NvbG9yOiM5YWUzZDY7b3ZlcmZsb3ctd3JhcDphbnl3aGVyZX0jbWVzc2FnZS5lcnJvcntjb2xvcjojZjZhMGE4fQo="};
const FILES = new Map([["/admin","admin.html"],["/admin.html","admin.html"],["/admin.js","admin.js"],["/admin.css","admin.css"],["/","index.html"],["/index.html","index.html"],["/app.js","app.js"],["/styles.css","styles.css"]]);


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
  return { ok: true, product, username: u.username, keyId: Number(r.key_id), aid: r.id, gen, hwidHash: bind.hwid_hash, expiresAt: new Date(expMs).toISOString(), lifetime: false, accessToken };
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
  if (text.length > 30000) throw new Failure(413, 'BODY_TOO_LARGE');
  try { return JSON.parse(text || '{}'); } catch { throw new Failure(400, 'INVALID_JSON'); }
}

function offlineHours(env) { const n = parseInt(String(env.OFFLINE_HOURS || '72'), 10); return Number.isFinite(n) && n >= 1 && n <= 720 ? n : 72; }
let publicKeyCache = null;
async function getPublicKey(env) {
  if (publicKeyCache) return publicKeyCache;
  const der = b64urlDecodeLoose(String(env.PUBLIC_KEY_SPKI_B64 || ''));
  publicKeyCache = await crypto.subtle.importKey('spki', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return publicKeyCache;
}
async function licenseStateFn(env, product, input) {
  const DB = env.DB;
  let aid = null, kid = null, gen = null, presentedHwid = null;
  if (typeof input.device === 'string' && input.device) presentedHwid = await sha256hex(input.device);
  const fromSession = input.session ? await checkToken(input.session, env.AUTH_SECRET) : null;
  if (fromSession && fromSession.product === product) {
    aid = Number(fromSession.aid); kid = Number(fromSession.kid); gen = Number(fromSession.gen ?? 0);
  } else if (input.entitlement && typeof input.entitlement.payload === 'string' && typeof input.entitlement.signature === 'string') {
    try {
      const pub = await getPublicKey(env);
      const okSig = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, hexToBytes(input.entitlement.signature), enc.encode(input.entitlement.payload));
      if (!okSig) throw new Failure(401, 'INVALID_SESSION');
      const p = JSON.parse(input.entitlement.payload);
      if (!p || p.v !== 1 || p.product !== product) throw new Failure(401, 'INVALID_SESSION');
      aid = Number(p.aid); kid = Number(p.keyId); gen = Number(p.gen ?? 0);
    } catch (e) { if (e instanceof Failure) throw e; throw new Failure(401, 'INVALID_SESSION'); }
  } else throw new Failure(401, 'INVALID_SESSION');
  if (!Number.isSafeInteger(aid) || !Number.isSafeInteger(kid)) throw new Failure(401, 'INVALID_SESSION');
  const row = await DB.prepare('SELECT a.id AS aid, a.username, a.hwid_hash, a.session_generation, k.id AS key_id, k.revoked_at, k.expires_at FROM accounts a JOIN keys k ON k.id = a.key_id AND k.product = a.product WHERE a.id = ? AND a.key_id = ? AND a.product = ?').bind(aid, kid, product).first();
  const now = Date.now();
  const base = { v: 1, type: 'license-state', product, keyId: kid, aid, gen, iat: new Date(now).toISOString(), challenge: input.challenge };
  if (!row) return { status: 'relogin', payloadBase: base };
  const expMs = parseDbDate(row.expires_at);
  base.expiresAt = row.expires_at ? toISO(row.expires_at) : null;
  base.hwidHash = row.hwid_hash || null;
  base.username = row.username;
  if (row.revoked_at) return { status: 'banned', payloadBase: { ...base, revokedAt: toISO(row.revoked_at) } };
  if (!row.expires_at || !Number.isFinite(expMs) || expMs <= now) return { status: 'expired', payloadBase: base };
  if (Number(row.session_generation ?? 0) !== gen) return { status: 'relogin', payloadBase: base };
  if (presentedHwid && row.hwid_hash && presentedHwid !== row.hwid_hash) return { status: 'relogin', payloadBase: base };
  const offlineUntil = new Date(Math.min(expMs, now + offlineHours(env) * 3600000)).toISOString();
  return { status: 'active', payloadBase: { ...base, offlineUntil, session: await makeToken({ aid, kid, product, gen, exp: Math.min(now + 15 * 60000, expMs) }, env.AUTH_SECRET) } };
}


export class BanBus {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.clients = new Map(); }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/broadcast' && request.method === 'POST') {
      const b = await request.json();
      let sent = 0;
      for (const c of this.clients.values()) {
        if (String(c.kid) === String(b.keyId)) {
          try { c.controller.enqueue(enc.encode('event: license-state\ndata: ' + JSON.stringify(b.eventData) + '\n\n')); sent++; } catch {}
        }
      }
      return Response.json({ ok: true, sent });
    }
    if (url.pathname === '/connect' && request.method === 'POST') {
      const aid = request.headers.get('x-aid'), kid = request.headers.get('x-kid');
      const id = crypto.randomUUID();
      const stream = new ReadableStream({
        start: (controller) => {
          this.clients.set(id, { controller, aid, kid });
          controller.enqueue(enc.encode(': connected\n\n'));
        },
        cancel: () => { this.clients.delete(id); }
      });
      return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' } });
    }
    return new Response('not found', { status: 404 });
  }
}
async function notifyBanBus(env, product, keyId, aidHint) {
  if (!env.BANBUS || !keyId) return;
  const row = await env.DB.prepare('SELECT a.id AS aid,a.username,a.hwid_hash,a.session_generation,k.id AS key_id,k.revoked_at,k.expires_at FROM accounts a JOIN keys k ON k.id = a.key_id AND k.product = a.product WHERE k.id = ? AND k.product = ?').bind(keyId, product).first();
  const now = Date.now();
  let status = 'relogin';
  const base = { v: 1, type: 'license-state', product, keyId: Number(keyId), aid: row ? row.aid : (aidHint || 0), gen: row ? Number(row.session_generation || 0) : 0, iat: new Date(now).toISOString(), challenge: '' };
  if (row) {
    base.expiresAt = row.expires_at ? toISO(row.expires_at) : null;
    base.hwidHash = row.hwid_hash || null;
    base.username = row.username;
    const expMs = parseDbDate(row.expires_at);
    if (row.revoked_at) status = 'banned';
    else if (!row.expires_at || !Number.isFinite(expMs) || expMs <= now) status = 'expired';
    else {
      status = 'active';
      base.offlineUntil = new Date(Math.min(expMs, now + offlineHours(env) * 3600000)).toISOString();
      base.session = await makeToken({ aid: row.aid, kid: keyId, product, gen: Number(row.session_generation || 0), exp: Math.min(now + 15 * 60000, expMs) }, env.AUTH_SECRET);
    }
  }
  const signedPayload = JSON.stringify(base);
  const signature = await signPayload(env, signedPayload);
  const stub = env.BANBUS.get(env.BANBUS.idFromName(product));
  await stub.fetch('https://banbus/broadcast', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keyId: Number(keyId), aid: base.aid, eventData: { status, signedPayload, signatureAlgorithm: 'ECDSA-P256-SHA256', signatureFormat: 'ieee-p1363', signature, ...(base.session ? { session: base.session } : {}) } }) });
}

const authHandler = {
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
        const signedPayload = JSON.stringify({ v: 1, product: scope, keyId: out.keyId, expiresAt, challenge: b.challenge, session: out.accessToken, aid: out.aid, gen: out.gen, username: out.username, hwidHash: out.hwidHash, iat: new Date().toISOString(), offlineUntil: new Date(Math.min(new Date(expiresAt).getTime(), Date.now() + offlineHours(env) * 3600000)).toISOString() });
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


      if (request.method === 'POST' && pathname === '/v2/events') {
        throttle(ip + ':/v2/events', 30);
        if (!env.BANBUS) throw new Failure(503, 'BANBUS_NOT_CONFIGURED');
        const b = await readJson(request);
        if (typeof b.challenge !== 'string' || !/^[a-f0-9]{64}$/.test(b.challenge)) throw new Failure(400, 'INVALID_CHALLENGE');
        const st = await licenseStateFn(env, scope, b);
        const signedPayload = JSON.stringify(st.payloadBase);
        const signature = await signPayload(env, signedPayload);
        if (st.status !== 'active') return jsonResp(200, { ok: true, status: st.status, product: scope, signedPayload, signatureAlgorithm: 'ECDSA-P256-SHA256', signatureFormat: 'ieee-p1363', signature });
        const stub = env.BANBUS.get(env.BANBUS.idFromName(scope));
        return stub.fetch('https://banbus/connect', { method: 'POST', headers: { 'x-aid': String(st.payloadBase.aid), 'x-kid': String(st.payloadBase.keyId) } });
      }
      if (request.method === 'POST' && pathname === '/v2/license-state') {
        throttle(ip + ':/v2/license-state', 30);
        const b = await readJson(request);
        if (typeof b.challenge !== 'string' || !/^[a-f0-9]{64}$/.test(b.challenge)) throw new Failure(400, 'INVALID_CHALLENGE');
        const st = await licenseStateFn(env, scope, b);
        const signedPayload = JSON.stringify(st.payloadBase);
        const signature = await signPayload(env, signedPayload);
        const resp = { ok: true, status: st.status, product: scope, signedPayload, signatureAlgorithm: 'ECDSA-P256-SHA256', signatureFormat: 'ieee-p1363', signature };
        if (st.payloadBase.session) resp.session = st.payloadBase.session;
        return jsonResp(200, resp);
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



function b64decodeStd(s) { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
export default { async fetch(request, env) {
  const url = new URL(request.url);
  const name = FILES.get(url.pathname);
  if (request.method === 'GET' && name && !name.startsWith('admin')) {
    const asset = ASSETS_B64[name];
    if (asset) {
      const mime = name.endsWith('.html') ? 'text/html; charset=utf-8' : name.endsWith('.css') ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8';
      return new Response(b64decodeStd(asset), { status: 200, headers: { 'Content-Type': mime, 'Cache-Control': 'no-store' } });
    }
  }
  return authHandler.fetch(request, env);
} };
