import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const code=await readFile(new URL("../public/admin.js",import.meta.url),"utf8");
const start=code.indexOf("function exportKeys(rows){"),end=code.indexOf("\nfunction setView(",start);
const exportBody=code.slice(start,end);
const status=k=>k.revoked_at?"revoked":k.expires_at&&new Date(k.expires_at).getTime()<=Date.now()?"expired":!k.activated_at||!k.hwid_bound?"unactivated":"active";
const escapeCell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
const sample={id:12,product:"freefire_external",key:"COLL-ABCDEF",label:"Lote cliente",username:"cliente",hwid_bound:true,awaiting_new_device:false,duration_seconds:86400,issued_duration_seconds:86400,created_at:"2026-12-16T10:00:00Z",activated_at:"2026-12-16T11:00:00Z",expires_at:"2026-12-17T11:00:00Z",last_login_at:"2026-12-17T10:00:00Z",batch_id:"abc",revoked_at:null};
test("CSV export is purely client-side, with no mutation endpoints or server calls",async()=>{
 assert.ok(start>=0&&end>start);
 for(const forbidden of ["fetch(","json(","/api/admin/","reset-device","purgeProduct(","deleteKey(","await "]) assert.equal(exportBody.includes(forbidden),false,"forbidden export operation: "+forbidden);
});
test("export includes product, key, user, device linkage and dates",async()=>{
 const saved=[];
 const fn=new Function("rows","toast","P","keyStatus","statusText","durationLabel","csvCell","saveFile","Blob",
  "const csvTimestamp="+(code.match(/function csvTimestamp\(value\)\{[\s\S]*?\n\}/)||[])[0]?.replace(/^function csvTimestamp/,"function csvTimestamp")+";\n"+exportBody+";return exportKeys(rows);");
 fn([sample],()=>{}, {freefire_external:{name:"Free Fire External"}},status,{active:"Ativa",expired:"Vencida",revoked:"Banida",unactivated:"Sem uso"},()=> "1 dia",escapeCell,
  (blob,name)=>saved.push({blob,name}),Blob);
 assert.equal(saved.length,1);
 assert.match(saved[0].name,/collins-relatorio-keys-/);
 const text=await saved[0].blob.text();
 for(const expected of ["Free Fire External","COLL-ABCDEF","cliente","PC vinculado","Nenhuma licença, conta, dispositivo, HWID, sessão ou validade foi alterada","CSV serve para consulta"]) assert.ok(text.includes(expected),expected);
});
