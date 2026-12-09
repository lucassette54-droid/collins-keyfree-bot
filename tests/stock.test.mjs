import test from 'node:test';
import assert from 'node:assert/strict';
import {addStock,claim,classifyLicense,getStockCounts,parseStockInput,keyHash} from '../core.mjs';

const key=n=>'COLL-'+n.toString(16).toUpperCase().padStart(24,'0');

test('classifica External FiveM pela label, sem confundir com Internal FiveM',()=>{
  assert.equal(classifyLicense({product:'fivem',label:'EXTERNAL FIVEM NAO APAGAR'}),'external_fivem');
  assert.equal(classifyLicense({product:'external',label:''}),'external_fivem');
  assert.equal(classifyLicense({product:'freefire',label:'KEY-MENSAL'}),'external_ff');
  assert.equal(classifyLicense({product:'fivem',label:''}),'internal_fivem');
  assert.equal(classifyLicense({product:'roblox'}),null);
});

test('estoque importa três categorias, rejeitando revogadas e repetidas',async()=>{
  const keys=Array.from({length:9},(_,n)=>key(n+1));
  const data=[
    {id:1,product:'external',label:'',revoked_at:null,assigned:false},
    {id:2,product:'fivem',label:'EXTERNAL FIVEM NAO APAGAR',revoked_at:null,assigned:false},
    {id:3,product:'freefire',label:'KEY-DIARIO',revoked_at:null,assigned:false},
    {id:4,product:'fivem',label:'',revoked_at:null,assigned:false},
    {id:5,product:'freefire',label:'',revoked_at:'2026-12-08T00:00:00Z',assigned:false},
    {id:6,product:'fivem',label:'',revoked_at:null,assigned:true},
    null,
    {id:8,product:'roblox',label:'',revoked_at:null,assigned:false},
    {id:9,product:'fivem',label:'EXTERNAL FIVEM NAO APAGAR',revoked_at:null,assigned:false}
  ];
  const licenses=new Map(keys.map((text,n)=>[keyHash(text),data[n]]));
  const inserted=[];
  const db={
    async query(sql,params=[]){
      if(sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1')){
        const lic=licenses.get(params[0]);return {rowCount:lic?1:0,rows:lic?[lic]:[]};
      }
      if(sql.startsWith('INSERT INTO keyfree_private.stock')){
        inserted.push(params[0]);return {rowCount:params[0]===9?0:1};
      }
      if(sql.startsWith('UPDATE collins_private.licenses'))return {rowCount:1,rows:[{id:params[0]}]};
      return {rowCount:0,rows:[]};
    },release(){}
  };
  const result=await addStock({connect:async()=>db},keys,{seal:k=>'encrypted:'+k});
  assert.deepEqual(result,{added:4,restored:0,cooling:0,expiredUnstocked:0,unknown:1,revoked:1,assigned:1,alreadyStocked:1,
    incompatibleOther:1,wrongCategory:0,byCategory:{external_fivem:2,external_ff:1,internal_fivem:1}});
  assert.deepEqual(inserted,[1,2,3,4,9]);

  inserted.length=0;
  const selected=await addStock({connect:async()=>db},keys,{seal:k=>'encrypted:'+k},'external_fivem');
  assert.equal(selected.added,2);
  assert.equal(selected.wrongCategory,2);
  assert.deepEqual(inserted,[1,2,9]);
});

test('claim não reutiliza key ativa de outra categoria',async()=>{
  let count=0;
  const db={
    async query(sql){
      if(sql.includes('FROM keyfree_private.claims c JOIN keyfree_private.stock')){
        return {rowCount:1,rows:[{bucket:'external_fivem',usable:true,activated_expires_at:'2099-01-01T00:00:00Z'}]};
      }
      count++;return {rowCount:0,rows:[]};
    },release(){}
  };
  const result=await claim({connect:async()=>db},'123456789012345678',{open:()=>{throw Error('Não deve descriptografar');}},'internal_fivem');
  assert.equal(result.kind,'active_other');
  assert.equal(result.bucket,'external_fivem');
});

