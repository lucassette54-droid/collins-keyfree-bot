import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectProofImage,describeOCRContext,screenReuseVerdict} from '../proof-security.mjs';
function chunk(t,p){const n=Buffer.alloc(4);n.writeUInt32BE(p.length);return Buffer.concat([n,Buffer.from(t),p,Buffer.alloc(4)]);}
function png(note=''){
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(1920);hdr.writeUInt32BE(1080,4);hdr[8]=8;hdr[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',hdr),...(note?[chunk('tEXt',Buffer.from('Software\0'+note))]:[]),
    chunk('IDAT',Buffer.from('same-pixel-data')),chunk('IEND',Buffer.alloc(0))]);
}
const good=(more={})=>({image_valid:true,image_content_hash:'abc',
  image_bytes:100000,ocr_fingerprint:'identical-ocr',youtube_context:'confirmed',
  status:'visual_match',...more});
test('metadados não mudam a assinatura da carga visual PNG',()=>{
  const a=inspectProofImage(png(),'image/png'),b=inspectProofImage(png('Adobe Photoshop'),'image/png');
  assert.equal(a.image_valid,true);
  assert.equal(a.image_content_hash,b.image_content_hash);
  assert.equal(b.image_editor_hint,true);
  assert.equal(screenReuseVerdict({evidence:{...good(),...b}}).fraud_result,'edited_hint');
});
test('reutilização exata por outra conta bloqueia mesmo mudando metadados',()=>{
  const a=inspectProofImage(png(),'image/png'),b=inspectProofImage(png('Canva'),'image/png');
  assert.equal(screenReuseVerdict({evidence:{...good(),...b},
    otherRequests:[{proof_hash:'different',image_content_hash:a.image_content_hash}],
    originalHash:'new'}).fraud_result,'exact_reuse');
  assert.equal(screenReuseVerdict({evidence:good(),otherRequests:[{proof_hash:'identical'}],
    originalHash:'identical'}).fraud_result,'exact_reuse');
});
test('OCR igual com tamanho quase igual é indício para revisão, não condenação',()=>{
  const other={ocr_fingerprint:'identical-ocr',image_bytes:100500};
  assert.equal(screenReuseVerdict({evidence:good(),otherRequests:[other]}).fraud_result,'near_reuse');
  assert.equal(screenReuseVerdict({evidence:good(),otherRequests:[{...other,image_bytes:300000}]}).fraud_result,'clear');
});
test('mesma pessoa pode reenviar, e arquivo inválido não é aprovado automaticamente',()=>{
  assert.equal(screenReuseVerdict({evidence:good(),otherRequests:[]}).fraud_result,'clear');
  assert.equal(screenReuseVerdict({evidence:good({image_valid:false})}).fraud_result,'invalid_image');
  assert.equal(inspectProofImage(png(),'image/jpeg').image_valid,false);
  assert.equal(inspectProofImage(Buffer.from('junk'),'image/png').image_valid,false);
});
test('exige pistas da interface YouTube, não só um @handle colado em foto qualquer',()=>{
  assert.equal(describeOCRContext('YouTube Início Pesquisar @CollinsStore-t1r Inscrito').youtube_context,'confirmed');
  assert.equal(describeOCRContext('@CollinsStore-t1r Inscrito').youtube_context,'unconfirmed');
});
test('não confunde arquivos falsos com JPEG ou WebP válidos',()=>{
  assert.equal(inspectProofImage(Buffer.from('RIFFxxx---WEBP000'),'image/webp').image_valid,false);
  assert.equal(inspectProofImage(Buffer.from([255,216,255,217]),'image/jpeg').image_valid,false);
});

test('palavra genérica isolada não confirma ambiente YouTube',()=>{
  assert.equal(describeOCRContext('@CollinsStore-t1r Inscrito vídeos').youtube_context,'unconfirmed');
  assert.equal(describeOCRContext('Pesquisar Shorts @CollinsStore-t1r Inscrito').youtube_context,'confirmed');
});
