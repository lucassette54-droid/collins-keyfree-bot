import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isDiscordId,parseVerificationId,proofAttachment,sourceFromMessage,sameDiscordAttachment,approveStoredRequest} from '../manual-verification.mjs';

const userId='123456789012345678';
const ownerId='987654321098765432';
const messageId='123456789012345679';
const channelId='123456789012345680';
const url='https://cdn.discordapp.com/attachments/111/222/proof.png?ex=a&is=b';
function message(overrides={}){
  return {id:messageId,channelId,guildId:'123456789012345681',author:{id:userId,bot:false},
    attachments:new Map([['image',{url,contentType:'image/png',size:12000}]]),...overrides};
}
test('IDs Discord devem ser snowflakes e somente imagens válidas podem ser verificadas',()=>{
  assert.equal(isDiscordId(userId),true);
  assert.equal(isDiscordId(messageId),true);
  for(const bad of ['15','abc','12345678901234567x',undefined,null,'1234567890123456789012'])
    assert.equal(isDiscordId(bad),false);
  assert.equal(proofAttachment(message())?.url,url);
  assert.equal(proofAttachment(message({attachments:new Map()})),null);
  assert.equal(proofAttachment(message({attachments:new Map([['bad',{url,contentType:'text/plain',size:3}]])})),null);
  assert.equal(proofAttachment(message({attachments:new Map([['big',{url,contentType:'image/png',size:10*1024*1024}]])})),null);
  assert.deepEqual(sourceFromMessage(message()),{source_message_id:messageId,source_channel_id:channelId});
  assert.deepEqual(sourceFromMessage({id:'wrong',channelId}),{});
});
test('imagem antiga é reconhecida mesmo quando parâmetros de URL mudaram',()=>{
  assert.equal(sameDiscordAttachment(url,'https://cdn.discordapp.com/attachments/111/222/proof.png?ex=other'),true);
  assert.equal(sameDiscordAttachment(url,'https://cdn.discordapp.com/attachments/111/222/other.png'),false);
  assert.equal(sameDiscordAttachment(url,'https://example.com/attachments/111/222/proof.png'),false);
});
function mockedDb(status='rejected',options={}){
  const calls=[],row={id:'45',discord_user:userId,status,visual_evidence:{},image_url:url};
  const query=async(sql,params)=>{
    calls.push({sql,params});
    if(sql.includes('SELECT id,discord_user,status'))return {rows:options.empty?[]:[row],rowCount:options.empty?0:1};
    if(sql.startsWith('UPDATE '))return {rowCount:options.updateFail?0:1};
    return {rowCount:0,rows:[]};
  };
  let released=0;
  return {pool:{connect:async()=>({query,release(){released++;}})},calls,get released(){return released;}};
}
test('manual concede cargo primeiro, grava evidência da aprovação e dá commit',async()=>{
  const db=mockedDb();
  const result=await approveStoredRequest({
    pool:db.pool,requestId:'45',bucket:'external_fivem',reviewerId:ownerId,
    source:{source_message_id:messageId,source_channel_id:channelId},
    grantAccess:async uid=>{assert.equal(uid,userId);db.calls.push({sql:'GRANT_ROLE'});}
  });
  const actions=db.calls.map(x=>x.sql);
  assert.ok(actions.indexOf('GRANT_ROLE')<actions.findIndex(x=>x.startsWith('UPDATE ')));
  assert.equal(actions[0],'BEGIN');
  assert.equal(actions.at(-1),'COMMIT');
  assert.match(actions[1],/FOR UPDATE/);
  assert.equal(result.id,'45');
  assert.equal(result.wasApproved,false);
  assert.equal(result.userId,userId);
  const payload=JSON.parse(db.calls.find(x=>x.sql.startsWith('UPDATE')).params[1]);
  assert.equal(payload.manual_review,true);
  assert.equal(payload.manual_reviewer,ownerId);
  assert.equal(payload.source_message_id,messageId);
  assert.equal(db.released,1);
});
test('falha em dar cargo provoca rollback e não grava approved',async()=>{
  const db=mockedDb('pending');
  await assert.rejects(approveStoredRequest({
    pool:db.pool,requestId:'45',bucket:'external_fivem',reviewerId:ownerId,
    grantAccess:async()=>{throw Error('no ManageRoles');}
  }),/no ManageRoles/);
  assert.equal(db.calls.at(-1).sql,'ROLLBACK');
  assert.equal(db.calls.some(x=>x.sql.startsWith('UPDATE')),false);
  assert.equal(db.released,1);
});
test('pedido aprovado revalida cargo sem duplicar registro; pedido ausente falha',async()=>{
  const db=mockedDb('approved');let calls=0;
  const result=await approveStoredRequest({pool:db.pool,requestId:'45',bucket:'external_fivem',reviewerId:ownerId,
    grantAccess:async()=>{calls++;}});
  assert.equal(result.wasApproved,true);
  assert.equal(calls,1);
  assert.equal(db.calls.filter(x=>x.sql.startsWith('UPDATE')).length,0);
  const missing=mockedDb('pending',{empty:true});
  await assert.rejects(approveStoredRequest({pool:missing.pool,requestId:'45',bucket:'external_fivem',reviewerId:ownerId,
    grantAccess:async()=>{calls++;}}),/não encontrado/);
  assert.equal(calls,1);
  assert.equal(missing.calls.at(-1).sql,'ROLLBACK');
});
test('conflito de atualização nunca vira aprovação silenciosa',async()=>{
  const db=mockedDb('rejected',{updateFail:true});
  await assert.rejects(approveStoredRequest({pool:db.pool,requestId:'45',bucket:'external_fivem',reviewerId:ownerId,
    grantAccess:async()=>{}}),/alterado/);
  assert.equal(db.calls.at(-1).sql,'ROLLBACK');
});
test('clique direito e slash são exclusivos do dono e marcam a imagem original',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("new ContextMenuCommandBuilder().setName('Verificar print')"));
  assert.ok(code.includes("new SlashCommandBuilder().setName('verificar')"));
  assert.ok(code.includes('if(i.isMessageContextMenuCommand())'));
  assert.ok(code.includes("if(!isOwner(i))return i.reply"));
  assert.ok(code.includes("if(i.commandName!=='Verificar print')return"));
  assert.ok(code.includes("'verificar','pendentes'"));
  assert.ok(code.includes('manuallyApproveMessage(i.targetMessage,i.user.id)'));
  assert.ok(code.includes("message?.channelId!==channel.id"));
  assert.ok(code.includes('message.author?.bot'));
  assert.ok(code.includes('await markApprovedMessage(message,result.id,!result.wasApproved,reviewerId)'));
  assert.ok(code.includes("await message.react('✅')"));
  assert.ok(code.includes('ON CONFLICT (discord_user) WHERE status='));
  assert.ok(code.includes('WHERE id=$4 AND discord_user=$5 AND proof_hash=$6 AND status='));
  assert.ok(code.includes('await rest.put(Routes.applicationCommands(client.user.id),{body:commands})'));
  assert.ok(code.includes('source_message_id'));
});

