import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSubscriptionScreenshot,analyzeSubscriptionEvidence,classifyVisualEvidence,
  visualStatusLabel,identityLabel,VISUAL_STATUSES,TARGET_CHANNEL_HANDLE
} from '../proof.mjs';
import {readFile} from 'node:fs/promises';

const image=Buffer.from('fake-image-for-test');
function evidence(overrides={}){
  return {state:'subscribed',channel_identity:'exact_handle',ui_language:'pt-BR',
    visible_button_text:'Inscrito',visual_cues:['@CollinsStore-t1r','canal Collins Store'],
    altered_or_ambiguous:false,confidence:0.95,reason:'O botão indica Inscrito.',...overrides};
}
function responses(...items){
  const requests=[];
  let count=0;
  return {requests,fetcher:async(url,options)=>{
    requests.push({url,options,payload:JSON.parse(options.body)});
    const value=items[count++]??items.at(-1);
    return typeof value==='function'?value(url,options):{ok:true,json:async()=>({
      output_text:typeof value==='string'?value:JSON.stringify(value)
    })};
  }};
}
function args(fetcher,overrides={}){
  return {bytes:image,mimeType:'image/png',apiKey:'test-key',fetcher,...overrides};
}
test('Português: botão Inscrito e handle exato retornam checker verde',async()=>{
  const mock=responses(evidence());
  const value=await analyzeSubscriptionEvidence(args(mock.fetcher));
  assert.equal(value.status,'visual_match');
  assert.equal(value.language,'pt-BR');
  assert.equal(value.review_passes,1);
  assert.match(visualStatusLabel(value.status),/✅/);
  assert.equal(mock.requests[0].payload.store,false);
  assert.equal(mock.requests[0].payload.text.format.type,'json_schema');
  assert.equal(mock.requests[0].payload.text.format.strict,true);
  assert.equal(mock.requests[0].payload.input[0].content[1].detail,'high');
  assert.equal(mock.requests[0].payload.input[0].content[1].type,'input_image');
  assert.ok(mock.requests[0].payload.input[0].content[0].text.includes('已订阅'));
  assert.ok(mock.requests[0].payload.input[0].content[0].text.includes('Abonniert'));
});
test('Inglês, japonês e nome de canal alterado podem ser interpretados',async()=>{
  for(const [language,button] of [['en','Subscribed'],['ja','登録済み'],['es','Suscrito']]){
    const mock=responses(evidence({ui_language:language,visible_button_text:button,
      visual_cues:['handle @CollinsStore-t1r','banner original']}));
    const result=await analyzeSubscriptionEvidence(args(mock.fetcher));
    assert.equal(result.status,'visual_match');
    assert.equal(result.button_text,button);
    assert.equal(result.language,language);
  }
  assert.equal(TARGET_CHANNEL_HANDLE,'@CollinsStore-t1r');
});
test('Nome alterado e handle invisível exigem branding forte e segunda análise consistente',async()=>{
  const alias=evidence({channel_identity:'strong_branding',ui_language:'fr',
    visible_button_text:'Abonné',confidence:0.99,
    visual_cues:['banner personalizado Collins','logotipo Collins Store']});
  const mock=responses(alias,{...alias,confidence:0.97});
  const result=await analyzeSubscriptionEvidence(args(mock.fetcher));
  assert.equal(result.status,'visual_match');
  assert.equal(result.review_passes,2);
  assert.equal(result.confidence,0.97);
  assert.equal(mock.requests.length,2);
  assert.equal(identityLabel(result.channel_identity),'Identificação visual de marca (nome pode variar)');
});
test('A segunda análise bloqueia falso verde em identidade ambígua',async()=>{
  const alias=evidence({channel_identity:'strong_branding',confidence:0.98,
    visual_cues:['banner','logotipo']});
  const mock=responses(alias,evidence({channel_identity:'other_channel',confidence:0.99}));
  const result=await analyzeSubscriptionEvidence(args(mock.fetcher));
  assert.equal(result.status,'uncertain');
  assert.equal(result.review_passes,2);
  const fail=responses(alias,()=>({ok:false}));
  assert.equal((await analyzeSubscriptionEvidence(args(fail.fetcher))).status,'uncertain');
});
test('Um nome/logo isolado ou canal diferente não recebe verde',()=>{
  assert.equal(classifyVisualEvidence({
    state:'subscribed',channel_identity:'strong_branding',confidence:0.99,
    button_text:'Abonniert',cues:['logo'],altered_or_ambiguous:false
  }),'uncertain');
  assert.equal(classifyVisualEvidence({
    state:'subscribed',channel_identity:'other_channel',confidence:0.99,
    button_text:'Subscribed',cues:['logo','banner'],altered_or_ambiguous:false
  }),'uncertain');
  assert.equal(classifyVisualEvidence({
    state:'subscribed',channel_identity:'exact_handle',confidence:0.99,
    button_text:'Inscrito',cues:['handle'],altered_or_ambiguous:true
  }),'uncertain');
});
test('Não inscrito em outro idioma retorna vermelho apenas com canal reconhecido',async()=>{
  const mock=responses(evidence({state:'not_subscribed',ui_language:'de',
    visible_button_text:'Abonnieren',confidence:0.99}));
  const result=await analyzeSubscriptionEvidence(args(mock.fetcher));
  assert.equal(result.status,'not_subscribed');
  assert.match(visualStatusLabel(result.status),/❌/);
  assert.equal((await analyzeSubscriptionEvidence(args(responses(evidence({
    state:'not_subscribed',channel_identity:'other_channel'
  })).fetcher))).status,'uncertain');
});
test('Baixa confiança e controle ilegível exigem revisão humana',async()=>{
  const mock=responses(evidence({state:'unknown',visible_button_text:'',confidence:0.5}));
  const result=await analyzeSubscriptionEvidence(args(mock.fetcher));
  assert.equal(result.status,'uncertain');
  assert.equal(result.needs_manual_review,true);
});
test('Sem credencial, sem imagem, erro de API e JSON inválido nunca inventam verde',async()=>{
  const mock=responses(evidence());
  for(const opts of [
    {apiKey:''},{bytes:Buffer.alloc(0)},{mimeType:'text/plain'}
  ]){
    const result=await analyzeSubscriptionEvidence(args(mock.fetcher,opts));
    assert.equal(result.status,'unavailable');
  }
  assert.equal(mock.requests.length,0);
  for(const result of [
    await analyzeSubscriptionEvidence(args(responses('VISUAL_MATCH').fetcher)),
    await analyzeSubscriptionEvidence(args(responses('INVALID JSON').fetcher)),
    await analyzeSubscriptionEvidence(args(responses(()=>({ok:false})).fetcher)),
    await analyzeSubscriptionEvidence(args(responses(()=>{throw Error('network down')}).fetcher))
  ]){
    assert.equal(result.status,'unavailable');
  }
});
test('Compatibilidade do método antigo, que retorna uma string de status',async()=>{
  const mock=responses(evidence());
  assert.equal(await analyzeSubscriptionScreenshot(args(mock.fetcher)),'visual_match');
  assert.ok(VISUAL_STATUSES.includes('visual_match'));
});
test('Bot persiste auditoria em JSON e mantém a entrega de cargo sob revisão manual',async()=>{
  const file=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(file.includes('analyzeSubscriptionEvidence({'));
  assert.ok(file.includes('checkRenamedChannelTwice:VISION_SECOND_PASS'));
  assert.ok(file.includes('visual_evidence=$2::jsonb'));
  assert.ok(file.includes('visualStatusLabel(r.visual_check)'));
  assert.ok(file.includes('await grantAccess(userId)'));
  assert.ok(file.includes('✅ CHECKER VERDE: PRINT VISUALMENTE COMPATÍVEL'));
  assert.ok(file.includes("setName('meu-acesso')"));
  assert.ok(file.includes("client.on('messageCreate'"));
  assert.ok(file.includes("GatewayIntentBits.MessageContent"));
  assert.ok(file.includes("OPENAI_API_KEY"));
  assert.ok(file.includes("i.channel?.name!=='liberar-acesso'"));
});
