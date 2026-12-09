import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('print duplicado com pedido pendente nunca é descartado silenciosamente',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('async function getRecentPendingRequest(userId)'));
  assert.ok(source.includes("ON CONFLICT (discord_user) WHERE status='pending'"));
  assert.ok(source.includes('DO UPDATE SET image_url=excluded.image_url'));
  assert.ok(source.includes("status='pending' AND created_at>now()-interval '1 minute'"));
  assert.ok(source.includes("return reply({content:'⏳ Seu pedido #'"));
  assert.ok(source.includes("return i.editReply('⏳ Seu pedido #'"));
  assert.ok(!source.includes('if(recent.rowCount)return;'));
  assert.ok(!source.includes("ON CONFLICT DO NOTHING RETURNING id"));
});
test('print repetido ou arquivo não suportado tem resposta explícita',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('if(created.duplicate)return reply('));
  assert.ok(source.includes("if(proof.duplicate)return i.editReply("));
  assert.ok(source.includes("if(!image)return reply({content:'⚠️ Envie um print"));
  assert.ok(source.includes('Não consegui processar a foto agora'));
  assert.ok(source.includes('Sem permissão para responder em #liberar-acesso'));
});
test('novo print substitui somente pedido pendente e impede OCR antigo de sobrescrever',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('visual_checked_at=NULL'));
  assert.ok(source.includes("WHERE id=$4 AND discord_user=$5 AND proof_hash=$6 AND status='pending'"));
  assert.ok(source.includes("if(e.code==='23505')return {duplicate:true}"));
  assert.ok(source.includes('hasApprovedProof(pool,message.author.id,BUCKET)'));
  assert.ok(source.includes('O bot concluirá a análise automaticamente'));
  assert.ok(!source.includes('if(created)await message.reply'));
});
