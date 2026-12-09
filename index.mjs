import {Client,GatewayIntentBits,SlashCommandBuilder,ContextMenuCommandBuilder,ApplicationCommandType,MessageFlags,REST,Routes,ActionRowBuilder,ButtonBuilder,ButtonStyle,PermissionFlagsBits,EmbedBuilder} from 'discord.js';
import pg from 'pg';
import http from 'node:http';
import crypto from 'node:crypto';
import {OWNER_ID,parseStockInput,cipherTools,addStock,claim,getStockCounts} from './core.mjs';
import {hasRequiredDiscordAccess,hasApprovedProof,ACCESS_DENIED_MESSAGE,VERIFICATION_REQUIRED_MESSAGE} from './access.mjs';
import {assignAndConfirmRole} from './role-recovery.mjs';
import {analyzeSubscriptionEvidence,visualStatusLabel,identityLabel,warmLocalOCR} from './proof.mjs';
import {decideVisualReview,reviewReply} from './auto-review.mjs';
import {isDiscordId,parseVerificationId,proofAttachment,sourceFromMessage,sameDiscordAttachment,approveStoredRequest} from './manual-verification.mjs';
import {BOT_NOTICE_TTL_MS,sweepBotNotices} from './message-cleanup.mjs';
import {inspectProofImage,screenReuseVerdict} from './proof-security.mjs';

const {DISCORD_TOKEN,DATABASE_URL,STOCK_ENCRYPTION_KEY,WATCH_CHANNEL_IMAGES='false'}=process.env;
if(!DISCORD_TOKEN||!DATABASE_URL||!STOCK_ENCRYPTION_KEY)throw Error('Configure DISCORD_TOKEN, DATABASE_URL e STOCK_ENCRYPTION_KEY.');
const cipher=cipherTools(STOCK_ENCRYPTION_KEY),pool=new pg.Pool({connectionString:DATABASE_URL,ssl:{rejectUnauthorized:true},max:5});
const watchImages=WATCH_CHANNEL_IMAGES==='true';
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,...(watchImages?[GatewayIntentBits.MessageContent]:[])]});
const GENERATE_CHANNEL_ID='1569115456944738546';
const ACCESS_ROLE_ID='1580111447965569024';
const GENERATE_BUTTON_ID='collins_generate_key_v1';
const BUCKET='external_fivem';
const PANEL_TEXT=[
  '**GERAR KEY FREE EXTERNAL | FIVEM**',
  '',
  'Basta clicar em **Gerar Key Free External** para receber sua key.',
  'A key tem validade de **1 hora**. Você poderá gerar outra **2 horas após a geração da anterior**.',
  '',
  '**Exemplo:** se gerar uma key às 14h, ela vencerá às 15h. A próxima estará disponível às 16h. Ou seja, depois que sua key vencer, faltará mais **1 hora** para gerar outra.'
].join('\n');
const commands=[
  new SlashCommandBuilder().setName('liberar').setDescription('Enviar comprovante para solicitar acesso')
    .addAttachmentOption(o=>o.setName('print').setDescription('Print da inscrição no canal Collins Store').setRequired(true)),
  // Explicitly clear old ManageGuild visibility on Discord re-registration.
  // OWNER_ID is still validated inside both handlers before any DB or role change.
  new SlashCommandBuilder().setName('verificar').setDescription('Aprovar print por pedido, usuário ou mensagem (só dono)')
    .setDefaultMemberPermissions(null)
    .addStringOption(o=>o.setName('id').setDescription('Número do pedido ou ID de usuário/mensagem').setRequired(true)),
  new ContextMenuCommandBuilder().setName('Verificar print').setType(ApplicationCommandType.Message)
    .setDefaultMemberPermissions(null),
  new SlashCommandBuilder().setName('key').setDescription('Gerar Key Free External após liberação'),
  new SlashCommandBuilder().setName('stock').setDescription('Importar keys External FiveM (somente dono)')
    .addAttachmentOption(o=>o.setName('arquivo').setDescription('TXT com uma key por linha'))
    .addStringOption(o=>o.setName('keys').setDescription('Keys separadas por linha').setMaxLength(6000)),
  new SlashCommandBuilder().setName('estoque').setDescription('Ver o estoque External FiveM (somente dono)'),
  new SlashCommandBuilder().setName('revisar').setDescription('Revisar comprovante e liberar cargo (somente dono)')
    .addStringOption(o=>o.setName('id').setDescription('ID do pedido').setRequired(true))
    .addStringOption(o=>o.setName('decisao').setDescription('Aprovar ou recusar').setRequired(true)
      .addChoices({name:'Aprovar',value:'approved'},{name:'Recusar',value:'rejected'})),
  new SlashCommandBuilder().setName('pendentes').setDescription('Consultar resultados de prints antigos e atuais (somente dono)'),
  new SlashCommandBuilder().setName('painel').setDescription('Atualizar o painel de geração (somente dono)'),
  new SlashCommandBuilder().setName('configurar-acesso').setDescription('Configurar o cargo nos canais (somente dono)'),
  new SlashCommandBuilder().setName('meu-acesso').setDescription('Diagnosticar cargo e visibilidade dos canais'),
  new SlashCommandBuilder().setName('corrigir-meu-acesso').setDescription('Liberar e diagnosticar o acesso do proprietário (somente dono)')
].map(c=>c.toJSON());
const isOwner=i=>i.user.id===OWNER_ID;
const timeTag=value=>'<t:'+Math.floor(new Date(value).getTime()/1000)+':R>';
const panelPayload=()=>({content:PANEL_TEXT,components:[
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(GENERATE_BUTTON_ID).setLabel('Gerar Key Free External').setStyle(ButtonStyle.Primary)
  )
]});

