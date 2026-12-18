// Cloudflare Pages build: admin-only static assets. No bot, desktop login or private files.
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
const src=resolve("public"),dst=resolve("cloudflare-pages-dist");
await mkdir(dst,{recursive:true});
const html=(await readFile(join(src,"admin.html"),"utf8")).replace("<body>","<body>\n<div class=\"cloudflare-staging-note\" role=\"status\">CLOUDFLARE • AMBIENTE DE TESTES — keys reais continuam no Render</div>");
const css=(await readFile(join(src,"admin.css"),"utf8"))+
"\n.cloudflare-staging-note{position:fixed;z-index:99999;bottom:0;left:0;right:0;padding:6px 12px;background:#3a2b07;color:#fce8ae;text-align:center;font:600 12px system-ui,sans-serif;box-shadow:0 -1px 5px #0006;pointer-events:none}\n";
await Promise.all([
 writeFile(join(dst,"index.html"),html),
 writeFile(join(dst,"admin.html"),html),
 writeFile(join(dst,"admin.css"),css),
 writeFile(join(dst,"admin.js"),await readFile(join(src,"admin.js"))),
 writeFile(join(dst,"migration.html"),await readFile(resolve("cloudflare/migration.html"))),
 writeFile(join(dst,"migration.js"),await readFile(resolve("cloudflare/migration.js"))),
 writeFile(join(dst,"_headers"),"/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n  Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'\n/admin*\n  Cache-Control: no-store\n/\n  Cache-Control: no-store\n"),
]);
console.log("COLLINS_CLOUDFLARE_ADMIN_STATIC_READY "+dst);
