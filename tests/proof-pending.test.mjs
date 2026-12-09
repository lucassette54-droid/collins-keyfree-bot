import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('reenvio imediato substitui pedido pendente sem espera ou mensagem de bloqueio',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(!source.includes('getRecentPendingRequest'));
  assert.ok(!source.includes("Aguarde um minuto para substituir"));
  assert.ok(!source.includes("já está pendente. Aguarde"));
  assert.ok(!source.includes("created_at>now()-interval '1 minute'"));
  assert.ok(source.includes("ON CONFLICT (discord_user) WHERE status='pending'"));
  assert.ok(source.includes('DO UPDATE SET image_url=excluded.image_url'));
  assert.ok(source.includes('const proof=await createProofRequest(i.user.id,i.options.getAttachment(\'print\'))'));
  assert.ok(source.includes('const created=await createProofRequest(message.author.id,image,message)'));
  assert.ok(!source.includes('if(recent.rowCount)return;'));
  assert.ok(!source.includes("ON CONFLICT DO NOTHING RETURNING id"));
});
test('print repetido pode ser analisado novamente; formato incorreto recebe resposta',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(!source.includes('if(created.duplicate)'));
  assert.ok(!source.includes('if(proof.duplicate)'));
  assert.ok(!source.includes("if(e.code==='23505')return {duplicate:true}"));
  assert.ok(!source.includes('Esse print já foi usado em outro pedido'));
  assert.ok(!source.includes('Esta imagem já foi usada em outro pedido'));
  assert.ok(source.includes("if(!image)return reply({content:'⚠️ Envie um print"));
  assert.ok(source.includes('Não consegui processar a foto agora'));
  assert.ok(source.includes('Sem permissão para responder em #liberar-acesso'));
});
test('novo print substitui somente pedido pendente e impede OCR antigo de sobrescrever',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('visual_checked_at=NULL'));
  assert.ok(source.includes("WHERE id=$4 AND discord_user=$5 AND proof_hash=$6 AND status='pending'"));
  assert.ok(source.includes('const created=await pool.query('));
  assert.ok(source.includes('const existingAccess=await repairApprovedAccess(message.author.id);'));
  assert.ok(!source.includes('Aguarde um minuto para substituir'));
  assert.ok(!source.includes('if(created)await message.reply'));
});

test('esquema e migração permitem hashes repetidos sem alterar os gates de acesso',async()=>{
  const schema=await readFile(new URL('../schema.sql',import.meta.url),'utf8');
  const migration=await readFile(new URL('../migrations/20261209_allow_repeated_proof_images.sql',import.meta.url),'utf8');
  assert.match(schema,/proof_hash text NOT NULL CHECK/);
  assert.doesNotMatch(schema,/proof_hash text NOT NULL UNIQUE/);
  assert.match(schema,/DROP CONSTRAINT IF EXISTS requests_proof_hash_key/);
  assert.match(migration,/DROP CONSTRAINT IF EXISTS requests_proof_hash_key/);
  assert.match(schema,/CREATE UNIQUE INDEX IF NOT EXISTS keyfree_one_pending/);
  assert.match(schema,/require_approved_key_claim/);
  assert.match(schema,/require_approved_stock_issue/);
});
