import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHandler} from '../src/server.mjs';
import {hashKey} from '../src/security.mjs';

// Routes tested without real DB, no network calls outside loopback.
test('portal responde health, HTML, CSS, JS e não expõe caminhos arbitrários',async()=>{
  const pool={query:async()=>{throw Error('DB must not be used for static content');}};
  const server=createServer(createHandler(pool));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const root=`http://127.0.0.1:${server.address().port}`;
  try{
    const health=await fetch(root+'/health');
    assert.equal(health.status,200);
    assert.deepEqual(await health.json(),{ok:true,service:'internal_fivem'});
    const html=await fetch(root+'/');
    assert.equal(html.status,200);
    assert.match(await html.text(),/Collins Internal/);
    assert.match(html.headers.get('content-security-policy'),/script-src 'self'/);
    assert.equal((await fetch(root+'/styles.css')).status,200);
    assert.equal((await fetch(root+'/app.js')).status,200);
    assert.equal((await fetch(root+'/src/server.mjs')).status,404);
    const bad=await fetch(root+'/v1/register',{method:'POST',headers:{'Content-Type':'text/plain'},body:'hello'});
    assert.equal(bad.status,415);
    const invalid=await fetch(root+'/v1/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{invalid'});
    assert.equal(invalid.status,400);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
