import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describeOCRContext} from './proof-security.mjs';

// Offline OCR: no paid AI/API token. A screenshot never proves real YouTube subscription.
// Language packs are loaded by Tesseract.js on first use and may use hosting bandwidth/CPU.
export const TARGET_CHANNEL_HANDLE='@CollinsStore-t1r';
export const VISUAL_STATUSES=Object.freeze(['visual_match','not_subscribed','uncertain','unavailable']);
const MIME_TYPES=new Set(['image/png','image/jpeg','image/webp']);
const MAX_IMAGE_BYTES=5*1024*1024;
const OCR_QUEUE_LIMIT=8;
let workerPromise=null,serial=Promise.resolve(),pending=0;

export function ocrLanguages(){
  const allowed=new Set(['eng','por','spa','fra','deu','ita','rus','ara','jpn','kor','chi_sim','chi_tra','vie','tur','pol','ind']);
  const requested=String(process.env.OCR_LANGUAGES||'eng+por+spa')
    .split(/[+,]/).map(x=>x.trim().toLowerCase()).filter(x=>allowed.has(x));
  // Tesseract.js v6 needs an array for multiple languages.
  const languages=[...new Set(requested)].slice(0,4);
  return languages.length?languages:['eng'];
}
const OCR_CACHE_PATH=process.env.OCR_CACHE_PATH||fileURLToPath(new URL('./.ocr-cache',import.meta.url));

