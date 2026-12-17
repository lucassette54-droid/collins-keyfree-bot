import test from "node:test";
import assert from "node:assert/strict";
import {onRequest} from "../functions/api/[[path]].js";

const token="C".repeat(48);
const secret="D".repeat(64);
const DB={
  prepare(sql){
    return {
      bind(){return this;},
      async all(){return {results:[]};},
      async first(){return {pending:0};},
      async run(){return {success:true};}
    };
  }
};
const env={DB,ADMIN_TOKEN:token,ADMIN_SESSION_SECRET:secret,KEY_ENC_SECRET:"a".repeat(64)};
const req=(path,options={})=>new Request("https://example.pages.dev"+path,options);
const run=(request,vars=env)=>onRequest({request,env:vars});

test("menus require a signed admin session",async()=>{
  const r=await run(req("/api/admin/stats"));
  assert.equal(r.status,401);
  assert.equal((await r.json()).error,"ADMIN_LOGIN_REQUIRED");
});
test("admin session securely uses HttpOnly + Secure + SameSite cookie",async()=>{
  const r=await run(req("/api/admin/session",{method:"POST",headers:{"content-type":"application/json",origin:"https://example.pages.dev"},body:JSON.stringify({token,remember:false})}));
  assert.equal(r.status,200);
  const cookie=r.headers.get("set-cookie");
  assert.match(cookie,/HttpOnly/);
  assert.match(cookie,/SameSite=Strict/);
  assert.match(cookie,/Secure/);
  const c=cookie.split(";")[0];
  const dash=await run(req("/api/admin/stats",{headers:{cookie:c}}));
  assert.equal(dash.status,200);
  const data=await dash.json();
  assert.deepEqual(data.groups,[]);
  assert.equal(data.pending,0);
});
test("wrong origin and wrong token are rejected",async()=>{
  const x=await run(req("/api/admin/session",{method:"POST",headers:{"content-type":"application/json",origin:"https://evil.example"},body:JSON.stringify({token})}));
  assert.equal(x.status,403);
  const y=await run(req("/api/admin/session",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token:"bad"})}));
  assert.equal(y.status,401);
});
test("client login and bot routes are not deployed",async()=>{
  const x=await run(req("/v1/login",{method:"POST"}));
  assert.equal(x.status,404);
  const y=await run(req("/api/bot/verify"));
  assert.equal(y.status,404);
});
test("irreversible purge fails closed",async()=>{
  const login=await run(req("/api/admin/session",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token})}));
  assert.equal(login.status,200);
  const c=login.headers.get("set-cookie").split(";")[0];
  const r=await run(req("/api/admin/keys/purge",{method:"POST",headers:{"content-type":"application/json",cookie:c},body:JSON.stringify({product:"spoofer_rob_run"})}));
  assert.equal(r.status,501);
  assert.equal((await r.json()).error,"NOT_PORTED");
});
