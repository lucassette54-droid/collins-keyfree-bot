// Confirm Discord has actually assigned the role before promising the member access.
// Never assign a role if the bot does not have Manage Roles or hierarchy permission.
export async function assignAndConfirmRole({guild,role,userId,manageRolesPermission,reason='Comprovante aprovado'}){
  if(!/^[0-9]{15,21}$/.test(String(userId)))throw Error('ID do membro inválido.');
  if(!role?.id||!guild?.members?.fetchMe||!guild?.members?.fetch)
    throw Error('Servidor ou cargo de acesso indisponível.');
  const [bot,member]=await Promise.all([
    guild.members.fetchMe(),
    guild.members.fetch({user:userId,force:true})
  ]);
  if(!bot?.permissions?.has?.(manageRolesPermission))
    throw Error('O bot precisa de Gerenciar Cargos no servidor.');
  if(!bot.roles?.highest||bot.roles.highest.comparePositionTo(role)<=0)
    throw Error('O cargo mais alto do bot precisa ficar acima do cargo de acesso.');
  if(!member?.roles?.cache)throw Error('Usuário não encontrado no servidor.');
  const alreadyHadRole=member.roles.cache.has(role.id);
  if(!alreadyHadRole)await member.roles.add(role,reason);
  const confirmed=await guild.members.fetch({user:userId,force:true});
  if(!confirmed?.roles?.cache?.has(role.id))
    throw Error('O Discord não confirmou a atribuição do cargo. Verifique as permissões do bot.');
  return {added:!alreadyHadRole,confirmed:true};
}
