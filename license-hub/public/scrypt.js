// scrypt.js - scrypt N=16384 r=8 p=1 dkLen=64 compatível com Node crypto.scryptSync.
// Usado no navegador (site e painel) para derivar o proof; o servidor nunca roda scrypt.
(() => {
  const enc = new TextEncoder();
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
  function blockMix(B, r, X, Y, tmp) {
    const blocks = 2 * r;
    for (let j = 0; j < 16; j++) X[j] = B[(blocks - 1) * 16 + j];
    for (let i = 0; i < blocks; i++) {
      for (let j = 0; j < 16; j++) tmp[j] = B[i * 16 + j] ^ X[j];
      salsa208Core(tmp);
      X.set(tmp);
      const dest = (i % 2 === 0 ? i / 2 : r + (i - 1) / 2) * 16;
      Y.set(tmp, dest);
    }
    B.set(Y);
  }
  async function pbkdf2Sha256(passwordBytes, saltBytes, iterations, dkLen) {
    const key = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' }, key, dkLen * 8);
    return new Uint8Array(bits);
  }
  async function scryptBytes(passwordStr, saltBytes, N, r, p, dkLen) {
    const pw = enc.encode(passwordStr);
    const Bbytes = await pbkdf2Sha256(pw, saltBytes, 1, p * 128 * r);
    const blockWords = 32 * r;
    const B = new Uint32Array(Bbytes.length / 4);
    { const dv = new DataView(Bbytes.buffer, Bbytes.byteOffset, Bbytes.byteLength); for (let i = 0; i < B.length; i++) B[i] = dv.getUint32(i * 4, true); }
    const V = new Uint32Array(N * blockWords);
    const X = new Uint32Array(16);
    const Y = new Uint32Array(blockWords);
    const tmp = new Uint32Array(16);
    for (let pi = 0; pi < p; pi++) {
      const chunk = B.subarray(pi * blockWords, (pi + 1) * blockWords);
      for (let i = 0; i < N; i++) {
        V.set(chunk, i * blockWords);
        blockMix(chunk, r, X, Y, tmp);
      }
      for (let i = 0; i < N; i++) {
        const j = (chunk[blockWords - 16] % N) >>> 0;
        for (let k = 0; k < blockWords; k++) chunk[k] ^= V[j * blockWords + k];
        blockMix(chunk, r, X, Y, tmp);
      }
    }
    const outBytes = new Uint8Array(B.length * 4);
    { const dv = new DataView(outBytes.buffer); for (let i = 0; i < B.length; i++) dv.setUint32(i * 4, B[i], true); }
    return pbkdf2Sha256(pw, outBytes, 1, dkLen);
  }
  async function hex(password, salt) {
    const out = await scryptBytes(String(password), enc.encode(String(salt)), 16384, 8, 1, 64);
    return Array.from(out, b => b.toString(16).padStart(2, '0')).join('');
  }
  window.collinsScrypt = { hex };
})();
