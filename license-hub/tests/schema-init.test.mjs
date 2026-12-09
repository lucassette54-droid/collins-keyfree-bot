import test from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapSchema} from '../schema-init.mjs';
import {readFile} from 'node:fs/promises';

test('bootstrap locks database, installs schema, and releases lock',async()=>{
 const statements=[];let releases=0;
 const pool={connect:async()=>({query:async(q)=>{statements.push(q);return {rows:[]};},release(){releases++}})};
 await bootstrapSchema(pool,'CREATE SCHEMA IF NOT EXISTS collins_hub_private;');
 assert.equal(statements.length,3);
 assert.match(statements[0],/pg_advisory_lock/);
 assert.match(statements[1],/CREATE SCHEMA/);
 assert.match(statements[2],/pg_advisory_unlock/);
 assert.equal(releases,1);
});
test('bootstrap unlocks on migration failure',async()=>{
 const statements=[];let releases=0;
 const pool={connect:async()=>({query:async(q)=>{statements.push(q);if(q==='bad sql')throw Error('migration error');},release(){releases++}})};
 await assert.rejects(bootstrapSchema(pool,'bad sql'),/migration error/);
 assert.match(statements[2],/pg_advisory_unlock/);
 assert.equal(releases,1);
});
test('schema changes are additive and do not remove existing keys',async()=>{
 const sql=await readFile(new URL('../sql/001_hub.sql',import.meta.url),'utf8');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS collins_hub_private\.keys/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS collins_hub_private\.accounts/);
 assert.doesNotMatch(sql,/(DROP|TRUNCATE)\s+TABLE/i);
});
