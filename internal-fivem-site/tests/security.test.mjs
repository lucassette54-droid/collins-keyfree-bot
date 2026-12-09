import test from 'node:test';
import assert from 'node:assert/strict';
import {isInternalLicense,cleanUsername,validDevice,validKey,hashPassword,checkPassword,hashKey,generateInternalKey} from '../src/security.mjs';

test('produto Internal é distinto de External do mesmo product fivem',()=>{
  assert.equal(isInternalLicense({product:'fivem',label:'INTERNAL FIVEM'}),true);
  assert.equal(isInternalLicense({product:'fivem',label:'MENTELISA'}),true);
  assert.equal(isInternalLicense({product:'fivem',label:null}),true);
  assert.equal(isInternalLicense({product:'fivem',label:' EXTERNAL FIVEM V2'}),false);
  assert.equal(isInternalLicense({product:'external',label:'INTERNAL FIVEM'}),false);
  assert.equal(isInternalLicense({product:'freefire',label:'INTERNAL FIVEM'}),false);
});
test('hash de senha usa sal único e compara em tempo constante',async()=>{
  const a=await hashPassword('senha-Complexa-123');
  const b=await hashPassword('senha-Complexa-123');
  assert.notEqual(a,b);
  assert.match(a,/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
  assert.equal(await checkPassword('senha-Complexa-123',a),true);
  assert.equal(await checkPassword('senha-errada',a),false);
  assert.equal(await checkPassword('senha-Complexa-123','legacy:sha256'),false);
});
test('hash do dispositivo obrigatório e key em formato seguro',()=>{
  assert.equal(validDevice('a'.repeat(64)),true);
  assert.equal(validDevice('notahwid'),false);
  assert.equal(validDevice('A'.repeat(64)),true);
  assert.equal(validKey('INT-ABCD1234-EFGH5678'),true);
  assert.equal(validKey('INT-AAA\nINJECTION'),false);
  assert.equal(cleanUsername('  Usuario_A  '),'usuario_a');
  assert.throws(()=>cleanUsername('a'),/3 a 32/);
});
test('keys novas são aleatórias e hash é SHA-256',()=>{
  const a=generateInternalKey(),b=generateInternalKey();
  assert.match(a,/^INT-(?:[A-F0-9]{8}-){4}[A-F0-9]{8}$/);
  assert.notEqual(a,b);
  assert.match(hashKey(a),/^[a-f0-9]{64}$/);
  assert.notEqual(hashKey(a),hashKey(b));
});