test('verificar aceita número do pedido #16 e também IDs Discord sem confundir os dois',()=>{
  assert.deepEqual(parseVerificationId('16'),{kind:'request',value:'16'});
  assert.deepEqual(parseVerificationId('#16'),{kind:'request',value:'16'});
  assert.deepEqual(parseVerificationId(' 16 '),{kind:'request',value:'16'});
  assert.deepEqual(parseVerificationId(userId),{kind:'discord',value:userId});
  assert.deepEqual(parseVerificationId(messageId),{kind:'discord',value:messageId});
  for(const value of ['0','-16','abc','15.5','1234567890123456789012'])
    assert.throws(()=>parseVerificationId(value),/Use o número do pedido/);
});

test('comando manual fica disponível ao dono sem Gerenciar Servidor, mas valida OWNER_ID antes de executar',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  const manual=code.slice(code.indexOf("new SlashCommandBuilder().setName('verificar')"),code.indexOf("new SlashCommandBuilder().setName('key')"));
  assert.ok(manual.includes('.setDefaultMemberPermissions(null)'));
  assert.ok(!manual.includes('.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)'));
  assert.ok(code.includes("if(!isOwner(i))return i.reply({content:'Verificação manual exclusiva do proprietário.'"));
  assert.ok(code.includes("['stock','estoque','revisar','verificar','pendentes'"));
  assert.ok(code.includes("if(id.kind==='request')"));
  assert.ok(code.includes("WHERE id=$1 AND bucket=$2 LIMIT 1"));
  assert.ok(code.includes("return approveRecordedRequest(q.rows[0],reviewerId,channel)"));
});

