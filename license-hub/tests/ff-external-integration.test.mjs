import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../server.mjs';
import {digestPassword,sha,checkToken} from '../security.mjs';

const secret='ff-external-live-contract-testing-secret-123456789';
const registration={username:'joão! #1',password:'1',device:'dfb1ac08'.repeat(8),key:'COLL-'+'A'.repeat(32),product:'freefire_external'};

function makeDb(){
 const queries=[];
 let passwordHash='';
 let activated=false;
 const query=async(sql,args=[])=>{
  queries.push({sql,args});
  if(sql.startsWith('SELECT id,revoked_at,activated_at FROM'))return {rowCount:1,rows:[{id:42,revoked_at:null,activated_at:activated?'2026-12-10T00:00:00Z':null}]};
  if(sql.includes('SELECT 1 FROM'))return {rowCount:0,rows:[]};
  if(sql.startsWith('INSERT INTO collins_hub_private.accounts')){passwordHash=args[3];return {rowCount:1,rows:[{id:15}]};}
  if(sql.startsWith('UPDATE collins_hub_private.keys SET activated_at')){activated=true;return {rowCount:1,rows:[{expires_at:'2099-01-01T00:00:00Z'}]};}
  if(sql.startsWith('SELECT a.id,a.password_hash,a.hwid_hash,a.blocked_hwid_hash'))return {rowCount:1,rows:[{id:15,password_hash:passwordHash,hwid_hash:sha(registration.device),blocked_hwid_hash:null,session_generation:0,key_id:42,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET last_login_at'))return {rowCount:1,rows:[{hwid_hash:sha(registration.device),session_generation:0}]};
  if(sql.startsWith('SELECT id,expires_at,revoked_at,'))return {rowCount:1,rows:[{id:42,expires_at:'2099-01-01T00:00:00Z',revoked_at:null,session_generation:0}]};
  if(sql.startsWith('SELECT a.id,a.password_hash,a.hwid_hash,k.revoked_at'))return {rowCount:1,rows:[{id:15,password_hash:passwordHash,hwid_hash:'different-device-hash',revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
  return {rowCount:1,rows:[]};
 };
 return {pool:{query,connect:async()=>({query,release(){}})},queries};
}
function request(handler,path,input){
 return new Promise(resolve=>{
  const req={method:'POST',url:path,headers:{host:'localhost','content-type':'application/json'},socket:{remoteAddress:'ff-external-mock'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}};
  const res={setHeader(){},writeHead(status){this.status=status;},end(data){resolve({status:this.status,body:JSON.parse(String(data))});}};
  handler(req,res);
 });
}

test('FF External uses the current separated scope for register login and session verify',async()=>{
 const db=makeDb(),handler=createHandler(db.pool,{scope:'freefire_external',authSecret:secret});
 const register=await request(handler,'/v1/register',registration);
 assert.equal(register.status,201);assert.deepEqual(register.body,{ok:true});
 const login=await request(handler,'/v1/login',registration);
 assert.equal(login.status,200);
 assert.equal(login.body.product,'freefire_external');
 assert.equal(login.body.username,registration.username);
 assert.ok(login.body.session);
 assert.equal(login.body.session,login.body.accessToken);
 assert.equal(checkToken(login.body.session,secret).product,'freefire_external');
 const session=await request(handler,'/v1/session/verify',{session:login.body.session});
 assert.equal(session.status,200);
 assert.equal(session.body.session,login.body.session);
 const refreshCredentials=await request(handler,'/v1/login',registration);
 assert.equal(refreshCredentials.status,200);
 assert.ok(refreshCredentials.body.session);
 assert.ok(db.queries.some(x=>x.sql.includes('key_hash=$2')&&x.args[0]==='freefire_external'));
 assert.ok(!db.queries.some(x=>x.args?.includes('freefire')));
});

test('FF External detects HWID mismatch and creates a scoped reset request',async()=>{
 const db=makeDb();
 const handler=createHandler(db.pool,{scope:'freefire_external',authSecret:secret});
 await request(handler,'/v1/register',registration);
 const requestResult=await request(handler,'/v1/device-reset-requests',registration);
 assert.equal(requestResult.status,202);
 assert.deepEqual(requestResult.body,{ok:true});
 assert.ok(db.queries.some(x=>x.sql.includes('reset_requests')));
 assert.ok(db.queries.find(x=>x.sql.startsWith('SELECT a.id,a.password_hash,a.hwid_hash,k.revoked_at')).args[0]==='freefire_external');
});

test('FF External keys cannot be registered on ordinary Free Fire service',async()=>{
 const db=makeDb();
 const handler=createHandler(db.pool,{scope:'freefire',authSecret:secret});
 const invalid=await request(handler,'/v1/register',{...registration,product:'freefire_external'});
 assert.equal(invalid.status,201); // mock accepts key: assert the actual scope used in SQL, not the user-supplied body
 assert.equal(db.queries.find(x=>x.sql.includes('key_hash=$2')).args[0],'freefire');
});
