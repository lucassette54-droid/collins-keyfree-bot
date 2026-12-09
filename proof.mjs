import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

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
      const {createWorker}=await import('tesseract.js');
      return createWorker(ocrLanguages(),1,{cachePath:OCR_CACHE_PATH});
    })();
  }
  try{return await workerPromise;}
  catch(err){workerPromise=null;throw err;}
}
export async function recognizeLocally(bytes){
  const worker=await warmLocalOCR();
  try{
    const {data}=await worker.recognize(bytes);
    return {text:String(data?.text||''),confidence:Number(data?.confidence)||0};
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
  {language:'pt',state:'subscribed',words:['inscrito','inscrita','inscritos']},
  {language:'en',state:'subscribed',words:['subscribed']},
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
  const handleFound=compact.includes('collinsstoret1r');
  const apparentBrand=content.includes('collins store');
  const recognized=[];
  for(const group of BUTTON_STATES)for(const word of group.words)if(findWord(content,word))
    recognized.push({...group,word});
  // Text in screenshots may contain both buttons in unrelated sections.
  const subscribed=recognized.filter(x=>x.state==='subscribed');
  const notSubscribed=recognized.filter(x=>x.state==='not_subscribed');
  const score=Number.isFinite(Number(confidence))?Math.min(1,Math.max(0,Number(confidence)/100)):0;
  let status='uncertain';
  if(handleFound&&score>=0.67&&subscribed.length>0&&notSubscribed.length===0)status='visual_match';
  else if(handleFound&&score>=0.67&&notSubscribed.length>0&&subscribed.length===0)status='not_subscribed';
  const best=recognized[0]||null;
  const reason=!handleFound
    ?'Não foi possível identificar o @handle oficial com segurança. Nome ou logotipo isolados não bastam.'
    :subscribed.length&&notSubscribed.length
      ?'O print contém sinais contraditórios de inscrição.'
      :!best?'Estado do botão não identificado no texto extraído.'
        :score<0.67?'Leitura OCR pouco confiável.'
          :status==='visual_match'?'O print parece mostrar o canal e um botão de inscrição ativa.'
            :status==='not_subscribed'?'O print parece mostrar o botão de inscrever-se.':'Imagem inconclusiva.';
  return {
    status,state:status==='visual_match'?'subscribed':status==='not_subscribed'?'not_subscribed':'unknown',
    channel_identity:handleFound?'exact_handle':apparentBrand?'weak_or_missing':'weak_or_missing',
    language:best?.language||'indeterminado',
    button_text:best?.word||'',
    confidence:Math.round(score*100)/100,
    cues:handleFound?['@CollinsStore-t1r visível no OCR']:apparentBrand?['Nome Collins Store mencionado, sem @handle confirmado']:[],
    reason,needs_manual_review:true,review_passes:1,engine:'ocr_local'
  };
}
export async function analyzeSubscriptionEvidence({
  bytes,mimeType,ocrRunner=queueLocalOCR
}={}){
  const fallback=(reason)=>({status:'unavailable',state:'unknown',
    channel_identity:'weak_or_missing',language:'indeterminado',button_text:'',
    confidence:0,cues:[],reason,needs_manual_review:true,review_passes:0,engine:'ocr_local'});
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_IMAGE_BYTES||!MIME_TYPES.has(mimeType))
    return fallback('Imagem vazia, grande ou incompatível.');
  try{
    const recognized=await ocrRunner(bytes);
    if(!recognized||typeof recognized.text!=='string'||!recognized.text.trim())
      return fallback('Não consegui ler texto no print.');
    return evaluateOCRText(recognized);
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
    'Identidade não confirmada pelo OCR';
}
