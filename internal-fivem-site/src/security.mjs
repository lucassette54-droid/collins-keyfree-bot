import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
export const INTERNAL_LABEL = /^EXTERNAL\s+FIVEM/i;
export function isInternalLicense(license) {
  return license?.product === 'fivem' && !INTERNAL_LABEL.test(String(license.label ?? '').trim());
}
export function cleanUsername(value) {
  if (typeof value !== 'string') throw new Error('Usuário inválido.');
  const normalized = value.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(normalized)) throw new Error('Usuário deve ter 3 a 32 caracteres: letras, números, ponto, traço ou _.');
  return normalized;
}
export function validPassword(value) {
  return typeof value === 'string' && value.length >= 10 && value.length <= 128;
}
export function validDevice(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);
}
export function validKey(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 100 && /^[A-Z0-9-]+$/i.test(value);
}
export function hashKey(key) {
  return createHash('sha256').update(key).digest('hex');
}
export async function hashPassword(password) {
  if (!validPassword(password)) throw new Error('Use uma senha com 10 a 128 caracteres.');
  const salt = randomBytes(16);
  const result = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${result.toString('hex')}`;
}
export async function checkPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const match = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{128})$/.exec(stored);
  if (!match) return false;
  const hash = await scrypt(password, Buffer.from(match[1], 'hex'), 64);
  return timingSafeEqual(hash, Buffer.from(match[2], 'hex'));
}
export function generateInternalKey() {
  const raw = randomBytes(20).toString('hex').toUpperCase();
  return `INT-${raw.match(/.{1,8}/g).join('-')}`;
}
