/* COLLINS Control Center v2 • no external dependencies */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const P={
 roblox_remote:{name:'Remote / Roblox',short:'Remote',letter:'R',css:'violet',nav:'nav-remote',tab:'tab-remote-count',url:'https://collins-licenses-remote.onrender.com'},
 freefire:{name:'Free Fire',short:'Free Fire',letter:'F',css:'orange',nav:'nav-freefire',tab:'tab-freefire-count',url:'https://collins-licenses-freefire.onrender.com'},
 fivem_internal:{name:'Internal FiveM',short:'Internal',letter:'I',css:'cyan',nav:'nav-internal',tab:'tab-internal-count',url:'https://collins-licenses-fivem-internal.onrender.com'},
 fivem_external:{name:'FiveM External Free',short:'FiveM Free',letter:'E',css:'pink',nav:'nav-external',tab:'tab-external-count',url:'https://collins-licenses-fivem-external.onrender.com'},
 fivem_paid:{name:'FiveM Pago',short:'FiveM Pago',letter:'P',css:'violet',nav:'nav-fivem-paid',tab:'tab-fivem-paid-count',url:'https://collins-licenses-fivem-paid.onrender.com'},
 freefire_external:{name:'Free Fire External',short:'FF External',letter:'X',css:'orange',nav:'nav-ff-external',tab:'tab-ff-external-count',url:'https://collins-licenses-freefire-external.onrender.com'}
};
const productIds=Object.keys(P);
const $state={ready:false,view:'overview',product:'all',keys:Object.fromEntries(productIds.map(p=>[p,[]])),accounts:[],resets:[],activity:[],stats:{groups:[],pending:0},batches:[],legacyGroups:[],purge:null,selected:new Set(),page:1,perPage:14,resetStatus:'pending',detail:null,account:null,busy:false};
const ICON_NS='http://www.w3.org/2000/svg';
const getIcon=(id)=>{const svg=document.createElementNS(ICON_NS,'svg'),use=document.createElementNS(ICON_NS,'use');use.setAttribute('href','#i-'+id);svg.append(use);return svg;};
const node=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=String(text);return e;};
const add=(parent,...children)=>{parent.append(...children.filter(Boolean));return parent;};
const iconButton=(id,title,action)=>{const b=node('button');b.type='button';b.className='icon-button';b.setAttribute('aria-label',title);b.title=title;add(b,getIcon(id));b.addEventListener('click',action);return b;};
const actionButton=(text,icon,cb,cls='btn-outline')=>{const b=node('button','btn '+cls);b.type='button';if(icon)add(b,getIcon(icon));add(b,node('span','',text));b.addEventListener('click',cb);return b;};
const pad=(n)=>String(n).padStart(2,'0');
const numeric=(n)=>new Intl.NumberFormat('pt-BR').format(Number(n)||0);
const dateTime=(value)=>value?new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Não registrado';
const shortDate=(value)=>value?new Date(value).toLocaleDateString('pt-BR'):'Aguardando ativação';
const when=(value)=>{if(!value)return 'Não registrado';const min=Math.round((Date.now()-new Date(value).getTime())/60000);if(min<1)return 'Agora';if(min<60)return 'Há '+min+' min';if(min<1440)return 'Há '+Math.floor(min/60)+' h';if(min<10080)return 'Há '+Math.floor(min/1440)+' d';return shortDate(value);};
const keyStatus=(k)=>k.revoked_at?'revoked':k.expires_at&&new Date(k.expires_at).getTime()<=Date.now()?'expired':k.activated_at?'active':'unactivated';
const statusText={revoked:'Banida',expired:'Vencida',active:'Ativada',unactivated:'Disponível'};
const actionText={generate:'Keys geradas',register:'Conta ativada',revoke:'Key banida',unban:'Key desbanida',rename:'Identificação alterada',extend:'Validade estendida','set-expiry':'Prazo atualizado','reset-device':'HWID liberado',delete:'Key excluída',reset_approved:'Reset aprovado',reset_rejected:'Reset recusado',account_rename:'Nome de usuário alterado',account_password_reset:'Senha redefinida',account_device_reset:'HWID de conta liberado'};
const getKeys=()=>productIds.flatMap(p=>$state.keys[p]||[]);
const getCurrentKeys=()=>($state.product==='all'?getKeys():$state.keys[$state.product]||[]);
const refKey=(k)=>k.product+':'+k.id;
const getSelectedKeys=()=>getKeys().filter(k=>$state.selected.has(refKey(k)));
const nonzero=(n)=>Number.isFinite(Number(n))?Number(n):0;
const isBusy=()=>{if($state.busy){toast('Uma operação está em andamento.','warning');return true;}return false;};
async function json(url,method='GET',body){
 const opts={method,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{}};
 if(body!==undefined)opts.body=JSON.stringify(body);
 let response;
 try{response=await fetch(url,opts);}catch{throw Error('Não foi possível conectar ao servidor.');}
 let data;try{data=await response.json();}catch{throw Error('Resposta inválida do servidor.');}
 if(!response.ok)throw Error(data.message||data.error||'Falha HTTP '+response.status);
 return data;
}
function toast(message,type='success'){
 const wrap=$('toast-stack'),item=node('div','toast'+(type==='success'?'':' error'));const ic=getIcon(type==='success'?'check':'alert');
 const details=node('div');add(details,node('strong','',type==='success'?'Pronto!':type==='warning'?'Atenção':'Algo deu errado'),node('small','',message));
 add(item,ic,details);wrap.append(item);
 setTimeout(()=>{item.style.opacity='0';item.style.transform='translateY(9px)';setTimeout(()=>item.remove(),230);},4800);
}
async function copy(value,msg='Copiado para a área de transferência.'){
 try{await navigator.clipboard.writeText(String(value||''));toast(msg);}catch{toast('Seu navegador bloqueou a cópia automática.','error');}
}
function saveFile(blob,name){
 const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function csvCell(v){let x=String(v??'');if(/^[\s]*[=+\-@]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}
function exportKeys(rows){
 if(!rows.length)return toast('Não há registros para exportar.','warning');
 const header=['ID','Produto','Key','Identificação','Usuário','Status','Criada em','Ativada em','Expira em','Último login','HWID vinculado'];
 const records=rows.map(k=>[k.id,P[k.product]?.name||k.product,k.key,k.label,k.username||'',statusText[keyStatus(k)],k.created_at||'',k.activated_at||'',k.expires_at||'',k.last_login_at||'',k.hwid_bound?'Sim':'Não']);
 const csv='\uFEFF'+[header,...records].map(row=>row.map(csvCell).join(';')).join('\r\n');
 saveFile(new Blob([csv],{type:'text/csv;charset=utf-8'}),'collins-licencas-'+new Date().toISOString().slice(0,10)+'.csv');
 toast(rows.length+' licenças exportadas para CSV.');
}
function setView(view){
 if(!$('view-'+view))return;
 $state.view=view;
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('is-visible',v.id==='view-'+view));
 document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.classList.toggle('is-active',b.dataset.view===view));
 const names={overview:'Visão geral',keys:'Licenças',batches:'Lotes e validades',accounts:'Usuários',resets:'Pedidos HWID',activity:'Histórico',tools:'Ferramentas'};
 $('crumb-active').textContent=names[view]||'Visão geral';hideMobile();
 window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 if(view==='overview')renderOverview();
 if(view==='keys')renderKeys();
 if(view==='batches')renderBatches();
 if(view==='accounts')renderAccounts();
 if(view==='resets')renderResets();
 if(view==='activity')renderActivity();
 if(view==='tools')renderTools();
}
function hideMobile(){$('sidebar').classList.remove('is-open');$('mobile-overlay').classList.add('hidden');}
function switchProduct(product){
 if(product!=='all'&&!P[product])return;
 $state.product=product;$state.page=1;
 document.querySelectorAll('[data-product]').forEach(b=>{const active=b.dataset.product===product;b.classList.toggle('is-active',active);b.setAttribute('aria-selected',String(active));});
 setView('keys');
}
function numberAnimation(element,value){
 const newValue=nonzero(value),old=nonzero(element.dataset.num||0);
 element.dataset.num=String(newValue);
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){element.textContent=numeric(newValue);return;}
 const start=performance.now(),duration=730;
 const step=(now)=>{if(!document.contains(element))return;const t=Math.min(1,(now-start)/duration),e=1-Math.pow(1-t,3);element.textContent=numeric(Math.round(old+(newValue-old)*e));if(t<1)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}
