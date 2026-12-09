import test from 'node:test';
import assert from 'node:assert/strict';
import {BOT_NOTICE_TTL_MS,sweepBotNotices} from '../message-cleanup.mjs';

const BOT='111111111111111111',USER='222222222222222222';
function msg(id,{owner=BOT,age=30_000,permanent=false,throws=false,now=100_000}={}){
  const item={id,author:{id:owner},createdTimestamp:now-age,components:permanent?[{components:[{customId:'collins_generate_key_v1'}]}]:[],deleted:0};
  item.delete=async()=>{if(throws)throw Error('Forbidden');item.deleted++};
  return item;
}
function channel(items){
  const received=[];
  return {received,messages:{fetch:async opts=>{
    received.push(opts);
    return new Map(items.map(m=>[m.id,m]));
  }}};
}
const isPanel=m=>m.components.some(r=>r.components.some(c=>c.customId==='collins_generate_key_v1'));

test('limpa mensagem própria de 30 segundos, não foto de usuário ou painel fixo',async()=>{
  const old=msg('1'),userPhoto=msg('2',{owner:USER}),panel=msg('3',{permanent:true}),fresh=msg('4',{age:5_000});
  const c=channel([old,userPhoto,panel,fresh]);
  const r=await sweepBotNotices({channel:c,botId:BOT,isPermanent:isPanel,now:100_000});
  assert.deepEqual(r,{scanned:4,deleted:1});
  assert.equal(old.deleted,1);
  assert.equal(userPhoto.deleted,0);
  assert.equal(panel.deleted,0);
  assert.equal(fresh.deleted,0);
  assert.equal(BOT_NOTICE_TTL_MS,15_000);
});
test('reboot não impede apagar recado antigo que ficou no canal',async()=>{
  const old=msg('1',{age:90_000});
  const r=await sweepBotNotices({channel:channel([old]),botId:BOT,isPermanent:isPanel,now:100_000});
  assert.equal(r.deleted,1);
  assert.equal(old.deleted,1);
});
test('falha ao deletar um recado não interrompe os outros',async()=>{
  const blocked=msg('1',{throws:true}),ok=msg('2');
  let errors=0;
  const r=await sweepBotNotices({channel:channel([blocked,ok]),botId:BOT,isPermanent:isPanel,now:100_000,onDeleteError:()=>errors++});
  assert.equal(errors,1);assert.equal(r.deleted,1);assert.equal(ok.deleted,1);
});
test('respeita canal sem histórico e só percorre a quantidade de páginas selecionada',async()=>{
  assert.deepEqual(await sweepBotNotices({channel:{},botId:BOT}),{scanned:0,deleted:0});
  const old=msg('999');
  const c=channel([old]);
  await sweepBotNotices({channel:c,botId:BOT,pages:5,now:100_000});
  assert.equal(c.received.length,1);
});
