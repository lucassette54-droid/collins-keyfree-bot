import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {adminAction,adminAccountAction} from '../server.mjs';
import {login,validateSession} from '../auth.mjs';
import {digestPassword,sha,token,checkToken} from '../security.mjs';

const secret='test-hwid-reset-session-secret-with-32-characters';
const user={username:'collinsdevv',password:'minimum-password-123',device:'abc01234'.repeat(8)};
function mock(fn){
 const calls=[];
 const query=async(sql,args=[])=>{calls.push({sql,args});return fn(sql,args);};
 return {calls,query,connect:async()=>({query,release(){}})};
}
test('key transfer revokes sessions and records device reset in one transaction',async()=>{
 const db=mock(async sql=>{
  if(sql.startsWith('SELECT k.id'))return {rowCount:1,rows:[{id:2,account_id:17}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET'))return {rowCount:1,rows:[{hwid_bound:false,awaiting_new_device:true,device_reset_at:'2026-12-10T07:00:00Z'}]};
  return {rowCount:1,rows:[]};
 });
 const r=await adminAction(db,{id:2,product:'fivem_internal',action:'reset-device',mode:'switch'});
 assert.equal(r.ok,true);assert.equal(r.awaitingNewDevice,true);assert.equal(r.hwidBound,false);assert.equal(r.sessionsInvalidated,true);
 assert.equal(db.calls.at(-1).sql,'COMMIT');
 const update=db.calls.find(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts SET'));
 assert.deepEqual(update.args,[17,'switch']);
 assert.match(update.sql,/session_generation=session_generation\+1/);
 assert.match(update.sql,/blocked_hwid_hash=/);
 assert.ok(db.calls.some(x=>x.sql.includes('INSERT INTO collins_hub_private.audit')));
});
test('account reset supports same-device opt-in and invalidates previous sessions',async()=>{
 const db=mock(async sql=>{
  if(sql.startsWith('SELECT a.id,a.username'))return {rowCount:1,rows:[{id:17,key_id:2,username:'collinsdevv'}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET'))return {rowCount:1,rows:[{awaiting_new_device:false,device_reset_at:'2026-12-10T07:00:00Z'}]};
  return {rowCount:1,rows:[]};
 });
 const r=await adminAccountAction(db,{id:17,product:'fivem_internal',action:'reset-device',mode:'reuse'});
 assert.equal(r.awaitingNewDevice,false);assert.equal(r.sessionsInvalidated,true);
 assert.deepEqual(db.calls.find(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts SET')).args,[17,'reuse']);
});
test('default reset releases both the current device and any previous block',async()=>{
 const resetDb=mock(async sql=>{
  if(sql.startsWith('SELECT k.id'))return {rowCount:1,rows:[{id:2,account_id:17}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET'))return {rowCount:1,rows:[{hwid_bound:false,awaiting_new_device:false,device_reset_at:'2026-12-16T00:00:00Z'}]};
  return {rowCount:1,rows:[]};
 });
 const reset=await adminAction(resetDb,{id:2,product:'fivem_internal',action:'reset-device'});
 assert.equal(reset.ok,true);
 assert.equal(reset.mode,'reuse');
 assert.equal(reset.awaitingNewDevice,false);
 assert.deepEqual(resetDb.calls.find(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts SET')).args,[17,'reuse']);

 // The PC whose HWID was previously bound must be allowed to win the next login.
 const loginDb=mock(async sql=>{
  if(sql.startsWith('SELECT a.id'))return {rowCount:1,rows:[{
   id:17,password_hash:digestPassword(user.password),hwid_hash:null,blocked_hwid_hash:null,
   session_generation:4,key_id:2,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'
  }]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET last_login_at'))return {rowCount:1,rows:[{hwid_hash:sha(user.device),session_generation:4}]};
  return {rowCount:1,rows:[]};
 });
 const auth=await login(loginDb,'fivem_internal',user,secret);
 assert.equal(auth.ok,true);
 assert.equal(checkToken(auth.accessToken,secret).gen,4);
 assert.deepEqual(loginDb.calls.find(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts SET last_login_at')).args,[17,sha(user.device)]);
});
test('removed device cannot claim an unbound transferred account',async()=>{
 const db=mock(async sql=>sql.startsWith('SELECT a.id')?{rowCount:1,rows:[{id:17,password_hash:digestPassword(user.password),hwid_hash:null,blocked_hwid_hash:sha(user.device),session_generation:3,key_id:2,expires_at:'2099-01-01T00:00:00Z'}]}:{rowCount:0,rows:[]});
 await assert.rejects(login(db,'fivem_internal',user,secret),e=>e.code==='DEVICE_REPLACED');
 assert.equal(db.calls.filter(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts')).length,0);
});
test('new device binds and gets the current generation',async()=>{
 const next={...user,device:'987654ab'.repeat(8)};
 const db=mock(async sql=>{
  if(sql.startsWith('SELECT a.id'))return {rowCount:1,rows:[{id:17,password_hash:digestPassword(user.password),hwid_hash:null,blocked_hwid_hash:sha(user.device),session_generation:3,key_id:2,expires_at:'2099-01-01T00:00:00Z'}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts'))return {rowCount:1,rows:[{hwid_hash:sha(next.device),session_generation:3}]};
  return {rowCount:1,rows:[]};
 });
 const r=await login(db,'fivem_internal',next,secret);
 assert.equal(checkToken(r.accessToken,secret).gen,3);
 assert.match(db.calls.find(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts')).sql,/blocked_hwid_hash IS DISTINCT FROM \$2/);
});
test('session issued before transfer fails but a fresh session works',async()=>{
 const db=mock(async sql=>sql.startsWith('SELECT id,expires_at')?{rowCount:1,rows:[{id:2,expires_at:'2099-01-01T00:00:00Z',revoked_at:null,session_generation:2}]}:{rowCount:0,rows:[]});
 const old=token({aid:17,kid:2,product:'fivem_internal',gen:1,exp:Date.now()+60000},secret);
 await assert.rejects(validateSession(db,'fivem_internal',old,secret),e=>e.code==='INVALID_SESSION');
 const fresh=token({aid:17,kid:2,product:'fivem_internal',gen:2,exp:Date.now()+60000},secret);
 assert.equal((await validateSession(db,'fivem_internal',fresh,secret)).ok,true);
});
test('UI and migration expose transfer state',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const schema=await readFile(new URL('../sql/001_hub.sql',import.meta.url),'utf8');
 assert.match(html,/id="account-reuse-hwid"/);
 assert.match(js,/Aguardando novo PC/);
 assert.match(js,/Conferir status atualizado/);
 assert.match(schema,/blocked_hwid_hash/);
 assert.match(schema,/session_generation/);
});