function updateSummary(){
 const keys=getKeys(),totals=keys.length,valid=keys.filter(k=>!k.revoked_at&&(!k.expires_at||new Date(k.expires_at).getTime()>Date.now())).length,accounts=keys.filter(k=>!!k.username).length;
 numberAnimation($('stat-total'),totals);numberAnimation($('stat-active'),valid);numberAnimation($('stat-bound'),accounts);numberAnimation($('stat-pending'),$state.stats.pending);
 $('nav-key-count').textContent=numeric(totals);$('nav-reset-count').textContent=numeric($state.stats.pending);
 $('tab-all-count').textContent=numeric(totals);
 $('nav-batches').textContent=numeric($state.batches.length+$state.legacyGroups.length);
 for(const [p,d] of Object.entries(P)){const n=$state.keys[p]?.length||0;$(d.nav).textContent=numeric(n);$(d.tab).textContent=numeric(n);}
 $('updated-at').textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
}
function renderChart(){
 const all=getKeys(),days=[],now=new Date();
 for(let i=13;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);days.push({d,key:[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-'),n:0});}
 for(const k of all){const d=new Date(k.created_at);if(Number.isNaN(d.getTime()))continue;const day=[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');const match=days.find(x=>x.key===day);if(match)match.n++;}
 const max=Math.max(1,...days.map(x=>x.n)),container=$('chart-bars');container.replaceChildren();
 days.forEach((d,i)=>{const wrap=node('div','chart-bar-wrap');wrap.title=d.d.toLocaleDateString('pt-BR')+': '+d.n+' keys';const bar=node('div','chart-bar');bar.style.height=Math.max(3,Math.round(d.n/max*100))+'%';bar.style.animationDelay=(i*30)+'ms';bar.setAttribute('aria-label',wrap.title);add(wrap,bar);container.append(wrap);});
 $('chart-total').textContent=numeric(days.reduce((n,d)=>n+d.n,0));
}
function renderDistribution(){
 const host=$('product-distribution');host.replaceChildren();const max=Math.max(1,...productIds.map(p=>$state.keys[p].length));
 for(const p of productIds){
  const d=P[p],entry=node('div','distribution-item'),line=node('div','distribution-line');
  add(line,node('span','dot '+d.css),node('span','distribution-name',d.name),node('span','distribution-count',numeric($state.keys[p].length)));
  const track=node('div','track'),fill=node('div','fill');
  fill.style.width=(100*$state.keys[p].length/max)+'%';fill.style.setProperty('--color',({violet:'#a88bf9',orange:'#f6b080',cyan:'#69ded6',pink:'#f395bd'})[d.css]);
  add(track,fill);add(entry,line,track);host.append(entry);
 }
}
function showMiniList(host,items,kind){
 host.replaceChildren();
 if(!items.length){add(host,node('div','empty-mini',kind==='activity'?'Nenhuma atividade registrada ainda.':'Nenhuma key vence nos próximos 7 dias.'));return;}
 for(const item of items.slice(0,5)){
  const row=node('div','recent-row'),badge=node('span','recent-icon'+(kind==='expiry'?' warn':'')),main=node('div','recent-text');
  add(badge,getIcon(kind==='activity'?'history':'clock'));
  if(kind==='activity'){add(main,node('b','',actionText[item.action]||item.action),node('small','',(P[item.product]?.short||'Sistema')+' • '+(item.key_id?'Key #'+item.key_id:'Operação registrada')));}
  else{add(main,node('b','',item.label||'Key #'+item.id),node('small','',P[item.product]?.short||item.product));}
  add(row,badge,main,node('span','recent-time',kind==='activity'?when(item.created_at):shortDate(item.expires_at)));
  host.append(row);
 }
}
function renderOverview(){
 updateSummary();renderChart();renderDistribution();
 showMiniList($('home-activity'),$state.activity,'activity');
 const now=Date.now(),soon=getKeys().filter(k=>!k.revoked_at&&k.expires_at&&new Date(k.expires_at).getTime()>now&&new Date(k.expires_at).getTime()<now+7*86400000).sort((a,b)=>new Date(a.expires_at)-new Date(b.expires_at));
 showMiniList($('expiring-list'),soon,'expiry');
}
function filteredKeys(){
 let rows=getCurrentKeys().slice();
 const query=$('search-keys').value.trim().toLowerCase(),filter=$('filter-state').value,sort=$('sort-keys').value;
 if(query)rows=rows.filter(k=>[k.key,k.label,k.username,k.id,k.product].some(v=>String(v||'').toLowerCase().includes(query)));
 const now=Date.now();
 if(filter!=='all')rows=rows.filter(k=>{
  const st=keyStatus(k);
  return filter==='bound'?!!k.username:filter==='unbound'?!k.username:filter==='hwid-bound'?!!k.hwid_bound:filter==='hwid-free'?!!k.username&&!k.hwid_bound:filter==='expiring'?!!k.expires_at&&!k.revoked_at&&new Date(k.expires_at).getTime()>now&&new Date(k.expires_at).getTime()<=now+7*86400000:st===filter;
 });
 rows.sort((a,b)=>{
  if(sort==='oldest')return a.id-b.id;
  if(sort==='name')return String(a.label||'').localeCompare(String(b.label||''),'pt-BR');
  if(sort==='expiry')return (a.expires_at?new Date(a.expires_at).getTime():Infinity)-(b.expires_at?new Date(b.expires_at).getTime():Infinity);
  if(sort==='login')return (b.last_login_at?new Date(b.last_login_at).getTime():0)-(a.last_login_at?new Date(a.last_login_at).getTime():0);
  return b.id-a.id;
 });
 return rows;
}
function productTag(product){
 const d=P[product]||{name:product,css:'violet'},tag=node('span','product-tag');add(tag,node('i','dot '+d.css),node('span','',d.short||d.name));return tag;
}
function stateBadge(st){
 return node('span','status-badge '+st,statusText[st]||st);
}
function renderKeys(){
 $('purge-current-product').classList.toggle('hidden',$state.product==='all');
 const rows=filteredKeys(),maxPage=Math.max(1,Math.ceil(rows.length/$state.perPage));
 $state.page=Math.min($state.page,maxPage);
 const slice=rows.slice(($state.page-1)*$state.perPage,$state.page*$state.perPage),body=$('keys-body');body.replaceChildren();
 for(const k of slice){
  const tr=node('tr'),ck=node('input');ck.type='checkbox';ck.checked=$state.selected.has(refKey(k));ck.setAttribute('aria-label','Selecionar key #'+k.id);ck.addEventListener('change',()=>{ck.checked?$state.selected.add(refKey(k)):$state.selected.delete(refKey(k));updateBulk();});
  const checkbox=node('td');add(checkbox,ck);
  const keycell=node('td'),keyLabel=node('strong','key-name','COLL-••••••••'+String(k.key||'').slice(-8)),sub=node('span','key-sub',(k.label||'Sem identificação')+' • ID #'+k.id);
  add(keycell,keyLabel,sub);
  const gamecell=node('td');add(gamecell,productTag(k.product));
  const usercell=node('td');add(usercell,node('span',k.username?'td-user':'td-muted',k.username||'Não vinculada'));
  const statuscell=node('td');add(statuscell,stateBadge(keyStatus(k)));
  const expires=node('td');add(expires,node('span','',k.expires_at?shortDate(k.expires_at):'Após ativação'));
  const created=node('td','td-muted',shortDate(k.created_at));
  const actions=node('td'),actionWrap=node('div','row-actions');
  add(actionWrap,iconButton('copy','Copiar key',()=>copy(k.key)),iconButton('eye','Ver e gerenciar',()=>openKey(k)));add(actions,actionWrap);
  add(tr,checkbox,keycell,gamecell,usercell,statuscell,expires,created,actions);body.append(tr);
 }
 $('keys-empty').classList.toggle('hidden',rows.length>0);
 $('keys-results').textContent=numeric(rows.length)+' licenças encontradas';
 $('pagination-label').textContent=rows.length?'Exibindo '+(($state.page-1)*$state.perPage+1)+'–'+Math.min($state.page*$state.perPage,rows.length)+' de '+rows.length:'Nenhum registro';
 $('page-label').textContent=$state.page+' / '+maxPage;$('page-prev').disabled=$state.page<=1;$('page-next').disabled=$state.page>=maxPage;
 $('select-page').checked=!!slice.length&&slice.every(k=>$state.selected.has(refKey(k)));
 $('select-page').indeterminate=!!slice.length&&!$('select-page').checked&&slice.some(k=>$state.selected.has(refKey(k)));
 updateBulk();
}
function updateBulk(){
 const n=$state.selected.size;$('bulk-bar').classList.toggle('hidden',!n);$('selected-count').textContent=n+' selecionada'+(n===1?'':'s');
}
function detailRow(label,value){const r=node('div');add(r,node('span','',label),node('strong','',value));return r;}
function openKey(k){
 $state.detail=k;const d=P[k.product];
 $('detail-title').textContent='Key #'+k.id;$('detail-product').textContent=d?.name||k.product;$('detail-key-value').textContent=k.key||'';
 const host=$('detail-info');host.replaceChildren();
 add(host,detailRow('Status',statusText[keyStatus(k)]),detailRow('Identificação',k.label||'Sem identificação'),detailRow('Usuário',k.username||'Sem conta'),detailRow('Dispositivo',k.username?(k.hwid_bound?'HWID vinculado':'HWID liberado'):'Não ativada'),detailRow('Criada em',dateTime(k.created_at)),detailRow('Ativada em',dateTime(k.activated_at)),detailRow('Vencimento',k.expires_at?dateTime(k.expires_at):'Começa após ativação'),detailRow('Duração original',Math.round((k.duration_seconds||0)/3600)+' horas'),detailRow('Último login',dateTime(k.last_login_at)));
 const actions=$('detail-actions');actions.replaceChildren();
 add(actions,
  actionButton('Alterar nome','key',()=>{const value=prompt('Nova identificação:',k.label||'');if(value!==null&&value.trim())performKeyAction(k,'rename',{label:value.trim()});}),
  actionButton('Adicionar horas','clock',()=>askHours(k,'extend')),
  actionButton('Definir prazo','clock',()=>askHours(k,'set-expiry')),
  actionButton(k.revoked_at?'Desbanir key':'Banir key',k.revoked_at?'check':'ban',()=>performKeyAction(k,k.revoked_at?'unban':'revoke',{},'Confirmar '+(k.revoked_at?'desbanimento':'banimento')+' desta key?')),
 );
 if(k.username)add(actions,actionButton('Liberar HWID','reload',()=>performKeyAction(k,'reset-device',{},'Liberar o dispositivo vinculado a esta conta?'),'btn-outline'));
 if(!k.username)add(actions,actionButton('Excluir key','trash',()=>performKeyAction(k,'delete',{},'Excluir DEFINITIVAMENTE esta key não vinculada?','delete'),'btn-outline danger'));
 $('drawer-scrim').classList.remove('hidden');$('detail-drawer').classList.add('is-open');$('detail-drawer').setAttribute('aria-hidden','false');
}
function closeDrawer(){$('drawer-scrim').classList.add('hidden');$('detail-drawer').classList.remove('is-open');$('detail-drawer').setAttribute('aria-hidden','true');$state.detail=null;}
function askHours(k,action){
 const raw=prompt(action==='extend'?'Quantas horas deseja adicionar?':'Prazo restante em horas:',24);
 if(raw===null)return;const hours=Number(raw);
 if(!Number.isSafeInteger(hours)||hours<1||hours>87600)return toast('Informe de 1 a 87.600 horas.','error');
 performKeyAction(k,action,{hours});
}
async function performKeyAction(k,action,params={},message,kind){
 if(isBusy())return;if(message&&!confirm(message))return;
 $state.busy=true;
 try{await json('/api/admin/action','POST',{product:k.product,id:k.id,action,...params});closeDrawer();toast('Operação realizada na key #'+k.id);await loadAll(false);}
 catch(e){toast(e.message,'error');}finally{$state.busy=false;}
}
function updateFormBulk(){
 const op=$('bulk-action').value,show=['extend','set-expiry','rename'].includes(op);
 $('bulk-value').classList.toggle('hidden',!show);
 $('bulk-value').placeholder=op==='rename'?'Nova identificação': 'Quantidade de horas (1–87600)';
 $('bulk-value').value='';
}
async function executeBulk(){
 if(isBusy())return;
 const selected=getSelectedKeys(),action=$('bulk-action').value,raw=$('bulk-value').value.trim();
 if(!selected.length)return toast('Selecione ao menos uma key.','warning');
 if(!action)return toast('Escolha uma ação primeiro.','warning');
 if(action==='export'){exportKeys(selected);return;}
 const params={};
 if(action==='rename'){if(!raw||raw.length>100)return toast('Informe uma identificação válida (até 100 caracteres).','error');params.label=raw;}
 if(action==='extend'||action==='set-expiry'){params.hours=Number(raw);if(!Number.isSafeInteger(params.hours)||params.hours<1||params.hours>87600)return toast('Horas inválidas.','error');}
 if(action==='delete'&&selected.some(k=>k.username))return toast('Exclusão em lote só permite keys sem conta. Filtre por Sem conta.','error');
 if(!confirm('Aplicar "'+$('bulk-action').selectedOptions[0].textContent+'" a '+selected.length+' keys? Esta operação pode afetar acessos ativos.'))return;
 $state.busy=true;let count=0;const errors=[];
 try{
  for(const p of productIds){
   const ids=selected.filter(k=>k.product===p).map(k=>k.id);
   for(let i=0;i<ids.length;i+=100){
    const batch=ids.slice(i,i+100);
    try{const result=await json('/api/admin/keys/bulk','POST',{product:p,ids:batch,action,...params});
     count+=result.done||0;errors.push(...(result.errors||[]));}
    catch(e){errors.push({product:p,message:e.message});}
   }
  }
  $state.selected.clear();$('bulk-action').value='';updateFormBulk();
  await loadAll(false);
  toast(count+' keys atualizadas.'+(errors.length?' '+errors.length+' falha(s); confira as permissões.':''),errors.length?'warning':'success');
 }finally{$state.busy=false;}
}

function durationCategory(seconds){
 const h=Number(seconds)/3600;
 if(h===24)return 'daily';if(h===168)return 'weekly';
 if(h>=672&&h<=744&&h%24===0)return 'monthly';
 if(h===8760)return 'yearly';
 return 'custom';
}
function durationLabel(seconds){
 const h=Number(seconds)/3600,category=durationCategory(seconds);
 if(category==='daily')return 'Diário · 24 horas';
 if(category==='weekly')return 'Semanal · 7 dias';
 if(category==='monthly')return 'Mensal · '+(h/24)+' dias';
 if(category==='yearly')return 'Anual · 365 dias';
 return h%24===0?numeric(h/24)+' dias':numeric(h)+' horas';
}
function renderBatches(){
 const container=$('batch-list'),search=$('search-batches').value.toLowerCase().trim(),product=$('batch-product').value,category=$('batch-duration').value;
 const groups=[
  ...$state.batches.map(b=>({...b,isLegacy:false})),
  ...$state.legacyGroups.map(b=>({...b,isLegacy:true,issued_count:b.remaining,label:'Histórico agrupado',created_at:b.day+'T12:00:00Z'}))
 ].filter(b=>(product==='all'||product===b.product)&&(category==='all'||category===durationCategory(b.duration_seconds))&&
   (!search||[b.label,b.id,b.day,b.product,P[b.product]?.name,durationLabel(b.duration_seconds)].some(x=>String(x||'').toLowerCase().includes(search))))
  .sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 $('batches-total').textContent=numeric(groups.length);
 $('batches-keys').textContent=numeric(groups.reduce((n,b)=>n+Number(b.remaining||0),0));
 $('batches-active').textContent=numeric(groups.reduce((n,b)=>n+Number(b.active||0),0));
 container.replaceChildren();
 if(!groups.length){
  const empty=node('div','empty-state');
  add(empty,node('h3','', 'Nenhum lote encontrado'),node('p','', 'Gere keys ou altere os filtros para encontrar uma pilha.'));
  container.append(empty);return;
 }
 for(const b of groups){
  const style=durationCategory(b.duration_seconds),card=node('article','batch-card'),top=node('div','batch-top');
  const emblem=node('div','batch-emblem '+style,style==='monthly'?'30':style==='weekly'?'7':style==='daily'?'24':style==='yearly'?'365':'✦');
  const info=node('div','batch-info');
  add(info,node('strong','',durationLabel(b.duration_seconds)+' · '+(P[b.product]?.name||b.product)),
   node('small','',(b.isLegacy?'Histórico antigo':'Lote #'+b.id)+' • '+shortDate(b.created_at)+(b.label?' • '+b.label:'')));
  const meta=node('div','batch-submeta');
  meta.append(node('span','batch-tag'+(b.isLegacy?' legacy':''),b.isLegacy?'Histórico por dia e prazo':'Lote de geração único'));
  info.append(meta);
  const counts=node('div','batch-numbers');
  for(const [field,label] of [['remaining','Restantes'],['unused','Disponíveis'],['active','Ativas'],['expired','Vencidas'],['revoked','Banidas']]){
   const cell=node('div');add(cell,node('strong','',numeric(b[field])),node('small','',label));counts.append(cell);
  }
  add(top,emblem,info,counts);card.append(top);
  const bar=node('div','batch-progress'),remaining=Math.max(1,Number(b.remaining||0));
  for(const field of ['active','unused','expired','revoked']){
   const segment=node('span','segment '+field);segment.style.width=Math.max(0,Number(b[field]||0))/remaining*100+'%';bar.append(segment);
  }
  card.append(bar);
  const open=node('button','batch-open'),details=node('div','batch-contents hidden');open.type='button';
  add(open,node('span','', 'Ver todas as keys e vencimentos'),getIcon('chevron'));
  open.addEventListener('click',()=>{
   const expanded=details.classList.contains('hidden');
   details.classList.toggle('hidden',!expanded);card.classList.toggle('is-open',expanded);
   if(expanded&&!details.dataset.loaded){details.dataset.loaded='1';void renderBatchKeys(b,details,0);}
  });
  add(card,open,details);container.append(card);
 }
}
async function renderBatchKeys(group,host,page){
 host.replaceChildren(node('div','empty-mini','Carregando detalhes do lote...'));
 try{
  const params=new URLSearchParams({page:String(page)});
  if(group.isLegacy){params.set('product',group.product);params.set('day',group.day);params.set('duration',String(group.duration_seconds));}
  else params.set('batchId',String(group.id));
  const path=group.isLegacy?'/api/admin/batches/legacy-keys?':'/api/admin/batches/keys?';
  const data=await json(path+params);
  if(!host.isConnected)return;
  host.replaceChildren();
  if(!data.keys.length){host.append(node('div','empty-mini','Nenhuma key nesta página.'));return;}
  const header=node('div','batch-key-header');
  for(const title of ['Key / usuário','Status','Vencimento real','Copiar'])header.append(node('span','',title));
  host.append(header);
  for(const k of data.keys){
   const row=node('div','batch-key-row'),key=node('div'),status=node('div'),validity=node('div'),action=node('div');
   add(key,node('code','',k.key),node('span','batch-row-label',k.username||k.label||'Sem conta'));
   add(status,stateBadge(keyStatus(k)));
   add(validity,node('span','',k.expires_at?dateTime(k.expires_at):'Começa na ativação'),
    node('span','batch-row-label',k.activated_at?'Ativada '+shortDate(k.activated_at):durationLabel(k.duration_seconds)));
   const copyBtn=node('button','batch-copy','Copiar');copyBtn.type='button';copyBtn.addEventListener('click',()=>copy(k.key));action.append(copyBtn);
   add(row,key,status,validity,action);host.append(row);
  }
  const pager=node('div','batch-page'),prev=node('button','btn btn-quiet','Anterior'),next=node('button','btn btn-quiet','Próxima');
  prev.type=next.type='button';prev.disabled=page===0;next.disabled=!data.hasMore;
  prev.addEventListener('click',()=>void renderBatchKeys(group,host,page-1));
  next.addEventListener('click',()=>void renderBatchKeys(group,host,page+1));
  add(pager,prev,node('span','', 'Página '+(page+1)+' · '+numeric(data.keys.length)+' keys'),next);host.append(pager);
 }catch(e){host.replaceChildren(node('div','empty-mini','Falha ao carregar lote: '+e.message));}
}
async function openProductPurge(){
 if(isBusy())return;
 const product=$state.product;
 if(!P[product])return toast('Escolha uma aba de jogo. Não existe exclusão global.','warning');
 try{
  const preview=await json('/api/admin/keys/purge-preview?product='+encodeURIComponent(product));
  if(!Number(preview.keys))return toast('Nenhuma key para excluir nesta aba.','warning');
  $state.purge=preview;
  $('purge-title').textContent='Excluir todas • '+P[product].name;
  $('purge-product-name').textContent=P[product].name;
  $('purge-keys-count').textContent=numeric(preview.keys);
  $('purge-accounts-count').textContent=numeric(preview.accounts);
  $('purge-expected-phrase').textContent='EXCLUIR '+product;
  $('purge-phrase').value='';$('purge-ack').checked=false;$('purge-confirm').disabled=true;
  openModal('purge-modal');
 }catch(e){toast(e.message,'error');}
}
function updatePurgeConfirmation(){
 const data=$state.purge;
 $('purge-confirm').disabled=!data||$state.busy||!$('purge-ack').checked||$('purge-phrase').value!=='EXCLUIR '+data.product;
}
async function performProductPurge(){
 const preview=$state.purge;
 if(!preview||isBusy())return;
 if(!$('purge-ack').checked||$('purge-phrase').value!=='EXCLUIR '+preview.product)
  return toast('Marque a confirmação e digite a frase exata.','error');
 $state.busy=true;updatePurgeConfirmation();
 try{
  const result=await json('/api/admin/keys/purge','POST',{
   product:preview.product,confirm:'EXCLUIR '+preview.product,
   expectedKeys:preview.keys,expectedAccounts:preview.accounts
  });
  $state.purge=null;$state.selected.clear();closeModal();
  toast(result.deletedKeys+' keys e '+result.deletedAccounts+' contas excluídas apenas de '+P[result.product].name+'.');
  await loadAll(false);
 }catch(e){toast(e.message,'error');}
 finally{$state.busy=false;updatePurgeConfirmation();}
}

function renderAccounts(){
 const q=$('search-accounts').value.trim().toLowerCase(),product=$('accounts-product').value,status=$('accounts-status').value;
 const rows=$state.accounts.filter(a=>(product==='all'||a.product===product)&&(!q||[a.username,a.key_id,a.id,a.license_label].some(x=>String(x||'').toLowerCase().includes(q)))&&(status==='all'||(status==='bound'?a.hwid_bound:status==='free'?!a.hwid_bound:!!a.revoked_at)));
 const body=$('accounts-body');body.replaceChildren();
 for(const a of rows.slice(0,500)){
  const tr=node('tr'),username=node('td'),title=node('strong','key-name',a.username),meta=node('span','key-sub','Conta #'+a.id);
  add(username,title,meta);
  const game=node('td');add(game,productTag(a.product));
  const key=node('td','td-muted','#'+a.key_id+' • '+(a.license_label||'Sem identificação'));
  const hwid=node('td');add(hwid,node('span','status-badge '+(a.hwid_bound?'active':'unactivated'),a.hwid_bound?'Vinculado':'Livre'));
  const last=node('td','td-muted',when(a.last_login_at));const actions=node('td');add(actions,iconButton('settings','Gerenciar conta',()=>openAccount(a)));
  add(tr,username,game,key,hwid,last,actions);body.append(tr);
 }
 $('accounts-empty').classList.toggle('hidden',rows.length>0);
 $('accounts-results').textContent=rows.length>500?'Exibindo 500 de '+numeric(rows.length):numeric(rows.length)+' contas encontradas';
 $('accounts-summary').textContent=numeric($state.accounts.length)+' contas vinculadas';
}
function openAccount(a){
 $state.account=a;
 $('account-title').textContent='Usuário '+a.username;$('account-summary').textContent=(P[a.product]?.name||a.product)+' • Key #'+a.key_id+' • '+(a.hwid_bound?'Dispositivo vinculado':'HWID livre');
 $('account-username').value=a.username;$('account-password').value='';
 openModal('account-modal');
}
async function accountAction(action,extras={},confirmMessage){
 const a=$state.account;if(!a||isBusy())return;
 if(confirmMessage&&!confirm(confirmMessage))return;
 $state.busy=true;
 try{
  await json('/api/admin/accounts/action','POST',{product:a.product,id:a.id,action,...extras});
  closeModal();toast('Conta '+a.username+' atualizada com sucesso.');await loadAll(false);
 }catch(e){toast(e.message,'error');}finally{$state.busy=false;}
}
function renderResets(){
 const host=$('reset-list');host.replaceChildren();
 const p=$('reset-product').value,rows=$state.resets.filter(r=>($state.resetStatus==='all'||r.state===$state.resetStatus)&&(p==='all'||r.product===p));
 if(!rows.length){const empty=node('div','panel empty-mini','Nenhuma solicitação neste filtro.');host.append(empty);return;}
 for(const r of rows){
  const card=node('article','reset-card'),avatar=node('div','reset-avatar',(r.username||'?').charAt(0).toUpperCase()),details=node('div','reset-body');
  add(details,node('strong','',r.username||'Usuário'),node('p','',(P[r.product]?.name||r.product)+' • Key #'+r.key_id),node('p','',r.state==='pending'?'Solicitado em '+dateTime(r.created_at):'Decidido em '+dateTime(r.decided_at)));
  const actions=node('div','reset-btns');
  if(r.state==='pending'){
   add(actions,actionButton('Recusar','close',()=>decideReset(r,'rejected'),'btn-outline'),actionButton('Aprovar','check',()=>decideReset(r,'approved'),'btn-primary'));
  }else add(actions,node('span','status-badge '+(r.state==='approved'?'active':'revoked'),r.state==='approved'?'Aprovado':'Recusado'));
  add(card,avatar,details,actions);host.append(card);
 }
}
async function decideReset(r,state){
 if(isBusy())return;if(!confirm((state==='approved'?'Aprovar':'Recusar')+' o reset HWID de '+r.username+'?'))return;
 $state.busy=true;
 try{await json('/api/admin/reset','POST',{id:r.id,state});toast('Solicitação atualizada.');await loadAll(false);}
 catch(e){toast(e.message,'error');}finally{$state.busy=false;}
}
function renderActivity(){
 const host=$('activity-list'),q=$('search-activity').value.trim().toLowerCase(),p=$('activity-product').value;
 host.replaceChildren();
 const rows=$state.activity.filter(a=>(p==='all'||a.product===p)&&(!q||[a.action,a.product,a.key_id,a.id].some(x=>String(x||'').toLowerCase().includes(q))));
 if(!rows.length){host.append(node('div','empty-mini','Nenhuma atividade encontrada.'));return;}
 for(const a of rows){
  const row=node('div','activity-row'),ic=node('span','recent-icon'),details=node('div','activity-detail');
  add(ic,getIcon(a.action?.includes('reset')?'reload':a.action==='generate'?'plus':a.action==='revoke'?'ban':'history'));
  const extra=a.details?.count?' • '+a.details.count+' keys':'';
  add(details,node('strong','',actionText[a.action]||a.action),node('small','',(P[a.product]?.name||'Sistema')+' • '+(a.key_id?'Key #'+a.key_id:'Evento #'+a.id)+extra));
  add(row,ic,details,node('span','activity-date',dateTime(a.created_at)));host.append(row);
 }
}
function renderTools(){
 const host=$('service-endpoints');host.replaceChildren();
 const endpoints=[['Painel administrativo','https://collins-licenses-admin.onrender.com','violet'],...productIds.map(p=>[P[p].name,P[p].url,P[p].css])];
 for(const [name,url,color] of endpoints){
  const card=node('div','endpoint'),left=node('div'),text=node('div'),anchor=node('a');
  add(text,node('b','',name),node('small','',url.replace('https://','')));
  add(left,node('span','dot '+color),text);
  anchor.href=url;anchor.rel='noopener noreferrer';anchor.target='_blank';anchor.title='Abrir serviço';anchor.setAttribute('aria-label','Abrir '+name);
  add(anchor,getIcon('arrow'));add(card,left,anchor);host.append(card);
 }
}
function openModal(id){
 $('modal-backdrop').classList.remove('hidden');
 for(const item of $('modal-backdrop').querySelectorAll('.modal'))item.hidden=item.id!==id;
 document.body.style.overflow='hidden';
}
function closeModal(){$('modal-backdrop').classList.add('hidden');for(const item of $('modal-backdrop').querySelectorAll('.modal'))item.hidden=true;document.body.style.overflow='';}
function openCreate(product){
 if(isBusy())return;
 $('create-form').reset();$('create-product').value=P[product]?product:($state.product!=='all'?$state.product:'roblox_remote');
 $('create-duration').value=30;$('create-unit').value='days';$('generate-result').classList.add('hidden');$('generated-keys').value='';
 document.querySelectorAll('[data-hours]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.hours)===720));
 openModal('create-modal');$('create-count').focus();
}
async function generate(e){
 e.preventDefault();if(isBusy())return;
 const product=$('create-product').value,count=Number($('create-count').value),amount=Number($('create-duration').value),unit=$('create-unit').value,hours=unit==='days'?amount*24:amount,label=$('create-label').value.trim();
 if(!P[product]||!Number.isSafeInteger(count)||count<1||count>100||!Number.isSafeInteger(hours)||hours<1||hours>87600)return toast('Confira produto, quantidade e validade (máximo 100 keys e 87.600 horas).','error');
 $state.busy=true;$('create-submit').disabled=true;
 try{
  const r=await json('/api/admin/keys','POST',{product,count,label,hours});
  $('generated-keys').value=r.keys.map(k=>k.key).join('\n');$('generate-result').classList.remove('hidden');
  toast(r.keys.length+' keys geradas para '+P[product].name+'!');await loadAll(false);
 }catch(err){toast(err.message,'error');}
 finally{$state.busy=false;$('create-submit').disabled=false;}
}
async function downloadBackup(){
 if(isBusy())return;$state.busy=true;
 try{
  const r=await fetch('/api/admin/backup',{credentials:'same-origin',cache:'no-store'});
  if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.message||d.error||'Não foi possível gerar o backup.');}
  const blob=await r.blob();
  saveFile(blob,'collins-licencas-'+new Date().toISOString().slice(0,10)+'.enc');
  toast('Backup completo cifrado baixado. Guarde sua chave privada para restaurar.');
 }catch(e){toast(e.message,'error');}finally{$state.busy=false;}
}
async function restoreBackup(){
 const f=$('restore-file').files?.[0];if(!f)return;
 if(isBusy())return;
 if(f.size>40*1024*1024){toast('O arquivo excede 40 MB.','error');$('restore-file').value='';return;}
 if(!confirm('IMPORTANTE: isto só funciona no NOVO banco vazio, com ENABLE_RESTORE=true no Render. Não é uma mesclagem! Confirma a restauração?')){$('restore-file').value='';return;}
 $state.busy=true;
 try{
  const r=await fetch('/api/admin/restore',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream','X-Collins-Restore':'empty-target-confirmed'},body:f});
  const d=await r.json();if(!r.ok)throw Error(d.message||d.error||'Restauração recusada.');
  toast('Backup restaurado com sucesso. Desative ENABLE_RESTORE após conferir os dados.');await loadAll(false);
 }catch(e){toast(e.message,'error');}finally{$state.busy=false;$('restore-file').value='';}
}
async function loadAll(showToast=true){
 if(!$state.ready)return;
 try{
  const jobs=[
   json('/api/admin/stats'),json('/api/admin/accounts'),json('/api/admin/activity'),json('/api/admin/resets?state=all'),
   json('/api/admin/batches'),
   ...productIds.map(p=>json('/api/admin/licenses?product='+p))
  ];
  const results=await Promise.all(jobs);
  $state.stats=results[0];$state.accounts=results[1].accounts||[];$state.activity=results[2].events||[];$state.resets=results[3].requests||[];
  $state.batches=results[4].batches||[];$state.legacyGroups=results[4].legacyGroups||[];
  productIds.forEach((p,i)=>{$state.keys[p]=(results[5+i].licenses||[]);});
  if($state.view==='overview')renderOverview();
  else if($state.view==='keys')renderKeys();
  else if($state.view==='batches')renderBatches();
  else if($state.view==='accounts')renderAccounts();
  else if($state.view==='resets')renderResets();
  else if($state.view==='activity')renderActivity();
  else renderTools();
  updateSummary();
  if(showToast)toast('Dados atualizados com sucesso.');
 }catch(e){toast('Falha ao atualizar dados: '+e.message,'error');}
}
async function handleLogin(e){
 e.preventDefault();const input=$('login-token'),token=input.value;
 if(token.length<32){$('login-error').textContent='O token deve ter pelo menos 32 caracteres.';return;}
 const submit=$('login-form').querySelector('[type=submit]');submit.disabled=true;
 try{
  await json('/api/admin/session','POST',{token,remember:$('remember-admin').checked});
  input.value='';$('login-error').textContent='';
  $state.ready=true;$('login-screen').classList.add('hidden');
  await loadAll(false);
 }catch(e){$('login-error').textContent=e.message;}
 finally{submit.disabled=false;}
}
async function logout(){
 await json('/api/admin/logout','POST').catch(()=>{});
 $state.ready=false;$state.selected.clear();
 $('login-screen').classList.remove('hidden');$('login-token').value='';$('login-error').textContent='';
 closeDrawer();closeModal();$('login-token').focus();toast('Sessão encerrada.');
}
async function init(){
 wire();
 try{
  await json('/api/admin/stats');
  $state.ready=true;$('login-screen').classList.add('hidden');
  await loadAll(false);
 }catch{
  $state.ready=false;$('login-screen').classList.remove('hidden');
  $('login-token').focus();
 }
}
function wire(){
 document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
 document.querySelectorAll('[data-product-link]').forEach(b=>b.addEventListener('click',()=>switchProduct(b.dataset.productLink)));
 document.querySelectorAll('[data-product]').forEach(b=>b.addEventListener('click',()=>switchProduct(b.dataset.product)));
 document.querySelectorAll('[data-reset-status]').forEach(b=>b.addEventListener('click',()=>{
  $state.resetStatus=b.dataset.resetStatus;
  document.querySelectorAll('[data-reset-status]').forEach(x=>x.classList.toggle('is-active',x===b));renderResets();
 }));
 $('menu-toggle').addEventListener('click',()=>{$('sidebar').classList.add('is-open');$('mobile-overlay').classList.remove('hidden');});
 $('mobile-overlay').addEventListener('click',hideMobile);
 $('global-search').addEventListener('click',()=>{setView('keys');$('search-keys').focus();});
 $('refresh-all').addEventListener('click',()=>loadAll());
 $('activity-refresh').addEventListener('click',()=>loadAll());
 $('logout-side').addEventListener('click',logout);
 $('login-form').addEventListener('submit',handleLogin);
 $('toggle-token').addEventListener('click',()=>{$('login-token').type=$('login-token').type==='password'?'text':'password';});
 for(const id of ['hero-create','keys-create','empty-create','batches-create'])$(id).addEventListener('click',()=>openCreate());
 for(const id of ['hero-backup','tools-backup'])$(id).addEventListener('click',downloadBackup);
 $('tools-restore').addEventListener('click',()=>$('restore-file').click());
 $('restore-file').addEventListener('change',restoreBackup);
 $('create-form').addEventListener('submit',generate);
 $('copy-generated').addEventListener('click',()=>copy($('generated-keys').value,'Todas as novas keys copiadas.'));
 document.querySelectorAll('[data-hours]').forEach(b=>b.addEventListener('click',()=>{
  const hours=Number(b.dataset.hours);if(hours%24===0){$('create-unit').value='days';$('create-duration').value=hours/24;}
  else{$('create-unit').value='hours';$('create-duration').value=hours;}
  document.querySelectorAll('[data-hours]').forEach(x=>x.classList.toggle('is-active',x===b));
 }));
 $('modal-backdrop').addEventListener('click',e=>{if(e.target===$('modal-backdrop'))closeModal();});
 document.querySelectorAll('.modal-close').forEach(b=>b.addEventListener('click',closeModal));
 $('drawer-close').addEventListener('click',closeDrawer);$('drawer-scrim').addEventListener('click',closeDrawer);
 $('detail-copy').addEventListener('click',()=>{$state.detail&&copy($state.detail.key);});
 $('search-keys').addEventListener('input',()=>{$state.page=1;renderKeys();});
 for(const id of ['filter-state','sort-keys'])$(id).addEventListener('change',()=>{$state.page=1;renderKeys();});
 $('clear-filters').addEventListener('click',()=>{$('search-keys').value='';$('filter-state').value='all';$('sort-keys').value='newest';$state.page=1;renderKeys();});
 $('page-prev').addEventListener('click',()=>{$state.page--;renderKeys();});
 $('page-next').addEventListener('click',()=>{$state.page++;renderKeys();});
 $('select-page').addEventListener('change',e=>{
  const rows=filteredKeys().slice(($state.page-1)*$state.perPage,$state.page*$state.perPage);
  for(const k of rows){if(e.target.checked)$state.selected.add(refKey(k));else $state.selected.delete(refKey(k));}
  renderKeys();
 });
 $('select-visible').addEventListener('click',()=>{
  for(const k of filteredKeys().slice(($state.page-1)*$state.perPage,$state.page*$state.perPage))$state.selected.add(refKey(k));renderKeys();
 });
 $('clear-selected').addEventListener('click',()=>{$state.selected.clear();renderKeys();});
 $('bulk-action').addEventListener('change',updateFormBulk);
 $('bulk-apply').addEventListener('click',executeBulk);
 $('export-keys').addEventListener('click',()=>exportKeys(filteredKeys()));
 $('purge-current-product').addEventListener('click',openProductPurge);
 $('purge-download-backup').addEventListener('click',downloadBackup);
 $('purge-ack').addEventListener('change',updatePurgeConfirmation);
 $('purge-phrase').addEventListener('input',updatePurgeConfirmation);
 $('purge-confirm').addEventListener('click',performProductPurge);
 for(const id of ['search-batches','batch-product','batch-duration'])$(id).addEventListener(id==='search-batches'?'input':'change',renderBatches);
 for(const id of ['search-accounts','accounts-product','accounts-status'])$(id).addEventListener(id==='search-accounts'?'input':'change',renderAccounts);
 for(const id of ['search-activity','activity-product'])$(id).addEventListener(id==='search-activity'?'input':'change',renderActivity);
 $('reset-product').addEventListener('change',renderResets);
 $('account-rename').addEventListener('click',()=>{
  const username=$('account-username').value.trim().toLowerCase();
  if(!/^[a-z0-9_.-]{3,40}$/.test(username))return toast('Nome de usuário inválido (3 a 40 caracteres).','error');
  accountAction('rename',{username},'Alterar o nome da conta para '+username+'?');
 });
 $('account-reset-hwid').addEventListener('click',()=>accountAction('reset-device',{},'Liberar o HWID desta conta? Ela poderá ativar outro dispositivo.'));
 $('account-password-save').addEventListener('click',()=>{
  const password=$('account-password').value;
  if(password.length<8||password.length>128)return toast('A senha deve ter entre 8 e 128 caracteres.','error');
  accountAction('set-password',{password},'Redefinir a senha desta conta? O login anterior deixará de funcionar.');
 });
 document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if($state.ready){setView('keys');$('search-keys').focus();}}
  if(e.key==='Escape'){closeModal();closeDrawer();hideMobile();}
 });
 const exportOption=node('option','', 'Exportar selecionadas (CSV)');exportOption.value='export';$('bulk-action').append(exportOption);
 renderTools();
}
init();
})();