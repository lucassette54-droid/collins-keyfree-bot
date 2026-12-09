import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSubscriptionScreenshot,visualStatusLabel,VISUAL_STATUSES} from '../proof.mjs';
import {readFile} from 'node:fs/promises';

const image=Buffer.from('fake-image-for-test');
function stub(output){
  let seen=null;
  return {
    get called(){return seen;},
    fetcher:async(_url,params)=>{
      seen=JSON.parse(params.body);
      return {ok:true,json:async()=>({output_text:output})};
    }
  };
}
test('checker marca verde somente quando o print parece mostrar Inscrito',async()=>{
  const mock=stub('VISUAL_MATCH');
  const result=await analyzeSubscriptionScreenshot({bytes:image,mimeType:'image/png',apiKey:'local-test-key',fetcher:mock.fetcher});
  assert.equal(result,'visual_match');
  assert.equal(mock.called.store,false);
  assert.equal(mock.called.input[0].content[1].type,'input_image');
  assert.match(visualStatusLabel(result),/✅/);
});
test('não marca verde para print sem inscrição, duvidoso ou resposta inesperada',async()=>{
  for(const [reply,expected] of [['NOT_SUBSCRIBED','not_subscribed'],['UNCERTAIN','uncertain'],['qualquer texto','uncertain']]){
    assert.equal(await analyzeSubscriptionScreenshot({bytes:image,mimeType:'image/png',apiKey:'test',fetcher:stub(reply).fetcher}),expected);
  }
  assert.ok(VISUAL_STATUSES.includes('unavailable'));
  assert.doesNotMatch(visualStatusLabel('not_subscribed'),/✅/);
});
test('sem credencial ou imagem válida, só revisão manual e nunca confirmação fictícia',async()=>{
  let requests=0;
  const fetcher=async()=>{requests++;return {ok:true,json:async()=>({output_text:'VISUAL_MATCH'})}};
  for(const input of [
    {bytes:image,mimeType:'image/png',apiKey:''},
    {bytes:Buffer.alloc(0),mimeType:'image/png',apiKey:'test'},
    {bytes:image,mimeType:'text/plain',apiKey:'test'},
  ]){
    assert.equal(await analyzeSubscriptionScreenshot({...input,fetcher}),'unavailable');
  }
  assert.equal(requests,0);
});
test('falha na API não concede confirmação automática',async()=>{
  const rejected=async()=>{throw Error('network unavailable')};
  assert.equal(await analyzeSubscriptionScreenshot({bytes:image,mimeType:'image/png',apiKey:'test',fetcher:rejected}),'unavailable');
  const response=async()=>({ok:false});
  assert.equal(await analyzeSubscriptionScreenshot({bytes:image,mimeType:'image/png',apiKey:'test',fetcher:response}),'unavailable');
});
test('index tem diagnóstico de acesso e confirmação verde só após revisão da equipe',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes("setName('meu-acesso')"));
  assert.ok(source.includes("setName('corrigir-meu-acesso')"));
  assert.ok(source.includes('await grantAccess(OWNER_ID)'));
  assert.ok(source.includes('const visuallyValid=visual===\'visual_match\''));
  assert.ok(source.includes("setTitle('✅ ACESSO APROVADO PELA EQUIPE')"));
  assert.ok(source.includes('visualStatusLabel(r.visual_check)'));
  assert.ok(source.includes("client.on('messageCreate'"));
  assert.ok(source.includes("GatewayIntentBits.MessageContent"));
  assert.ok(source.includes("OPENAI_API_KEY"));
  assert.ok(source.includes("i.channel?.name!=='liberar-acesso'"));
});