export async function warmLocalOCR(){
  if(!workerPromise){
    workerPromise=(async()=>{
      mkdirSync(OCR_CACHE_PATH,{recursive:true});
      const {createWorker,PSM}=await import('tesseract.js');
      const worker=await createWorker(ocrLanguages(),1,{cachePath:OCR_CACHE_PATH});
      // A full YouTube page is not a single block of uniform text (default PSM).
      try{
        await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO});
        return worker;
      }catch(err){
        await worker.terminate().catch(()=>{});
        throw err;
      }
    })();
  }
  try{return await workerPromise;}
  catch(err){workerPromise=null;throw err;}
}
export function mergeOCRPasses(...passes){
  // All runs read the SAME image. Contradictory subscription states stay inconclusive.
  const items=passes.filter(x=>x&&typeof x.text==='string');
  return {
    text:items.map(x=>x.text).join('\n'),
    confidence:Math.max(0,...items.map(x=>Number(x.confidence)||0)),
    passes:items.length
  };
}
// Read dimensions without extra native dependencies. Unrecognized formats still
// receive the legacy full-image OCR pass, not an exception.
export function imageDimensions(bytes){
  if(!Buffer.isBuffer(bytes))return null;
  let width=0,height=0;
  if(bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
    width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20);
  }else if(bytes.length>=30&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'){
    const chunk=bytes.toString('ascii',12,16);
    if(chunk==='VP8X'){width=bytes.readUIntLE(24,3)+1;height=bytes.readUIntLE(27,3)+1;}
    else if(chunk==='VP8 '){width=bytes.readUInt16LE(26)&0x3fff;height=bytes.readUInt16LE(28)&0x3fff;}
    else if(chunk==='VP8L'){
      width=1+(((bytes[21]&0x3f)<<8)|bytes[20]);
      height=1+(((bytes[24]&0x0f)<<10)|(bytes[23]<<2)|((bytes[22]&0xc0)>>6));
    }
  }else if(bytes.length>=4&&bytes[0]===0xff&&bytes[1]===0xd8){
    for(let offset=2;offset+3<bytes.length;){
      if(bytes[offset]!==0xff){offset++;continue;}
      const marker=bytes[offset+1];
      if(marker===0xff){offset++;continue;}
      if(marker===0xd9||marker===0xda)break;
      if(marker===0xd8||marker===0x01||(marker>=0xd0&&marker<=0xd7)){offset+=2;continue;}
      const length=bytes.readUInt16BE(offset+2);
      if(length<2||offset+2+length>bytes.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=7){
        height=bytes.readUInt16BE(offset+5);width=bytes.readUInt16BE(offset+7);
        break;
      }
      offset+=2+length;
    }
  }
  if(width<128||height<128||width>10000||height>10000)return null;
  return {width,height};
}
export function ocrFocusRegions(bytes){
  const dimensions=imageDimensions(bytes);
  if(!dimensions)return [];
  const {width:w,height:h}=dimensions;
  const region=(x,y,w2,h2)=>({
    left:Math.floor(w*x),top:Math.floor(h*y),
    width:Math.max(1,Math.floor(w*w2)),height:Math.max(1,Math.floor(h*h2))
  });
  // Header + subscription button in standard desktop or mobile YouTube screenshots.
  return [region(0.04,0.14,0.92,0.64),region(0.11,0.29,0.78,0.49)];
}
export async function recognizeWithPasses(bytes,worker,PSM){
  const regions=ocrFocusRegions(bytes);
  const strategies=[
    {mode:PSM.AUTO,rectangle:null},
    {mode:PSM.SPARSE_TEXT,rectangle:regions[0]||null},
    ...(regions[1]?[{mode:PSM.SINGLE_BLOCK,rectangle:regions[1]}]:[])
  ];
  const passes=[];
  try{
    for(const {mode,rectangle} of strategies){
      try{
        await worker.setParameters({tessedit_pageseg_mode:mode});
        const result=await worker.recognize(bytes,rectangle?{rectangle}:{});
        passes.push({text:String(result?.data?.text||''),confidence:Number(result?.data?.confidence)||0});
        const merged=mergeOCRPasses(...passes);
        const state=evaluateOCRText(merged);
        // Don't green-light based on the channel name alone. An early visual
        // match still requires the handle and the subscription button.
        if(state.status==='visual_match'&&merged.confidence>=65)break;
        // A single negative pass can be mistaken: keep trying so contradictions
        // become uncertain instead of immediately refusing a valid image.
      }catch(err){
        console.warn('Falha em um modo de OCR:',err?.message||String(err));
        if(!passes.length)throw err;
      }
    }
    if(!passes.length)throw Error('Nenhum modo de OCR concluiu a leitura.');
    const all=mergeOCRPasses(...passes);
    return {text:all.text,confidence:all.confidence,passes:all.passes};
  }finally{
    // One worker is shared by the queue. Never leave another user's scan in
    // single-block mode after an exception or an early return.
    await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO}).catch(()=>{});
  }
}
export async function recognizeLocally(bytes){
  const worker=await warmLocalOCR();
  try{
    const {PSM}=await import('tesseract.js');
    return await recognizeWithPasses(bytes,worker,PSM);
  }catch(err){
    workerPromise=null;
    await worker.terminate().catch(()=>{});
    throw err;
  }
}
export function queueLocalOCR(bytes,runner=recognizeLocally){
  if(pending>=OCR_QUEUE_LIMIT)return Promise.reject(Error('OCR ocupado, solicite revisão manual.'));
  pending++;
  const current=serial.then(()=>runner(bytes));
  serial=current.catch(()=>{});
  return current.finally(()=>{pending--;});
}
function normalizeText(value){
  return String(value||'').normalize('NFKC').normalize('NFD').replace(/\p{Mark}/gu,'')
    .toLocaleLowerCase('en').replace(/[^\p{Letter}\p{Number}@]+/gu,' ').replace(/\s+/g,' ').trim();
}
function normalizeCompact(value){return normalizeText(value).replace(/[^a-z0-9]/g,'');}
const BUTTON_STATES=[
  // Already subscribed, across several common languages and scripts.
  {language:'pt',state:'subscribed',words:['inscrito','inscrita','inscritos','inscrit0','inscr1to','inscrto']},
  {language:'en',state:'subscribed',words:['subscribed','subscr1bed','subscrlbed']},
  {language:'es',state:'subscribed',words:['suscrito','suscrita']},
  {language:'fr',state:'subscribed',words:['abonne','abonnee']},
  {language:'de',state:'subscribed',words:['abonniert']},
  {language:'it',state:'subscribed',words:['iscritto','iscritta']},
  {language:'ru',state:'subscribed',words:['подписаны','подписан']},
  {language:'ja',state:'subscribed',words:['登録済み','登録中']},
  {language:'zh',state:'subscribed',words:['已订阅','已訂閱']},
  {language:'ko',state:'subscribed',words:['구독중','구독 중']},
  {language:'id',state:'subscribed',words:['berlangganan']},
  {language:'tr',state:'subscribed',words:['abone olundu']},
  {language:'vi',state:'subscribed',words:['đa đang ky','đa đăng ky']},
  {language:'pl',state:'subscribed',words:['subskrybujesz']},
  // Subscribe actions, not yet subscribed.
  {language:'pt',state:'not_subscribed',words:['inscrever se','inscreva se']},
  {language:'en',state:'not_subscribed',words:['subscribe']},
  {language:'es',state:'not_subscribed',words:['suscribirse','suscribete']},
  {language:'fr',state:'not_subscribed',words:['s abonner','abonner']},
  {language:'de',state:'not_subscribed',words:['abonnieren']},
  {language:'it',state:'not_subscribed',words:['iscriviti']},
  {language:'ru',state:'not_subscribed',words:['подписаться']},
  {language:'ja',state:'not_subscribed',words:['チャンネル登録']},
  {language:'zh',state:'not_subscribed',words:['订阅','訂閱']},
  {language:'ko',state:'not_subscribed',words:['구독']},
  {language:'id',state:'not_subscribed',words:['langganan']},
  {language:'tur',state:'not_subscribed',words:['abone ol']}
];
function findWord(text,word){
  const normalized=normalizeText(word);
  // Unicode word boundaries do not work correctly with CJK; explicit whitespace delimiters are safer.
  return (' '+text+' ').includes(' '+normalized+' ');
}
export function evaluateOCRText({text,confidence=0}={}){
  const content=normalizeText(text);
  const compact=normalizeCompact(text);
  const exactHandle=compact.includes('collinsstoret1r');
  // Narrow OCR confusables: 1, lower-case L and upper-case I in the suffix.
  // Require an @ marker for tolerant matching to avoid accepting generic names.
  const variantHandle=!exactHandle&&/@collins\s*store\s*t[1il]r\b/u.test(content);
  const handleFound=exactHandle||variantHandle;
  const apparentBrand=content.includes('collins store')||compact.includes('collinsstore');
  const recognized=[];
  for(const group of BUTTON_STATES)for(const word of group.words)if(findWord(content,word))
    recognized.push({...group,word});
  // Text in screenshots may contain both buttons in unrelated sections.
  const subscribed=recognized.filter(x=>x.state==='subscribed');
  const notSubscribed=recognized.filter(x=>x.state==='not_subscribed');
  const score=Number.isFinite(Number(confidence))?Math.min(1,Math.max(0,Number(confidence)/100)):0;
  let status='uncertain';
  if(handleFound&&score>=0.60&&subscribed.length>0&&notSubscribed.length===0)status='visual_match';
  else if(handleFound&&score>=0.60&&notSubscribed.length>0&&subscribed.length===0)status='not_subscribed';
  const best=recognized[0]||null;
  const reason=!handleFound&&!subscribed.length&&!notSubscribed.length
    ?'O OCR identificou texto, mas não encontrou o @handle nem o botão Inscrito. O cabeçalho e o botão precisam aparecer na imagem.'
    :!handleFound
      ?'O botão pode estar visível, mas o @handle do canal não foi reconhecido com segurança.'
    :subscribed.length&&notSubscribed.length
      ?'O print contém sinais contraditórios de inscrição.'
      :!best?'Estado do botão não identificado no texto extraído.'
        :score<0.60?'Leitura OCR pouco confiável.'
          :status==='visual_match'?'O print parece mostrar o canal e um botão de inscrição ativa.'
            :status==='not_subscribed'?'O print parece mostrar o botão de inscrever-se.':'Imagem inconclusiva.';
  return {
    status,state:status==='visual_match'?'subscribed':status==='not_subscribed'?'not_subscribed':'unknown',
    channel_identity:exactHandle?'exact_handle':variantHandle?'ocr_handle_variant':apparentBrand?'weak_or_missing':'weak_or_missing',
    language:best?.language||'indeterminado',
    button_text:best?.word||'',
    confidence:Math.round(score*100)/100,
    cues:handleFound?['Identificador do canal reconhecido pelo OCR']:apparentBrand?['Nome Collins Store mencionado, sem @handle confirmado']:[],
    reason,needs_manual_review:true,review_passes:1,engine:'ocr_local'
  };
}
export async function analyzeSubscriptionEvidence({
  bytes,mimeType,ocrRunner=queueLocalOCR
}={}){
  const fallback=(reason)=>({status:'unavailable',state:'unknown',
    channel_identity:'weak_or_missing',language:'indeterminado',button_text:'',
    confidence:0,cues:[],reason,needs_manual_review:true,review_passes:0,engine:'ocr_local',ocr_revision:'focused_v4'});
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_IMAGE_BYTES||!MIME_TYPES.has(mimeType))
    return fallback('Imagem vazia, grande ou incompatível.');
  try{
    const recognized=await ocrRunner(bytes);
    if(!recognized||typeof recognized.text!=='string'||!recognized.text.trim())
      return fallback('Não consegui ler texto no print.');
    const result=evaluateOCRText(recognized);
    const context=describeOCRContext(recognized.text);
    return {...result,...context,review_passes:Math.max(1,Math.min(3,Number(recognized.passes)||1)),ocr_revision:'focused_v4'};
  }catch(err){
    console.warn('Falha no OCR local:',err?.message||String(err));
    return fallback('OCR indisponível ou sobrecarregado. Reenvie o print após a recuperação do serviço.');
  }
}
export async function analyzeSubscriptionScreenshot(options){
  return (await analyzeSubscriptionEvidence(options)).status;
}
export function visualStatusLabel(status){
  switch(status){
    case 'visual_match':return '✅ O OCR identificou visualmente o canal e um botão de inscrição ativa.';
    case 'not_subscribed':return '❌ O OCR identificou um botão de inscrição ainda não ativada.';
    case 'uncertain':return '⚠️ O OCR não conseguiu confirmar visualmente o canal e o botão.';
    default:return '⚪ OCR indisponível; revisão manual necessária.';
  }
}
export function identityLabel(id){
  return id==='exact_handle'?'@handle do canal localizado na imagem':
    id==='ocr_handle_variant'?'@handle reconhecido com pequena variação do OCR':
    'Identidade não confirmada pelo OCR';
}