async function accessContext(){
  const channel=await client.channels.fetch(GENERATE_CHANNEL_ID);
  if(!channel?.guild||!channel.isTextBased()||!channel.messages)throw Error('Canal de geração não encontrado.');
  const guild=channel.guild,role=await guild.roles.fetch(ACCESS_ROLE_ID);
  if(!role)throw Error('Cargo de acesso não encontrado: '+ACCESS_ROLE_ID);
  return {guild,role,channel};
}
async function resolveDownloadChannel(guild,generationChannel){
  if(!generationChannel.parentId)return null;
  const all=await guild.channels.fetch();
  const matches=[...all.values()].filter(ch=>ch&&ch.id!==generationChannel.id&&
    ch.parentId===generationChannel.parentId&&ch.name==='download'&&ch.isTextBased());
  return matches.length===1?matches[0]:null;
}
async function authorized(userId){
  if(!await hasApprovedProof(pool,userId,BUCKET))return false;
  const {guild,role,channel}=await accessContext();
  let member=await guild.members.fetch({user:userId,force:true}).catch(()=>null);
  if(!member?.roles?.cache?.has(role.id)){
    // Approval exists in Postgres but Discord role may have been removed.
    // Repair role BEFORE refusing access to an approved user.
    try{
      await grantAccess(userId);
      member=await guild.members.fetch({user:userId,force:true});
    }catch(err){
      console.warn('Não foi possível restaurar cargo de usuário aprovado:',err?.message||String(err));
      return false;
    }
  }
  const download=await resolveDownloadChannel(guild,channel);
  return hasRequiredDiscordAccess({
    member,roleId:role.id,generationChannel:channel,downloadChannel:download,
    viewChannelPermission:PermissionFlagsBits.ViewChannel
  });
}
async function accessDiagnostics(userId){
  const {guild,role,channel}=await accessContext();
  const member=await guild.members.fetch({user:userId,force:true}).catch(()=>null);
  const download=await resolveDownloadChannel(guild,channel);
  const hasRole=Boolean(member?.roles.cache.has(role.id));
  const canView=target=>Boolean(member&&target?.permissionsFor?.(member)?.has(PermissionFlagsBits.ViewChannel));
  const genVisible=canView(channel),downloadVisible=canView(download);
  const approved=await hasApprovedProof(pool,userId,BUCKET);
  const allOK=approved&&hasRole&&genVisible&&downloadVisible;
  return {
    allOK,approved,hasRole,genVisible,downloadVisible,
    text:[
      '**Diagnóstico de acesso External FiveM**',
      (approved?'✅':'❌')+' Comprovante aprovado pela equipe no Supabase',
      (hasRole?'✅':'❌')+' Cargo obrigatório <@&'+role.id+'>',
      (genVisible?'✅':'❌')+' Acesso a <#'+channel.id+'>',
      (downloadVisible?'✅':'❌')+' Acesso ao #download',
      !download?'⚠️ O bot não achou exatamente um #download na mesma categoria do canal de geração.':'',
      allOK?'✅ LIBERADO: o botão pode gerar sua key.':'⛔ ACESSO NEGADO: o bot não irá entregar keys até todos os itens acima ficarem verdes.'
    ].filter(Boolean).join('\n')
  };
}
async function grantAccess(userId){
  const {guild,role}=await accessContext();
  return assignAndConfirmRole({
    guild,role,userId,manageRolesPermission:PermissionFlagsBits.ManageRoles,
    reason:'Comprovante aceito no sistema Collins.'
  });
}
async function repairApprovedAccess(userId){
  if(!await hasApprovedProof(pool,userId,BUCKET))return {approved:false,status:'not_approved'};
  try{
    const assignment=await grantAccess(userId);
    const diag=await accessDiagnostics(userId);
    if(!diag.allOK)return {approved:true,status:'partial',assigned:assignment.added,report:diag.text};
    return {approved:true,status:'ready',assigned:assignment.added};
  }catch(err){
    console.warn('Falha ao sincronizar cargo após aprovação:',err?.code||err?.message||String(err));
    const reason=String(err?.message||'Verifique Gerenciar Cargos e a hierarquia do bot.').slice(0,220);
    return {approved:true,status:'error',reason};
  }
}
function approvedAccessReply(result){
  if(result.status==='ready')
    return '✅ Sua verificação foi aprovada e o cargo de acesso está confirmado. Use /meu-acesso para consultar os canais.';
  if(result.status==='partial')
    return '⚠️ Seu comprovante está aprovado, mas seu acesso ainda está incompleto.\n'+result.report+'\nAvise a equipe para corrigir as permissões dos canais.';
  return '⚠️ Seu comprovante está aprovado no banco, mas o bot NÃO conseguiu atribuir ou confirmar o cargo. '+result.reason+
    ' Avise a equipe. Nenhuma key será liberada sem o cargo.';
}
async function restoreApprovedRolesAfterRestart(){
  const q=await pool.query(
    "SELECT DISTINCT discord_user FROM keyfree_private.requests WHERE bucket=$1 AND status='approved' AND resolved_at IS NOT NULL ORDER BY discord_user LIMIT 100",
    [BUCKET]
  );
  for(const {discord_user:userId} of q.rows){
    const result=await repairApprovedAccess(userId);
    if(result.status!=='ready')console.warn('Acesso aprovado não sincronizado:',userId,result.status,result.reason||'canais ou cargo incompletos');
    else console.log('Cargo de usuário aprovado confirmado:',userId);
  }
}
async function configureAccessChannels(){
  const {guild,role,channel}=await accessContext();
  if(!channel.parentId)throw Error('Coloque o canal de geração numa categoria com #download.');
  const download=await resolveDownloadChannel(guild,channel);
  if(!download)throw Error('Não encontrei exatamente um #download na categoria do canal de geração.');
  const bot=await guild.members.fetchMe(),targets=[channel,download];
  for(const target of targets)
    if(!target.permissionsFor(bot)?.has(PermissionFlagsBits.ManageChannels))
      throw Error('O bot precisa de Gerenciar Canais em #'+target.name);
  for(const target of targets){
    await target.permissionOverwrites.edit(guild.roles.everyone,{ViewChannel:false},{reason:'Proteger canais External FiveM'});
    await target.permissionOverwrites.edit(role,{ViewChannel:true,ReadMessageHistory:true},{reason:'Acesso External FiveM por cargo'});
    await target.permissionOverwrites.edit(bot,{ViewChannel:true,ReadMessageHistory:true,SendMessages:true},{reason:'Manter acesso do bot aos canais privados'});
  }
  console.log('Cargo configurado para #'+channel.name+' e #'+download.name);
  return download.name;
}
async function attachmentBytes(a,max,types){
  if(!a||a.size>max||!types.some(t=>(a.contentType||'').toLowerCase().startsWith(t)))
    throw Error('Arquivo inválido ou grande demais.');
  const u=new URL(a.url);
  if(u.protocol!=='https:'||!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname))
    throw Error('Origem do arquivo inválida.');
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok||Number(r.headers.get('content-length')||0)>max)throw Error('Não foi possível ler o arquivo.');
  const b=Buffer.from(await r.arrayBuffer());
  if(b.length>max)throw Error('Arquivo grande demais.');
  return b;
}
async function deliver(userId){
  const result=await claim(pool,userId,cipher,BUCKET);
  if(result.kind==='empty')return 'O estoque de External FiveM está vazio.';
  if(result.kind==='cooldown')return 'Você poderá gerar outra key '+timeTag(result.nextAt)+'.';
  if(result.kind==='active_other')return 'Você já tem uma key ativa de outro produto. Aguarde o vencimento e o intervalo de liberação.';
  if(result.kind==='existing')return 'Você já possui uma key ativada, válida até '+timeTag(result.expiresAt)+'. Confira a DM anterior.';
  if(result.kind==='pending_activation')return 'Sua key já foi entregue e está aguardando ativação. A validade de 1 hora ainda NÃO começou. Confira a DM anterior.';
  if(result.bucket!==BUCKET)throw Error('A key não é External FiveM.');
  try{
    const user=await client.users.fetch(userId);
    // Keep the key DM until actual activation + one hour. Never delete it
    // just because 60 minutes passed after delivery.
    const dm=await user.send('**Sua Key Free External (FiveM)**\nKey: '+result.key+
      '\n**Aguardando ativação.** A validade de 1 hora começa quando você cadastrar a key no sistema FiveM.'+
      '\nA próxima geração respeita o intervalo de 2 horas após a entrega.');
    try{
      const recorded=await pool.query(`UPDATE keyfree_private.claims
        SET key_dm_message_id=$1,key_dm_channel_id=$2,key_dm_delete_after=NULL
        WHERE discord_user=$3 AND license_id=$4 RETURNING discord_user`,
        [dm.id,dm.channelId,userId,result.licenseId]);
      if(recorded.rowCount!==1)throw Error('Não foi possível acompanhar o vencimento da key.');
    }catch(err){await dm.delete().catch(()=>{});throw err;}
    return 'Sua Key Free External foi enviada por DM!';
  }catch{
    return 'Sua key ficou reservada, mas a DM falhou. Ative suas mensagens privadas e procure a equipe.';
  }
}
function isLegacyPanel(m){
  return m.author.id===client.user.id&&m.components.some(r=>r.components.some(c=>
    c.customId===GENERATE_BUTTON_ID||c.customId?.startsWith('collins_choose_')));
}
async function ensurePanel(){
  const {channel}=await accessContext();
  if(!channel.permissionsFor(client.user)?.has(PermissionFlagsBits.ReadMessageHistory))
    throw Error('Bot precisa da permissão Ler histórico de mensagens.');
  let before=null,panels=[];
  for(let page=0;page<10;page++){
    const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
    if(!messages.size)break;
    panels.push(...messages.filter(isLegacyPanel).values());
    before=messages.last().id;
    if(messages.size<100)break;
  }
  panels.sort((a,b)=>a.id===b.id?0:(BigInt(a.id)>BigInt(b.id)?-1:1));
  if(panels.length){
    await panels[0].edit(panelPayload());
    for(const duplicate of panels.slice(1))
      await duplicate.delete().catch(e=>console.warn('Painel antigo não removido:',e.code||e.message));
  }else await channel.send(panelPayload());
  console.log('Painel External FiveM atualizado.');
}
function proofEmbed(id,evidence,review){
  const e=typeof evidence==='string'?{status:evidence}:evidence||{status:'unavailable'};
  const green=review?.status==='approved',red=review?.status==='rejected'&&e.status==='not_subscribed';
  const inconclusive=review?.status==='rejected'&&!red&&e.status!=='visual_match';
  const safe=text=>String(text||'').replace(/[@<>`]/g,' ').trim();
  const context=[];
  if(e.language&&e.language!=='indeterminado')context.push('**Idioma detectado:** '+safe(e.language).slice(0,30));
  if(e.channel_identity)context.push('**Canal:** '+identityLabel(e.channel_identity));
  if(e.button_text)context.push('**Botão identificado:** '+safe(e.button_text).slice(0,65));
  if(Number.isFinite(e.confidence)&&e.confidence>0){
    context.push('**Confiança da leitura de texto (OCR):** '+Math.round(e.confidence*100)+'% (não é prova de inscrição)');
  }
  if(e.reason)context.push('**Análise:** '+safe(e.reason).slice(0,230));
  if(e.fraud_result&&e.fraud_result!=='clear')context.push('**Segurança:** '+safe(e.fraud_reason).slice(0,230));
  if(e.engine==='ocr_local')context.push('**Motor:** OCR local, sem API paga.');
  if(Number(e.review_passes)>1)context.push('**Tentativas de leitura:** '+Number(e.review_passes)+' modos de OCR.');
  return new EmbedBuilder()
    .setColor(green?0x22c55e:red?0xdc2626:0xf59e0b)
    .setTitle(green?'✅ PRINT ACEITO AUTOMATICAMENTE':e.fraud_result&&e.fraud_result!=='clear'?'⚠️ REVISÃO DE SEGURANÇA':red?'❌ INSCRIÇÃO NÃO IDENTIFICADA':inconclusive?'⚠️ OCR INCONCLUSIVO - REVISÃO MANUAL':review?.status==='rejected'?'⚠️ ERRO AO LIBERAR CARGO':'⏳ PROCESSANDO IMAGEM')
    .setDescription([
      '**Pedido #'+id+'**',visualStatusLabel(e.status),
      ...context,
      '',
      'Leitura de texto sem API paga. Envie a tela com o cabeçalho do canal e o botão Inscrito visíveis. Nome ou logotipo sozinhos não confirmam o canal. O print NÃO comprova inscrição real.',
      reviewReply(id,review)||'A análise será concluída automaticamente.'
    ].join('\n'));
}
async function analyzeWithDeadline(bytes,mimeType){
  let timer;
  try{
    return await Promise.race([
      analyzeSubscriptionEvidence({bytes,mimeType}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('OCR_TIMEOUT')),90000);})
    ]);
  }catch(err){
    console.warn('OCR indisponível ou esgotado:',err.code||err.message);
    return {status:'unavailable',state:'unknown',channel_identity:'weak_or_missing',
      language:'indeterminado',confidence:0,button_text:'',needs_manual_review:false,
      reason:'Leitura não concluída em 90 segundos. Envie outra imagem.',engine:'ocr_local'};
  }finally{clearTimeout(timer);}
}
async function completeVisualReview({id,userId,hash,evidence}){
  const db=await pool.connect();
  let transaction=false;
  try{
    await db.query('BEGIN');transaction=true;
    // Do the cross-account check within the same transaction as approval.
    // Same payloads serialize here, so two concurrent requests cannot both
    // pass an exact-reuse check and receive automatic approval.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',
      [evidence.image_content_hash||hash]);
    const previous=await db.query(
      `SELECT id,proof_hash,
              visual_evidence->>'image_content_hash' AS image_content_hash,
              visual_evidence->>'ocr_fingerprint' AS ocr_fingerprint,
              visual_evidence->>'image_bytes' AS image_bytes
         FROM keyfree_private.requests
        WHERE bucket=$1 AND discord_user<>$2
          AND (proof_hash=$3 OR
               ($4<>'' AND visual_evidence->>'image_content_hash'=$4) OR
               ($5<>'' AND visual_evidence->>'ocr_fingerprint'=$5))
        ORDER BY CASE WHEN proof_hash=$3 THEN 0
                      WHEN $4<>'' AND visual_evidence->>'image_content_hash'=$4 THEN 1
                      ELSE 2 END,id DESC LIMIT 100`,
      [BUCKET,userId,hash,evidence.image_content_hash||'',evidence.ocr_fingerprint||'']
    );
    // Mutate the caller's evidence as well, so the Discord embed displays the
    // security verdict that is persisted to the database.
    Object.assign(evidence,screenReuseVerdict({
      evidence,otherRequests:previous.rows,originalHash:hash
    }));
    const decision=decideVisualReview(evidence);
    // Conditional update ensures stale OCR work cannot approve a replaced image.
    const updated=await db.query(
      `UPDATE keyfree_private.requests
         SET status=$1,resolved_at=now(),visual_check=$2,visual_checked_at=now(),
             visual_evidence=$3::jsonb
       WHERE id=$4 AND discord_user=$5 AND proof_hash=$6 AND status='pending'
       RETURNING id`,
      [decision.status,evidence.status,JSON.stringify({...evidence,auto_review:true,auto_reason:decision.reason}),id,userId,hash]
    );
    if(!updated.rowCount){
      await db.query('ROLLBACK');transaction=false;
      return {status:'superseded',reason:'Comprovante substituído ou já analisado.'};
    }
    if(decision.status==='approved')await grantAccess(userId);
    await db.query('COMMIT');transaction=false;
    return decision;
  }catch(err){
    if(transaction)await db.query('ROLLBACK').catch(()=>{});
    console.warn('Falha de liberação automática de #'+id+':',err.code||err.message);
    const reason='A análise foi concluída, mas o bot não conseguiu liberar o cargo. Avise a equipe e confira as permissões de Gerenciar Cargos.';
    await pool.query(
      `UPDATE keyfree_private.requests SET status='rejected',resolved_at=now(),
          visual_check=$1,visual_checked_at=now(),visual_evidence=$2::jsonb
        WHERE id=$3 AND discord_user=$4 AND proof_hash=$5 AND status='pending'`,
      [evidence.status,JSON.stringify({...evidence,auto_review:true,auto_error:'grant_access_failed'}),id,userId,hash]
    ).catch(error=>console.warn('Falha ao registrar status de OCR:',error.code||error.message));
    return {status:'rejected',reason};
  }finally{
    db.release();
  }
}
async function reviewStoredPending(){
  const pending=await pool.query(
    `SELECT id,discord_user,image_url,proof_hash,visual_evidence
       FROM keyfree_private.requests
      WHERE bucket='external_fivem' AND status='pending'
        AND created_at<now()-interval '90 seconds'
      ORDER BY created_at LIMIT 6`
  );
  for(const request of pending.rows){
    let evidence;
    try{
      const name=new URL(request.image_url).pathname.toLowerCase();
      const mime=name.endsWith('.webp')?'image/webp':name.endsWith('.jpg')||name.endsWith('.jpeg')?'image/jpeg':'image/png';
      const bytes=await attachmentBytes({url:request.image_url,size:0,contentType:mime},5*1024*1024,
        ['image/png','image/jpeg','image/webp']);
      evidence={...await analyzeWithDeadline(bytes,mime),...inspectProofImage(bytes,mime)};
    }catch(err){
      evidence={status:'unavailable',state:'unknown',channel_identity:'weak_or_missing',
        language:'indeterminado',confidence:0,reason:'Imagem antiga indisponível; reenvie outra foto.',
        button_text:'',needs_manual_review:false,engine:'ocr_local'};
      console.warn('Não foi possível reler o pedido #'+request.id+':',err.code||err.message);
    }
    // Preserve the source message for eventual manual review and checkmark.
    evidence={...evidence,...sourceMetadata(request.visual_evidence)};
    // Preserve a one-time retry marker even when old Discord links expire.
    evidence.ocr_revision='focused_v3';
    const decision=await completeVisualReview({
      id:request.id,userId:request.discord_user,hash:request.proof_hash,evidence
    });
    if(decision.status==='superseded')continue;
    await client.users.fetch(request.discord_user)
      .then(user=>sendTemporaryDM(user,reviewReply(request.id,decision)))
      .catch(err=>console.warn('Não foi possível avisar usuário do pedido #'+request.id+':',err.code||err.message));
  }
}
// Upgrade a small number of recent OCR-only false negatives once per revision.
// Never re-open manually moderated proofs or known unsubscribed screenshots.
async function retryRecentOcrFailures(){
  const result=await pool.query(`
    UPDATE keyfree_private.requests SET status='pending',resolved_at=NULL
     WHERE id IN (
       SELECT r.id FROM keyfree_private.requests AS r
        WHERE r.bucket='external_fivem' AND r.status='rejected'
          AND r.visual_check IN ('uncertain','unavailable')
          AND r.created_at>now()-interval '24 hours'
          AND r.created_at<now()-interval '90 seconds'
          AND r.visual_evidence->>'auto_review'='true'
          AND COALESCE(r.visual_evidence->>'ocr_revision','')<>'focused_v4'
          AND abs(extract(epoch FROM (r.resolved_at-r.visual_checked_at)))<1
          -- Only retry the newest request for each person. Reopening several old
          -- requests at once violates the one-pending-per-user unique index.
          AND NOT EXISTS (
            SELECT 1 FROM keyfree_private.requests AS newer
             WHERE newer.discord_user=r.discord_user AND newer.bucket=r.bucket
               AND (newer.created_at,newer.id)>(r.created_at,r.id)
          )
          AND NOT EXISTS (
            SELECT 1 FROM keyfree_private.requests AS current
             WHERE current.discord_user=r.discord_user
               AND current.bucket='external_fivem'
               AND current.status IN ('pending','approved')
          )
        ORDER BY r.created_at DESC LIMIT 12
     )
     RETURNING id
  `);
  if(result.rowCount)console.log('Reprocessando OCR inconclusivo anterior:',result.rowCount);
}
let oldReviewBusy=false;
async function runOldReview(){
  if(oldReviewBusy)return;
  oldReviewBusy=true;
  try{await reviewStoredPending();}
  catch(err){console.warn('Falha na varredura de pedidos antigos:',err.code||err.message);}
  finally{oldReviewBusy=false;}
}

function sourceMetadata(value){
  const e=value&&typeof value==='object'?value:{};
  return isDiscordId(e.source_message_id)&&isDiscordId(e.source_channel_id)
    ?{source_message_id:e.source_message_id,source_channel_id:e.source_channel_id}
    :{};
}
async function proofChannelForGuild(){
  const {guild}=await accessContext();
  const channels=await guild.channels.fetch();
  const channelsFound=[...channels.values()].filter(c=>c?.name==='liberar-acesso'&&c.isTextBased()&&c.messages);
  if(channelsFound.length!==1)throw Error('Preciso de exatamente um canal #liberar-acesso no servidor.');
  return channelsFound[0];
}
async function originalMessageForRequest(request,channel){
  const metadata=sourceMetadata(request.visual_evidence);
  if(metadata.source_message_id&&metadata.source_channel_id===channel.id){
    const msg=await channel.messages.fetch(metadata.source_message_id).catch(()=>null);
    if(msg?.author?.id===request.discord_user&&proofAttachment(msg))return msg;
  }
  // Legacy OCR requests did not save source IDs; inspect recent channel history.
  const recent=await channel.messages.fetch({limit:100}).catch(()=>null);
  const proofPath=request.image_url;
  return recent?.find(msg=>msg.author?.id===request.discord_user&&
    [...(msg.attachments?.values()||[])].some(a=>sameDiscordAttachment(a.url,proofPath)))||null;
}
// Replies to normal Discord messages cannot be ephemeral.
// Delete only the bot's replies; the original screenshot and its reaction remain.
const PROOF_REPLY_TTL_MS=BOT_NOTICE_TTL_MS;
const KEY_DM_MAX_TTL_MS=60*60_000;
const scheduledReplyIds=new Set();
function scheduleTemporaryReplyDeletion(sent,delayMs=PROOF_REPLY_TTL_MS){
  if(!sent?.id||typeof sent.delete!=='function'||scheduledReplyIds.has(sent.id))return;
  // O painel com botão não pode desaparecer, mas os avisos podem.
  if(sent.guildId&&isLegacyPanel(sent))return;
  scheduledReplyIds.add(sent.id);
  const elapsed=Math.max(0,Date.now()-(sent.createdTimestamp||Date.now()));
  const remaining=Math.max(100,delayMs-elapsed);
  const timer=setTimeout(()=>{
    scheduledReplyIds.delete(sent.id);
    void sent.delete().catch(err=>console.warn('Resposta temporária não removida:',err?.code||err?.message||String(err)));
  },remaining);
  timer.unref?.();
}
async function sendTemporaryDM(user,payload,delayMs=PROOF_REPLY_TTL_MS){
  const sent=await user.send(payload);
  scheduleTemporaryReplyDeletion(sent,delayMs);
  return sent;
}
let keyDMWorkerBusy=false;
async function cleanupExpiredKeyDMs(){
  if(keyDMWorkerBusy)return;
  keyDMWorkerBusy=true;
  try{
    const result=await pool.query(`SELECT c.discord_user,c.key_dm_message_id,c.key_dm_channel_id
      FROM keyfree_private.claims c
      JOIN collins_private.licenses l ON l.id=c.license_id
      WHERE c.key_dm_message_id IS NOT NULL
        AND (c.key_dm_delete_after<=now() OR l.revoked_at IS NOT NULL)
      ORDER BY c.key_dm_delete_after NULLS LAST LIMIT 100`);
    for(const r of result.rows){
      let done=false;
      try{
        const user=await client.users.fetch(r.discord_user);
        const channel=await user.createDM();
        if(r.key_dm_channel_id&&r.key_dm_channel_id!==channel.id)
          throw Error('Canal de DM não corresponde.');
        const msg=await channel.messages.fetch(r.key_dm_message_id);
        await msg.delete();
        done=true;
      }catch(err){
        if(err?.code===10008)done=true;
        else console.warn('Não foi possível remover DM da key vencida:',err?.code||err?.message||String(err));
      }
      if(done)await pool.query(`UPDATE keyfree_private.claims
        SET key_dm_message_id=NULL,key_dm_channel_id=NULL,key_dm_delete_after=NULL
        WHERE discord_user=$1 AND key_dm_message_id=$2`,
        [r.discord_user,r.key_dm_message_id]);
    }
  }finally{keyDMWorkerBusy=false;}
}

let cleanupBusy=false;
async function cleanupOldBotMessages({onlyProof=false,deep=false}={}){
  if(cleanupBusy)return;
  cleanupBusy=true;
  try{
    const {guild}=await accessContext();
    const channels=await guild.channels.fetch();
    for(const channel of channels.values()){
      if(!channel?.isTextBased()||!channel.messages?.fetch)continue;
      if(onlyProof&&channel.name!=='liberar-acesso')continue;
      try{
        const {deleted}=await sweepBotNotices({
          channel,botId:client.user.id,
          isPermanent:isLegacyPanel,
          ttlMs:PROOF_REPLY_TTL_MS,
          pages:deep?5:1,
          onDeleteError:err=>console.warn('Não removi mensagem no canal '+channel.name+':',err?.code||err?.message||String(err))
        });
        if(deleted)console.log('Avisos temporários removidos de #'+channel.name+': '+deleted);
      }catch(err){console.warn('Falha na limpeza de #'+channel.name+':',err?.code||err?.message||String(err));}
    }
  }finally{
    cleanupBusy=false;
  }
}
async function temporaryProofReply(message,payload){
  const sent=await message.reply({...payload,allowedMentions:{repliedUser:false,parse:[]}});
  scheduleTemporaryReplyDeletion(sent);
  return sent;
}
async function markApprovedMessage(message,requestId,manual,reviewerId=null){
  if(!message)return false;
  let marked=false;
  try{await message.react('✅');marked=true;}
  catch(err){console.warn('Sem permissão para reagir ao print:',err?.message||String(err));}
  if(manual){
    try{
      await temporaryProofReply(message,{
        content:'✅ **PRINT APROVADO** • Pedido #'+requestId+
          '\n**Aprovado por:** <@'+reviewerId+'>\nCargo de acesso liberado. Confira #download e #gerar-key-free-external.'
      });
    }catch(err){console.warn('Sem permissão para responder ao print aprovado:',err?.message||String(err));}
  }
  return marked;
}
async function approveStoredProof(requestId,reviewerId,sourceMessage=null){
  return approveStoredRequest({
    pool,requestId,reviewerId,bucket:BUCKET,grantAccess,
    source:sourceMessage?sourceFromMessage(sourceMessage):{}
  });
}
async function manuallyApproveMessage(message,reviewerId){
  const channel=await proofChannelForGuild();
  if(message?.channelId!==channel.id||message.guildId!==channel.guild.id||message.author?.bot)
    throw Error('Clique na mensagem original de uma pessoa em #liberar-acesso.');
  const attachment=proofAttachment(message);
  if(!attachment)throw Error('A mensagem precisa conter uma imagem PNG, JPG ou WebP de até 5 MB.');
  const userId=message.author.id,source=sourceFromMessage(message);
  let q=await pool.query(
    "SELECT id,image_url,visual_evidence FROM keyfree_private.requests "+
    "WHERE discord_user=$1 AND bucket=$2 ORDER BY created_at DESC,id DESC LIMIT 20",
    [userId,BUCKET]
  );
  // Signed Discord attachment URLs change over time. Compare immutable file paths.
  const previous=q.rows.find(r=>r.visual_evidence?.source_message_id===message.id||
    sameDiscordAttachment(r.image_url,attachment.url));
  let requestId=previous?.id;
  if(!requestId){
    // The owner can verify even a photo sent while the watcher was offline.
    // Create a real stored proof, but do not run or bypass the authorization guard.
    const bytes=await attachmentBytes(attachment,5*1024*1024,['image/png','image/jpeg','image/webp']);
    const hash=crypto.createHash('sha256').update(bytes).digest('hex');
    q=await pool.query(
      "INSERT INTO keyfree_private.requests(discord_user,image_url,proof_hash,bucket,visual_evidence) "+
      "VALUES($1,$2,$3,$4,$5::jsonb) "+
      "ON CONFLICT (discord_user) WHERE status='pending' "+
      "DO UPDATE SET image_url=excluded.image_url,proof_hash=excluded.proof_hash,"+
      "created_at=now(),visual_check='unavailable',visual_checked_at=NULL,visual_evidence=excluded.visual_evidence "+
      "RETURNING id",
      [userId,attachment.url,hash,BUCKET,JSON.stringify({...source,...inspectProofImage(bytes,(attachment.contentType||'').split(';')[0].toLowerCase())})]
    );
    requestId=q.rows[0].id;
  }
  const result=await approveStoredProof(requestId,reviewerId,message);
  const marked=await markApprovedMessage(message,result.id,!result.wasApproved,reviewerId);
  return result.wasApproved?'✅ O pedido #'+result.id+' já estava aprovado. Cargo conferido.':
    '✅ Pedido #'+result.id+' aprovado por <@'+reviewerId+'>. Cargo liberado para <@'+result.userId+'>.'+
    (marked?' Print original marcado com ✅.':' Não consegui adicionar a reação no print. Confira a permissão Adicionar reações.');
}
async function approveRecordedRequest(request,reviewerId,channel){
  if(!isDiscordId(request?.discord_user)||!String(request.image_url||'').startsWith('https://cdn.discordapp.com/'))
    throw Error('O pedido não contém um comprovante de imagem válido.');
  const original=await originalMessageForRequest(request,channel);
  const result=await approveStoredProof(request.id,reviewerId,original);
  const marked=original?await markApprovedMessage(original,result.id,!result.wasApproved,reviewerId):false;
  return '✅ Pedido #'+result.id+' aprovado por <@'+reviewerId+'>. Cargo liberado para <@'+result.userId+'>.'+
    (marked?' Print original marcado com ✅.':original?
      ' Não consegui reagir ao print original. Confira Adicionar reações.':
      ' Não foi possível localizar o print original para reagir.');
}
async function manuallyApproveById(rawId,reviewerId){
  const id=parseVerificationId(rawId);
  const channel=await proofChannelForGuild();
  if(id.kind==='request'){
    const q=await pool.query(
      "SELECT id,discord_user,image_url,visual_evidence FROM keyfree_private.requests "+
      "WHERE id=$1 AND bucket=$2 LIMIT 1",
      [id.value,BUCKET]
    );
    if(!q.rowCount)throw Error('Pedido #'+id.value+' não encontrado.');
    return approveRecordedRequest(q.rows[0],reviewerId,channel);
  }
  const message=await channel.messages.fetch(id.value).catch(()=>null);
  if(message)return manuallyApproveMessage(message,reviewerId);
  const q=await pool.query(
    "SELECT id,discord_user,image_url,visual_evidence FROM keyfree_private.requests "+
    "WHERE discord_user=$1 AND bucket=$2 ORDER BY created_at DESC,id DESC LIMIT 1",
    [id.value,BUCKET]
  );
  if(!q.rowCount)throw Error('ID não corresponde a uma mensagem acessível ou usuário com print registrado.');
  return approveRecordedRequest(q.rows[0],reviewerId,channel);
}

async function createProofRequest(userId,attachment,message=null){
  const mimeType=(attachment?.contentType||'').split(';')[0].toLowerCase();
  const proof=await attachmentBytes(attachment,5*1024*1024,['image/png','image/jpeg','image/webp']);
  const hash=crypto.createHash('sha256').update(proof).digest('hex');
  // A previously submitted screenshot is allowed to be analyzed again.
  // Store the original Discord message reference so both manual and auto review
  // can react to the actual image, without adding exposed database columns.
  const source={...(message?sourceFromMessage(message):{}),...inspectProofImage(proof,mimeType)};
  const created=await pool.query(
    `INSERT INTO keyfree_private.requests(discord_user,image_url,proof_hash,bucket,visual_evidence)
     VALUES($1,$2,$3,'external_fivem',$4::jsonb)
     ON CONFLICT (discord_user) WHERE status='pending'
     DO UPDATE SET image_url=excluded.image_url,proof_hash=excluded.proof_hash,
       created_at=now(),visual_check='unavailable',visual_checked_at=NULL,
       visual_evidence=excluded.visual_evidence
     RETURNING id`,
    [userId,attachment.url,hash,JSON.stringify(source)]
  );
  const id=created.rows[0].id;
  const evidence={...await analyzeWithDeadline(proof,mimeType),...source};
  const review=await completeVisualReview({id,userId,hash,evidence});
  return {id,evidence,review};
}
async function submitProof(i){
  if(!i.guildId)return i.editReply('Use /liberar no servidor Collins Store.');
  const {guild}=await accessContext();
  if(i.guildId!==guild.id)return i.editReply('Use /liberar no servidor Collins Store.');
  if(i.channel?.name!=='liberar-acesso')return i.editReply('Envie seu print com /liberar em #liberar-acesso.');
  const existingAccess=await repairApprovedAccess(i.user.id);
  if(existingAccess.approved)return i.editReply(approvedAccessReply(existingAccess));
  const proof=await createProofRequest(i.user.id,i.options.getAttachment('print'));
  return i.editReply({embeds:[proofEmbed(proof.id,proof.evidence,proof.review)]});
}

client.once('ready',()=>{
  console.log('Bot conectado como '+client.user.tag);
  void warmLocalOCR().then(()=>console.log('OCR local inicializado.'))
    .catch(err=>console.warn('OCR local não inicializou:',err?.message||String(err)));
  (async()=>{
    await configureAccessChannels().catch(e=>console.warn('Ajuste de permissões necessário:',e.message));
    await restoreApprovedRolesAfterRestart().catch(e=>console.warn('Falha ao recuperar cargos aprovados na inicialização:',e.message));
    await ensurePanel().catch(e=>console.error('Falha ao atualizar painel:',e.message));
    await cleanupOldBotMessages({deep:true}).catch(e=>console.warn('Falha ao limpar mensagens antigas:',e.message));
    await cleanupExpiredKeyDMs().catch(e=>console.warn('Limpeza de DM de key:',e.message));
    setInterval(()=>void cleanupExpiredKeyDMs().catch(e=>console.warn('Limpeza de DM de key:',e.message)),30_000).unref();
    // Reinícios do Render perdem timeouts antigos. A limpeza recorrente recupera
    // avisos que ficaram para trás e não depende do evento messageCreate.
    setInterval(()=>void cleanupOldBotMessages({onlyProof:true}).catch(e=>console.warn('Limpeza de #liberar-acesso:',e.message)),5_000).unref();
    setInterval(()=>void cleanupOldBotMessages().catch(e=>console.warn('Limpeza dos avisos:',e.message)),30_000).unref();
    await retryRecentOcrFailures().catch(e=>console.warn('Não foi possível reabrir OCR inconclusivo:',e.message));
    setInterval(runOldReview,60000).unref();
    void runOldReview();
  })().catch(e=>console.error('Falha na inicialização do painel:',e.message));
});
// Até avisos antigos de "já aprovado" desaparecem: não deixar mensagens do bot nos canais.
client.on('messageCreate',message=>{
  if(message.author?.id===client.user?.id&&message.guildId)
    scheduleTemporaryReplyDeletion(message);
});
// Para prints enviados diretamente ao #liberar-acesso, é preciso ativar
// Message Content Intent no Discord Developer Portal e WATCH_CHANNEL_IMAGES=true.
if(watchImages){
  client.on('messageCreate',async message=>{
    if(message.author.bot||!message.guild||message.channel?.name!=='liberar-acesso')return;
    if(!message.attachments.size)return;
    const reply=payload=>temporaryProofReply(message,payload);
    try{
      const {guild}=await accessContext();
      if(message.guild.id!==guild.id)return;
      const existingAccess=await repairApprovedAccess(message.author.id);
      if(existingAccess.approved)return reply({content:approvedAccessReply(existingAccess)});
      const image=[...message.attachments.values()].find(a=>
        ['image/png','image/jpeg','image/webp'].includes((a.contentType||'').split(';')[0].toLowerCase())&&
        a.size<=5*1024*1024
      );
      if(!image)return reply({content:'⚠️ Envie um print PNG, JPEG ou WebP de até 5 MB.'});
      const created=await createProofRequest(message.author.id,image,message);
      if(created.review.status==='approved')await markApprovedMessage(message,created.id,false);
      return reply({embeds:[proofEmbed(created.id,created.evidence,created.review)]});
    }catch(e){
      console.warn('Falha no checker de print:',e.code||e.message);
      await reply({content:'⚠️ Não consegui processar a foto agora. Use /liberar com a imagem ou avise a equipe.'})
        .catch(err=>console.warn('Sem permissão para responder em #liberar-acesso:',err.code||err.message));
    }
  });
}
client.on('interactionCreate',async i=>{
  if(i.isMessageContextMenuCommand()){
    if(i.commandName!=='Verificar print')return;
    if(!isOwner(i))return i.reply({content:'Verificação manual exclusiva do proprietário.',flags:MessageFlags.Ephemeral});
    await i.deferReply({flags:MessageFlags.Ephemeral});
    try{return i.editReply(await manuallyApproveMessage(i.targetMessage,i.user.id));}
    catch(err){console.error('Falha na verificação manual:',err?.message||String(err));
      return i.editReply('Não foi possível aprovar: '+String(err?.message||err).slice(0,250));}
  }
  if(i.isButton()){
    if(i.customId!==GENERATE_BUTTON_ID&&!i.customId.startsWith('collins_choose_'))return;
    if(i.channelId!==GENERATE_CHANNEL_ID)
      return i.reply({content:'Use o botão no canal #gerar-key-free-external.',flags:MessageFlags.Ephemeral});
    await i.deferReply({flags:MessageFlags.Ephemeral});
    try{
      if(!await authorized(i.user.id))
        return i.editReply(VERIFICATION_REQUIRED_MESSAGE+'\n'+ACCESS_DENIED_MESSAGE);
      if(i.customId!==GENERATE_BUTTON_ID)
        return i.editReply('Painel antigo. Use o novo botão Gerar Key Free External.');
      return i.editReply(await deliver(i.user.id));
    }catch(e){console.error('Falha no botão:',e.code||e.message);return i.editReply('Não foi possível gerar sua key. Avise a equipe.');}
  }
  if(!i.isChatInputCommand())return;
  const name=i.commandName;
  if(['stock','estoque','revisar','verificar','pendentes','painel','configurar-acesso','corrigir-meu-acesso'].includes(name)&&!isOwner(i))
    return i.reply({content:'Comando exclusivo do proprietário.',flags:MessageFlags.Ephemeral});
  if(name==='stock'&&i.guildId)
    return i.reply({content:'Use /stock no privado do bot.',flags:MessageFlags.Ephemeral});
  if(name==='key'&&(!i.guildId||i.channelId!==GENERATE_CHANNEL_ID))
    return i.reply({content:ACCESS_DENIED_MESSAGE,flags:MessageFlags.Ephemeral});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  try{
    if(name==='stock'){
      const f=i.options.getAttachment('arquivo'),raw=i.options.getString('keys');
      if(Boolean(f)===Boolean(raw))throw Error('Informe arquivo TXT ou keys em texto.');
      const txt=f?(await attachmentBytes(f,256000,['text/plain','application/octet-stream'])).toString('utf8'):raw;
      const parsed=parseStockInput(txt),result=await addStock(pool,parsed.keys,cipher,BUCKET);
      return i.editReply('**External FiveM**: '+result.added+' novas, '+result.restored+' devolvidas ao estoque. Não reutilizadas: '+result.cooling+' ainda válidas/em uso, '+result.assigned+' vinculadas, '+result.revoked+' revogadas, '+result.alreadyStocked+' já disponíveis, '+result.expiredUnstocked+' vencidas fora do estoque, '+result.unknown+' desconhecidas, '+result.wrongCategory+' de outro produto, '+parsed.repeated+' repetidas no arquivo e '+parsed.invalid+' inválidas.');
    }
    if(name==='estoque'){
      const all=await getStockCounts(pool),counts=all[BUCKET];
      return i.editReply('**Estoque External FiveM**\nDisponíveis: '+counts.available+'\nEntregues: '+counts.issued);
    }
    if(name==='painel'){await ensurePanel();return i.editReply('Painel External FiveM atualizado com um único botão.');}
    if(name==='configurar-acesso'){
      const download=await configureAccessChannels();
      return i.editReply('Acesso configurado para o cargo <@&'+ACCESS_ROLE_ID+'> em #gerar-key-free-external e #'+download+'.');
    }
    if(name==='meu-acesso'){
      const result=await repairApprovedAccess(i.user.id);
      const report=await accessDiagnostics(i.user.id);
      return i.editReply(report.text+(result.status==='error'?'\n⚠️ Erro ao restaurar o cargo: '+result.reason:''));
    }
    if(name==='corrigir-meu-acesso'){
      await configureAccessChannels();
      if(await hasApprovedProof(pool,i.user.id,BUCKET))await grantAccess(i.user.id);
      return i.editReply((await accessDiagnostics(i.user.id)).text);
    }
    if(name==='verificar'){
      if(!i.guildId)throw Error('Use /verificar no servidor Collins Store.');
      const {guild}=await accessContext();
      if(i.guildId!==guild.id)throw Error('Use /verificar no servidor Collins Store.');
      return i.editReply(await manuallyApproveById(i.options.getString('id'),i.user.id));
    }
    if(name==='liberar')return submitProof(i);
    if(name==='key'){
      if(!await authorized(i.user.id))
        return i.editReply(VERIFICATION_REQUIRED_MESSAGE+'\n'+ACCESS_DENIED_MESSAGE);
      return i.editReply(await deliver(i.user.id));
    }
    if(name==='pendentes'){
      const q=await pool.query("SELECT id,discord_user,image_url,status,visual_check,visual_evidence FROM keyfree_private.requests WHERE bucket='external_fivem' ORDER BY id DESC LIMIT 15");
      return i.editReply(q.rowCount?q.rows.map(r=>{
        const e=r.visual_evidence||{};
        const context=[e.fraud_result&&e.fraud_result!=='clear'?'⚠️ Segurança: '+e.fraud_result:'',e.language?'idioma '+String(e.language).slice(0,18):'',
          e.channel_identity?identityLabel(e.channel_identity):'',
          e.button_text?'botão '+String(e.button_text).replace(/[@<>]/g,' ').slice(0,50):'']
          .filter(Boolean).join(' | ');
        return '#'+r.id+' • <@'+r.discord_user+'> • '+(r.status==='approved'?'✅ Liberado':r.status==='rejected'?'❌ Não liberado':'⏳ Processando')+' • '+visualStatusLabel(r.visual_check)+
          (context?'\n'+context:'')+'\n'+r.image_url;
      }).join('\n').slice(0,1900):'Nenhum comprovante registrado.');
    }
    if(name==='revisar'){
      const id=i.options.getString('id'),decision=i.options.getString('decisao');
      if(!/^\d{1,15}$/.test(id)||!['approved','rejected'].includes(decision))throw Error('Pedido inválido.');
      const q=await pool.query("SELECT discord_user,status,image_url,visual_evidence FROM keyfree_private.requests WHERE id=$1 AND bucket='external_fivem'",[id]);
      if(!q.rowCount||!['pending','rejected'].includes(q.rows[0].status))return i.editReply('Pedido inexistente ou já aprovado.');
      const userId=q.rows[0].discord_user;
      if(decision==='approved'){
        const approved=await approveStoredProof(id,i.user.id);
        try{
          const channel=await proofChannelForGuild();
          const original=await originalMessageForRequest({
            discord_user:userId,image_url:q.rows[0].image_url,visual_evidence:q.rows[0].visual_evidence
          },channel);
          if(original)await markApprovedMessage(original,id,!approved.wasApproved,i.user.id);
        }catch(err){
          console.warn('Comprovante aprovado, mas a imagem não pôde ser marcada:',err?.message||String(err));
        }
        try{
          const user=await client.users.fetch(userId);
          await sendTemporaryDM(user,'✅ Seu print foi aprovado manualmente pela equipe Collins. Cargo liberado em #download e #gerar-key-free-external.');
        }catch{}
        return i.editReply('✅ Comprovante #'+id+' aprovado. Cargo <@&'+ACCESS_ROLE_ID+'> atribuído a <@'+userId+'>.');
      }
      await pool.query("UPDATE keyfree_private.requests SET status='rejected',resolved_at=now() WHERE id=$1 AND status='pending' AND bucket='external_fivem'",[id]);
      try{const user=await client.users.fetch(userId);await sendTemporaryDM(user,'Comprovante #'+id+' recusado. Fale com a equipe.');}catch{}
      return i.editReply('Comprovante #'+id+' recusado.');
    }
  }catch(e){
    console.error('Falha no comando:',e.code||e.message);
    return i.editReply('Não foi possível concluir: '+(isOwner(i)?String(e.message).slice(0,300):'avise a equipe.'));
  }
});
http.createServer((req,res)=>{
  res.writeHead(req.url==='/health'?200:404,{'content-type':'application/json'});
  res.end(JSON.stringify({ok:req.url==='/health'}));
}).listen(Number(process.env.PORT||3000),'0.0.0.0');
const check=await pool.query("SELECT to_regclass('keyfree_private.stock') AS stock");
if(!check.rows[0]?.stock)throw Error('Esquema do bot ainda não instalado.');
await client.login(DISCORD_TOKEN);
const rest=new REST({version:'10'}).setToken(DISCORD_TOKEN);
// Bulk overwrite keeps slash and right-click commands synced, without duplicate registrations.
await rest.put(Routes.applicationCommands(client.user.id),{body:commands});
const keepAlive=async()=>{
  try{const r=await fetch('https://collins-keyfree-bot.onrender.com/health',{signal:AbortSignal.timeout(15000)});
    console.log('Verificação periódica:',r.status);
  }catch(e){console.error('Verificação periódica falhou:',e.message);}
};
const keepAliveTimer=setInterval(keepAlive,10*60*1000);
process.on('SIGTERM',async()=>{clearInterval(keepAliveTimer);client.destroy();await pool.end();process.exit(0);});
