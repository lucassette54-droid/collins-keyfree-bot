"use strict";
const $=id=>document.getElementById(id);
let file=null,preview=null,busy=false;
function message(txt,bad=false){$("result").dataset.error=bad?"true":"false";$("result").textContent=txt}
async function call(action){
 if(busy) return;busy=true;$("preview").disabled=true;$("commit").disabled=true;
 try {
  const selected=$("file").files?.[0];
  if(!selected)throw Error("Selecione o backup criptografado .enc do Render.");
  if(selected.size>3*1024*1024)throw Error("Arquivo excede o limite de 3 MB para importação deste ambiente.");
  if(!file||file!==selected){file=selected;preview=null;$("confirm-area").style.display="none";}
  const backup=JSON.parse(await selected.text());
  if(action==="import"&&(!preview||!$("confirm").checked))throw Error("Faça a prévia e confirme antes de importar.");
  const res=await fetch("/api/admin/migration",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({action,backup,...(action==="import"?{confirm:"IMPORTAR COLLINS PARA D1"}:{})})});
  const data=await res.json();
  if(!res.ok)throw Error(data.message||data.error||"Falha HTTP "+res.status);
  if(action==="preview"){
   preview=data;const c=data.counts;
   $("preview-output").textContent="Backup encontrado: "+c.keys+" keys, "+c.accounts+" contas, "+c.reset_requests+" resets, "+c.audit+" eventos.";
   $("confirm-area").style.display=data.accountsCanCopy?"block":"none";
   if(!data.accountsCanCopy)message("IMPORTAÇÃO BLOQUEADA: este backup antigo não contém todos os estados de segurança de contas ativadas. Preserve o Render e use uma exportação de formato completo.",true);
   else message("Integridade do backup confirmada. Destino de testes: confirme para iniciar a cópia.",false);
  }else{
   preview=null;$("confirm-area").style.display="none";
   message("Cópia enviada e confirmada: "+data.counts.keys+" keys importadas para o D1 de testes. O login dos clientes ainda NÃO foi migrado.",false);
  }
 }catch(e){message(e.message||"Erro na importação.",true)}
 finally{busy=false;$("preview").disabled=false;$("commit").disabled=false}
}
$("preview").addEventListener("click",()=>call("preview"));
$("commit").addEventListener("click",()=>call("import"));
$("file").addEventListener("change",()=>{file=null;preview=null;$("preview-output").textContent="";$("confirm-area").style.display="none";message("")});
