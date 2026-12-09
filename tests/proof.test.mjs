import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {analyzeSubscriptionEvidence,analyzeSubscriptionScreenshot,evaluateOCRText,visualStatusLabel,identityLabel,ocrLanguages,mergeOCRPasses,imageDimensions,ocrFocusRegions,recognizeWithPasses} from '../proof.mjs';

const bytes=Buffer.from('mock-png');
function fakeOCR(text,confidence=92){return async()=>({text,confidence});}
function args(text,confidence=92){return {
  bytes,mimeType:'image/png',ocrRunner:fakeOCR(text,confidence)
};}
test('OCR gratuito: Inscrito com identificador do canal retorna compatível',async()=>{
  const r=await analyzeSubscriptionEvidence(args('YouTube\nCOLLINS STORE\n@CollinsStore-t1r\nInscrito'));
  assert.equal(r.status,'visual_match');
  assert.equal(r.engine,'ocr_local');
  assert.equal(r.needs_manual_review,true);
  assert.equal(r.review_passes,1);
  assert.equal(r.channel_identity,'exact_handle');
  assert.match(visualStatusLabel(r.status),/✅/);
  assert.match(identityLabel(r.channel_identity),/@handle/);
});
test('Textos em outras línguas não exigem API externa',async()=>{
  const examples=[
    ['Subscribed','en'],['Suscrito','es'],['Abonné','fr'],
    ['Abonniert','de'],['Iscritto','it'],['已订阅','zh'],
    ['登録済み','ja'],['구독중','ko'],['Подписаны','ru']
  ];
  for(const [button,lang] of examples){
    const r=await analyzeSubscriptionEvidence(args('Youtube\n@CollinsStore-t1r\n'+button,96));
    assert.equal(r.status,'visual_match',button);
    assert.equal(r.language,lang,button);
  }
});
test('Botão de inscrição não ativado gera vermelho',async()=>{
  for(const text of ['Subscribe','Inscrever-se','Suscribirse','Abonnieren']){
    const r=await analyzeSubscriptionEvidence(args('@CollinsStore-t1r\n'+text));
    assert.equal(r.status,'not_subscribed',text);
    assert.match(visualStatusLabel(r.status),/❌/);
  }
});
test('Nome de exibição trocado sem handle NÃO vira aprovação automática',async()=>{
  const r=await analyzeSubscriptionEvidence(args('Collins Store\nInscrito'));
  assert.equal(r.status,'uncertain');
  assert.equal(r.needs_manual_review,true);
  assert.match(r.reason,/handle/);
});
test('Print contraditório, ilegível e de baixa confiança não aprova',async()=>{
  for(const [text,confidence] of [
    ['@CollinsStore-t1r\nSubscribed\nSubscribe',96],
    ['@CollinsStore-t1r\nInscrito',12],
    ['COLLINS STORE\nSubscribe',90]
  ]){
    const r=await analyzeSubscriptionEvidence(args(text,confidence));
    assert.equal(r.status,'uncertain');
  }
});
test('Respeita formatos de imagem, tamanho e erros de OCR sem inventar green check',async()=>{
  for(const arg of [
    {bytes:Buffer.alloc(0),mimeType:'image/png'},
    {bytes,mimeType:'text/plain'},
    {bytes:Buffer.alloc(5*1024*1024+1),mimeType:'image/png'}
  ]){
    assert.equal((await analyzeSubscriptionEvidence({...arg,ocrRunner:fakeOCR('Inscrito')})).status,'unavailable');
  }
  assert.equal((await analyzeSubscriptionEvidence({bytes,mimeType:'image/png',ocrRunner:async()=>{throw Error('OOM')}})).status,'unavailable');
});
test('API de status legado funciona sem chamada paga',async()=>{
  assert.equal(await analyzeSubscriptionScreenshot(args('@CollinsStore-t1r\nInscrito',98)),'visual_match');
});
test('O código no Discord usa OCR offline e restringe keys ao cargo',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(code.includes('analyzeWithDeadline(proof,mimeType)'));
  assert.ok(code.includes("client.on('messageCreate'"));
  assert.ok(code.includes("WATCH_CHANNEL_IMAGES"));
  assert.ok(code.includes("await grantAccess(userId)"));
  assert.ok(code.includes("if(!await authorized(i.user.id))"));
  assert.ok(!code.includes('OPENAI_API_KEY'));
});

test('Idiomas para Tesseract são array, não a string eng+por+spa',()=>{
  const previous=process.env.OCR_LANGUAGES;
  try{
    process.env.OCR_LANGUAGES='eng+por+spa';
    assert.deepEqual(ocrLanguages(),['eng','por','spa']);
    process.env.OCR_LANGUAGES='por,eng,por,invalid';
    assert.deepEqual(ocrLanguages(),['por','eng']);
    process.env.OCR_LANGUAGES='invalid';
    assert.deepEqual(ocrLanguages(),['eng']);
  }finally{
    if(previous===undefined)delete process.env.OCR_LANGUAGES;
    else process.env.OCR_LANGUAGES=previous;
  }
});

test('leitura em duas passagens combina @handle e Inscrito da mesma imagem',()=>{
  const combined=mergeOCRPasses(
    {text:'Collins Store\n@CollinsStore-t1r',confidence:66},
    {text:'Inscrito\nPágina inicial',confidence:71}
  );
  const e=evaluateOCRText(combined);
  assert.equal(e.status,'visual_match');
  assert.equal(combined.passes,2);
});