test('mensagem de aprovação tem nome curto e identifica o responsável',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes("content:'✅ **PRINT APROVADO** • Pedido #'+requestId+"));
  assert.ok(source.includes("**Aprovado por:** <@'+reviewerId+'>"));
  assert.ok(!source.includes('PRINT APROVADO MANUALMENTE'));
  assert.ok(source.includes('markApprovedMessage(message,result.id,!result.wasApproved,reviewerId)'));
  assert.ok(source.includes('markApprovedMessage(original,result.id,!result.wasApproved,reviewerId)'));
  assert.ok(source.includes('markApprovedMessage(original,id,!approved.wasApproved,i.user.id)'));
  assert.ok(source.includes('allowedMentions:{repliedUser:false,parse:[]}'));
});
test('respostas públicas do checker são temporárias e o print original permanece',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('const PROOF_REPLY_TTL_MS=BOT_NOTICE_TTL_MS;'));
  assert.ok(source.includes('scheduleTemporaryReplyDeletion(sent);'));
  assert.ok(source.includes('void sent.delete().catch('));
  assert.ok(source.includes('const reply=payload=>temporaryProofReply(message,payload);'));
  assert.ok(source.includes('await temporaryProofReply(message,{'));
  assert.ok(!source.includes('message.delete()'));
});
test('removido /resgatar sem alterar a exigência de acesso às keys',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(!source.includes("setName('resgatar')"));
  assert.ok(!source.includes("name==='resgatar'"));
  assert.ok(!source.includes('/resgatar'));
  assert.ok(!source.includes('reserveResend('));
  assert.ok(source.includes("if(name==='key')"));
  assert.ok(source.includes('if(!await authorized(i.user.id))'));
  assert.ok(source.includes('await deliver(i.user.id)'));
  assert.ok(source.includes('await rest.put(Routes.applicationCommands(client.user.id),{body:commands})'));
});


test('todas as mensagens públicas do bot, incluindo aviso de já aprovado, expiram em 15 segundos',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("const reply=payload=>temporaryProofReply(message,payload);"));
  assert.ok(code.includes('if(existingAccess.approved)return reply({content:approvedAccessReply(existingAccess)});'));
  assert.ok(code.includes("client.on('messageCreate',message=>{"));
  assert.ok(code.includes("message.author?.id===client.user?.id&&message.guildId"));
  assert.ok(code.includes("scheduleTemporaryReplyDeletion(message);"));
  assert.ok(code.includes("await cleanupOldBotMessages({deep:true}).catch("));
  assert.ok(code.includes("if(sent.guildId&&isLegacyPanel(sent))return;"));
  assert.ok(code.includes("const PROOF_REPLY_TTL_MS=BOT_NOTICE_TTL_MS;"));
  assert.ok(code.includes("const scheduledReplyIds=new Set();"));
  assert.ok(code.includes("void sent.delete().catch("));
  assert.ok(code.includes("await sendTemporaryDM(user,'✅ Seu print foi aprovado"));
  assert.ok(code.includes("await sendTemporaryDM(user,'Comprovante #'+id+' recusado."));
  assert.ok(code.includes("sendTemporaryDM(user,reviewReply(request.id,decision))"));
});
test('DM de key espera ativação e só é excluída depois do vencimento real',async()=>{
  const code=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("const dm=await user.send('**Sua Key Free External (FiveM)**"));
  assert.ok(code.includes('**Aguardando ativação.**'));
  assert.ok(code.includes('SET key_dm_message_id=$1,key_dm_channel_id=$2,key_dm_delete_after=NULL'));
  assert.ok(code.includes("async function cleanupExpiredKeyDMs()"));
  assert.ok(code.includes("key_dm_delete_after<=now()"));
  assert.ok(code.includes("await msg.delete();"));
  assert.ok(code.includes("setInterval(()=>void cleanupExpiredKeyDMs()"));
  assert.ok(code.includes("if(sent.guildId&&isLegacyPanel(sent))return;"));
  assert.ok(code.includes("await ensurePanel().catch("));
  assert.ok(code.includes("GatewayIntentBits.GuildMessages,...(watchImages?[GatewayIntentBits.MessageContent]:[])"));
  assert.ok(code.includes("return i.reply({content:'Comando exclusivo do proprietário.',flags:MessageFlags.Ephemeral})"));
});


test('limpeza periódica garante deleção mesmo se o temporizador do Render for perdido',async()=>{
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes("const PROOF_REPLY_TTL_MS=BOT_NOTICE_TTL_MS;"));
  assert.ok(source.includes("setInterval(()=>void cleanupOldBotMessages({onlyProof:true})"));
  assert.ok(source.includes("setInterval(()=>void cleanupOldBotMessages().catch"));
  assert.ok(source.includes("await cleanupOldBotMessages({deep:true})"));
  assert.ok(source.includes("sweepBotNotices({"));
  assert.ok(source.includes("botId:client.user.id"));
  assert.ok(source.includes("isPermanent:isLegacyPanel"));
  assert.ok(source.includes("ttlMs:PROOF_REPLY_TTL_MS"));
});

test('manual não ignora a checagem de reutilização exata de outras contas',async()=>{
  const s=await readFile(new URL('../manual-verification.mjs',import.meta.url),'utf8');
  assert.ok(s.includes('AND discord_user<>$2'));
  assert.ok(s.includes('proof_hash=$3'));
  assert.ok(s.includes("visual_evidence->>'image_content_hash'=$4"));
  assert.ok(s.indexOf("if(duplicate.rowCount)throw Error(")<s.indexOf("await grantAccess(request.discord_user);"));
});
