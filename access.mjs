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
