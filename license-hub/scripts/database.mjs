import {Pool} from 'pg';
import {readFile,writeFile} from 'node:fs/promises';
import {collectBackup,encryptBackup,decryptBackup,restoreBackup} from '../backup.mjs';
import {bootstrapSchema} from '../schema-init.mjs';

const [action,file]=process.argv.slice(2);
if(!['export','restore','copy'].includes(action))throw Error('Uso: node scripts/database.mjs export|restore|copy [arquivo.enc]');
const source=process.env.SOURCE_DATABASE_URL||process.env.DATABASE_URL;
const target=process.env.TARGET_DATABASE_URL;
const secret=process.env.KEY_ENC_SECRET;
if(!/^[a-f0-9]{64}$/i.test(secret||''))throw Error('KEY_ENC_SECRET necessário, com 64 caracteres hexadecimais.');
const usePool=(url,ssl)=>new Pool({connectionString:url,ssl:ssl==='disable'?false:{rejectUnauthorized:true},connectionTimeoutMillis:12000,max:3});
const sourcePool=action==='restore'?null:usePool(source,process.env.SOURCE_DB_SSL||process.env.DB_SSL);
const targetPool=action==='export'?null:usePool(target||process.env.DATABASE_URL,process.env.TARGET_DB_SSL||process.env.DB_SSL);
try{
 let data;
 if(action==='export'||action==='copy'){
  if(!source)throw Error('Configure SOURCE_DATABASE_URL');
  data=encryptBackup(await collectBackup(sourcePool),secret);
  if(action==='export'){if(!file)throw Error('Indique o caminho do arquivo .enc');await writeFile(file,data,{flag:'wx',mode:0o600});console.log('Backup cifrado criado:',file);}
 }
 if(action==='restore'){
  if(!file)throw Error('Indique o arquivo .enc');
  data=await readFile(file);
 }
 if(action==='copy'&&source===target)throw Error('SOURCE_DATABASE_URL não pode ser igual ao TARGET_DATABASE_URL');
 if(action==='copy'||action==='restore'){
  if(!(target||process.env.DATABASE_URL))throw Error('Configure TARGET_DATABASE_URL');
  const ddl=await readFile(new URL('../sql/001_hub.sql',import.meta.url),'utf8');
  await bootstrapSchema(targetPool,ddl);
  const results=await restoreBackup(targetPool,decryptBackup(data,secret));
  console.log('Restauração verificada. Linhas preservadas por tabela:',JSON.stringify(results));
 }
}finally{await Promise.all([sourcePool?.end(),targetPool?.end()]);}