test('consulta de claim filtra categoria no SQL, não só na interface',async()=>{
  const calls=[];
  const db={
    async query(sql,params=[]){
      calls.push({sql,params});
      if(sql.includes('FROM keyfree_private.claims c JOIN keyfree_private.stock'))return {rowCount:0,rows:[]};
      if(sql.includes('FROM keyfree_private.stock s'))return {rowCount:0,rows:[]};
      return {rowCount:0,rows:[]};
    },release(){}
  };
  const result=await claim({connect:async()=>db},'123456789012345678',{open:()=>''},'external_ff');
  assert.equal(result.kind,'empty');
  const stock=calls.find(c=>c.sql.includes('FROM keyfree_private.stock s'));
  assert.ok(stock.sql.includes('l.product'));
  assert.ok(stock.sql.includes('=$1'));
  assert.deepEqual(stock.params,['external_ff']);
});

test('contadores apresentam cada aba separadamente',async()=>{
  const db={query:async sql=>({rows:[
    {bucket:'external_fivem',available:'30',issued:'2'},
    {bucket:'external_ff',available:'12',issued:'5'}
  ]})};
  const counts=await getStockCounts(db);
  assert.deepEqual(counts,{
    external_fivem:{available:30,issued:2},
    external_ff:{available:12,issued:5},
    internal_fivem:{available:0,issued:0}
  });
});

test('repetidas e inválidas não se misturam ao estoque',()=>{
  const good=key(9);
  assert.deepEqual(parseStockInput(good+'\n'+good+'\nINVALIDA\n'),{keys:[good],invalid:1,repeated:1});
});


test('key emitida só começa 1h quando ativada, mantendo cooldown de 2h',async()=>{
  const statements=[];
  const db={
    async query(sql,params=[]){
      statements.push(sql);
      if(sql.includes('FROM keyfree_private.claims c JOIN keyfree_private.stock'))return {rowCount:0,rows:[]};
      if(sql.includes('SELECT s.license_id,s.cipher FROM keyfree_private.stock s'))
        return {rowCount:1,rows:[{license_id:42,cipher:'cipher-value'}]};
      if(sql.includes('UPDATE collins_private.licenses'))
        return {rowCount:1,rows:[{expires_at:'2030-01-01T01:00:00Z'}]};
      return {rowCount:1,rows:[]};
    },
    release(){}
  };
  const result=await claim({connect:async()=>db},'123456789012345678',{open:()=>key(2)},'external_fivem');
  assert.equal(result.kind,'new');
  assert.equal(result.bucket,'external_fivem');
  assert.ok(statements.find(sql=>sql.includes("GREATEST(c.next_at,c.issued_at + interval '2 hours')")));
  const insert=statements.find(sql=>sql.includes('INSERT INTO keyfree_private.claims'));
  assert.ok(insert.includes("'infinity'::timestamptz"));
  assert.ok(!insert.includes("now()+interval '1 hour'"));
  assert.ok(statements.some(sql=>sql.includes("SET expires_at=NULL,duration_interval=interval '1 hour'")));
  assert.equal(result.expiresAt,null);
  assert.ok(insert.includes("now()+interval '2 hours'"));
  assert.ok(!insert.includes("now()+interval '3 hours'"));
});

test('painel mostra um botão e protege geração pelo cargo verificado',async()=>{
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../index.mjs',import.meta.url),'utf8');
  assert.ok(source.includes("const GENERATE_CHANNEL_ID='1569115456944738546'"));
  assert.ok(source.includes("const ACCESS_ROLE_ID='1580111447965569024'"));
  assert.ok(source.includes("setLabel('Gerar Key Free External')"));
  assert.ok(source.includes("if(!await authorized(i.user.id))"));
  assert.ok(source.includes("await grantAccess(userId)"));
  assert.ok(source.includes("await target.permissionOverwrites.edit(role,{ViewChannel:true,ReadMessageHistory:true}"));
  assert.ok(source.includes('A próxima estará disponível às 16h'));
  assert.ok(!source.includes('setLabel(c.label)'));
});


