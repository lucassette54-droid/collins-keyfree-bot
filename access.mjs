// Fail closed: the role alone is not sufficient without both channel permissions.
// This pure function is deliberately separate from discord.js to allow unit tests.
export function hasRequiredDiscordAccess({member,roleId,generationChannel,downloadChannel,viewChannelPermission}){
  if(!member||!roleId||!generationChannel||!downloadChannel||!viewChannelPermission)return false;
  if(!member.roles?.cache?.has(roleId))return false;
  try{
    const canView=channel=>Boolean(channel.permissionsFor?.(member)?.has?.(viewChannelPermission));
    return canView(generationChannel)&&canView(downloadChannel);
  }catch{return false;}
}
export const ACCESS_DENIED_MESSAGE='⛔ ACESSO NEGADO. Para gerar ou resgatar uma key, você precisa do cargo de acesso e permissão para visualizar os canais #download e #gerar-key-free-external.';

export async function hasApprovedProof(pool,userId,bucket='external_fivem'){
  if(!/^[0-9]{15,21}$/.test(String(userId)))return false;
  const result=await pool.query(
    "SELECT 1 FROM keyfree_private.requests WHERE discord_user=$1 AND bucket=$2 AND status='approved' AND resolved_at IS NOT NULL LIMIT 1",
    [userId,bucket]
  );
  return result.rowCount>0;
}
export const VERIFICATION_REQUIRED_MESSAGE='⛔ ACESSO NEGADO: seu comprovante ainda não foi aceito. Envie uma imagem nítida em #liberar-acesso e aguarde a análise automática. Ter um cargo não substitui a verificação.';
