import test from "node:test";
import assert from "node:assert/strict";
import {collectBackupFull,FULL_COLUMNS} from "../backup-full.mjs";
test("v2 backup includes HWID reset and session generation fields",async()=>{
 assert.ok(FULL_COLUMNS.accounts.includes("blocked_hwid_hash"));
 assert.ok(FULL_COLUMNS.accounts.includes("device_reset_at"));
 assert.ok(FULL_COLUMNS.accounts.includes("session_generation"));
 const queries=[];
 const client={async query(sql){queries.push(sql);if(sql.startsWith("SELECT"))return {rows:[]};return {};},release(){}};
 const backup=await collectBackupFull({connect:async()=>client});
 assert.equal(backup.format,"collins-license-snapshot-v2");
 assert.deepEqual(Object.keys(backup.rows).sort(),["keys","accounts","reset_requests","audit"].sort());
 assert.match(queries[0],/REPEATABLE READ READ ONLY/);
 assert.ok(queries.some(x=>x.includes("blocked_hwid_hash")&&x.includes("session_generation")));
 assert.equal(queries.at(-1),"COMMIT");
});