test('com 66% não libera só porque aparece Collins Store; precisa do botão e do handle',()=>{
  assert.equal(evaluateOCRText({text:'Collins Store',confidence:66}).status,'uncertain');
  assert.equal(evaluateOCRText({text:'@CollinsStore-t1r',confidence:66}).status,'uncertain');
  assert.equal(evaluateOCRText({text:'Collins Store Inscrito',confidence:66}).status,'uncertain');
  assert.equal(evaluateOCRText({text:'@CollinsStore-t1r Inscrito',confidence:66}).status,'visual_match');
});

test('aceita troca OCR entre 1/I/l apenas perto do @handle, nunca nome isolado',()=>{
  const e=evaluateOCRText({text:'@CollinsStore-tIr Inscrito',confidence:90});
  assert.equal(e.status,'visual_match');
  assert.equal(e.channel_identity,'ocr_handle_variant');
  assert.equal(evaluateOCRText({text:'Collins Store Inscrito',confidence:90}).status,'uncertain');
});

test('contradição entre duas leituras mantém resultado inconclusivo',()=>{
  const data=mergeOCRPasses({text:'@CollinsStore-t1r Inscrito',confidence:90},{text:'Inscrever-se',confidence:85});
  assert.equal(evaluateOCRText(data).status,'uncertain');
});

function fakePng(width=1920,height=1080){
  const b=Buffer.alloc(24);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(b);
  b.writeUInt32BE(width,16);
  b.writeUInt32BE(height,20);
  return b;
}
test('Leitura de dimensão PNG é determinística, limitada e não exige API ou biblioteca paga',()=>{
  assert.deepEqual(imageDimensions(fakePng(1920,1080)),{width:1920,height:1080});
  assert.equal(imageDimensions(Buffer.from('not image')),null);
  assert.equal(imageDimensions(fakePng(20000,1080)),null);
  const regions=ocrFocusRegions(fakePng());
  assert.equal(regions.length,2);
  for(const r of regions){
    assert.ok(r.left>=0&&r.top>=0&&r.width>0&&r.height>0);
    assert.ok(r.left+r.width<=1920&&r.top+r.height<=1080);
  }
});
test('PNG de YouTube: após falhar na página inteira, OCR recorta o cabeçalho e o botão',async()=>{
  const calls=[];
  const worker={
    async setParameters(params){calls.push({set:params.tessedit_pageseg_mode});},
    async recognize(buf,options={}){
      calls.push({rectangle:options.rectangle||null});
      const n=calls.filter(x=>'rectangle' in x).length;
      const text=n===1?'YouTube\nCollins Store':n===2?'@CollinsStore-t1r':'Inscrito';
      return {data:{text,confidence:83}};
    }
  };
  const result=await recognizeWithPasses(fakePng(),worker,{
    AUTO:'3',SPARSE_TEXT:'11',SINGLE_BLOCK:'6'
  });
  assert.equal(result.passes,3);
  assert.equal(evaluateOCRText(result).status,'visual_match');
  assert.equal(calls.filter(x=>x.rectangle!==undefined).length,3);
  const used=calls.filter(x=>'rectangle' in x);
  assert.equal(used[0].rectangle,null);
  assert.ok(used[1].rectangle?.width>0);
  assert.ok(used[2].rectangle?.height>0);
  assert.equal(calls.at(-1).set,'3');
});
test('OCR recortado não aprova se só reconheceu a marca, e restaura a configuração',async()=>{
  let lastMode='';
  const worker={
    async setParameters({tessedit_pageseg_mode}){lastMode=tessedit_pageseg_mode;},
    async recognize(){return {data:{text:'Collins Store',confidence:96}};}
  };
  const output=await recognizeWithPasses(fakePng(),worker,{
    AUTO:'3',SPARSE_TEXT:'11',SINGLE_BLOCK:'6'
  });
  assert.equal(output.passes,3);
  assert.equal(evaluateOCRText(output).status,'uncertain');
  assert.equal(lastMode,'3');
});
test('Passagem OCR com erro depois de uma leitura continua sem inventar autorização',async()=>{
  let n=0;
  const worker={
    async setParameters(){},
    async recognize(){n++;if(n===2)throw Error('crop error');return {data:{text:'Collins Store',confidence:90}};}
  };
  const result=await recognizeWithPasses(fakePng(),worker,{
    AUTO:'3',SPARSE_TEXT:'11',SINGLE_BLOCK:'6'
  });
  assert.equal(result.passes,2);
  assert.equal(evaluateOCRText(result).status,'uncertain');
});

test('OCR não perde botão Inscrito por confusões comuns de 0/1 ou um i ausente',()=>{
  for(const button of ['Inscrit0','Inscr1to','Inscrto','Subscr1bed']){
    const result=evaluateOCRText({text:'@CollinsStore-t1r\n'+button,confidence:88});
    assert.equal(result.status,'visual_match',button);
  }
  assert.equal(evaluateOCRText({text:'@CollinsStore-t1r Inscrever-se',confidence:95}).status,'not_subscribed');
  assert.equal(evaluateOCRText({text:'Collins Store Inscrit0',confidence:99}).status,'uncertain');
});
