import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createHandler} from '../server.mjs';
import {digestPassword,sha} from '../security.mjs';

const authSecret='signed-login-v2-test-auth-secret-with-more-than-32-chars';
const user={username:'cliente01',password:'senha-forte-123',device:'1234abcd'.repeat(8)};
const challenge='ab'.repeat(32);

function makePool(){
 const statements=[];
 const passwordHash=digestPassword(user.password);
 const deviceHash=sha(user.device);
 const query=async(sql,args=[])=>{
  statements.push({sql,args});
  if(sql.startsWith('SELECT a.id,a.password_hash,a.hwid_hash,a.blocked_hwid_hash'))
   return {rowCount:1,rows:[{id:19,password_hash:passwordHash,hwid_hash:deviceHash,blocked_hwid_hash:null,session_generation:7,key_id:42,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
  if(sql.startsWith('UPDATE collins_hub_private.accounts SET last_login_at'))
   return {rowCount:1,rows:[{hwid_hash:deviceHash,session_generation:7}]};
  return {rowCount:1,rows:[]};
 };
 return {pool:{query,connect:async()=>({query,release(){}})},statements};
}
function request(handler,method,path,body,ip='127.0.0.41'){
 return new Promise(resolve=>{
  const req={method,url:path,headers:{host:'localhost','content-type':'application/json'},socket:{remoteAddress:ip},
   async *[Symbol.asyncIterator](){if(body!==undefined)yield Buffer.from(JSON.stringify(body));}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,headers={}){this.status=status;Object.assign(this.headers,headers);},end(raw){resolve({status:this.status,body:raw?JSON.parse(String(raw)):null});}};
  handler(req,res);
 });
}
function keyPair(){
 return crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1',privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
}

test('v2 login signs the exact server payload with a P-256 IEEE-P1363 signature',async()=>{
 const pair=keyPair();
 const {pool,statements}=makePool();
 const handler=createHandler(pool,{scope:'fivem_internal',authSecret,licenseSigningKey:pair.privateKey});
 const response=await request(handler,'POST','/v2/login',{...user,challenge});
 assert.equal(response.status,200,JSON.stringify(response.body));
 const body=response.body;
 assert.equal(body.ok,true);
 assert.equal(body.signatureAlgorithm,'ECDSA-P256-SHA256');
 assert.equal(body.signatureFormat,'ieee-p1363');
 assert.match(body.signature,/^[a-f0-9]{128}$/);
 const payload=JSON.parse(body.signedPayload);
 assert.deepEqual(payload,{v:1,product:'fivem_internal',keyId:42,expiresAt:'2099-01-01T00:00:00.000Z',challenge,session:body.session});
 assert.equal(crypto.verify('sha256',Buffer.from(body.signedPayload,'utf8'),{key:pair.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(body.signature,'hex')),true);
 assert.ok(statements.some(x=>x.sql.startsWith('SELECT a.id,a.password_hash,a.hwid_hash,a.blocked_hwid_hash')));
});

test('v2 signing accepts Render secrets containing literal escaped PEM newlines',async()=>{
 const pair=keyPair();
 const escaped=pair.privateKey.replace(/\n/g,'\\n');
 const {pool}=makePool();
 const handler=createHandler(pool,{scope:'fivem_internal',authSecret,licenseSigningKey:escaped});
 const response=await request(handler,'POST','/v2/login',{...user,challenge},'127.0.0.42');
 assert.equal(response.status,200,JSON.stringify(response.body));
 assert.equal(crypto.verify('sha256',Buffer.from(response.body.signedPayload,'utf8'),{key:pair.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(response.body.signature,'hex')),true);
});

test('public-key endpoint returns the public key derived from the configured signing secret',async()=>{
 const pair=keyPair();
 const {pool}=makePool();
 const handler=createHandler(pool,{scope:'fivem_internal',authSecret,licenseSigningKey:pair.privateKey});
 const response=await request(handler,'GET','/v2/public-key');
 assert.equal(response.status,200);
 assert.equal(response.body.ok,true);
 assert.equal(response.body.product,'fivem_internal');
 assert.equal(response.body.algorithm,'ECDSA-P256-SHA256');
 assert.equal(response.body.signatureFormat,'ieee-p1363');
 assert.equal(response.body.publicKey,pair.publicKey);
 assert.match(response.body.fingerprint,/^[a-f0-9]{64}$/);
});

test('v2 refuses a non-P-256 signing key with an explicit configuration error',async()=>{
 const pair=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 const {pool}=makePool();
 const handler=createHandler(pool,{scope:'fivem_internal',authSecret,licenseSigningKey:pair.privateKey});
 const response=await request(handler,'POST','/v2/login',{...user,challenge},'127.0.0.43');
 assert.equal(response.status,503);
 assert.equal(response.body.error,'SIGNING_KEY_INVALID');
 assert.match(response.body.message,/ECDSA P-256/);
});
