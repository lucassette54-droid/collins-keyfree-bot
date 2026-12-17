import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {inspectBackup,copyBackupToD1} from "../cloudflare/migration.mjs";
import {onRequest} from "../functions/api/admin/migration.js";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const source="1".repeat(64),dest="2".repeat(64);
const b64=u=>Buffer.from(u).toString("base64url");
async function seal(plain,secret,asKey=false){
 const key=await crypto.subtle.importKey("raw",Buffer.from(secret,"hex"),"AES-GCM",false,["encrypt"]);
 const nonce=crypto.getRandomValues(new Uint8Array(12));
 const data=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},key,new TextEncoder().encode(plain)));
 if(asKey)return [b64(nonce),b64(data.slice(-16)),b64(data.slice(0,-16))].join(".");
 return {format:"collins-encrypted-v1",nonce:b64(nonce),tag:b64(data.slice(-16)),payload:b64(data.slice(0,-16))};
}
async function fixture(withAccount=false,full=false,idsAsText=false){
 const clear="COLL-"+"A".repeat(32);
 const hash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(clear))).toString("hex");
 const row={id:1,product:"spoofer_rob_run",key_hash:hash,key_ciphertext:await seal(clear,source,true),label:"Real",duration_seconds:3600,batch_id:null,issued_duration_seconds:3600,created_at:"2026-12-15T00:00:00.000Z",activated_at:null,expires_at:null,revoked_at:null,last_login_at:null};
 const account={id:1,product:"spoofer_rob_run",key_id:1,username:"example",password_hash:"hashed",hwid_hash:"hashed-hwid",created_at:"2026-12-15T00:00:00Z",last_login_at:null};
 if(full)Object.assign(account,{blocked_hwid_hash:"old-hwid",device_reset_at:"2026-12-16T00:00:00Z",session_generation:3});
 if(idsAsText){row.id="1";account.id="1";account.key_id="1";account.session_generation="3";}
 const snapshot={format:full?"collins-license-snapshot-v2":"collins-license-snapshot-v1",createdAt:"2026-12-17T00:00:00.000Z",rows:{keys:[row],accounts:withAccount?[account]:[],reset_requests:[],audit:[]}};
 return seal(JSON.stringify(snapshot),source);
}
test("encrypted backup preflight verifies key counts without exposing secrets",async()=>{
 const b=await fixture(),r=await inspectBackup(b,source);
 assert.equal(r.counts.keys,1);assert.equal(r.counts.accounts,0);assert.equal(r.accountsCanCopy,true);
});
test("wrong secret fails closed",async()=>{
 const backup=await fixture();
 await assert.rejects(()=>inspectBackup(backup,"3".repeat(64)),{code:"BACKUP_DECRYPT_FAILED"});
});
test("legacy snapshot with accounts blocks migration to protect HWID resets",async()=>{
 const r=await inspectBackup(await fixture(true),source);
 assert.equal(r.accountsCanCopy,false);
 await assert.rejects(()=>copyBackupToD1({MIGRATION_ENABLED:"yes"},r),{code:"BACKUP_V1_MISSING_ACCOUNT_SECURITY_FIELDS"});
});
test("staging-only D1 import encrypts keys with destination secret",async()=>{
 const inspection=await inspectBackup(await fixture(),source),queries=[];
 const DB={prepare(sql){return {sql,bind(...params){this.params=params;return this;},async first(){return sql.includes("SELECT (SELECT")?{keys:0,accounts:0,resets:0,audit:0}:{n:1}}}},async batch(rows){queries.push(...rows);return []}};
 const out=await copyBackupToD1({DB,KEY_ENC_SECRET:dest,MIGRATION_SOURCE_KEY:source,MIGRATION_ENABLED:"yes"},inspection);
 assert.equal(out.counts.keys,1);
 assert.equal(queries.length,3);
 assert.match(queries[0].sql,/INSERT INTO keys/);
 const original=inspection.snapshot.rows.keys[0].key_ciphertext;
 assert.notEqual(queries[0].params[3],original,"re-encrypted at destination");
});
test("import endpoint rejects unauthenticated upload",async()=>{
 const request=new Request("https://example.pages.dev/api/admin/migration",{method:"POST",headers:{"content-type":"application/json","origin":"https://example.pages.dev"},body:JSON.stringify({action:"preview",backup:{}})});
 const r=await onRequest({request,env:{DB:{}}});
 assert.equal(r.status,401);
 assert.equal((await r.json()).error,"ADMIN_LOGIN_REQUIRED");
});

test("full v2 snapshot preserves activated-account HWID security metadata in D1",async()=>{
 const inspection=await inspectBackup(await fixture(true,true),source);
 assert.equal(inspection.accountsCanCopy,true);
 assert.equal(inspection.counts.accounts,1);
 const queries=[];
 const DB={prepare(sql){return {sql,bind(...params){this.params=params;return this;},async first(){return sql.includes("SELECT (SELECT")?{keys:0,accounts:0,resets:0,audit:0}:{n:1}}}},async batch(rows){queries.push(...rows);return []}};
 const result=await copyBackupToD1({DB,KEY_ENC_SECRET:dest,MIGRATION_SOURCE_KEY:source,MIGRATION_ENABLED:"yes"},inspection);
 assert.equal(result.counts.accounts,1);
 const accounts=queries.find(q=>q.sql.startsWith("INSERT INTO accounts"));
 assert.ok(accounts,"full export includes accounts");
 assert.match(accounts.sql,/session_generation/);
 assert.ok(accounts.params.includes(3));
 assert.ok(accounts.params.includes("old-hwid"));
});

test("Render pg bigint IDs serialized as numeric strings remain valid",async()=>{
 const inspection=await inspectBackup(await fixture(true,true,true),source);
 assert.equal(inspection.accountsCanCopy,true);
 assert.equal(inspection.snapshot.rows.keys[0].id,"1");
 assert.equal(inspection.snapshot.rows.accounts[0].key_id,"1");
});
