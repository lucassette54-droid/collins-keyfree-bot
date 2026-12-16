import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHandler,adminAccountAction} from '../server.mjs';
import {token} from '../security.mjs';

const envSecret='admin-v2-testing-session-secret-very-long-and-unpredictable';
const routeCookie='collins_admin='+token({admin:true,product:'roblox_remote',exp:Date.now()+60_000},envSecret);
const schema='collins_hub_private';
function dbMock(respond){
 const queries=[];
 const query=async(sql,args=[])=>{queries.push({sql,args});return respond(sql,args);};
 return {queries,pool:{query,connect:async()=>({query,release(){}})}};
}
function http(handler,method,path,body,auth=true){
 return new Promise(resolve=>{
  const input={
   method,url:path,headers:{host:'localhost','content-type':'application/json',...(auth?{cookie:routeCookie}:{})},
   socket:{remoteAddress:'127.0.0.1'},
   async *[Symbol.asyncIterator](){if(body!==undefined)yield Buffer.from(JSON.stringify(body));}
  };
  const out={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,headers){this.status=status;this.headers={...this.headers,...headers};},end(value){const result={status:this.status,body:value?JSON.parse(String(value)):null};resolve(result);}};
  handler(input,out);
 });
}
test('Admin v2 source syntax, section IDs, accessibility, security and animations',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const css=await readFile(new URL('../public/admin.css',import.meta.url),'utf8');
 const result=spawnSync(process.execPath,['--check',fileURLToPath(new URL('../public/admin.js',import.meta.url))],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 const jsIds=[...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
 for(const id of jsIds)assert.ok(ids.has(id),'JS references nonexisting DOM node '+id);
 assert.equal(ids.size,[...html.matchAll(/\bid="([^"]+)"/g)].length,'no duplicated HTML IDs');
 for(const view of ['overview','keys','accounts','resets','activity','tools'])assert.ok(ids.has('view-'+view));
 assert.match(css,/prefers-reduced-motion/);
 assert.match(css,/@keyframes gemFloat/);
 assert.match(css,/@media\(max-width:680px\)/);
 assert.ok(ids.has('remember-admin'));
 assert.match(html,/Salvar acesso neste navegador/);
 assert.match(js,/remember:\$\('remember-admin'\)\.checked/);
 assert.doesNotMatch(js,/localStorage|sessionStorage|eval\(/);
 assert.doesNotMatch(html,/COLL-[A-F0-9]{24,32}/);
});
test('Key detail drawer opens the linked account password editor for that exact product and key',async()=>{
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 assert.match(js,/actionButton\('Alterar senha da conta','key'/);
 assert.ok(js.includes('$state.accounts.find(a=>a.product===k.product&&Number(a.key_id)===Number(k.id))'));
 assert.match(js,/openAccount\(account\);\$\('account-password'\)\.focus\(\)/);
 assert.match(js,/json\('\/api\/admin\/accounts\/action','POST',\{product:a\.product,id:a\.id,action,\.\.\.extras\}\)/);
 assert.match(js,/if\(action==='set-password'\)\$\('account-password'\)\.value=''/);
});
test('New admin account and audit routes are protected by the admin cookie',async()=>{
 const previous=process.env.ADMIN_SESSION_SECRET;process.env.ADMIN_SESSION_SECRET=envSecret;
 try{
  const db=dbMock(async sql=>sql.includes('FROM '+schema+'.accounts a')?{rows:[],rowCount:0}:sql.includes('.audit WHERE')?{rows:[],rowCount:0}:{rows:[],rowCount:0});
  const handler=createHandler(db.pool,{scope:'admin'});
  const noCookie=await http(handler,'GET','/api/admin/accounts',undefined,false);
  assert.equal(noCookie.status,401);
  const accounts=await http(handler,'GET','/api/admin/accounts');
  assert.equal(accounts.status,200);assert.deepEqual(accounts.body.accounts,[]);
  const activity=await http(handler,'GET','/api/admin/activity');
  assert.equal(activity.status,200);assert.deepEqual(activity.body.events,[]);
  assert.ok(db.queries.every(x=>!x.sql.includes('password_hash')&&!x.sql.includes('hwid_hash AS')));
 }finally{if(previous===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=previous;}
});
test('Account edits are scoped to product and passwords are only stored as hashes',async()=>{
 const db=dbMock(async sql=>sql.startsWith('SELECT a.id,a.username')?{rowCount:1,rows:[{id:2,key_id:11,username:'old'}]}:{rowCount:1,rows:[]});
 const response=await adminAccountAction(db.pool,{product:'freefire',id:2,action:'set-password',password:'temporary-password-2026'});
 assert.equal(response.ok,true);
 const select=db.queries.find(x=>x.sql.includes('FOR UPDATE'));assert.deepEqual(select.args,[2,'freefire']);
  const update=db.queries.find(x=>x.sql.includes('password_hash=$2'));assert.ok(update.args[1].startsWith('scrypt$'));assert.match(update.sql,/session_generation=session_generation\+1/);
 assert.notEqual(update.args[1],'temporary-password-2026');
 const audit=db.queries.find(x=>x.sql.includes('.audit('));
 assert.ok(!JSON.stringify(audit.args).includes('temporary-password-2026'));
 assert.equal(db.queries.at(-1).sql,'COMMIT');
});
test('Admin account actions reject invalid names, passwords and unsupported operations',async()=>{
 const db=dbMock(async()=>({rows:[],rowCount:0}));
 await assert.rejects(adminAccountAction(db.pool,{product:'roblox_remote',id:3,action:'rename',username:'\u0001usuario'}),e=>e.code==='INVALID_USERNAME');
 await assert.rejects(adminAccountAction(db.pool,{product:'roblox_remote',id:3,action:'set-password',password:''}),e=>e.code==='INVALID_PASSWORD');
 await assert.rejects(adminAccountAction(db.pool,{product:'roblox_remote',id:3,action:'delete'}),e=>e.code==='ACTION_UNSUPPORTED');
 assert.equal(db.queries.length,0);
});
test('Bulk license requests validate scope, deduplicate IDs and cannot bypass admin cookie',async()=>{
 const previous=process.env.ADMIN_SESSION_SECRET;process.env.ADMIN_SESSION_SECRET=envSecret;
 try{
  const db=dbMock(async()=>({rows:[],rowCount:0})),handler=createHandler(db.pool,{scope:'admin'});
  const data={product:'freefire',action:'revoke',ids:[11,11]};
  assert.equal((await http(handler,'POST','/api/admin/keys/bulk',data)).status,400);
  assert.equal((await http(handler,'POST','/api/admin/keys/bulk',{...data,ids:[11]},false)).status,401);
  assert.equal(db.queries.length,0);
 }finally{if(previous===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=previous;}
});

test('Admin optional 30-day login keeps token out of client storage',async()=>{
 const previousToken=process.env.ADMIN_TOKEN,previousSecret=process.env.ADMIN_SESSION_SECRET,previousNode=process.env.NODE_ENV;
 process.env.ADMIN_TOKEN='TEST_ADMIN_TOKEN_123456789012345678901234567890';
 process.env.ADMIN_SESSION_SECRET=envSecret;
 process.env.NODE_ENV='production';
 try{
  const db=dbMock(async()=>({rows:[],rowCount:0}));
  const handler=createHandler(db.pool,{scope:'admin'});
  for(const [remember,expected] of [[false,28800],[true,2592000]]){
   const result=await new Promise(resolve=>{
    const input={method:'POST',url:'/api/admin/session',headers:{host:'localhost',origin:'https://localhost','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify({token:process.env.ADMIN_TOKEN,remember}));}};
    const response={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,headers){this.status=status;this.headers={...this.headers,...headers};},end(body){resolve({status:this.status,headers:this.headers,data:JSON.parse(body)});}};
    handler(input,response);
   });
   assert.equal(result.status,200);
   assert.equal(result.data.remembered,remember);
   const cookie=result.headers['Set-Cookie'];
   assert.match(cookie,new RegExp('Max-Age='+expected+'(?:;|$)'));
   assert.match(cookie,/HttpOnly/);
   assert.match(cookie,/SameSite=Strict/);
   assert.match(cookie,/Secure/);
   assert.ok(!cookie.includes(process.env.ADMIN_TOKEN),'raw secret may not be saved in cookie');
  }
 }finally{
  if(previousToken===undefined)delete process.env.ADMIN_TOKEN;else process.env.ADMIN_TOKEN=previousToken;
  if(previousSecret===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=previousSecret;
  if(previousNode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previousNode;
 }
});
test('Both FiveM product labels are consistent in admin and login views',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const admin=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const client=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 for(const s of [html,admin,client]){
  assert.ok(s.includes('Internal FiveM'),'Internal label missing');
  assert.ok(s.includes('FiveM External Free'),'FiveM Free label missing');
  assert.ok(!s.includes('FiveM Internal'),'old Internal label still present');
  assert.ok(!s.includes('External FiveM'),'obsolete External label still present');
 }
});

test('Six admin product tabs and dropdowns are present and scoped',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 for(const product of ['fivem_paid','freefire_external']){
  assert.match(html,new RegExp('data-product="'+product+'"'));
  assert.match(html,new RegExp('data-product-link="'+product+'"'));
  assert.match(html,new RegExp('value="'+product+'"'));
  assert.ok(js.includes(product+':{name:'));
  assert.ok(app.includes(product+":'"));
 }
 assert.ok(html.includes('FiveM Pago'));
 assert.ok(html.includes('Free Fire External'));
 assert.ok(html.includes('FiveM External Free'));
});
));assert.match(update.sql,/session_generation=session_generation\+1/);
 assert.notEqual(update.args[1],'temporary-password-2026');
 const audit=db.queries.find(x=>x.sql.includes('.audit('));
 assert.ok(!JSON.stringify(audit.args).includes('temporary-password-2026'));
 assert.equal(db.queries.at(-1).sql,'COMMIT');
});
test('Admin account actions reject invalid names, passwords and unsupported operations',async()=>{
 const db=dbMock(async()=>({rows:[],rowCount:0}));
 await assert.rejects(adminAccountAction(db.pool,{product:'roblox_remote',id:3,action:'rename',username:'\u0001usuario'}),e=>e.code==='INVALID_USERNAME');
 await assert.rejects(adminAccountAction(db.pool,{product:'roblox_remote',id:3,action:'set-password',password:''}),e=>e.code==='INVALID_PASSWORD');
 await assert.rejects(adminAccountAction(db.pool,{product:'roblox_remote',id:3,action:'delete'}),e=>e.code==='ACTION_UNSUPPORTED');
 assert.equal(db.queries.length,0);
});
test('Bulk license requests validate scope, deduplicate IDs and cannot bypass admin cookie',async()=>{
 const previous=process.env.ADMIN_SESSION_SECRET;process.env.ADMIN_SESSION_SECRET=envSecret;
 try{
  const db=dbMock(async()=>({rows:[],rowCount:0})),handler=createHandler(db.pool,{scope:'admin'});
  const data={product:'freefire',action:'revoke',ids:[11,11]};
  assert.equal((await http(handler,'POST','/api/admin/keys/bulk',data)).status,400);
  assert.equal((await http(handler,'POST','/api/admin/keys/bulk',{...data,ids:[11]},false)).status,401);
  assert.equal(db.queries.length,0);
 }finally{if(previous===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=previous;}
});

test('Admin optional 30-day login keeps token out of client storage',async()=>{
 const previousToken=process.env.ADMIN_TOKEN,previousSecret=process.env.ADMIN_SESSION_SECRET,previousNode=process.env.NODE_ENV;
 process.env.ADMIN_TOKEN='TEST_ADMIN_TOKEN_123456789012345678901234567890';
 process.env.ADMIN_SESSION_SECRET=envSecret;
 process.env.NODE_ENV='production';
 try{
  const db=dbMock(async()=>({rows:[],rowCount:0}));
  const handler=createHandler(db.pool,{scope:'admin'});
  for(const [remember,expected] of [[false,28800],[true,2592000]]){
   const result=await new Promise(resolve=>{
    const input={method:'POST',url:'/api/admin/session',headers:{host:'localhost',origin:'https://localhost','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify({token:process.env.ADMIN_TOKEN,remember}));}};
    const response={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,headers){this.status=status;this.headers={...this.headers,...headers};},end(body){resolve({status:this.status,headers:this.headers,data:JSON.parse(body)});}};
    handler(input,response);
   });
   assert.equal(result.status,200);
   assert.equal(result.data.remembered,remember);
   const cookie=result.headers['Set-Cookie'];
   assert.match(cookie,new RegExp('Max-Age='+expected+'(?:;|$)'));
   assert.match(cookie,/HttpOnly/);
   assert.match(cookie,/SameSite=Strict/);
   assert.match(cookie,/Secure/);
   assert.ok(!cookie.includes(process.env.ADMIN_TOKEN),'raw secret may not be saved in cookie');
  }
 }finally{
  if(previousToken===undefined)delete process.env.ADMIN_TOKEN;else process.env.ADMIN_TOKEN=previousToken;
  if(previousSecret===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=previousSecret;
  if(previousNode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previousNode;
 }
});
test('Both FiveM product labels are consistent in admin and login views',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const admin=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const client=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 for(const s of [html,admin,client]){
  assert.ok(s.includes('Internal FiveM'),'Internal label missing');
  assert.ok(s.includes('FiveM External Free'),'FiveM Free label missing');
  assert.ok(!s.includes('FiveM Internal'),'old Internal label still present');
  assert.ok(!s.includes('External FiveM'),'obsolete External label still present');
 }
});

test('Six admin product tabs and dropdowns are present and scoped',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 for(const product of ['fivem_paid','freefire_external']){
  assert.match(html,new RegExp('data-product="'+product+'"'));
  assert.match(html,new RegExp('data-product-link="'+product+'"'));
  assert.match(html,new RegExp('value="'+product+'"'));
  assert.ok(js.includes(product+':{name:'));
  assert.ok(app.includes(product+":'"));
 }
 assert.ok(html.includes('FiveM Pago'));
 assert.ok(html.includes('Free Fire External'));
 assert.ok(html.includes('FiveM External Free'));
});
