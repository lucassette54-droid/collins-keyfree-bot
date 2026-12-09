import test from 'node:test';
import assert from 'node:assert/strict';
import {hasRequiredDiscordAccess,hasApprovedProof,ACCESS_DENIED_MESSAGE,VERIFICATION_REQUIRED_MESSAGE} from '../access.mjs';
import {readFile} from 'node:fs/promises';

const role='1580111447965569024';
const view=1024n;
const member=(hasRole=true)=>({roles:{cache:{has:id=>hasRole&&id===role}}});
const channel=canView=>({permissionsFor:()=>({has:perm=>perm===view&&canView})});
function access(m,g,d){
  return hasRequiredDiscordAccess({member:m,roleId:role,generationChannel:g,downloadChannel:d,viewChannelPermission:view});
}

test('gera apenas com cargo e acesso aos DOIS canais',()=>{
  assert.equal(access(member(),channel(true),channel(true)),true);
  assert.equal(access(member(false),channel(true),channel(true)),false);
  assert.equal(access(member(),channel(false),channel(true)),false);
  assert.equal(access(member(),channel(true),channel(false)),false);
  assert.equal(access(member(),channel(true),null),false);
  assert.equal(access(member(),null,channel(true)),false);
  assert.equal(access(null,channel(true),channel(true)),false);
});

test('falha fechada quando o Discord não retorna permissões',()=>{
  const bad={permissionsFor(){throw Error('Discord sem permissão');}};
  assert.equal(access(member(),bad,channel(true)),false);
  assert.equal(access(member(),channel(true),bad),false);
  assert.match(ACCESS_DENIED_MESSAGE,/ACESSO NEGADO/);
});

test('todas as rotas de emissão checam permissão efetiva e não pulam o cargo do dono',async()=>{
  const index=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(index.includes('return hasRequiredDiscordAccess('));
  assert.ok(index.includes('viewChannelPermission:PermissionFlagsBits.ViewChannel'));
  assert.ok(index.includes('const download=await resolveDownloadChannel(guild,channel)'));
  assert.ok(index.includes('if(!await authorized(i.user.id))'));
  assert.ok(!index.includes('if(userId===OWNER_ID)return true'));
  assert.ok(index.includes("content:ACCESS_DENIED_MESSAGE"));
  assert.ok(index.includes('return i.editReply(VERIFICATION_REQUIRED_MESSAGE+'));
});

test('migração guarda HWID External FiveM e só permite reset aprovado',async()=>{
  const sql=await readFile(new URL('../migrations/20261209_external_fivem_hwid_guard.sql',import.meta.url),'utf8');
  assert.ok(sql.includes("LIKE 'EXTERNAL FIVEM%'"));
  assert.ok(sql.includes('EXTERNAL_HWID_REQUIRED'));
  assert.ok(sql.includes('EXTERNAL_HWID_MISMATCH'));
  assert.ok(sql.includes("r.status = 'approved' AND r.resolved_at IS NOT NULL"));
  assert.ok(sql.includes('EXTERNAL_LICENSE_ACCOUNT_LOCKED'));
  assert.ok(sql.includes('BEFORE INSERT OR UPDATE OF device_hash,license_id'));
});

test('apenas comprovante aprovado e resolvido libera acesso no banco',async()=>{
  const calls=[];
  const pool={query:async(sql,params)=>{
    calls.push({sql,params});
    return {rowCount:params[0]==='123456789012345678'?1:0};
  }};
  assert.equal(await hasApprovedProof(pool,'123456789012345678'),true);
  assert.equal(await hasApprovedProof(pool,'123456789012345679'),false);
  assert.equal(await hasApprovedProof(pool,'invalido'),false);
  assert.equal(calls.length,2);
  assert.ok(calls[0].sql.includes("status='approved'"));
  assert.ok(calls[0].sql.includes('resolved_at IS NOT NULL'));
  assert.deepEqual(calls[0].params,['123456789012345678','external_fivem']);
  assert.match(VERIFICATION_REQUIRED_MESSAGE,/ACESSO NEGADO/);
  assert.match(VERIFICATION_REQUIRED_MESSAGE,/comprovante ainda não foi aceito/);
});