test('reimportar key vencida devolve ao estoque mesmo se usuário está no cooldown',async()=>{
  const k=key(42),queries=[];
  const db={
    async query(sql,params=[]){
      queries.push({sql,params});
      if(sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l'))
        return {rowCount:1,rows:[{
          id:42,product:'external',label:'',revoked_at:null,assigned:false,
          stocked:true,issued_to:'123456789012345678',license_expired:true,
          active_claim:false
        }]};
      if(sql.startsWith('UPDATE keyfree_private.stock s'))
        return {rowCount:1,rows:[{license_id:42}]};
      if(sql.startsWith('UPDATE collins_private.licenses'))
        return {rowCount:1,rows:[{id:42}]};
      if(sql.startsWith('INSERT INTO keyfree_private.stock'))throw Error('Já estava no estoque');
      return {rowCount:0,rows:[]};
    },release(){}
  };
  const response=await addStock({connect:async()=>db},[k],{seal:key=>'secret:'+key},'external_fivem');
  assert.equal(response.restored,1);
  assert.equal(response.added,0);
  assert.equal(response.cooling,0);
  assert.equal(queries.at(-1).sql,'COMMIT');
  const update=queries.find(x=>x.sql.startsWith('UPDATE keyfree_private.stock s'));
  assert.match(update.sql,/issued_to=NULL,issued_at=NULL/);
  assert.match(update.sql,/l2.expires_at>now\(\)/);
  assert.doesNotMatch(update.sql,/c.next_at/);
  const lookup=queries.find(x=>x.sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l'));
  assert.match(lookup.sql,/l.expires_at>now\(\)/);
  assert.doesNotMatch(lookup.sql,/c.next_at/);
  assert.equal(queries.some(x=>x.sql.includes('SET next_at=')),false);
  assert.match(update.sql,/NOT EXISTS\(SELECT 1 FROM collins_private.accounts/);
  assert.match(update.sql,/expires_at<=now\(\)/);
  assert.deepEqual(update.params,[42,'secret:'+k]);
  assert.ok(queries.some(x=>x.sql.includes('SET expires_at=NULL WHERE id=$1')));
});

test('key ainda válida ou com claim ativo não volta ao estoque',async()=>{
  for(const license of [
    {stocked:true,issued_to:'123456789012345678',license_expired:false,active_claim:false},
    {stocked:true,issued_to:'123456789012345678',license_expired:true,active_claim:true},
    {stocked:true,issued_to:null,license_expired:true,active_claim:true}
  ]){
    const statements=[];
    const db={async query(sql){
      statements.push(sql);
      if(sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l'))
        return {rowCount:1,rows:[{id:42,product:'external',revoked_at:null,assigned:false,...license}]};
      return {rowCount:0,rows:[]};
    },release(){}};
    const result=await addStock({connect:async()=>db},[key(42)],{seal:()=>''},'external_fivem');
    assert.equal(result.cooling,1);
    assert.equal(result.restored,0);
    assert.ok(!statements.some(s=>s.startsWith('UPDATE keyfree_private.stock s')));
  }
});

test('key vencida sem registro anterior de stock não é ressuscitada e falha de reset reverte tudo',async()=>{
  const statements=[];
  const db={async query(sql){
    statements.push(sql);
    if(sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l'))
      return {rowCount:1,rows:[{id:8,product:'external',revoked_at:null,assigned:false,license_expired:true,stocked:false}]};
    return {rowCount:0,rows:[]};
  },release(){}};
  const r=await addStock({connect:async()=>db},[key(8)],{seal:()=>''},'external_fivem');
  assert.equal(r.expiredUnstocked,1);
  assert.ok(!statements.some(s=>s.startsWith('INSERT INTO keyfree_private.stock')));
  const failed=[];
  const db2={async query(sql){
    failed.push(sql);
    if(sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l'))
      return {rowCount:1,rows:[{id:9,product:'external',revoked_at:null,assigned:false,
        license_expired:true,stocked:true,issued_to:'123456789012345678',active_claim:false}]};
    if(sql.startsWith('UPDATE keyfree_private.stock s'))return {rowCount:1,rows:[]};
    if(sql.startsWith('UPDATE collins_private.licenses'))return {rowCount:0,rows:[]};
    return {rowCount:0,rows:[]};
  },release(){}};
  await assert.rejects(addStock({connect:async()=>db2},[key(9)],{seal:()=>''}),/transação cancelada/);
  assert.equal(failed.at(-1),'ROLLBACK');
});


test('reposição de key vencida não reinicia o cooldown do usuário original',async()=>{
  const statements=[];
  let userNextAt='2026-12-09T10:57:00Z'; // previous owner may still be in cooldown
  const db={
    async query(sql,params=[]){
      statements.push({sql,params});
      if(sql.includes('FROM collins_private.licenses l WHERE l.key_hash=$1 FOR UPDATE OF l'))
        return {rowCount:1,rows:[{
          id:42,product:'external',revoked_at:null,assigned:false,
          stocked:true,issued_to:'123456789012345678',license_expired:true,
          active_claim:false // one-hour claim has expired, next_at may still be future
        }]};
      if(sql.startsWith('UPDATE keyfree_private.stock s'))return {rowCount:1,rows:[{license_id:42}]};
      if(sql.startsWith('UPDATE collins_private.licenses'))return {rowCount:1,rows:[{id:42}]};
      return {rowCount:0,rows:[]};
    },release(){}
  };
  const result=await addStock({connect:async()=>db},[key(42)],{seal:k=>'sealed-'+k},'external_fivem');
  assert.equal(result.restored,1);
  assert.equal(statements.at(-1).sql,'COMMIT');
  const q=statements.map(s=>s.sql).join('\n');
  assert.doesNotMatch(q,/SET next_at=/);
  assert.match(q,/SET key_dm_delete_after=now\(\)/);
  assert.doesNotMatch(q,/c\.next_at>now\(\)/);
  assert.match(q,/l\.expires_at>now\(\)/);
  assert.equal(userNextAt,'2026-12-09T10:57:00Z');
  // Claim cooldown enforcement remains independent of reimport.
  assert.match((await (await import('node:fs/promises')).readFile(new URL('../core.mjs',import.meta.url),'utf8')),
    /GREATEST\(c.next_at,c.issued_at \+ interval '2 hours'\)/);
});


test('key ainda não ativada continua reservada mesmo depois de 2 horas',async()=>{
  const statements=[];
  const db={async query(sql){
    statements.push(sql);
    if(sql.includes('FROM keyfree_private.claims c JOIN keyfree_private.stock s'))
      return {rowCount:1,rows:[{bucket:'external_fivem',usable:true,
        activated_expires_at:null,next_at:'2000-01-01T00:00:00Z'}]};
    return {rowCount:0,rows:[]};
  },release(){}};
  const result=await claim({connect:async()=>db},'123456789012345678',{open:()=>{throw Error('Não deve retirar key de novo')}},'external_fivem');
  assert.equal(result.kind,'pending_activation');
  assert.equal(statements.at(-1),'COMMIT');
  assert.ok(!statements.some(q=>q.includes('SELECT s.license_id,s.cipher FROM keyfree_private.stock')));
});

test('key ativada usa data real da licença e não o timestamp da entrega',async()=>{
  const activation='2099-05-15T12:30:00Z',queries=[];
  const db={async query(sql){
    queries.push(sql);
    if(sql.includes('FROM keyfree_private.claims c JOIN keyfree_private.stock s'))
      return {rowCount:1,rows:[{bucket:'external_fivem',usable:true,
        activated_expires_at:activation,next_at:'2000-01-01T00:00:00Z'}]};
    return {rowCount:0,rows:[]};
  },release(){}};
  const r=await claim({connect:async()=>db},'123456789012345678',{open:()=>key(3)},'external_fivem');
  assert.equal(r.kind,'existing');
  assert.equal(r.expiresAt,activation);
  assert.ok(queries.some(q=>q.includes('l.expires_at AS activated_expires_at')));
  assert.equal(queries.at(-1),'COMMIT');
});
test('gatilho de banco define a hora na ativação e sincroniza o prazo da DM',async()=>{
  const {readFile}=await import('node:fs/promises');
  const sql=await readFile(new URL('../migrations/20261209_expiry_only_after_activation.sql',import.meta.url),'utf8');
  assert.ok(sql.includes('CREATE TRIGGER defer_keyfree_activation_clock'));
  assert.ok(sql.includes('CREATE TRIGGER sync_activated_claim_expiry'));
  assert.ok(sql.includes('AND NOT EXISTS(SELECT 1 FROM collins_private.accounts'));
  assert.ok(sql.includes('SET expires_at=NEW.expires_at, key_dm_delete_after=NEW.expires_at'));
  assert.ok(sql.includes("expires_at='infinity'::timestamptz"));
  assert.ok(sql.includes("duration_interval=interval '1 hour'"));
  assert.ok(!sql.includes("SET next_at="));
});
