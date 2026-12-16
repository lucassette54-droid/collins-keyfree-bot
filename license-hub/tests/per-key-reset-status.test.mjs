import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {adminAction} from '../server.mjs';

test('Sem uso appears for unused and reset keys, without hiding expiry or revocation',async()=>{
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const expression=js.match(/const keyStatus=\(k\)=>([^\n;]+);/)?.[1];
 assert.ok(expression,'keyStatus must be declared');
 const status=runInNewContext('(k)=>'+expression);
 const base={activated_at:'2026-12-09T00:00:00Z',expires_at:'2099-01-01T00:00:00Z',revoked_at:null,hwid_bound:true};
 assert.equal(status(base),'active');
 assert.equal(status({...base,hwid_bound:false}),'unactivated','reset HWID should show Sem uso');
 assert.equal(status({...base,activated_at:null,hwid_bound:false}),'unactivated','never used key should show Sem uso');
 assert.equal(status({...base,hwid_bound:false,expires_at:'2000-01-01T00:00:00Z'}),'expired','expired remains expired');
 assert.equal(status({...base,hwid_bound:false,revoked_at:'2026-12-10T00:00:00Z'}),'revoked','revocation takes precedence');
 assert.match(js,/unactivated:'Sem uso'/);
});

test('every license row reset releases any PC, including an old blocked PC',async()=>{
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const css=await readFile(new URL('../public/admin.css',import.meta.url),'utf8');
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 assert.match(js,/const resetBtn=node\('button','quick-device-reset'\)/);
 assert.match(js,/resetBtn\.addEventListener\('click',\(\)=>resetKeyDevice\(k\)\)/);
 assert.match(js,/function resetKeyDevice\(k\)\{[\s\S]*?performKeyAction\(k,'reset-device',\{mode:'reuse'\}/);
 assert.match(js,/resetBtn\.disabled=!k\.username\|\|\(!k\.hwid_bound&&!k\.awaiting_new_device\)/);
 assert.match(js,/Redefinir dispositivo • liberar qualquer PC/);
 assert.match(server,/async function resetLinkedDevice\(db,accountId,mode='reuse'\)/);
 assert.match(server,/resetLinkedDevice\(db,row\.account_id,b\.mode\|\|'reuse'\)/);
 assert.match(server,/blocked_hwid_hash=CASE WHEN \$2='switch' THEN COALESCE\(hwid_hash,blocked_hwid_hash\) ELSE NULL END/);
 assert.match(html,/id="account-reset-hwid">Redefinir dispositivo • liberar qualquer PC/);
 assert.match(html,/id="account-reuse-hwid">Trocar de PC • bloquear anterior/);
 for(const product of ['roblox_remote','freefire','fivem_internal','fivem_external','fivem_paid','freefire_external'])assert.ok(html.includes('data-product="'+product+'"'),product);
 assert.match(html,/value="unactivated">Sem uso/);
 assert.match(css,/\.row-actions \.quick-device-reset/);
});

test('reset clears device but preserves the key activation and expiry',async()=>{
 const statements=[];
 const query=async(sql,args=[])=>{
  statements.push({sql,args});
  if(sql.startsWith('SELECT k.id'))return {rowCount:1,rows:[{id:2,account_id:13}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET'))return {rowCount:1,rows:[{hwid_bound:false,awaiting_new_device:false,device_reset_at:'2026-12-10T00:00:00Z',session_generation:2}]};
  return {rowCount:1,rows:[]};
 };
 const db={query,connect:async()=>({query,release(){}})};
 const result=await adminAction(db,{product:'fivem_internal',id:2,action:'reset-device',mode:'reuse'});
 assert.equal(result.hwidBound,false);
 assert.equal(result.awaitingNewDevice,false);
 assert.equal(result.sessionsInvalidated,true);
 assert.equal(statements.at(-1).sql,'COMMIT');
 assert.deepEqual(statements.find(x=>x.sql.startsWith('UPDATE collins_hub_private.accounts SET')).args,[13,'reuse']);
 assert.ok(!statements.some(x=>/UPDATE collins_hub_private.keys SET (activated_at|expires_at|duration_seconds)/.test(x.sql)));
});
