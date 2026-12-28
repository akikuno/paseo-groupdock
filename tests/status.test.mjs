import test from "node:test";
import assert from "node:assert/strict";
import {ja} from "./ja.mjs";
import {percent,rank,statusFilter,statusLabel} from "../client/dashboard/status.ts";
import {upcomingRuns} from "../server/dashboard/schedules.ts";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

test("scheduled idle and finished sessions join working, alerts keep priority",()=>{
  for(const attentionReason of [null,"finished","permission","error"]) {
    const a={status:"idle",attentionReason};
    assert.equal(statusFilter(rank(a,Date.now()+60000)),attentionReason==="error"?1:2);
  }
});

test("only earliest future active run for an existing agent",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"dashboard-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const now=Date.now();
  const records=[["active",3],["active",2],["paused",1],["completed",1],["active",-1],["active",1,"new-agent"]];
  for(const [i,[status,offset,type="agent"]] of records.entries()){
    await writeFile(join(dir,i+".json"),JSON.stringify({status,target:{type,agentId:"a"},
      nextRunAt:new Date(now+offset*60000).toISOString()}));
  }
  await writeFile(join(dir,"expired.json"),JSON.stringify({status:"active",target:{type:"agent",agentId:"expired"},
    nextRunAt:new Date(now+60000),expiresAt:new Date(now-1000)}));
  assert.deepEqual(await upcomingRuns(dir),[["a",now+120000]]);
});

test("attention and activity order",()=>{
  assert.equal(rank({status:"running",attentionReason:"error"}),2);
  const cases=[["running","permission"],["error",null],["running",null],
    ["initializing",null],["idle","finished"],["idle",null]];
  cases.forEach(([status,attentionReason],i)=>assert.equal(rank({status,attentionReason}),i));
});
test("unknown values stay distinct from zero",()=>{
  assert.equal(percent(0,500),0);
  assert.equal(percent(2,3),67);
  for (const args of [[undefined,500],[0,0],[1,undefined],[-1,100],[Infinity,10]]) {
    assert.equal(percent(...args),null);
  }
});

test("a completed reply differs from a closed session, including stale notifications",()=>{
  for(const [status,attentionReason,label] of [
    ["idle","finished","応答完了"],["idle",null,"待機中"],
    ["closed","finished","セッション終了"],["closed",null,"セッション終了"]
  ]){
    const state=rank({status,attentionReason});
    assert.equal(ja(statusLabel(state)),label);
    assert.equal(statusFilter(state),3);
  }
  assert.equal(ja(statusLabel(rank({status:"idle",attentionReason:"finished"},5000))),"起動予定");
});
