import {createHash} from 'node:crypto';

function digest(parts){
  const h=createHash('sha256');
  for(const item of parts)h.update(item);
  return h.digest('hex');
}
const editor=/photoshop|photopea|picsart|snapseed|gimp|canva|pixlr|affinity photo|paint\.net/i;
function containsEditor(data){return data.length<65536&&editor.test(data.toString('latin1'));}
function png(bytes){
  if(bytes.length<32||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return null;
  const chunks=[];let p=8,hdr=false,pixels=false,end=false,edited=false,animated=false;
  while(p+12<=bytes.length){
    const len=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8);
    if(len>bytes.length-p-12)return {valid:false};
    const data=bytes.subarray(p+8,p+8+len);
    if(type==='IHDR'){if(hdr||len!==13)return {valid:false};hdr=true;}
    if(type==='IDAT')pixels=true;
    if(['acTL','fcTL'].includes(type))animated=true;
    if(['tEXt','zTXt','iTXt','eXIf'].includes(type))edited||=containsEditor(data);
    if(['IHDR','PLTE','tRNS','IDAT'].includes(type))chunks.push(Buffer.from(type),data);
    p+=12+len;
    if(type==='IEND'){end=true;break;}
  }
  return {valid:hdr&&pixels&&end&&!animated,hash:digest(chunks),edited,animated};
}
function jpeg(bytes){
  if(bytes.length<6||bytes[0]!==0xff||bytes[1]!==0xd8)return null;
  const chunks=[Buffer.from([255,216])];let p=2,sos=false,edited=false;
  while(p+4<=bytes.length){
    if(bytes[p]!==255)return {valid:false};
    const start=p;while(bytes[p]===255)p++;
    const marker=bytes[p++];
    if(marker===217)break;
    if(marker===216||marker===1||(marker>=208&&marker<=215))continue;
    if(p+2>bytes.length)return {valid:false};
    const len=bytes.readUInt16BE(p);
    if(len<2||len>bytes.length-p)return {valid:false};
    if((marker>=224&&marker<=239)||marker===254)edited||=containsEditor(bytes.subarray(p+2,p+len));
    else chunks.push(bytes.subarray(start,p+len));
    p+=len;
    if(marker===218){
      sos=true;
      const eoi=bytes.lastIndexOf(Buffer.from([255,217]));
      if(eoi<p)return {valid:false};
      chunks.push(bytes.subarray(p,eoi));break;
    }
  }
  return {valid:sos,hash:digest(chunks),edited,animated:false};
}
function webp(bytes){
  if(bytes.length<20||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')return null;
  const parts=[];let p=12,pixels=false,edited=false,animated=false;
  while(p+8<=bytes.length){
    const type=bytes.toString('ascii',p,p+4),len=bytes.readUInt32LE(p+4);
    if(len>bytes.length-p-8)return {valid:false};
    const data=bytes.subarray(p+8,p+8+len);
    if(['VP8 ','VP8L','ALPH'].includes(type)){pixels=true;parts.push(Buffer.from(type),data);}
    if(type==='ANMF'||type==='ANIM')animated=true;
    if(type==='EXIF'||type==='XMP ')edited||=containsEditor(data);
    p+=8+len+(len%2);
  }
  return {valid:pixels&&!animated,hash:digest(parts),edited,animated};
}
/* Compressed-pixel hash ignores metadata but does not identify recompressed edits. */
export function inspectProofImage(bytes,mimeType){
  const failed={image_valid:false,image_content_hash:'',image_editor_hint:false,image_bytes:0};
  if(!Buffer.isBuffer(bytes)||bytes.length<24)return failed;
  const info=mimeType==='image/png'?png(bytes):mimeType==='image/jpeg'?jpeg(bytes):mimeType==='image/webp'?webp(bytes):null;
  return {
    image_valid:Boolean(info?.valid),
    image_content_hash:info?.valid?info.hash:'',
    image_editor_hint:Boolean(info?.edited),
    image_bytes:bytes.length
  };
}
function norm(text){
  return String(text||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase()
    .replace(/[^a-z0-9@]+/g,' ').replace(/\s+/g,' ').trim();
}
export function describeOCRContext(text){
  const input=' '+norm(text)+' ';
  const tokens=['youtube','shorts','pesquisar','inscricoes','pagina inicial','inicio','videos','seu canal','youtube music'];
  const n=tokens.filter(t=>input.includes(' '+t+' ')).length;
  // A generic word like "Vídeos" alone is not evidence of the YouTube UI.
  const hasYoutubeBrand=input.includes(' youtube ')||input.includes(' youtube music ');
  return {
    youtube_context:hasYoutubeBrand||n>=2?'confirmed':'unconfirmed',
    ocr_context_signals:n,
    ocr_fingerprint:input.length>=67?digest([input]):''
  };
}
export function screenReuseVerdict({evidence={},otherRequests=[],originalHash=''}={}){
  if(!evidence.image_valid)return {fraud_result:'invalid_image',fraud_reason:'Formato de imagem inválido ou arquivo animado. Revisão manual necessária.'};
  if(otherRequests.some(r=>r.proof_hash===originalHash||
      (evidence.image_content_hash&&r.image_content_hash===evidence.image_content_hash)))
    return {fraud_result:'exact_reuse',fraud_reason:'Este mesmo print já foi utilizado por outra conta. Não pode ser aprovado automaticamente.'};
  if(evidence.image_editor_hint)return {fraud_result:'edited_hint',fraud_reason:'Há metadados de editor na imagem. Isso não prova montagem; revisão manual necessária.'};
  if(evidence.status==='visual_match'&&evidence.youtube_context!=='confirmed')
    return {fraud_result:'unrelated_context',fraud_reason:'O OCR não confirmou elementos da interface do YouTube além do identificador e botão.'};
  if(evidence.ocr_fingerprint&&otherRequests.some(r=>
      r.ocr_fingerprint===evidence.ocr_fingerprint&&Number(r.image_bytes)>0&&
      Number(evidence.image_bytes)>0&&
      Math.abs(Number(r.image_bytes)-evidence.image_bytes)/Math.max(Number(r.image_bytes),evidence.image_bytes)<=0.02))
    return {fraud_result:'near_reuse',fraud_reason:'Texto e tamanho muito parecidos com imagem de outra conta. Revisão manual, sem presumir fraude.'};
  return {fraud_result:'clear',fraud_reason:''};
}
