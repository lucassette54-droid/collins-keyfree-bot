// Pure validation helpers for Discord manual screenshot approval.
export function isDiscordId(value){
  return typeof value==='string'&&/^[0-9]{15,21}$/.test(value);
}
export function parseVerificationId(value){
  const id=String(value||'').trim().replace(/^#/, '');
  // IDs shorter than Discord snowflakes are request numbers from Supabase.
  if(/^[1-9][0-9]{0,13}$/.test(id))return {kind:'request',value:id};
  if(isDiscordId(id))return {kind:'discord',value:id};
  throw Error('Use o número do pedido (ex.: 16) ou o ID de usuário/mensagem do Discord.');
}
export function proofAttachment(message){
  const attachments=message?.attachments;
  if(!attachments||typeof attachments.values!=='function')return null;
  return [...attachments.values()].find(a=>{
    const mime=(a.contentType||'').split(';')[0].toLowerCase();
    return ['image/png','image/jpeg','image/webp'].includes(mime)&&
      Number(a.size)>0&&Number(a.size)<=5*1024*1024&&
      typeof a.url==='string'&&a.url.startsWith('https://cdn.discordapp.com/');
  })||null;
}
export function sourceFromMessage(message){
  if(!isDiscordId(message?.id)||!isDiscordId(message?.channelId))return {};
  return {source_message_id:message.id,source_channel_id:message.channelId};
}
export function sameDiscordAttachment(a,b){
  try{
    const x=new URL(a),y=new URL(b);
    return x.hostname==='cdn.discordapp.com'&&y.hostname==='cdn.discordapp.com'&&
      x.pathname===y.pathname;
  }catch{return false;}
}

export async function approveStoredRequest({pool,requestId,bucket,reviewerId,grantAccess,source={}}){
  if(!/^[0-9]{1,15}$/.test(String(requestId)))throw Error('ID do pedido inválido.');
  if(!isDiscordId(String(reviewerId)))throw Error('Revisor inválido.');
  if(typeof grantAccess!=='function')throw Error('Liberação de cargo indisponível.');
  const db=await pool.connect();
  let transaction=false;
  try{
    await db.query('BEGIN');transaction=true;
    const q=await db.query(
      "SELECT id,discord_user,status,visual_evidence,image_url,proof_hash FROM keyfree_private.requests WHERE id=$1 AND bucket=$2 FOR UPDATE",
      [requestId,bucket]
    );
    const request=q.rows[0];
    if(!request||!['pending','rejected','approved'].includes(request.status))
      throw Error('Pedido não encontrado ou não pode ser aprovado.');
    // Confirmed cross-account clones cannot bypass the automatic check via /verificar.
    if(request.status!=='approved'){
      const duplicate=await db.query(
        "SELECT 1 FROM keyfree_private.requests WHERE bucket=$1 AND discord_user<>$2 "+
        "AND (proof_hash=$3 OR ($4<>'' AND visual_evidence->>'image_content_hash'=$4)) LIMIT 1",
        [bucket,request.discord_user,request.proof_hash,request.visual_evidence?.image_content_hash||'']
      );
      if(duplicate.rowCount)throw Error('Print idêntico já utilizado por outra conta. A liberação foi bloqueada.');
    }
    // Grant the Discord role FIRST. Never claim DB approval if role assignment failed.
    await grantAccess(request.discord_user);
    const metadata=Object.keys(source).length?source:{
      ...(isDiscordId(request.visual_evidence?.source_message_id)&&
          isDiscordId(request.visual_evidence?.source_channel_id)
          ?{source_message_id:request.visual_evidence.source_message_id,
            source_channel_id:request.visual_evidence.source_channel_id}:{})
    };
    if(request.status!=='approved'){
      const u=await db.query(
        "UPDATE keyfree_private.requests SET status='approved',resolved_at=now(),"+
        "visual_evidence=COALESCE(visual_evidence,'{}'::jsonb)||$2::jsonb "+
        "WHERE id=$1 AND status IN ('pending','rejected')",
        [requestId,JSON.stringify({...metadata,manual_review:true,manual_reviewer:reviewerId,
          manual_reviewed_at:new Date().toISOString()})]
      );
      if(u.rowCount!==1)throw Error('Pedido foi alterado durante a aprovação.');
    }
    await db.query('COMMIT');transaction=false;
    return {id:request.id,userId:request.discord_user,wasApproved:request.status==='approved',
      visual_evidence:{...request.visual_evidence,...metadata}};
  }catch(err){
    if(transaction)await db.query('ROLLBACK').catch(()=>{});
    throw err;
  }finally{
    db.release();
  }
}
