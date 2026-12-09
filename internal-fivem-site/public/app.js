const el = id => document.getElementById(id);
let registration = false;
let busy = false;
function mode(active) {
  if(busy) return;
  registration=active;
  el('tab-login').classList.toggle('active',!active);
  el('tab-register').classList.toggle('active',active);
  el('tab-login').setAttribute('aria-selected',String(!active));
  el('tab-register').setAttribute('aria-selected',String(active));
  el('key-field').classList.toggle('hidden',!active);
  el('key').required=active;
  el('password').autocomplete=active?'new-password':'current-password';
  el('form-title').textContent=active?'Ative seu acesso':'Bem-vindo de volta';
  el('form-subtitle').textContent=active?'Cadastre sua key exclusiva do Internal FiveM.':'Entre na sua conta para consultar sua licença.';
  el('submit-text').textContent=active?'Ativar minha key':'Entrar na conta';
  el('result').classList.add('hidden');
  el('notice').classList.add('hidden');
}
function notice(text,success=false) {
  el('notice').textContent=text;
  el('notice').classList.remove('hidden');
  el('notice').classList.toggle('success',success);
}
el('tab-login').addEventListener('click',()=>mode(false));
el('tab-register').addEventListener('click',()=>mode(true));
el('toggle-password').addEventListener('click',()=>{
  const show=el('password').type==='password';
  el('password').type=show?'text':'password';
  el('toggle-password').textContent=show?'Ocultar':'Mostrar';
  el('toggle-password').setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha');
});
el('auth-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  const username=el('username').value.trim();
  const password=el('password').value;
  const device=el('device').value.trim().toLowerCase();
  const key=el('key').value.trim();
  if(!/^[a-z0-9_.-]{3,32}$/i.test(username))return notice('Digite um usuário válido, de 3 a 32 caracteres.');
  if(password.length<10)return notice('A senha precisa ter pelo menos 10 caracteres.');
  if(!/^[0-9a-f]{64}$/.test(device))return notice('Digite o hash SHA-256 de 64 caracteres fornecido pelo loader.');
  if(registration && !key)return notice('Informe uma key Internal FiveM.');
  busy=true;
  el('submit').disabled=true;
  el('notice').classList.add('hidden');
  el('result').classList.add('hidden');
  const endpoint=registration?'/v1/register':'/v1/login';
  try {
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password,device,...registration?{key}:{}}),cache:'no-store'});
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.message||'Não foi possível autenticar.');
    el('result-title').textContent=registration?'Key Internal ativada':'Acesso Internal confirmado';
    const expires=new Date(result.expiresAt);
    el('result-detail').textContent=`Usuário ${result.username}. Licença válida até ${expires.toLocaleString('pt-BR')}. Exclusiva do Internal FiveM.`;
    el('result').classList.remove('hidden');
    // Never persist or keep the key visible after successful activation.
    el('key').value='';
    el('password').value='';
  }catch(error){notice(error?.message||'Conexão indisponível.');}
  finally{busy=false;el('submit').disabled=false;}
});
