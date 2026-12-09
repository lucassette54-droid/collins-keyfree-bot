// Periodically delete transient bot messages even after the process restarts.
// Never delete users' screenshots or the permanent generation panel.
export const BOT_NOTICE_TTL_MS=15_000;

export async function sweepBotNotices({
  channel,botId,isPermanent=()=>false,ttlMs=BOT_NOTICE_TTL_MS,
  now=Date.now(),pages=1,onDeleteError=()=>{}
}){
  if(!botId||!channel?.messages?.fetch)return {scanned:0,deleted:0};
  let scanned=0,deleted=0,before=null;
  const pageCount=Math.max(1,Math.min(5,Number(pages)||1));
  for(let p=0;p<pageCount;p++){
    const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
    if(!messages?.size)break;
    const items=[...messages.values()];
    scanned+=items.length;
    // Save the last ID before deleting anything so pagination stays stable.
    before=items.at(-1)?.id;
    for(const msg of items){
      if(msg?.author?.id!==botId||!msg.delete)continue;
      if(isPermanent(msg))continue;
      const created=Number(msg.createdTimestamp);
      if(!Number.isFinite(created)||created<=0)continue;
      if(now-created<ttlMs)continue;
      try{await msg.delete();deleted++;}
      catch(err){onDeleteError(err,msg);}
    }
    if(items.length<100)break;
  }
  return {scanned,deleted};
}
