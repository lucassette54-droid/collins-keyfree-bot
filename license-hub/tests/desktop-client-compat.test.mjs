import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../server.mjs';
import {token,digestPassword,sha} from '../security.mjs';

const signing='dedicated-desktop-license-test-signing-secret-32-chars';
const credentials={username:'cliente01',password:'minha-senha-superforte',device:'42df9e11'.repeat(8),key:'COLL-'+'A'.repeat(32)};
function mock(fn){
 const statements=[];
 const query=async(sql,args=[])=>{statements.push({sql,args});return fn(sql,args);};
 return {statements,query,connect:async()=>({query,release(){}})};
}
function run(handler,path,body){
 return new Promise(resolve=>{
  const req={method:'POST',url:path,headers:{host:'localhost','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body));}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(code,headers={}){this.status=code;Object.assign(this.headers,headers);},end(raw){resolve({status:this.status,text:String(raw||''),body:raw?JSON.parse(String(raw)):null});}};
  handler(req,res);
 });
}
test('desktop register responds with exactly {"ok":true} and uses the dedicated paid FiveM scope',async()=>{
 const db=mock(async(sql)=>{
  if(sql.startsWith('SELECT id,revoked_at'))return {rowCount:1,rows:[{id:12,revoked_at:null,activated_at:null}]};
  if(sql.startsWith('SELECT 1 FROM'))return {rowCount:0,rows:[]};
  if(sql.startsWith('INSERT INTO collins_hub_private.accounts'))return {rowCount:1,rows:[{id:3}]};
  if(sql.startsWith('UPDATE collins_hub_private.keys SET activated_at'))return {rowCount:1,rows:[{expires_at:'2099-01-01T00:00:00Z'}]};
  return {rowCount:1,rows:[]};
 });
 const result=await run(createHandler(db,{scope:'fivem_paid',authSecret:signing}),'/v1/register',{...credentials,product:'fivem_external'});
 assert.equal(result.status,201);
 assert.equal(result.text,'{"ok":true}');
 assert.equal(db.statements.find(q=>q.sql.includes('key_hash=$2')).args[0],'fivem_paid');
});
test('desktop login response keeps session first and exposes expiry for both paid FiveM and FF External',async()=>{
 for(const scope of ['fivem_paid','freefire_external']){
  const hash=sha(credentials.device),password_hash=digestPassword(credentials.password);
  const db=mock(async(sql)=>{
   if(sql.startsWith('SELECT a.id'))return {rowCount:1,rows:[{id:2,password_hash,hwid_hash:hash,key_id:9,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
   if(sql.startsWith('UPDATE collins_hub_private.accounts'))return {rowCount:1,rows:[{hwid_hash:hash}]};
   return {rowCount:1,rows:[]};
  });
  const response=await run(createHandler(db,{scope,authSecret:signing}),'/v1/login',{...credentials,product:'another-product'});
  assert.equal(response.status,200,response.text);
  assert.ok(response.text.startsWith('{"ok":true,"session":"'));
  assert.equal(response.body.session,response.body.accessToken);
  assert.equal(response.body.expiresAt,'2099-01-01T00:00:00.000Z');
  assert.equal(response.body.product,scope);
  assert.equal(db.statements.find(x=>x.sql.startsWith('SELECT a.id')).args[0],scope);
 }
});
test('desktop session verify accepts valid product token and rejects wrong product',async()=>{
 const db=mock(async(sql)=>sql.startsWith('SELECT id,expires_at')?{rowCount:1,rows:[{id:9,expires_at:'2099-01-01T00:00:00Z',revoked_at:null}]}:{rowCount:0,rows:[]});
 const paid=createHandler(db,{scope:'fivem_paid',authSecret:signing});
 const access=token({aid:1,kid:9,product:'fivem_paid',exp:Date.now()+150000},signing);
 const response=await run(paid,'/v1/session/verify',{session:access});
 assert.equal(response.status,200);
 assert.ok(response.text.startsWith('{"ok":true,"session":"'));
 assert.equal(response.body.session,access);
 assert.equal(response.body.expiresAt,'2099-01-01T00:00:00.000Z');
 const wrong=token({aid:1,kid:9,product:'freefire_external',exp:Date.now()+150000},signing);
 const denied=await run(paid,'/v1/session/verify',{session:wrong});
 assert.equal(denied.status,401);
});
test('desktop reset request authenticates owner, scopes product and never sends password back',async()=>{
 const hash=sha(credentials.device),password_hash=digestPassword(credentials.password);
 const db=mock(async(sql)=>{
  if(sql.startsWith('SELECT a.id,a.password_hash'))return {rowCount:1,rows:[{id:8,password_hash,hwid_hash:'different_hwid_hash',revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
  return {rowCount:1,rows:[]};
 });
 const reply=await run(createHandler(db,{scope:'freefire_external',authSecret:signing}),'/v1/device-reset-requests',credentials);
 assert.equal(reply.status,202);
 assert.equal(reply.text,'{"ok":true}');
 assert.equal(db.statements.find(q=>q.sql.startsWith('SELECT a.id,a.password_hash')).args[0],'freefire_external');
 assert.ok(db.statements.some(q=>q.sql.includes('.reset_requests')));
 assert.ok(!reply.text.includes(credentials.password));
 const invalid=await run(createHandler(db,{scope:'freefire_external',authSecret:signing}),'/v1/device-reset-requests',{...credentials,password:'senha-incorreta123'});
 assert.equal(invalid.status,401);
});
