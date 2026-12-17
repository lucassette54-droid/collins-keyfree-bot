import crypto from 'node:crypto';
export const products=['roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid','spoofer_rob_run'];
export const validProduct=x=>products.includes(x);
export const sha=x=>crypto.createHash('sha256').update(String(x)).digest('hex');
export function normalizeKey(s){ const v=String(s||'').trim().toUpperCase();return /^COLL-[A-F0-9]{24,32}$/.test(v)?v:null; }
export function newKey(){return 'COLL-'+crypto.randomBytes(16).toString('hex').toUpperCase();}
export function digestPassword(password,salt=crypto.randomBytes(16).toString('hex')){
 if(typeof password!=='string'||password.length<1||password.length>128||password.includes('\0'))throw Error('PASSWORD_LENGTH');
 return `scrypt$${salt}$${crypto.scryptSync(password,salt,64,{maxmem:64*1024*1024}).toString('hex')}`;
}
export function verifyPassword(candidate,stored){
 const parts=String(stored||'').split('$');if(parts.length!==3||parts[0]!=='scrypt'||!/^[a-f0-9]{32}$/.test(parts[1])||!/^[a-f0-9]{128}$/.test(parts[2]))return false;
 if(typeof candidate!=='string'||candidate.length<1||candidate.length>128||candidate.includes('\0'))return false;
 const x=crypto.scryptSync(candidate,parts[1],64,{maxmem:64*1024*1024});return crypto.timingSafeEqual(x,Buffer.from(parts[2],'hex'));
}
export function secureEqual(x,y){const a=Buffer.from(String(x||'')),b=Buffer.from(String(y||''));return a.length===b.length&&a.length>0&&crypto.timingSafeEqual(a,b);}
function secretKey(value){if(!/^[a-f0-9]{64}$/i.test(String(value||'')))throw Error('KEY_ENC_SECRET must be 32-byte hex');return Buffer.from(value,'hex');}
export function encrypt(plaintext,secret){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',secretKey(secret),iv);const ct=Buffer.concat([cipher.update(plaintext,'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),ct].map(x=>x.toString('base64url')).join('.');}
export function decrypt(blob,secret){const [iv,tag,ct]=String(blob).split('.').map(v=>Buffer.from(v,'base64url'));const decipher=crypto.createDecipheriv('aes-256-gcm',secretKey(secret),iv);decipher.setAuthTag(tag);return Buffer.concat([decipher.update(ct),decipher.final()]).toString('utf8');}
export function token(payload,secret){if(!secret||String(secret).length<32)throw Error('AUTH_SECRET_MISSING');const b=Buffer.from(JSON.stringify(payload)).toString('base64url');const sig=crypto.createHmac('sha256',secret).update(b).digest('base64url');return b+'.'+sig;}
export function checkToken(value,secret){if(!secret||String(secret).length<32)return null;const [b,s,...rest]=String(value||'').split('.');if(!b||!s||rest.length)return null;const expected=crypto.createHmac('sha256',secret).update(b).digest('base64url');if(!secureEqual(s,expected))return null;try{const p=JSON.parse(Buffer.from(b,'base64url').toString('utf8'));if(!p||!Number.isFinite(p.exp)||p.exp<=Date.now()||!validProduct(p.product))return null;return p;}catch{return null;}}
export function validateIdentity({username,password,device,key},needKey=false){
 // Free-form display names (including accents, spaces and punctuation), with bounded input.
 // Retain case-insensitive matching of existing accounts.
 const user=typeof username==='string'?username.trim().toLowerCase():'';
 if(!user||user.length>64||/[\u0000-\u001f\u007f]/u.test(user))throw Error('INVALID_USERNAME');
 if(typeof password!=='string'||password.length<1||password.length>128||password.includes('\0'))throw Error('INVALID_PASSWORD');
 const hwid=String(device||'');
 if(!/^[a-zA-Z0-9._:=-]{8,256}$/.test(hwid))throw Error('INVALID_DEVICE');
 if(needKey&&!normalizeKey(key))throw Error('INVALID_KEY');
 return {username:user,password,hwidHash:sha(hwid),key:needKey?normalizeKey(key):undefined};
}
