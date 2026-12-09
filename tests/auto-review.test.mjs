import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decideVisualReview,reviewReply} from '../auto-review.mjs';

function evidence(overrides={}){
  return {
    status:'visual_match',state:'subscribed',channel_identity:'exact_handle',
    button_text:'Inscrito',confidence:0.96,engine:'ocr_local',
    image_valid:true,youtube_context:'confirmed',fraud_result:'clear',
    ...overrides
  };
}

test('aceita automaticamente print nítido com handle e botão Inscrito',()=>{
  const result=decideVisualReview(evidence());
  assert.equal(result.status,'approved');
  assert.match(result.reason,/visualmente compatível/);
  assert.match(reviewReply(9,result),/cargo foi liberado/);
  assert.match(reviewReply(9,result),/não comprova inscrição real/);
});
test('não aprova imagens duvidosas, alteradas ou com canal diferente',()=>{
  for(const item of [
    evidence({status:'uncertain'}),
    evidence({channel_identity:'weak_or_missing'}),
    evidence({channel_identity:'other_channel'}),
    evidence({confidence:0.45}),
    evidence({button_text:''}),
    evidence({altered_or_ambiguous:true}),
    evidence({state:'unknown'})
  ]){
    assert.equal(decideVisualReview(item).status,'rejected');
  }
});
test('imagens indisponíveis, não inscritas ou ilegíveis recebem decisão e instrução',()=>{
  for(const status of ['not_subscribed','uncertain','unavailable']){
    const decision=decideVisualReview(evidence({status,state:'unknown'}));
    assert.equal(decision.status,'rejected');
    assert.match(reviewReply(1,decision),/Envie/);
  }
});
test('bot revisa prints existentes e novos e nunca concede key diretamente no OCR',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes("async function reviewStoredPending(){"));
  assert.ok(source.includes("WHERE bucket='external_fivem' AND status='pending'"));
  assert.ok(source.includes('setInterval(runOldReview,60000).unref()'));
  assert.ok(source.includes('void runOldReview()'));
  assert.ok(source.includes('async function completeVisualReview('));
  assert.ok(source.includes('const review=await completeVisualReview({id,userId,hash,evidence})'));
  assert.ok(source.includes('if(decision.status===\'approved\')await grantAccess(userId)'));
  assert.ok(source.includes("WHERE id=$4 AND discord_user=$5 AND proof_hash=$6 AND status='pending'"));
  assert.ok(source.includes('reviewReply(request.id,decision)'));
  assert.ok(source.includes('reviewReply(id,review)'));
  assert.ok(source.includes('analyzeWithDeadline(proof,mimeType)'));
  assert.ok(source.includes('setTimeout(()=>reject(Error(\'OCR_TIMEOUT\')),90000)'));
  assert.ok(source.includes("r.status==='approved'?'✅ Liberado'"));
  const manual=await readFile(new URL('../manual-verification.mjs',import.meta.url),'utf8');
  assert.ok(manual.includes("status IN ('pending','rejected')"));
  assert.ok(!source.includes('await deliver(userId)')||source.includes('async function deliver(userId'));
});

test('OCR 66% só libera se realmente encontrou identificador e botão, não só o nome',()=>{
  assert.equal(decideVisualReview(evidence({confidence:0.66})).status,'approved');
  assert.equal(decideVisualReview(evidence({confidence:0.66,button_text:''})).status,'rejected');
  assert.equal(decideVisualReview(evidence({confidence:0.66,channel_identity:'weak_or_missing'})).status,'rejected');
  assert.equal(decideVisualReview(evidence({confidence:0.66,channel_identity:'ocr_handle_variant'})).status,'approved');
});
test('bot tenta reavaliar somente recusas automáticas inconclusivas recentes',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('async function retryRecentOcrFailures(){'));
  assert.ok(source.includes("visual_check IN ('uncertain','unavailable')"));
  assert.ok(source.includes("visual_evidence->>'auto_review'='true'"));
  assert.ok(source.includes("COALESCE(r.visual_evidence->>'ocr_revision','')<>'focused_v4'"));
  assert.ok(source.includes('await retryRecentOcrFailures()'));
});

test('o novo motor reanalisa uma única vez prints recusados pela versão anterior',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("COALESCE(r.visual_evidence->>'ocr_revision','')<>'focused_v4'"));
  assert.ok(code.includes("visual_check IN ('uncertain','unavailable')"));
  assert.ok(code.includes("AND NOT EXISTS ("));
  assert.ok(code.includes("current.status IN ('pending','approved')"));
});

test('retomar somente o print mais recente por usuário evita violar índice único pending',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('newer.discord_user=r.discord_user AND newer.bucket=r.bucket'));
  assert.ok(source.includes('(newer.created_at,newer.id)>(r.created_at,r.id)'));
  assert.ok(source.includes("ON CONFLICT (discord_user) WHERE status='pending'"));
  assert.ok(source.includes("current.status IN ('pending','approved')"));
});

test('rejeita aprovação automática em imagens clonadas, suspeitas ou sem contexto YouTube',()=>{
  for(const risk of ['exact_reuse','near_reuse','edited_hint','unrelated_context','invalid_image'])
    assert.equal(decideVisualReview(evidence({fraud_result:risk,fraud_reason:'Revisão manual'})).status,'rejected');
  assert.equal(decideVisualReview(evidence({image_valid:false})).status,'rejected');
  assert.equal(decideVisualReview(evidence({youtube_context:'unconfirmed'})).status,'rejected');
});
test('o checker não libera key sem a triagem antifraude no banco',async()=>{
  const s=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(s.includes('pg_advisory_xact_lock(hashtext($1))'));
  assert.ok(s.includes('AND discord_user<>$2'));
  assert.ok(s.includes("visual_evidence->>'image_content_hash'"));
  assert.ok(s.includes("visual_evidence->>'ocr_fingerprint'"));
  assert.ok(s.includes('const decision=decideVisualReview(evidence);'));
  assert.ok(s.includes('...inspectProofImage(proof,mimeType)'));
  assert.ok(s.includes('...inspectProofImage(bytes,mime)'));
});

test('aviso Discord exibe o motivo antifraude além de armazená-lo no banco',async()=>{
  const s=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(s.includes('Object.assign(evidence,screenReuseVerdict({'));
  assert.ok(s.includes("**Segurança:**"));
  assert.ok(s.includes("'⚠️ REVISÃO DE SEGURANÇA'"));
});
