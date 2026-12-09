import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assignAndConfirmRole} from '../role-recovery.mjs';

const userId='123456789012345678',role={id:'987654321098765432'},manage=1n;
function mockGuild({permission=true,position=1,initial=false,confirm=true,throwOnAdd=false}={}){
  let assigned=initial,addCalls=0,fetchCalls=0;
  const makeMember=()=>({roles:{
    cache:{has:id=>id===role.id&&assigned&&confirm},
    add:async()=>{addCalls++;if(throwOnAdd)throw Error('Missing Permissions');assigned=true;}
  }});
  return {
    members:{
      fetchMe:async()=>({permissions:{has:flag=>flag===manage&&permission},
        roles:{highest:{comparePositionTo:()=>position}}}),
      fetch:async({user,force})=>{assert.equal(user,userId);assert.equal(force,true);fetchCalls++;return makeMember()}
    },
    get calls(){return {addCalls,fetchCalls};}
  };
}
test('approved user missing access role gets granted and independently confirmed',async()=>{
  const guild=mockGuild();
  const result=await assignAndConfirmRole({guild,role,userId,manageRolesPermission:manage});
  assert.deepEqual(result,{added:true,confirmed:true});
  assert.deepEqual(guild.calls,{addCalls:1,fetchCalls:2});
});
test('approved user already has role, no duplicate grant',async()=>{
  const guild=mockGuild({initial:true});
  const result=await assignAndConfirmRole({guild,role,userId,manageRolesPermission:manage});
  assert.equal(result.added,false);
  assert.equal(guild.calls.addCalls,0);
  assert.equal(guild.calls.fetchCalls,2);
});
test('bot cannot claim success without permissions or proper role position',async()=>{
  for(const settings of [{permission:false},{position:0},{position:-1},{throwOnAdd:true},{confirm:false}]){
    const guild=mockGuild(settings);
    await assert.rejects(
      assignAndConfirmRole({guild,role,userId,manageRolesPermission:manage}),
      /Gerenciar Cargos|acima do cargo|Missing Permissions|não confirmou/
    );
  }
});
test('invalid id fails before Discord calls',async()=>{
  await assert.rejects(assignAndConfirmRole({guild:mockGuild(),role,userId:'nobody',manageRolesPermission:manage}),/ID do membro/);
});
test('checker repairs already approved user rather than only posting success',async()=>{
  const index=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(index.includes('const existingAccess=await repairApprovedAccess(message.author.id);'));
  assert.ok(index.includes('const existingAccess=await repairApprovedAccess(i.user.id);'));
  assert.ok(index.includes('if(existingAccess.approved)return reply({content:approvedAccessReply(existingAccess)})'));
  assert.ok(index.includes('await restoreApprovedRolesAfterRestart().catch('));
  assert.ok(index.includes('const result=await repairApprovedAccess(i.user.id);'));
  assert.ok(index.includes('guild.members.fetch({user:userId,force:true})'));
  assert.ok(index.includes('await grantAccess(userId);'));
  assert.ok(index.includes("status:'partial'"));
  assert.ok(index.includes("status:'error'"));
  assert.ok(index.includes('NÃO conseguiu atribuir ou confirmar o cargo'));
  assert.ok(index.includes("if(!await hasApprovedProof(pool,userId,BUCKET))return false;"));
  assert.ok(index.includes('return hasRequiredDiscordAccess('));
});
