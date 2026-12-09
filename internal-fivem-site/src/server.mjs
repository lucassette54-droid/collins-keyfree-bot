import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ApiError, registerInternal, loginInternal } from './auth.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const staticFiles = new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/styles.css', ['styles.css','text/css; charset=utf-8']],
  ['/app.js', ['app.js','text/javascript; charset=utf-8']]
]);
const csp = "default-src 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'";
const throttle = new Map();

function ipAddress(req) {
  const proxy = process.env.TRUST_PROXY === 'true';
  return (proxy ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : '') || req.socket.remoteAddress || 'unknown';
}
function allowed(ip, action) {
  const id = `${ip}:${action}`;
  const now = Date.now();
  const existing = throttle.get(id) || {count:0,reset:now+60_000};
  const current = now >= existing.reset ? {count:0,reset:now+60_000} : existing;
  current.count++;
  throttle.set(id,current);
  // Bounded memory even if an attacker sends many spoofed proxy headers.
  if (throttle.size > 3000) for (const [key,value] of throttle) if (value.reset <= now) throttle.delete(key);
  return current.count <= (action==='register'?6:15);
}
async function jsonBody(req) {
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    throw new ApiError(415,'JSON_REQUIRED','Envie JSON.');
  }
  const chunks=[];let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>8192)throw new ApiError(413,'BODY_TOO_LARGE','Requisição muito grande.');
    chunks.push(chunk);
  }
  try { const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8')); if(!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw Error(); return parsed; }
  catch {throw new ApiError(400,'INVALID_JSON','JSON inválido.');}
}
function json(res,code,body) {
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
export function createHandler(pool) {
  return async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',csp);
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    let pathname;
    try {pathname=new URL(req.url, 'http://localhost').pathname;}catch {return json(res,400,{ok:false,error:'INVALID_PATH'});}
    try {
      if (req.method==='GET' && pathname==='/health') return json(res,200,{ok:true,service:'internal_fivem'});
      if(req.method==='GET' && staticFiles.has(pathname)){
        const [file,mime]=staticFiles.get(pathname);
        const content=await readFile(join(here,'..','public',file));
        res.writeHead(200,{'Content-Type':mime,'Cache-Control':'public, max-age=300'});
        return res.end(content);
      }
      if (req.method==='POST' && (pathname==='/v1/register'||pathname==='/v1/login')){
        if(!allowed(ipAddress(req),pathname))throw new ApiError(429,'RATE_LIMIT','Muitas tentativas. Tente novamente mais tarde.');
        const data=await jsonBody(req);
        const result= pathname==='/v1/register' ? await registerInternal(pool,data) : await loginInternal(pool,data);
        return json(res,pathname==='/v1/register'?201:200,result);
      }
      json(res,404,{ok:false,error:'NOT_FOUND'});
    }catch(error){
      const safe=error instanceof ApiError;
      if(!safe)console.error('Falha interna no portal Internal:',error?.code||error?.name||'Error');
      json(res,safe?error.status:500,{ok:false,error:safe?error.code:'INTERNAL_ERROR',message:safe?error.message:'Não foi possível concluir a operação.'});
    }
  };
}
if (process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) {
  if(!process.env.DATABASE_URL)throw Error('Configure DATABASE_URL no ambiente, nunca no frontend.');
  const {Pool}=await import('pg');
  const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DB_SSL==='disable'?false:{rejectUnauthorized:true},max:10,connectionTimeoutMillis:7000});
  const port=Number(process.env.PORT||3000);
  const server=http.createServer(createHandler(pool));
  server.listen(port,'0.0.0.0',()=>console.log(`Collins Internal FiveM portal listening on ${port}`));
  async function close(){server.close();await pool.end();}
  process.once('SIGTERM',close);
  process.once('SIGINT',close);
}
