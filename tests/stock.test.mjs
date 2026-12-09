import test from 'node:test';
import assert from 'node:assert/strict';
import {addStock,keyHash,parseStockInput} from '../core.mjs';

test('stock distingue licença revogada de produto incompatível sem inserir nenhuma delas', async () => {
  const keys=Array.from({length:7},(_,n)=>'COLL-'+String(n+1).padStart(24,'A'));
  const data=[
    {id:1,product:'external',revoked_at:null,assigned:false},
    {id:2,product:'external',revoked_at:'2026-12-08T00:00:00Z',assigned:false},
    {id:3,product:'fivem',revoked_at:null,assigned:false},
    {id:4,product:'freefire',revoked_at:null,assigned:false},
    {id:5,product:'external',revoked_at:null,assigned:true},
    null,
    {id:7,product:'external',revoked_at:null,assigned:false}
  ];
  const licenses=new Map(keys.map((key,n)=>[keyHash(key),data[n]]));
  const sqlCalls=[],inserted=[];
  const db={
    async query(sql,params=[]){
      sqlCalls.push(sql);
      if(sql.startsWith('SELECT l.id,l.product,l.revoked_at')){
        const license=licenses.get(params[0]);return {rowCount:license?1:0,rows:license?[license]:[]};
      }
      if(sql.startsWith('INSERT INTO keyfree_private.stock')){
        inserted.push(params[0]);return {rowCount:params[0]===7?0:1,rows:[]};
      }
      return {rowCount:0,rows:[]};
    },
    release(){}
  };
  const result=await addStock({connect:async()=>db},keys,{seal:k=>'sealed:'+k});
  assert.deepEqual(result,{added:1,unknown:1,revoked:1,incompatible:2,incompatibleFivem:1,incompatibleFreefire:1,incompatibleOther:0,assigned:1,alreadyStocked:1});
  assert.deepEqual(inserted,[1,7]);
  assert.ok(sqlCalls.includes('COMMIT'));
  assert.ok(!sqlCalls.includes('ROLLBACK'));
});

test('linhas repetidas e inválidas são informadas sem esconder keys válidas',()=>{
  const key='COLL-'+'A'.repeat(24);
  const value=parseStockInput(key+'\n'+key+'\nINVÁLIDA\n');
  assert.deepEqual(value,{keys:[key],invalid:1,repeated:1});
});
