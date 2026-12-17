import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createHandler} from '../server.mjs';
import {digestPassword,sha,token} from '../security.mjs';

const scope='spoofer_rob_run';
const secret='spoofer-rob-run-server-secret-at-least-32-chars';
const identity={username:'licenciado',password:'senha-forte-123',
  device:'a4'.repeat(32)};
const challenge='ca'.repeat(32);
const pair=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1',
  privateKeyEncoding:{type:'pkcs8',format:'pem'},
  publicKeyEncoding:{type:'spki',format:'pem'}});
const session=token({aid:8,kid:42,product:scope,gen:5,exp:Date.now()+10*60_000},secret);

function pool({revoked=false}={}){
 const q=async(sql,args=[])=>{
   if(sql.startsWith('SELECT a.id,a.password_hash'))
     return {rowCount:1,rows:[{id:8,key_id:42,password_hash:digestPassword(identity.password),
       hwid_hash:sha(identity.device),blocked_hwid_hash:null,
       session_generation:5,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
   if(sql.startsWith('UPDATE collins_hub_private.accounts SET last_login_at'))
     return {rowCount:1,rows:[{hwid_hash:sha(identity.device),session_generation:5}]};
   if(sql.includes('FROM collins_hub_private.keys WHERE id=$1 AND product=$2'))
     return {rowCount:1,rows:[{id:42,revoked_at:revoked?'2026-12-10T00:00:00Z':null,
       expires_at:'2099-01-01T00:00:00Z',session_generation:5}]};
   return {rowCount:1,rows:[]};
 };
 return {query:q,connect:async()=>({query:q,release(){}})};
}
function call(handler,path,data,ip='127.0.0.64'){
 return new Promise(resolve=>{
   const req={method:'POST',url:path,headers:{host:'localhost','content-type':'application/json'},
     socket:{remoteAddress:ip},
     async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(data));}};
   const res={setHeader(){},writeHead(status){this.status=status;},end(body){
     resolve({status:this.status,body:body?JSON.parse(String(body)):null});}};
   handler(req,res);
 });
}
function verify(response,expected){
 assert.equal(response.status,200,JSON.stringify(response.body));
 const b=response.body;
 assert.equal(b.product,scope);
 assert.match(b.signature,/^[0-9a-f]{128}$/);
 assert.equal(b.signatureFormat,'ieee-p1363');
 assert.ok(crypto.verify('sha256',Buffer.from(b.signedPayload),
   {key:pair.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(b.signature,'hex')));
 const payload=JSON.parse(b.signedPayload);
 assert.equal(payload.product,scope);
 assert.equal(payload.challenge,challenge);
 assert.equal(payload.v,1);
 assert.deepEqual(Object.keys(payload),expected);
 return payload;
}

test('SPOOFER ROB RUN signed login is tied to challenge and license scope',async()=>{
 const h=createHandler(pool(),{scope,authSecret:secret,licenseSigningKey:pair.privateKey});
 const r=await call(h,'/v2/login',{...identity,challenge});
 const p=verify(r,['v','product','keyId','expiresAt','challenge','session']);
 assert.equal(p.keyId,42);
 assert.ok(p.session);
 assert.notEqual(p.challenge,'fb'.repeat(32));
});

test('signed validation checks session status on server and signs its hash',async()=>{
 const h=createHandler(pool(),{scope,authSecret:secret,licenseSigningKey:pair.privateKey});
 const r=await call(h,'/v2/validate',{session,challenge},'127.0.0.65');
 const p=verify(r,['v','product','expiresAt','challenge','sessionSha256']);
 assert.equal(p.sessionSha256,sha(session));
 const forged=JSON.stringify({...p,product:'roblox_remote'});
 assert.equal(crypto.verify('sha256',Buffer.from(forged),
   {key:pair.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(r.body.signature,'hex')),false);
});

test('signed validation refuses expired or revoked session',async()=>{
 const h=createHandler(pool({revoked:true}),{scope,authSecret:secret,licenseSigningKey:pair.privateKey});
 const r=await call(h,'/v2/validate',{session,challenge},'127.0.0.66');
 assert.equal(r.status,403);
 assert.ok(!r.body.signature);
});

test('signed validation refuses a session belonging to a different product',async()=>{
 const wrong=token({aid:8,kid:42,product:'roblox_remote',gen:5,exp:Date.now()+60000},secret);
 const h=createHandler(pool(),{scope,authSecret:secret,licenseSigningKey:pair.privateKey});
 const r=await call(h,'/v2/validate',{session:wrong,challenge},'127.0.0.67');
 assert.equal(r.status,401);
});

test('signed validation rejects missing challenge',async()=>{
 const h=createHandler(pool(),{scope,authSecret:secret,licenseSigningKey:pair.privateKey});
 const r=await call(h,'/v2/validate',{session},'127.0.0.68');
 assert.equal(r.status,400);
});
