import test from 'node:test';
import assert from 'node:assert/strict';
import {validateIdentity,digestPassword,verifyPassword} from '../security.mjs';
import {register,login} from '../auth.mjs';

const key='COLL-'+'A'.repeat(32);
const device='client-12345678';

test('username supports accents, spaces, punctuation and non-Latin scripts',()=>{
 for(const name of ['x','José Silva','João #10!',"O'Brien",'用戶 名','🦊 player']){
  const id=validateIdentity({username:name,password:'!',device,key},true);
  assert.equal(id.username,name.trim().toLowerCase());
  assert.equal(id.password,'!');
 }
});

test('passwords allow any nonempty text, including a single character and symbols',()=>{
 for(const password of ['a',' ','!','*símbolos* 😎','  espaços  ', '🔒'.repeat(32),'a'.repeat(128)]){
  const identity=validateIdentity({username:'Usuário legal!?',password,device,key},true);
  assert.equal(identity.password,password);
  const hash=digestPassword(password);
  assert.equal(verifyPassword(password,hash),true);
  assert.equal(verifyPassword(password+'x',hash),false);
 }
});

test('blank usernames, empty passwords, control chars and excess lengths are rejected',()=>{
 const mk=(username,password)=>({username,password,device,key});
 for(const name of ['', ' ', '\t', '\n', 'u'.repeat(65),'abc\u0007def']){
  assert.throws(()=>validateIdentity(mk(name,'ok'),true),/INVALID_USERNAME/);
 }
 for(const pass of ['', 'x'.repeat(129),'\u0000']){
  assert.throws(()=>validateIdentity(mk('user',pass),true),/INVALID_PASSWORD/);
  assert.throws(()=>digestPassword(pass),/PASSWORD_LENGTH/);
 }
});

test('registration and login preserve flexible credentials across SQL parameters',async()=>{
 const username='joão #?!',password='x';
 const records=[];
 let storedHash='';
 const sql=async(query,args=[])=>{
  records.push({query,args});
  if(query.startsWith('SELECT id,revoked_at,activated_at'))return {rowCount:1,rows:[{id:8,activated_at:null,revoked_at:null}]};
  if(query.startsWith('SELECT 1 FROM'))return {rowCount:0,rows:[]};
  if(query.startsWith('INSERT INTO collins_hub_private.accounts')){storedHash=args[3];return {rowCount:1,rows:[{id:19}]};}
  if(query.startsWith('UPDATE collins_hub_private.keys SET activated_at'))return {rowCount:1,rows:[{expires_at:'2099-01-01T00:00:00Z'}]};
  if(query.startsWith('SELECT a.id'))return {rowCount:1,rows:[{id:19,password_hash:storedHash,hwid_hash:null,blocked_hwid_hash:null,session_generation:0,key_id:8,revoked_at:null,expires_at:'2099-01-01T00:00:00Z'}]};
  if(query.startsWith('UPDATE collins_hub_private.accounts SET'))return {rowCount:1,rows:[{hwid_hash:validateIdentity({username,password,device,key}).hwidHash,session_generation:0}]};
  return {rowCount:1,rows:[]};
 };
 const pool={query:sql,connect:async()=>({query:sql,release(){}})};
 const input={username:'João #?!',password,device,key};
 const secret='flexible-credentials-test-secret-123456789';
 const registered=await register(pool,'fivem_internal',input,secret);
 assert.equal(registered.ok,true);
 const logged=await login(pool,'fivem_internal',input,secret);
 assert.equal(logged.ok,true);
 assert.equal(logged.username,username);
 const inserted=records.find(s=>s.query.startsWith('INSERT INTO collins_hub_private.accounts'));
 assert.equal(inserted.args[2],username);
 assert.notEqual(inserted.args[3],password);
});
