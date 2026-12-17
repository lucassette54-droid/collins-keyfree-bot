import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import crypto from 'node:crypto';
import {products,newKey,normalizeKey,digestPassword,verifyPassword,encrypt,decrypt,token,checkToken} from '../security.mjs';
import {register,login,Failure} from '../auth.mjs';
import {createHandler,issueKeys,adminAction} from '../server.mjs';
const secret='af'.repeat(32),auth='this-is-an-independent-auth-secret-for-tests-only';
const user={username:'test_user',password:'long-password-123',device:'deadbeef'.repeat(8),key:'COLL-'+'A'.repeat(32)};
function mock(queries){const statements=[];const q=async(sql,args=[])=>{statements.push({sql,args});return queries(sql,args);};return {statements,connect:async()=>({query:q,release(){}}),query:q};}
test('seven products are distinct and new keys validate format',()=>{assert.equal(new Set(products).size,7);assert.ok(products.includes('spoofer_rob_run'));assert.ok(normalizeKey(newKey()));assert.equal(normalizeKey('COLL-REUSED_EXTERNAL'),null)});
test('scrypt hash and AES GCM roundtrip without exposing password or keys in source',()=>{const p=digestPassword('secret-password-99');assert.ok(verifyPassword('secret-password-99',p));assert.ok(!verifyPassword('wrong-password',p));const e=encrypt(user.key,secret);assert.equal(decrypt(e,secret),user.key);assert.ok(!e.includes(user.key));});
test('a signed token is scoped to a game and expires',()=>{const t=token({product:'fivem_internal',exp:Date.now()+100000},auth);assert.equal(checkToken(t,auth).product,'fivem_internal');assert.equal(checkToken(t+'h',auth),null);assert.equal(checkToken(token({product:'freefire',exp:Date.now()-1},auth),auth),null);});
test('Internal registration checks product in SQL, refuses missing key from Internal even if it exists in External',async()=>{const db=mock(async(sql)=>{if(sql.startsWith('SELECT id,revoked_at'))return {rowCount:0,rows:[]};return {rowCount:0,rows:[]};});await assert.rejects(register(db,'fivem_internal',user,auth),e=>e.code==='KEY_UNAVAILABLE');assert.equal(db.statements.find(x=>x.sql.includes('key_hash=$2')).args[0],'fivem_internal');assert.equal(db.statements.at(-1).sql,'ROLLBACK');});
test('a new Internal key is activated only on registration, not issuance',async()=>{const db=mock(async(sql)=>{if(sql.startsWith('SELECT id,revoked_at'))return {rowCount:1,rows:[{id:12,revoked_at:null,activated_at:null}]};if(sql.includes('SELECT 1 FROM'))return {rowCount:0,rows:[]};if(sql.startsWith('INSERT INTO collins_hub_private.accounts'))return {rowCount:1,rows:[{id:5}]};if(sql.startsWith('UPDATE collins_hub_private.keys SET activated_at'))return {rowCount:1,rows:[{expires_at:'2027-01-01T00:00:00Z'}]};return {rowCount:1,rows:[]};});const r=await register(db,'fivem_internal',user,auth);assert.equal(r.ok,true);assert.ok(db.statements.some(x=>x.sql.includes("activated_at=now(),expires_at=now()+duration_seconds*interval '1 second'")));assert.equal(db.statements.at(-1).sql,'COMMIT');});
test('repeated activation with the same existing account is accepted after a device reset',async()=>{
 const pass=digestPassword(user.password),deviceHash=crypto.createHash('sha256').update(user.device).digest('hex');
 const db=mock(async(sql)=>{
  if(sql.startsWith('SELECT id,revoked_at'))return {rowCount:1,rows:[{id:12,revoked_at:null,activated_at:'2026-12-10T00:00:00Z'}]};
  if(sql.startsWith('SELECT id,password_hash FROM collins_hub_private.accounts'))return {rowCount:1,rows:[{id:5,password_hash:pass}]};
  if(sql.startsWith('SELECT a.id'))return {rowCount:1,rows:[{id:5,password_hash:pass,hwid_hash:null,blocked_hwid_hash:null,session_generation:2,key_id:12,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET last_login_at'))return {rowCount:1,rows:[{hwid_hash:deviceHash,session_generation:2}]};
  return {rowCount:1,rows:[]};
 });
 const result=await register(db,'fivem_internal',user,auth);
 assert.equal(result.ok,true);
 assert.equal(result.product,'fivem_internal');
 assert.ok(checkToken(result.accessToken,auth));
 assert.ok(db.statements.some(x=>x.sql==='COMMIT'));
 assert.ok(!db.statements.some(x=>x.sql.includes('SET activated_at=now()')),'must preserve the original activation and expiry');
});
test('repeated activation cannot transfer an activated key to another account',async()=>{
 const db=mock(async(sql)=>{
  if(sql.startsWith('SELECT id,revoked_at'))return {rowCount:1,rows:[{id:12,revoked_at:null,activated_at:'2026-12-10T00:00:00Z'}]};
  if(sql.startsWith('SELECT id,password_hash FROM collins_hub_private.accounts'))return {rowCount:0,rows:[]};
  return {rowCount:0,rows:[]};
 });
 await assert.rejects(register(db,'fivem_internal',user,auth),e=>e.code==='KEY_ALREADY_ACTIVATED');
 assert.equal(db.statements.at(-1).sql,'ROLLBACK');
});
test('Login never queries accounts of another product and requires HWID match',async()=>{const pass=digestPassword(user.password);const db=mock(async(sql)=>{if(sql.startsWith('SELECT a.id'))return {rowCount:1,rows:[{id:5,password_hash:pass,hwid_hash:crypto.createHash('sha256').update(user.device).digest('hex'),key_id:12,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};if(sql.startsWith('UPDATE collins_hub_private.accounts'))return {rowCount:1,rows:[{hwid_hash:crypto.createHash('sha256').update(user.device).digest('hex')}]};return {rowCount:1,rows:[]};});const r=await login(db,'fivem_internal',user,auth);assert.equal(r.ok,true);assert.equal(db.statements.find(x=>x.sql.startsWith('SELECT a.id')).args[0],'fivem_internal');assert.equal(checkToken(r.accessToken,auth).product,'fivem_internal');});
test('Reset HWID allows a verified password to bind a new device',async()=>{const pass=digestPassword(user.password);const db=mock(async sql=>sql.startsWith('SELECT a.id')?{rowCount:1,rows:[{id:5,password_hash:pass,hwid_hash:null,key_id:12,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]}:sql.startsWith('UPDATE collins_hub_private.accounts')?{rowCount:1,rows:[{hwid_hash:crypto.createHash('sha256').update(user.device).digest('hex')}]}:{rowCount:1,rows:[]});await login(db,'fivem_internal',user,auth);assert.ok(db.statements.some(x=>x.sql.includes('hwid_hash=COALESCE(hwid_hash,$2)')));});
test('admin issuance creates product-bound keys and stores encrypted payloads',async()=>{let counter=1;const db=mock(async(sql)=>sql.startsWith('INSERT INTO collins_hub_private.keys')?{rowCount:1,rows:[{id:counter++}]}:{rowCount:1,rows:[]});const r=await issueKeys(db,{product:'roblox_remote',count:2,label:'teste',hours:1},secret);assert.equal(r.keys.length,2);const inserts=db.statements.filter(x=>x.sql.startsWith('INSERT INTO collins_hub_private.keys'));assert.ok(inserts.every(x=>x.args[0]==='roblox_remote'));assert.ok(inserts.every(x=>!x.args[2].includes('COLL-')));assert.equal(db.statements.at(-1).sql,'COMMIT');});
test('admin action checks both id and product before editing keys',async()=>{const db=mock(async sql=>sql.startsWith('SELECT k.id')?{rowCount:0,rows:[]}:{rowCount:0,rows:[]});await assert.rejects(adminAction(db,{product:'fivem_internal',id:9,action:'revoke'}),e=>e.code==='NOT_FOUND');const q=db.statements.find(x=>x.sql.includes('FOR UPDATE OF k'));assert.deepEqual(q.args,[9,'fivem_internal']);});
test('admin site is inaccessible from game-scoped services and vice versa',async()=>{const mk=scope=>createHandler(null,{scope});function req(path){return {method:'GET',url:path,headers:{},socket:{remoteAddress:'local'}};}async function run(h,path){return await new Promise(resolve=>{const result={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,heads){this.status=status;this.headers={...this.headers,...heads};},end(body){resolve({status:this.status,body:String(body||'')});}};h(req(path),result);});}const internal=mk('fivem_internal'),admin=mk('admin');assert.equal((await run(internal,'/admin')).status,404);assert.equal((await run(admin,'/')).status,404);assert.equal((await run(internal,'/health')).status,200);assert.equal((await run(admin,'/health')).status,200);});
test('redesigned admin HTML has functional sections without embedded keys or secrets',async()=>{const h=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');assert.ok(h.includes('COLLINS'));for(const id of ['login-screen','view-overview','view-keys','view-accounts','view-resets','view-activity','view-tools','create-form','bulk-bar','detail-drawer','restore-file'])assert.ok(h.includes('id="'+id+'"'),id);assert.ok(!/COLL-[A-F0-9]{24,32}/.test(h));assert.ok(!h.includes('admin.js.download'));});
test('SQL has one key hash globally and account separation by product',async()=>{const sql=await readFile(new URL('../sql/001_hub.sql',import.meta.url),'utf8');assert.ok(sql.includes('key_hash text NOT NULL UNIQUE'));assert.ok(sql.includes('UNIQUE(product,username)'));assert.ok(sql.includes('REVOKE ALL ON SCHEMA'));});

test('competing HWID change does not get a valid login token',async()=>{const pass=digestPassword(user.password);const db=mock(async sql=>sql.startsWith('SELECT a.id')?{rowCount:1,rows:[{id:5,password_hash:pass,hwid_hash:null,key_id:12,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]}:sql.startsWith('UPDATE collins_hub_private.accounts')?{rowCount:1,rows:[{hwid_hash:'another-device'}]}:{rowCount:1,rows:[]});await assert.rejects(login(db,'fivem_internal',user,auth),e=>e.code==='hwid_mismatch');});

test('paid FiveM and external Free Fire cannot reuse the other products keys',async()=>{
 const db=mock(async sql=>sql.startsWith('SELECT id,revoked_at')?{rowCount:0,rows:[]}:{rowCount:0,rows:[]});
 await assert.rejects(register(db,'fivem_paid',user,auth),e=>e.code==='KEY_UNAVAILABLE');
 assert.equal(db.statements.find(x=>x.sql.includes('key_hash=$2')).args[0],'fivem_paid');
 await assert.rejects(register(db,'freefire_external',user,auth),e=>e.code==='KEY_UNAVAILABLE');
 assert.equal(db.statements.filter(x=>x.sql.includes('key_hash=$2')).at(-1).args[0],'freefire_external');
});
test('SQL retains original data and extends both product check constraints',async()=>{
 const sql=await readFile(new URL('../sql/001_hub.sql',import.meta.url),'utf8');
 assert.ok(sql.includes("'fivem_paid'"));
 assert.ok(sql.includes("'freefire_external'"));
 assert.ok(sql.includes("'spoofer_rob_run'"));
 assert.ok(sql.includes('DROP CONSTRAINT IF EXISTS keys_product_check'));
 assert.ok(sql.includes('DROP CONSTRAINT IF EXISTS accounts_product_check'));
 assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE/i);
});
