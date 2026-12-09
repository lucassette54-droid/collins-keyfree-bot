import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import crypto from 'node:crypto';
import {previewPurge,purgeProduct,PurgeError,getLots} from '../batches.mjs';
import {issueKeys,createHandler} from '../server.mjs';
import {COLUMNS,validateBackup,restoreBackup,encryptBackup,decryptBackup} from '../backup.mjs';

const S='collins_hub_private',secret='ab'.repeat(32);
function mock(fn){
 const queries=[];
 const query=async(sql,args=[])=>{queries.push({sql,args});return fn(sql,args);};
 return {queries,db:{query,connect:async()=>({query,release(){}})}};
}
const counts={total:4,accounts:2,resets:1};
test('all issued keys share one UUID batch and immutable original duration',async()=>{
 let n=0;
 const m=mock(async sql=>sql.startsWith('INSERT INTO '+S+'.keys')?{rowCount:1,rows:[{id:++n}]}:{rowCount:1,rows:[]});
 const out=await issueKeys(m.db,{product:'fivem_paid',count:3,hours:720,label:'Mensal'},secret);
 assert.equal(out.keys.length,3);
 assert.match(out.batchId,/^[a-f0-9-]{36}$/);
 const ins=m.queries.filter(x=>x.sql.startsWith('INSERT INTO '+S+'.keys'));
 assert.equal(ins.length,3);
 assert.ok(ins.every(x=>x.args[0]==='fivem_paid'&&x.args[4]===2592000&&x.args[5]===out.batchId&&x.args[6]===2592000));
 assert.equal(m.queries.at(-1).sql,'COMMIT');
});
test('aggregation returns batch totals without 2000-key client list limit',async()=>{
 const m=mock(async sql=>{
  assert.match(sql,/batch_id/);assert.match(sql,/issued_duration_seconds/);
  assert.match(sql,/GROUP BY/);assert.match(sql,/LIMIT 5001/);
  return {rows:[{product:'fivem_paid',duration_seconds:2592000,total:100,available:75,active:25,batch_id:crypto.randomUUID()}]};
 });
 assert.equal((await getLots(m.db))[0].total,100);
 assert.equal(m.queries.length,1);
});
test('purge preview counts only selected product with exact confirmation phrase',async()=>{
 const m=mock(async()=>({rows:[counts]}));
 const out=await previewPurge(m.db,'freefire_external');
 assert.deepEqual(out,{product:'freefire_external',...counts,confirmation:'EXCLUIR FREEFIRE_EXTERNAL'});
 assert.deepEqual(m.queries[0].args,['freefire_external']);
});
test('purge rejects invalid confirmation and preview totals before database connection',async()=>{
 const m=mock(async()=>({rows:[counts]}));
 await assert.rejects(purgeProduct(m.db,'fivem_paid',{expectedTotal:4,confirmation:'EXCLUIR FREEFIRE_EXTERNAL'}),e=>e instanceof PurgeError&&e.code==='CONFIRMATION_REQUIRED');
 await assert.rejects(purgeProduct(m.db,'fivem_paid',{expectedTotal:0,confirmation:'EXCLUIR FIVEM_PAID'}),e=>e.code==='INVALID_EXPECTED_TOTAL');
 assert.equal(m.queries.length,0);
});
test('purge rolls back when the real count changed after preview',async()=>{
 const m=mock(async sql=>sql.startsWith('SELECT (SELECT count')?{rows:[counts]}:{rows:[]});
 await assert.rejects(purgeProduct(m.db,'fivem_paid',{expectedTotal:3,confirmation:'EXCLUIR FIVEM_PAID'}),e=>e.code==='PURGE_PREVIEW_STALE');
 assert.equal(m.queries.at(-1).sql,'ROLLBACK');
 assert.ok(!m.queries.some(x=>x.sql.startsWith('DELETE')));
});
test('purge deletes keys, accounts and resets only for one product in one transaction',async()=>{
 const m=mock(async sql=>{
  if(sql.startsWith('SELECT (SELECT count'))return {rows:[counts]};
  if(sql.startsWith('DELETE FROM '+S+'.reset_requests'))return {rowCount:1};
  if(sql.startsWith('DELETE FROM '+S+'.accounts'))return {rowCount:2};
  if(sql.startsWith('DELETE FROM '+S+'.keys'))return {rowCount:4};
  return {rowCount:1,rows:[]};
 });
 const out=await purgeProduct(m.db,'fivem_paid',{expectedTotal:4,confirmation:'EXCLUIR FIVEM_PAID'});
 assert.deepEqual(out,{product:'fivem_paid',deletedKeys:4,deletedAccounts:2,deletedResetRequests:1});
 assert.equal(m.queries[0].sql,'BEGIN');assert.equal(m.queries.at(-1).sql,'COMMIT');
 assert.match(m.queries[1].sql,/LOCK TABLE/);
 const dels=m.queries.filter(x=>x.sql.startsWith('DELETE FROM'));
 assert.equal(dels.length,3);assert.ok(dels.every(x=>x.args[0]==='fivem_paid'));
 assert.equal(m.queries.find(x=>x.sql.startsWith('INSERT INTO '+S+'.audit')).args[1],'purge_product');
});
test('partial data changes cause rollback, never silent partial deletion',async()=>{
 const m=mock(async sql=>{
  if(sql.startsWith('SELECT (SELECT count'))return {rows:[counts]};
  if(sql.startsWith('DELETE FROM '+S+'.reset_requests'))return {rowCount:1};
  if(sql.startsWith('DELETE FROM '+S+'.accounts'))return {rowCount:1};
  if(sql.startsWith('DELETE FROM '+S+'.keys'))return {rowCount:4};
  return {rowCount:0,rows:[]};
 });
 await assert.rejects(purgeProduct(m.db,'fivem_paid',{expectedTotal:4,confirmation:'EXCLUIR FIVEM_PAID'}),e=>e.code==='PURGE_COUNT_MISMATCH');
 assert.equal(m.queries.at(-1).sql,'ROLLBACK');
});
test('product purge, preview and batches reject anonymous calls',async()=>{
 const m=mock(async()=>({rows:[counts]})),handler=createHandler(m.db,{scope:'admin'});
 const run=(method,url,input)=>new Promise(resolve=>{
  const req={method,url,headers:{host:'localhost','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){if(input)yield Buffer.from(JSON.stringify(input));}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,headers){this.status=status;Object.assign(this.headers,headers);},end(raw){resolve({status:this.status,body:JSON.parse(String(raw||'{}'))});}};
  handler(req,res);
 });
 assert.equal((await run('GET','/api/admin/keys/purge-preview?product=fivem_paid')).status,401);
 assert.equal((await run('POST','/api/admin/keys/purge',{product:'fivem_paid',confirmation:'EXCLUIR FIVEM_PAID',expectedTotal:4})).status,401);
 assert.equal((await run('GET','/api/admin/lots')).status,401);
 assert.equal(m.queries.length,0);
});
test('backup restores pre-batch snapshots while preserving later batch metadata',async()=>{
 assert.ok(COLUMNS.keys.includes('batch_id')&&COLUMNS.keys.includes('issued_duration_seconds'));
 const rows=Object.fromEntries(Object.keys(COLUMNS).map(name=>[name,[]]));
 rows.keys.push({id:4,product:'fivem_paid',key_hash:'f'.repeat(64),key_ciphertext:'encrypted',label:'Mensal',duration_seconds:2592000,created_at:'2026-12-09T01:00:00Z',activated_at:null,expires_at:null,revoked_at:null,last_login_at:null});
 const snapshot={format:'collins-license-snapshot-v1',createdAt:'2026-12-09T00:00:00Z',rows};
 assert.equal(validateBackup(snapshot).keys,1);
 assert.equal(decryptBackup(encryptBackup(snapshot,secret),secret).rows.keys[0].id,4);
 let insertedKeys=false;
 const m=mock(async sql=>{
  if(sql.startsWith('INSERT INTO '+S+'.keys'))insertedKeys=true;
  if(sql.startsWith('SELECT COUNT(*)'))return {rows:[{n:sql.includes('.keys')&&insertedKeys?'1':'0'}]};
  return {rows:[],rowCount:1};
 });
 await restoreBackup(m.db,snapshot);
 const insert=m.queries.find(x=>x.sql.startsWith('INSERT INTO '+S+'.keys'));
 assert.equal(insert.args[COLUMNS.keys.indexOf('batch_id')],null);
 assert.equal(insert.args[COLUMNS.keys.indexOf('issued_duration_seconds')],2592000);
});
test('admin provides independent lot stacks and product-only deletion with multiple confirmations',async()=>{
 const h=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const j=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 for(const id of ['view-lots','lots-container','lots-duration','lots-product','lots-search','purge-product','purge-modal','purge-backup','purge-understand','purge-input','purge-submit'])
  assert.ok(h.includes('id="'+id+'"'),id);
 assert.match(j,/function renderLots\(\)/);
 assert.match(j,/async function executeProductPurge\(\)/);
 assert.match(j,/legacy_day/);
 assert.match(j,/batch_id/);
 assert.match(j,/if\(!P\[product\]\)/);
});
