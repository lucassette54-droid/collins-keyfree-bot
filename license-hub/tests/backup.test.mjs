import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {encryptBackup,decryptBackup,validateBackup,collectBackup,restoreBackup,COLUMNS} from '../backup.mjs';

const secret=crypto.randomBytes(32).toString('hex');
const empty=()=>({format:'collins-license-snapshot-v1',createdAt:'2026-12-09T00:00:00Z',rows:Object.fromEntries(Object.keys(COLUMNS).map(x=>[x,[]]))});
test('encrypted snapshot roundtrip and corruption protection',()=>{
 const snap=empty(),file=encryptBackup(snap,secret);
 assert.deepEqual(decryptBackup(file,secret),snap);
 assert.throws(()=>decryptBackup(file,crypto.randomBytes(32).toString('hex')),/DECRYPT_FAILED/);
 const parsed=JSON.parse(file);
 parsed.payload='AAAA'+parsed.payload.slice(4);
 assert.throws(()=>decryptBackup(Buffer.from(JSON.stringify(parsed)),secret),/DECRYPT_FAILED/);
});
test('snapshot rejects extra tables and malformed records',()=>{
 const snap=empty();snap.rows.unknown=[];
 assert.throws(()=>validateBackup(snap),/SCHEMA_MISMATCH/);
 delete snap.rows.unknown;snap.rows.keys=[{id:1}];
 assert.throws(()=>validateBackup(snap),/ROW_MISMATCH/);
});
test('collectBackup opens repeatable read transaction',async()=>{
 const commands=[],client={query:async sql=>{commands.push(sql);return {rows:[]};},release(){}};
 const snap=await collectBackup({connect:async()=>client});
 assert.equal(snap.format,'collins-license-snapshot-v1');
 assert.match(commands[0],/REPEATABLE READ READ ONLY/);
 assert.equal(commands.at(-1),'COMMIT');
});
test('restore empty backup resets all sequences, commits and returns counts',async()=>{
 const commands=[],client={
  query:async (sql)=>{commands.push(sql);return {rows:[{n:'0'}]};},
  release(){}
 };
 const counts=await restoreBackup({connect:async()=>client},empty());
 assert.equal(Object.keys(counts).length,4);
 assert.equal(commands.at(-1),'COMMIT');
 assert.equal(commands.filter(s=>s.includes('setval')).length,4);
});
test('restore refuses an occupied destination and rolls back',async()=>{
 const commands=[],client={query:async sql=>{commands.push(sql);return {rows:[{n:'1'}]};},release(){}};
 await assert.rejects(restoreBackup({connect:async()=>client},empty()),/TARGET_NOT_EMPTY/);
 assert.equal(commands.at(-1),'ROLLBACK');
});
