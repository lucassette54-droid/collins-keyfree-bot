import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {issueKeys,purgeProductKeys,createHandler} from '../server.mjs';
import {encryptBackup,decryptBackup,COLUMNS,validateBackup} from '../backup.mjs';
import {token} from '../security.mjs';

const secret='aa'.repeat(32),S='collins_hub_private',sign='secure-test-signature-for-batches-and-cleanup';
function mock(fn){
 const calls=[],query=async(sql,args=[])=>{calls.push({sql,args});return fn(sql,args);};
 return {calls,query,connect:async()=>({query,release(){}})};
}
test('every issuance has its own batch ID and persists its exact nominal validity',async()=>{
 let next=0;
 const db=mock(async sql=>{
  if(sql.startsWith('INSERT INTO '+S+'.batches'))return {rowCount:1,rows:[{id:++next}]};
  if(sql.startsWith('INSERT INTO '+S+'.keys'))return {rowCount:1,rows:[{id:100+next}]};
  return {rowCount:1,rows:[]};
 });
 const monthly=await issueKeys(db,{product:'fivem_paid',count:3,hours:720,label:'Mensal'},secret);
 const weekly=await issueKeys(db,{product:'fivem_paid',count:2,hours:168,label:'Semanal'},secret);
 assert.notEqual(monthly.batchId,weekly.batchId);
 const batches=db.calls.filter(x=>x.sql.startsWith('INSERT INTO '+S+'.batches'));
 assert.equal(batches.length,2);
 assert.deepEqual(batches[0].args,['fivem_paid','Mensal',720*3600,3]);
 assert.deepEqual(batches[1].args,['fivem_paid','Semanal',168*3600,2]);
 const keys=db.calls.filter(x=>x.sql.startsWith('INSERT INTO '+S+'.keys'));
 assert.deepEqual(keys.map(x=>x.args[5]),[monthly.batchId,monthly.batchId,monthly.batchId,weekly.batchId,weekly.batchId]);
 assert.equal(db.calls.filter(x=>x.sql==='COMMIT').length,2);
});
test('purge is rejected without exact product, typed phrase and fresh counts',async()=>{
 const db=mock(async()=>({rowCount:0,rows:[]}));
 for(const input of [
  {product:'all',expectedKeys:1,expectedAccounts:0,confirm:'EXCLUIR all'},
  {product:'fivem_paid',expectedKeys:1,expectedAccounts:0,confirm:'EXCLUIR freefire'},
  {product:'fivem_paid',expectedKeys:0,expectedAccounts:0,confirm:'EXCLUIR fivem_paid'},
 ])await assert.rejects(purgeProductKeys(db,input));
 assert.equal(db.calls.length,0);
 const stale=mock(async sql=>{
  if(sql.startsWith('SELECT count(*)'))return {rowCount:1,rows:[{n:99}]};
  return {rowCount:0,rows:[]};
 });
 await assert.rejects(purgeProductKeys(stale,{product:'freefire',expectedKeys:2,expectedAccounts:0,confirm:'EXCLUIR freefire'}),e=>e.code==='PURGE_STALE_PREVIEW');
 assert.ok(stale.calls.some(c=>c.sql==='ROLLBACK'));
 assert.ok(!stale.calls.some(c=>c.sql.startsWith('DELETE')));
});
test('purge removes only product accounts and keys and retains audit evidence',async()=>{
 const db=mock(async sql=>{
  if(sql.includes('count(*)::integer AS n FROM '+S+'.keys'))return {rowCount:1,rows:[{n:5}]};
  if(sql.includes('count(*)::integer AS n FROM '+S+'.accounts'))return {rowCount:1,rows:[{n:2}]};
  if(sql.startsWith('DELETE FROM '+S+'.accounts'))return {rowCount:2,rows:[]};
  if(sql.startsWith('DELETE FROM '+S+'.keys'))return {rowCount:5,rows:[]};
  if(sql.startsWith('DELETE FROM '+S+'.batches'))return {rowCount:1,rows:[]};
  return {rowCount:1,rows:[]};
 });
 const result=await purgeProductKeys(db,{product:'freefire_external',expectedKeys:5,expectedAccounts:2,confirm:'EXCLUIR freefire_external'});
 assert.equal(result.deletedKeys,5);assert.equal(result.deletedAccounts,2);
 const deletes=db.calls.filter(c=>c.sql.startsWith('DELETE'));
 assert.deepEqual(deletes.map(c=>c.args),[['freefire_external'],['freefire_external'],['freefire_external']]);
 assert.ok(db.calls.some(c=>c.sql.startsWith('LOCK TABLE')));
 assert.ok(db.calls.some(c=>c.sql.includes("audit(product,action,details)")&&c.args[0]==='freefire_external'));
 assert.ok(!db.calls.some(c=>/DELETE FROM .*audit/.test(c.sql)));
 assert.equal(db.calls.at(-1).sql,'COMMIT');
});
test('v2 backups include batches, key relationships and preserve legacy v1 snapshots',()=>{
 assert.ok(COLUMNS.keys.includes('batch_id'));assert.ok(COLUMNS.batches.includes('issued_count'));
 const v2={format:'collins-license-snapshot-v2',rows:{batches:[],keys:[],accounts:[],reset_requests:[],audit:[]}};
 assert.equal(validateBackup(decryptBackup(encryptBackup(v2,secret),secret)).batches,0);
 const v1={format:'collins-license-snapshot-v1',rows:{keys:[],accounts:[],reset_requests:[],audit:[]}};
 assert.equal(validateBackup(decryptBackup(encryptBackup(v1,secret),secret)).keys,0);
});
test('dashboard exposes batch page and restricted purge controls without global delete',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const sql=await readFile(new URL('../sql/001_hub.sql',import.meta.url),'utf8');
 for(const id of ['view-batches','batch-list','batch-product','batch-duration','purge-current-product','purge-modal','purge-phrase','purge-confirm'])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(js.includes("/api/admin/keys/purge-preview"));
 assert.ok(js.includes("/api/admin/batches/keys"));
 assert.ok(js.includes("EXCLUIR '+product"));
 assert.match(sql,/ALTER TABLE collins_hub_private\.keys ADD COLUMN IF NOT EXISTS batch_id/);
 assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE/i);
});
test('new bulk destructive route requires admin cookie',async()=>{
 const old=process.env.ADMIN_SESSION_SECRET;process.env.ADMIN_SESSION_SECRET=sign;
 try{
  const db=mock(async()=>({rowCount:1,rows:[{n:0}]})),handler=createHandler(db,{scope:'admin'});
  const response=await new Promise(resolve=>{
   const req={method:'POST',url:'/api/admin/keys/purge',headers:{host:'localhost','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify({product:'fivem_paid',confirm:'EXCLUIR fivem_paid',expectedKeys:1,expectedAccounts:0}));}};
   const res={setHeader(){},writeHead(code){this.code=code;},end(raw){resolve({code:this.code,payload:JSON.parse(raw)});}};
   handler(req,res);
  });
  assert.equal(response.code,401);assert.equal(db.calls.length,0);
 }finally{if(old===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=old;}
});
