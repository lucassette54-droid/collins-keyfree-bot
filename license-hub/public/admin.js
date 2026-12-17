/* COLLINS Control Center v2 • no external dependencies */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const P={
 roblox_remote:{name:'Remote / Roblox',short:'Remote',letter:'R',css:'violet',nav:'nav-remote',tab:'tab-remote-count',url:'https://collins-licenses-remote.onrender.com'},
 freefire:{name:'Free Fire',short:'Free Fire',letter:'F',css:'orange',nav:'nav-freefire',tab:'tab-freefire-count',url:'https://collins-licenses-freefire.onrender.com'},
 fivem_internal:{name:'Internal FiveM',short:'Internal',letter:'I',css:'cyan',nav:'nav-internal',tab:'tab-internal-count',url:'https://collins-licenses-fivem-internal.onrender.com'},
 fivem_external:{name:'FiveM External Free',short:'FiveM Free',letter:'E',css:'pink',nav:'nav-external',tab:'tab-external-count',url:'https://collins-licenses-fivem-external.onrender.com'},
 fivem_paid:{name:'FiveM Pago',short:'FiveM Pago',letter:'P',css:'violet',nav:'nav-fivem-paid',tab:'tab-fivem-paid-count',url:'https://collins-licenses-fivem-paid.onrender.com'},
 freefire_external:{name:'Free Fire External',short:'FF External',letter:'X',css:'orange',nav:'nav-ff-external',tab:'tab-ff-external-count',url:'https://collins-licenses-freefire-external.onrender.com'},
 spoofer_rob_run:{name:'SPOOFER ROB RUN',short:'ROB RUN',letter:'S',css:'gold',nav:'nav-spoofer-rob-run',tab:'tab-spoofer-rob-run-count',url:'https://collins-licenses-spoofer-rob-run.onrender.com'}
};
const productIds=Object.keys(P);
const $state={ready:false,view:'overview',product:'all',keys:Object.fromEntries(productIds.map(p=>[p,[]])),accounts:[],resets:[],activity:[],stats:{groups:[],pending:0},selected:new Set(),page:1,perPage:14,resetStatus:'pending',detail:null,account:null,busy:false,lots:[],lotsHasMore:false,lotFocus:null,purgePreview:null,purgeBackupDone:false};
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
// Status indica uso por dispositivo; a data original de ativação e a validade não são alteradas.
const keyStatus=(k)=>k.revoked_at?'revoked':k.expires_at&&new Date(k.expires_at).getTime()<=Date.now()?'expired':!k.activated_at||!k.hwid_bound?'unactivated':'active';
const statusText={revoked:'Banida',expired:'Vencida',active:'Ativa',unactivated:'Sem uso'};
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
function csvTimestamp(value){
 if(!value)return '';
 const d=new Date(value);
 return Number.isNaN(d.getTime())?'':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'medium'});
}
// This function is deliberately read-only: it uses the keys already loaded into
// memory. It never invokes /api/admin/action, /api/admin/reset, or any delete endpoint.
// Exporting MUST NOT free a device, reset a session, revoke a key or change a login.
function exportKeys(rows){
 if(!rows.length)return toast('Não há registros para exportar.','warning');
 const now=new Date();
 const header=[
  'ID da licença','Produto / sistema da key','Código completo da key',
  'Descrição / identificação','Usuário vinculado','Situação da key',
  'O que significa a situação','Estado da ativação',
  'Dispositivo vinculado (HWID)','Estado do dispositivo',
  'Prazo original da licença','Duração original (horas)',
  'Data de criação','Data de ativação','Validade / vencimento',
  'Último login','Lote de geração','Observações / vínculo preservado'
 ];
 const note=k=>{
  const state=keyStatus(k);
  if(k.revoked_at)return 'Licença bloqueada; a exportação não altera o bloqueio.';
  if(state==='expired')return 'Prazo vencido; exportar não renova a key.';
  if(k.username)return 'Conta existente mantida: exportar não remove usuário, HWID ou sessão.';
  return 'Ainda sem usuário; exportar não ativa nem consome a key.';
 };
 const readable=k=>{
  const state=keyStatus(k);
  if(k.revoked_at)return 'Bloqueada pelo administrador';
  if(state==='expired')return 'Prazo de validade encerrado';
  if(k.username&&k.awaiting_new_device)return 'Conta aguardando novo dispositivo';
  if(k.username)return 'Key ativada e vinculada à conta';
  return 'Key disponível para primeiro registro';
 };
 const records=rows.map(k=>{
  const seconds=Number(k.issued_duration_seconds??k.duration_seconds??0);
  const bound=!!k.username;
  const device=k.awaiting_new_device?'Aguardando novo PC':k.hwid_bound?'PC vinculado':bound?'HWID liberado / sem PC atual':'Ainda não associada a conta';
  return [
   k.id,P[k.product]?.name||k.product,k.key||'',k.label||'Sem identificação',
   k.username||'Nenhum usuário',statusText[keyStatus(k)]||keyStatus(k),readable(k),
   k.activated_at?'Ativada':'Não ativada',k.hwid_bound?'Sim':'Não',
   device,durationLabel(seconds),seconds?seconds/3600:'',
   csvTimestamp(k.created_at),csvTimestamp(k.activated_at),csvTimestamp(k.expires_at),
   csvTimestamp(k.last_login_at),k.batch_id||'Lote histórico',note(k)
  ];
 });
 const counts=rows.reduce((a,k)=>{const p=P[k.product]?.name||k.product;a[p]=(a[p]||0)+1;return a;},{});
 const prelude=[
  ['RELATÓRIO DE LICENÇAS COLLINS','EXPORTAÇÃO SOMENTE LEITURA'],
  ['Gerado em',csvTimestamp(now.toISOString())],
  ['Total de licenças neste arquivo',rows.length],
  ['Produtos incluídos',Object.entries(counts).map(([p,n])=>p+': '+n).join(' | ')],
  ['Segurança','O arquivo CSV contém as keys; armazene-o em local privado.'],
  ['Vínculos','Nenhuma licença, conta, dispositivo, HWID, sessão ou validade foi alterada pelo download.'],
  ['IMPORTANTE','Este CSV serve para consulta e NÃO substitui o backup criptografado .enc para restauração.'],
  []
 ];
 const csv='\uFEFF'+[...prelude,header,...records].map(row=>row.map(csvCell).join(';')).join('\r\n');
 saveFile(new Blob([csv],{type:'text/csv;charset=utf-8'}),'collins-relatorio-keys-'+new Date().toISOString().slice(0,10)+'.csv');
 toast(rows.length+' keys exportadas com descrições. Contas e dispositivos foram preservados.');
}
function setView(view){
 if(!$('view-'+view))return;
 $state.view=view;
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('is-visible',v.id==='view-'+view));
 document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.classList.toggle('is-active',b.dataset.view===view));
 const names={overview:'Visão geral',keys:'Licenças',lots:'Lotes e validades',accounts:'Usuários',resets:'Pedidos HWID',activity:'Histórico',tools:'Ferramentas'};
 $('crumb-active').textContent=names[view]||'Visão geral';hideMobile();
 window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 if(view==='overview')renderOverview();
 if(view==='keys')renderKeys();
 if(view==='lots')renderLots();
 if(view==='accounts')renderAccounts();
 if(view==='resets')renderResets();
 if(view==='activity')renderActivity();
 if(view==='tools')renderTools();
}
function hideMobile(){$('sidebar').classList.remove('is-open');$('mobile-overlay').classList.add('hidden');}
function switchProduct(product,{preserveLot=false}={}){
 if(product!=='all'&&!P[product])return;
 $state.product=product;$state.page=1;if(!preserveLot)$state.lotFocus=null;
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
 if($state.lotFocus){const lot=$state.lotFocus;rows=rows.filter(k=>k.product===lot.product&&(lot.batch_id?String(k.batch_id)===lot.batch_id:!k.batch_id&&Number(k.issued_duration_seconds||k.duration_seconds)===Number(lot.duration_seconds)&&String(k.created_at||'').slice(0,10)===String(lot.legacy_day||'').slice(0,10)));}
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
 const product=$state.product;
 $('purge-product').classList.toggle('hidden',product==='all');
 $('purge-product-label').textContent=product==='all'?'Excluir keys do produto':'Excluir todas • '+(P[product]?.short||'Produto');
 $('lot-filter-banner').classList.toggle('hidden',!$state.lotFocus);
 $('lot-filter-label').textContent=$state.lotFocus?'Filtro do lote: '+durationLabel($state.lotFocus.duration_seconds)+' • '+(P[$state.lotFocus.product]?.name||''):'';
 const rows=filteredKeys(),maxPage=Math.max(1,Math.ceil(rows.length/$state.perPage));
 $state.page=Math.min($state.page,maxPage);
 const slice=rows.slice(($state.page-1)*$state.perPage,$state.page*$state.perPage),body=$('keys-body');body.replaceChildren();
 for(const k of slice){
  const tr=node('tr'),ck=node('input');ck.type='checkbox';ck.checked=$state.selected.has(refKey(k));ck.setAttribute('aria-label','Selecionar key #'+k.id);ck.addEventListener('change',()=>{ck.checked?$state.selected.add(refKey(k)):$state.selected.delete(refKey(k));updateBulk();});
  const checkbox=node('td');add(checkbox,ck);
  const keycell=node('td'),keyLabel=node('strong','key-name','COLL-••••••••'+String(k.key||'').slice(-8)),sub=node('span','key-sub',(k.label||'Sem identificação')+' • ID #'+k.id);
  add(keycell,keyLabel,sub);
  const gamecell=node('td');add(gamecell,productTag(k.product));
  const usercell=node('td');add(usercell,node('span',k.username?'td-user':'td-muted',k.username||'Não vinculada'));if(k.username)add(usercell,node('small','key-sub',k.awaiting_new_device?'Aguardando novo PC':k.hwid_bound?'Dispositivo vinculado':'HWID livre'));
  const statuscell=node('td');const badge=stateBadge(keyStatus(k));badge.title=k.activated_at&&!k.hwid_bound?'Key ativada, mas sem dispositivo vinculado. A validade continua normalmente.':!k.activated_at?'A key nunca foi ativada. O prazo começa no primeiro cadastro.':'Status da licença';add(statuscell,badge);
  const expires=node('td');add(expires,node('span','',k.expires_at?shortDate(k.expires_at):'Após ativação'));
  const created=node('td','td-muted',shortDate(k.created_at));
  const actions=node('td'),actionWrap=node('div','row-actions');
  const resetBtn=node('button','quick-device-reset');
   resetBtn.type='button';
   resetBtn.title=!k.username?'A key ainda não tem conta cadastrada.':k.awaiting_new_device&&!k.hwid_bound?'Há um bloqueio do reset anterior. Clique para liberar o PC antigo e qualquer outro PC.':!k.hwid_bound?'Esta key já está livre para vincular um PC.':'Desvincular o HWID e liberar qualquer PC, inclusive o anterior, sem alterar a validade.';
   resetBtn.setAttribute('aria-label','Redefinir dispositivo da key #'+k.id);
   add(resetBtn,getIcon('reload'),node('span','','Redefinir dispositivo'));
   resetBtn.disabled=!k.username||(!k.hwid_bound&&!k.awaiting_new_device);
   resetBtn.addEventListener('click',()=>resetKeyDevice(k));
   add(actionWrap,resetBtn,iconButton('copy','Copiar key',()=>copy(k.key)),iconButton('eye','Ver e gerenciar',()=>openKey(k)));add(actions,actionWrap);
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
 add(host,detailRow('Status',statusText[keyStatus(k)]),detailRow('Identificação',k.label||'Sem identificação'),detailRow('Usuário',k.username||'Sem conta'),detailRow('Dispositivo',k.username?(k.awaiting_new_device?'Aguardando novo PC':k.hwid_bound?'HWID vinculado':'HWID livre'):'Não ativada'),detailRow('Último reset HWID',dateTime(k.device_reset_at)),detailRow('Criada em',dateTime(k.created_at)),detailRow('Ativada em',dateTime(k.activated_at)),detailRow('Vencimento',k.expires_at?dateTime(k.expires_at):'Começa após ativação'),detailRow('Duração original',Math.round((k.duration_seconds||0)/3600)+' horas'),detailRow('Último login',dateTime(k.last_login_at)));
 const actions=$('detail-actions');actions.replaceChildren();
 add(actions,
  actionButton('Alterar nome','key',()=>{const value=prompt('Nova identificação:',k.label||'');if(value!==null&&value.trim())performKeyAction(k,'rename',{label:value.trim()});}),
  actionButton('Adicionar horas','clock',()=>askHours(k,'extend')),
  actionButton('Definir prazo','clock',()=>askHours(k,'set-expiry')),
  actionButton(k.revoked_at?'Desbanir key':'Banir key',k.revoked_at?'check':'ban',()=>performKeyAction(k,k.revoked_at?'unban':'revoke',{},'Confirmar '+(k.revoked_at?'desbanimento':'banimento')+' desta key?')),
 );
 const resetDeviceButton=actionButton('Redefinir dispositivo • liberar qualquer PC','reload',()=>performKeyAction(k,'reset-device',{mode:'reuse'},'Redefinir o dispositivo da key #'+k.id+'? O vínculo atual e o bloqueio do PC anterior serão removidos. Qualquer PC poderá fazer o próximo login; o primeiro login válido criará o novo vínculo. Sessões antigas serão invalidadas e a validade será mantida.'));
 resetDeviceButton.disabled=!k.username;
 add(actions,resetDeviceButton);
 const switchDeviceButton=actionButton('Trocar de PC • bloquear anterior','reload',()=>performKeyAction(k,'reset-device',{mode:'switch'},'Trocar o dispositivo da key #'+k.id+' e bloquear o PC anterior? Somente um PC diferente poderá fazer o próximo login. Sessões antigas serão invalidadas.'));
 switchDeviceButton.disabled=!k.username;
 add(actions,switchDeviceButton);
 if(k.username)add(actions,actionButton('Alterar senha da conta','key',()=>{
  const account=$state.accounts.find(a=>a.product===k.product&&Number(a.key_id)===Number(k.id));
  if(!account)return toast('Conta vinculada não encontrada. Atualize os dados e tente novamente.','error');
  openAccount(account);$('account-password').focus();
 }));
 if(k.username)add(actions,actionButton('Conferir status atualizado','eye',()=>refreshDeviceStatus(k)));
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
function resetKeyDevice(k){
 if(!k.username)return toast('Esta key ainda não possui uma conta vinculada.','warning');
 if(!k.hwid_bound&&!k.awaiting_new_device)return toast('Esta key já está livre para vincular qualquer PC.','warning');
 return performKeyAction(k,'reset-device',{mode:'reuse'},'Redefinir dispositivo da key #'+k.id+' ('+(P[k.product]?.name||k.product)+')? O vínculo atual e qualquer bloqueio do reset anterior serão removidos. O PC antigo ou qualquer outro poderá fazer o próximo login. A validade da licença será mantida.');
}
async function refreshDeviceStatus(k){
 if(isBusy())return;$state.busy=true;
 try{
  if(!await loadAll(false))return;
  const latest=($state.keys[k.product]||[]).find(x=>x.id===k.id);
  if(!latest)return toast('Key não encontrada na atualização.','error');
  openKey(latest);toast('Estado do dispositivo atualizado.');
 }finally{$state.busy=false;}
}
async function performKeyAction(k,action,params={},message,kind){
 if(isBusy())return;if(message&&!confirm(message))return;
 $state.busy=true;
 try{
  const result=await json('/api/admin/action','POST',{product:k.product,id:k.id,action,...params});
  const loaded=await loadAll(false);
  if(action==='reset-device'){
   const fresh=loaded?($state.keys[k.product]||[]).find(x=>x.id===k.id):null;
   if(result.hwidBound!==false||!fresh)return toast('Reset aceito, mas não foi possível confirmar o status.','warning');
   if(fresh.hwid_bound)return toast('HWID já foi vinculado novamente após o reset. Confira o PC que fez login.','warning');
   closeDrawer();
   toast(fresh.awaiting_new_device?'Reset aplicado, mas ainda existe bloqueio do PC anterior. Confira a opção de liberação.':'Dispositivo da key #'+k.id+' redefinido. Qualquer PC, inclusive o anterior, pode fazer o próximo login. Sessões antigas invalidadas; validade mantida.');
  }else{closeDrawer();if(loaded)toast('Operação realizada na key #'+k.id);}
 }catch(e){toast(e.message,'error');}finally{$state.busy=false;}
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
 if(action==='delete'&&selected.some(k=>k.username))return toast('Exclusão em lote só permite keys sem conta. Filtre por Sem conta.','error');if(action==='delete-force'&&!confirm('Excluir '+selected.length+' keys E as contas vinculadas? Isso não tem volta.'))return;
  if(action==='reset-device'&&selected.some(k=>!k.username))return toast('Reset em lote exige contas vinculadas.','error');
  if(action==='reset-device')params.mode='reuse';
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
  toast(count+' keys atualizadas.'+(action==='reset-device'?' Dispositivos redefinidos; sessões antigas invalidadas e validades mantidas.':'')+(errors.length?' '+errors.length+' falha(s).':''),errors.length?'warning':'success');
 }finally{$state.busy=false;}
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
  const hwid=node('td');add(hwid,node('span','status-badge '+(a.hwid_bound?'active':'unactivated'),a.awaiting_new_device?'Aguardando novo PC':a.hwid_bound?'Vinculado':'Livre'));if(a.device_reset_at)add(hwid,node('small','key-sub','Reset: '+dateTime(a.device_reset_at)));
  const last=node('td','td-muted',when(a.last_login_at));const actions=node('td');add(actions,iconButton('settings','Gerenciar conta',()=>openAccount(a)));
  add(tr,username,game,key,hwid,last,actions);body.append(tr);
 }
 $('accounts-empty').classList.toggle('hidden',rows.length>0);
 $('accounts-results').textContent=rows.length>500?'Exibindo 500 de '+numeric(rows.length):numeric(rows.length)+' contas encontradas';
 $('accounts-summary').textContent=numeric($state.accounts.length)+' contas vinculadas';
}
function openAccount(a){
 $state.account=a;
 $('account-title').textContent='Usuário '+a.username;$('account-summary').textContent=(P[a.product]?.name||a.product)+' • Key #'+a.key_id+' • '+(a.awaiting_new_device?'Aguardando novo PC':a.hwid_bound?'Dispositivo vinculado':'HWID livre')+(a.device_reset_at?' • Reset: '+dateTime(a.device_reset_at):'');
 $('account-username').value=a.username;$('account-password').value='';
 openModal('account-modal');
}
async function accountAction(action,extras={},confirmMessage){
 const a=$state.account;if(!a||isBusy())return;
 if(confirmMessage&&!confirm(confirmMessage))return;
 $state.busy=true;
 try{
  const result=await json('/api/admin/accounts/action','POST',{product:a.product,id:a.id,action,...extras});
  const loaded=await loadAll(false);
  if(action==='reset-device'){
   const fresh=loaded?$state.accounts.find(x=>x.id===a.id&&x.product===a.product):null;
   if(result.hwidBound!==false||!fresh)return toast('Reset aceito, mas a verificação do status falhou.','warning');
   if(fresh.hwid_bound)return toast('O dispositivo já se vinculou novamente.','warning');
   closeModal();toast(fresh.awaiting_new_device?'HWID anterior bloqueado. Aguardando novo PC.':'HWID livre, inclusive para o PC anterior. Sessões invalidadas.');
  }else{
   if(action==='set-password')$('account-password').value='';
   closeModal();
   if(loaded)toast(action==='set-password'?'Senha de '+a.username+' alterada. Sessões anteriores invalidadas; use a nova senha no próximo login.':'Conta '+a.username+' atualizada com sucesso.');
  }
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
  return true;
 }catch(e){toast(e.message,'error');return false;}finally{$state.busy=false;}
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

function durationLabel(seconds){
 const n=Number(seconds||0),day=86400,hour=3600;
 if(n===day)return 'Diário • 1 dia';
 if(n===7*day)return 'Semanal • 7 dias';
 if(n===30*day)return 'Mensal • 30 dias';
 if(n===90*day)return 'Trimestral • 90 dias';
 if(n===365*day)return 'Anual • 365 dias';
 if(n%day===0)return (n/day)+' dias';
 if(n%hour===0)return (n/hour)+' horas';
 return (n/3600).toLocaleString('pt-BR',{maximumFractionDigits:2})+' horas';
}
function updateLotDurations(){
 const select=$('lots-duration'),old=select.value;
 const unique=[...new Set($state.lots.map(item=>Number(item.duration_seconds)))].filter(n=>n>0).sort((a,b)=>a-b);
 select.replaceChildren();
 const option=node('option','','Todos os prazos');option.value='all';select.append(option);
 for(const d of unique){const o=node('option','',durationLabel(d));o.value=String(d);select.append(o);}
 select.value=old==='all'||unique.includes(Number(old))?old:'all';
}
function addLotMetric(host,label,value,description){
 const card=node('div','lot-metric');add(card,node('small','',label),node('strong','',numeric(value)),node('span','',description));host.append(card);
}
function lotDetailField(label,value){
 const item=node('div','lot-detail-field');add(item,node('span','',label),node('b','',value));return item;
}
function renderLots(){
 const host=$('lots-container'),summary=$('lots-summary');
 host.replaceChildren();summary.replaceChildren();
 const selectedProduct=$('lots-product').value,duration=$('lots-duration').value,search=$('lots-search').value.trim().toLowerCase(),sort=$('lots-sort').value;
 const lots=$state.lots.filter(b=>{
  if(selectedProduct!=='all'&&b.product!==selectedProduct)return false;
  if(duration!=='all'&&Number(b.duration_seconds)!==Number(duration))return false;
  return !search||[P[b.product]?.name,b.label,b.batch_id,b.legacy_day,durationLabel(b.duration_seconds)].some(v=>String(v||'').toLowerCase().includes(search));
 });
 const groups=new Map();
 for(const lot of lots){
  const key=lot.product+':'+lot.duration_seconds;
  if(!groups.has(key))groups.set(key,{key,product:lot.product,duration:lot.duration_seconds,lots:[],total:0,available:0,active:0,expired:0,revoked:0,latest:0});
  const group=groups.get(key);group.lots.push(lot);
  for(const field of ['total','available','active','expired','revoked'])group[field]+=nonzero(lot[field]);
  group.latest=Math.max(group.latest,new Date(lot.generated_at).getTime()||0);
 }
 addLotMetric(summary,'PILHAS POR PRAZO',groups.size,'Agrupadas por produto + duração');
 addLotMetric(summary,'LOTES DE GERAÇÃO',lots.length,'Lotes reais e históricos');
 addLotMetric(summary,'TOTAL DE KEYS',lots.reduce((n,b)=>n+nonzero(b.total),0),'Inclui ativadas e disponíveis');
 addLotMetric(summary,'KEYS ATIVAS',lots.reduce((n,b)=>n+nonzero(b.active),0),'Ativadas e dentro da validade');
 let stacks=[...groups.values()];
 if(sort==='largest')stacks.sort((a,b)=>b.total-a.total||b.latest-a.latest);
 else if(sort==='duration')stacks.sort((a,b)=>a.duration-b.duration||b.latest-a.latest);
 else stacks.sort((a,b)=>b.latest-a.latest||a.duration-b.duration);
 if(!stacks.length){
  const card=node('div','panel empty-state');add(card,node('h3','','Nenhum lote encontrado'),node('p','','Quando você gerar keys, cada grupo de validade aparecerá aqui.'));host.append(card);return;
 }
 if($state.lotsHasMore){
  const note=node('div','lot-note','Há muitos lotes. Exibindo os primeiros 5.000 registros agregados, do mais recente para o antigo.');host.append(note);
 }
 for(const group of stacks){
  const info=P[group.product],card=node('article','lot-stack');
  card.style.setProperty('--stack-color',({violet:'#b69aff',orange:'#ffba87',cyan:'#6be5da',pink:'#f5a2c5'})[info.css]||'#b69aff');
  const top=node('div','lot-stack-top'),title=node('div','lot-stack-title'),mark=node('span','lot-stack-icon'),texts=node('div');
  add(mark,getIcon('key'));
  add(texts,node('h3','',durationLabel(group.duration)),node('p','',info.name+' • '+group.lots.length+' lote'+(group.lots.length===1?'':'s')+' de geração'));
  add(title,mark,texts);
  add(top,title,node('span','lot-stack-badge',numeric(group.total)+' keys nesta pilha'));
   add(top,actionButton('Copiar todas as keys','copy',async()=>{try{const data=await json('/api/admin/licenses?product='+encodeURIComponent(group.product));const ks=(data.licenses||[]).filter(k=>Number(k.issued_duration_seconds??k.duration_seconds)===Number(group.duration));if(!ks.length)return toast('Nenhuma key nesta pilha.','warning');const txt=ks.map(k=>k.key).filter(Boolean).join('\n');try{await navigator.clipboard.writeText(txt);}catch(err){const t=document.createElement('textarea');t.value=txt;document.body.append(t);t.select();document.execCommand('copy');t.remove();}toast(ks.length+' keys copiadas.','success');}catch(e){toast(e.message||'Falha ao copiar keys.','error');}},'btn-outline'));
  const badges=node('div','lot-stack-summary');
  for(const [label,value,cls] of [
   ['Disponíveis',group.available,''],
   ['Ativas',group.active,'accent'],
   ['Vencidas',group.expired,'warn'],
   ['Banidas',group.revoked,'warn']
  ]){
   const pill=node('span','lot-pill '+cls);
   add(pill,node('span','',label),node('b','',numeric(value)));badges.append(pill);
  }
  const progress=node('div','lot-bar');
  for(const [type,value] of [['available',group.available],['active',group.active],['expired',group.expired],['revoked',group.revoked]]){
   if(value>0){const bar=node('span',type);bar.style.width=(value/Math.max(group.total,1)*100)+'%';progress.append(bar);}
  }
  const list=node('div','lot-batch-list');
  for(const lot of group.lots.sort((a,b)=>new Date(b.generated_at)-new Date(a.generated_at))){
   const detail=node('details','lot-batch'),header=node('summary'),label=node('div','lot-batch-label'),count=node('span','lot-batch-meta');
   const legacy=!lot.batch_id,displayDate=dateTime(lot.generated_at);
   add(label,node('strong','',lot.label||('Geradas em '+shortDate(lot.generated_at))),
    node('small','',displayDate+' • '+(legacy?'Lote histórico aproximado':'Lote '+lot.batch_id.slice(0,8).toUpperCase())));
   add(count,node('b','',numeric(lot.total)+' keys'));
   add(header,label,count,getIcon('chevron'));
   const body=node('div','lot-batch-body'),grid=node('div','lot-detail-grid');
   const fields=[
    ['Produto',info.name],
    ['Validade original',durationLabel(lot.duration_seconds)],
    ['Data da geração',displayDate],
    ['Total no lote',numeric(lot.total)],
    ['Keys disponíveis',numeric(lot.available)],
    ['Keys ativadas',numeric(lot.activated)],
    ['Ativas / válidas',numeric(lot.active)],
    ['Banidas / vencidas',numeric(lot.revoked)+' / '+numeric(lot.expired)],
    ['Primeiro vencimento',lot.earliest_expiry?dateTime(lot.earliest_expiry):'Nenhuma key ativada'],
    ['Último vencimento',lot.latest_expiry?dateTime(lot.latest_expiry):'Nenhuma key ativada']
   ];
   for(const [name,value] of fields)grid.append(lotDetailField(name,value));
   const controls=node('div','lot-batch-actions');
   add(controls,actionButton('Ver keys deste lote','eye',()=>{$state.lotFocus=lot;switchProduct(lot.product,{preserveLot:true});},'btn-outline'));
   add(controls,actionButton('Copiar keys deste lote','copy',async()=>{try{const data=await json('/api/admin/licenses?product='+encodeURIComponent(lot.product));const ks=(data.licenses||[]).filter(k=>String(k.batch_id||'')===String(lot.batch_id||'')&&Number(k.issued_duration_seconds??k.duration_seconds)===Number(lot.duration_seconds));if(!ks.length)return toast('Nenhuma key neste lote.','warning');const txt=ks.map(k=>k.key).filter(Boolean).join('\n');try{await navigator.clipboard.writeText(txt);}catch(err){const t=document.createElement('textarea');t.value=txt;document.body.append(t);t.select();document.execCommand('copy');t.remove();}toast(ks.length+' keys do lote copiadas.','success');}catch(e){toast(e.message||'Falha ao copiar keys do lote.','error');}},'btn-outline'));
   add(body,grid,controls);
   add(detail,header,body);list.append(detail);
  }
  add(card,top,badges,progress,list);host.append(card);
 }
}
function updatePurgeButton(){
 const info=$state.purgePreview;
 const enabled=!!info&&$state.purgeBackupDone&&$('purge-understand').checked&&$('purge-input').value===info.confirmation&&!$state.busy;
 $('purge-submit').disabled=!enabled;
}
async function openProductPurge(){
 const product=$state.product;
 if(!P[product])return toast('Selecione a aba de um produto. A aba Todas não permite exclusão geral.','warning');
 if(isBusy())return;
 $state.busy=true;
 try{
  const preview=await json('/api/admin/keys/purge-preview?product='+encodeURIComponent(product));
  if(!preview.total)return toast('Nenhuma key cadastrada em '+P[product].name+'.','warning');
  $state.purgePreview=preview;$state.purgeBackupDone=false;
  $('purge-product-name').textContent=P[product].name;
  $('purge-count').textContent=numeric(preview.total);
  $('purge-accounts').textContent=numeric(preview.accounts);
  $('purge-resets').textContent=numeric(preview.resets);
  $('purge-phrase').textContent=preview.confirmation;
  $('purge-input').value='';$('purge-understand').checked=false;
  $('purge-backup-status').textContent='Backup ainda não baixado nesta confirmação.';
  openModal('purge-modal');updatePurgeButton();
 }catch(e){toast(e.message,'error');}
 finally{$state.busy=false;}
}
async function downloadPurgeBackup(){
 const success=await downloadBackup();
 if(success){$state.purgeBackupDone=true;$('purge-backup-status').textContent='Download iniciado. Confira se guardou o arquivo .enc antes de prosseguir.';}
 updatePurgeButton();
}
async function executeProductPurge(){
 const p=$state.purgePreview;
 if(!p||!P[p.product])return;
 if(!$state.purgeBackupDone||$('purge-input').value!==p.confirmation||!$('purge-understand').checked)return toast('Complete todas as confirmações primeiro.','error');
 if(isBusy())return;
 if(!confirm('ÚLTIMA CONFIRMAÇÃO: excluir '+p.total+' keys de '+P[p.product].name+', incluindo '+p.accounts+' contas vinculadas?'))return;
 $state.busy=true;$('purge-submit').disabled=true;
 try{
  const result=await json('/api/admin/keys/purge','POST',{product:p.product,expectedTotal:p.total,confirmation:p.confirmation});
  closeModal();$state.purgePreview=null;$state.purgeBackupDone=false;$state.selected.clear();$state.lotFocus=null;
  await loadAll(false);
  toast('Excluídas '+result.deletedKeys+' keys de '+P[p.product].name+'. Outros produtos preservados.');
 }catch(e){toast(e.message,'error');}
 finally{$state.busy=false;updatePurgeButton();}
}

async function loadAll(showToast=true){
 if(!$state.ready)return;
 try{
  const jobs=[
   json('/api/admin/stats'),json('/api/admin/accounts'),json('/api/admin/activity'),json('/api/admin/resets?state=all'),json('/api/admin/lots'),
   ...productIds.map(p=>json('/api/admin/licenses?product='+p))
  ];
  const results=await Promise.all(jobs);
  $state.stats=results[0];$state.accounts=results[1].accounts||[];$state.activity=results[2].events||[];$state.resets=results[3].requests||[];$state.lots=results[4].lots||[];$state.lotsHasMore=!!results[4].hasMore;updateLotDurations();
  productIds.forEach((p,i)=>{$state.keys[p]=(results[5+i].licenses||[]);});
  if($state.view==='overview')renderOverview();
  else if($state.view==='keys')renderKeys();
  else if($state.view==='lots')renderLots();
  else if($state.view==='accounts')renderAccounts();
  else if($state.view==='resets')renderResets();
  else if($state.view==='activity')renderActivity();
  else renderTools();
  updateSummary();
  if(showToast)toast('Dados atualizados com sucesso.');
  return true;
 }catch(e){toast('Falha ao atualizar dados: '+e.message,'error');return false;}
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
 $('purge-product').addEventListener('click',openProductPurge);
 $('purge-backup').addEventListener('click',downloadPurgeBackup);
 $('purge-submit').addEventListener('click',executeProductPurge);
 $('purge-input').addEventListener('input',updatePurgeButton);
 $('purge-understand').addEventListener('change',updatePurgeButton);
 $('lot-filter-clear').addEventListener('click',()=>{$state.lotFocus=null;renderKeys();});
 $('lots-generate').addEventListener('click',()=>openCreate($('lots-product').value));
 for(const id of ['lots-search','lots-product','lots-duration','lots-sort'])$(id).addEventListener(id==='lots-search'?'input':'change',renderLots);
 $('refresh-all').addEventListener('click',()=>loadAll());
 $('activity-refresh').addEventListener('click',()=>loadAll());
 $('logout-side').addEventListener('click',logout);
 $('login-form').addEventListener('submit',handleLogin);
 $('toggle-token').addEventListener('click',()=>{$('login-token').type=$('login-token').type==='password'?'text':'password';});
 for(const id of ['hero-create','keys-create','empty-create'])$(id).addEventListener('click',()=>openCreate());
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
try{document.getElementById('copy-product-text')?.addEventListener('click',async()=>{const t=document.getElementById('product-copy-text');if(!t)return;try{await navigator.clipboard.writeText(t.value);toast('Texto do produto copiado.','success');}catch{t.select();document.execCommand('copy');toast('Texto do produto copiado.','success');}});}catch(e){}
 $('bulk-action').addEventListener('change',updateFormBulk);
 $('bulk-apply').addEventListener('click',executeBulk);
 $('export-keys').addEventListener('click',()=>exportKeys(filteredKeys()));
 for(const id of ['search-accounts','accounts-product','accounts-status'])$(id).addEventListener(id==='search-accounts'?'input':'change',renderAccounts);
 for(const id of ['search-activity','activity-product'])$(id).addEventListener(id==='search-activity'?'input':'change',renderActivity);
 $('reset-product').addEventListener('change',renderResets);
 $('account-rename').addEventListener('click',()=>{
  const username=$('account-username').value.trim().toLowerCase();
  if(!username||username.length>64||/[\u0000-\u001f\u007f]/u.test(username))return toast('Informe um usuário de 1 a 64 caracteres. Letras, acentos, espaços e símbolos são aceitos.','error');
  accountAction('rename',{username},'Alterar o nome da conta para '+username+'?');
 });
 $('account-reset-hwid').addEventListener('click',()=>accountAction('reset-device',{mode:'reuse'},'Redefinir dispositivo? O PC atual e qualquer bloqueio anterior serão liberados. O PC antigo ou qualquer outro poderá fazer o próximo login. As sessões atuais serão invalidadas.'));
  $('account-reuse-hwid').addEventListener('click',()=>accountAction('reset-device',{mode:'switch'},'Trocar de PC e bloquear o anterior? Somente outro PC poderá fazer o próximo login. As sessões atuais serão invalidadas.'));
 $('account-password-save').addEventListener('click',async()=>{
  const password=$('account-password').value;
  if(!password.length||password.length>128||password.includes('\0'))return toast('Informe uma senha de 1 a 128 caracteres.','error');
  if(!window.collinsScrypt)return toast('Recarregue o painel (script de protecao ausente).','error');
  const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const proof=await window.collinsScrypt.hex(password,salt);
  accountAction('set-password',{proof,salt},'Redefinir a senha desta conta? O login anterior deixará de funcionar.');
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