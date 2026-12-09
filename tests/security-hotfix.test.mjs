import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reserveResend} from '../core.mjs';

test('rotina antiga de reserva de reenvio permanece protegida no banco, sem comando público',async()=>{
  const queries=[];
  const pool={query:async(sql,params)=>{
    queries.push({sql,params});
    return {rowCount:queries.length===1?1:0};
  }};
  assert.equal(await reserveResend(pool,'123456789012345678'),true);
  assert.equal(await reserveResend(pool,'123456789012345678'),false);
  assert.equal(await reserveResend(pool,'untrusted'),false);
  assert.equal(queries.length,2);
  assert.ok(queries[0].sql.includes('last_resent_at=now()'));
  assert.ok(queries[0].sql.includes("last_resent_at<=now()-interval '1 minute'"));
  assert.ok(queries[0].sql.includes('expires_at>now()'));
});

test('clique repetido não envia a key ativa por DM novamente',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("if(result.kind==='existing')return"));
  assert.ok(!code.includes('reserveResend(pool,i.user.id)'));
  assert.ok(!code.includes("name==='resgatar'"));
  assert.ok(code.includes("if(!await hasApprovedProof(pool,userId,BUCKET))return false"));
  assert.ok(code.includes("const approved=await hasApprovedProof(pool,userId,BUCKET)"));
  assert.ok(!code.includes('await grantAccess(OWNER_ID)'));
  assert.ok(code.includes('if(await hasApprovedProof(pool,i.user.id,BUCKET))await grantAccess(i.user.id)'));
});

test('banco impede retirada de estoque e claim para usuário não aprovado',async()=>{
  const sql=await readFile(new URL('../migrations/20261209_verified_claim_and_resend_limit.sql',import.meta.url),'utf8');
  assert.ok(sql.includes('KEYFREE_VERIFICATION_REQUIRED'));
  assert.ok(sql.includes('require_approved_key_claim'));
  assert.ok(sql.includes('require_approved_stock_issue'));
  assert.ok(sql.includes("r.status='approved'"));
  assert.ok(sql.includes('r.resolved_at IS NOT NULL'));
  assert.ok(sql.includes("r.bucket='external_fivem'"));
  assert.ok(sql.includes('last_resent_at'));
});

test('schema.sql acompanha proteção e possui bloco DO válido',async()=>{
  const sql=await readFile(new URL('../schema.sql',import.meta.url),'utf8');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION keyfree_private.guard_verified_claim()'));
  assert.ok(sql.includes('CREATE TRIGGER require_approved_stock_issue'));
  assert.ok(sql.includes('DO $\n'));
  assert.ok(sql.includes('END $;'));
});
