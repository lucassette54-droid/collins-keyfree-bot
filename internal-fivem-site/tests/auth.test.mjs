import test from 'node:test';
import assert from 'node:assert/strict';
import {registerInternal,loginInternal,ApiError} from '../src/auth.mjs';
import {hashKey} from '../src/security.mjs';

const device='b'.repeat(64);
const key='INT-12345678-90ABCDEF-12345678-90ABCDEF-12345678';
function mockPool({product='fivem',label='INTERNAL FIVEM',legacy=false,expiresAt=null,revoked=false}={}) {
  const state={queries:[],accounts:new Map(),expiry:expiresAt,created:false};
  const license={id:'18',product,label,expires_at:expiresAt,revoked_at:revoked?'2026-01-01':null,duration_interval:'1 hour'};
  const run=async(sql,params=[])=>{
    state.queries.push({sql,params});
    if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK')return {rowCount:0,rows:[]};
    if(sql.includes('WHERE l.key_hash=$1 FOR UPDATE OF l')){
      if(params[0]!==hashKey(key))return {rowCount:0,rows:[]};
      return {rowCount:1,rows:[license]};
    }
    if(sql.includes('AS internal_used'))return {rowCount:1,rows:[{internal_used:state.created,legacy_used:legacy,other_reserved:false}]};
    if(sql.includes('INSERT INTO internal_key_private.accounts')){
      const [username,password_hash,device_hash,license_id]=params;
      if(state.accounts.has(username)) {const error=Error('Unique violation');error.code='23505';throw error;}
      state.accounts.set(username,{id:1,username,password_hash,device_hash,license_id});
      state.created=true;
      state.expiry=new Date(Date.now()+3600_000).toISOString();
      return {rowCount:1,rows:[{username,license_id}]};
    }
    if(sql.includes('SELECT expires_at FROM collins_private.licenses'))return {rowCount:1,rows:[{expires_at:state.expiry}]};
    if(sql.includes('FROM internal_key_private.accounts a')){
      const account=state.accounts.get(params[0]);
      return account?{rowCount:1,rows:[{...account,product,label,revoked_at:license.revoked_at,expires_at:state.expiry}]}:{rowCount:0,rows:[]};
    }
    if(sql.includes('UPDATE internal_key_private.accounts SET last_login'))return {rowCount:1,rows:[]};
    throw Error('Unexpected SQL:'+sql.slice(0,70));
  };
  return {state,query:run,connect:async()=>({query:run,release(){}})};
}
const payload={username:'Teste_FiveM',password:'senha-Complexa-123',device,key};
const rejects=async(promise,status,code)=>assert.rejects(promise,error=>error instanceof ApiError&&error.status===status&&error.code===code);

test('registra Internal, ativa somente na inscrição, e faz login compatível com loader',async()=>{
  const db=mockPool();
  const registered=await registerInternal(db,payload);
  assert.equal(registered.ok,true);
  assert.equal(registered.product,'internal_fivem');
  assert.ok(new Date(registered.expiresAt)>new Date());
  assert.equal(db.state.queries.some(q=>q.sql==='COMMIT'),true);
  const logged=await loginInternal(db,{username:'TESTE_FIVEM',password:payload.password,device});
  assert.equal(logged.ok,true);
  assert.equal(logged.product,'internal_fivem');
  assert.equal(logged.expiresAt,registered.expiresAt);
});
test('rejeita key External identificada por label, mesmo com product=fivem',async()=>{
  for(const type of [{product:'fivem',label:'EXTERNAL FIVEM - FREE'},{product:'external',label:'INTERNAL FIVEM'},{product:'freefire',label:'INTERNAL'}]){
    const db=mockPool(type);
    await rejects(registerInternal(db,payload),409,'KEY_NOT_INTERNAL');
    assert.ok(db.state.queries.some(q=>q.sql==='ROLLBACK'));
    assert.ok(!db.state.queries.some(q=>q.sql.includes('INSERT INTO internal_key_private.accounts')));
  }
});
test('não reutiliza key vinculada à conta antiga e não aceita key revogada',async()=>{
  await rejects(registerInternal(mockPool({legacy:true}),payload),409,'KEY_ALREADY_USED');
  await rejects(registerInternal(mockPool({revoked:true}),payload),409,'KEY_UNAVAILABLE');
});
test('login com senha ou dispositivo errado é negado',async()=>{
  const db=mockPool();
  await registerInternal(db,payload);
  await rejects(loginInternal(db,{username:payload.username,password:'wrong-pass',device}),401,'INVALID_CREDENTIALS');
  await rejects(loginInternal(db,{username:payload.username,password:payload.password,device:'c'.repeat(64)}),401,'INVALID_CREDENTIALS');
  const externalDb=mockPool({label:'EXTERNAL FIVEM'});
  await rejects(loginInternal(externalDb,{username:'unknown',password:'abc',device}),401,'INVALID_CREDENTIALS');
});
test('rejeita cadastro sem hash do dispositivo ou senha forte',async()=>{
  await rejects(registerInternal(mockPool(),{...payload,device:'abc'}),400,'DEVICE_REQUIRED');
  await rejects(registerInternal(mockPool(),{...payload,password:'1234'}),400,'WEAK_PASSWORD');
});
