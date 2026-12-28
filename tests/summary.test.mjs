import test from "node:test";
import assert from "node:assert/strict";
import {listSummaries,createSummaryReader} from "../server/dashboard/summary.ts";

test("one list page covers 78 agents without requesting chat history",async()=>{
  const updatedAt="2026-12-29T05:00:00Z";
  const entries=Array.from({length:78},(_,i)=>({agent:{
    id:String(i),title:"private",updatedAt,attentionReason:i?"finished":null,
    attentionTimestamp:updatedAt,lastUsage:{contextWindowUsedTokens:20,contextWindowMaxTokens:40}
  }}));
  let calls=0;
  const rows=await listSummaries({agents:{list:async({page})=>{
    calls++;
    assert.ok(page.limit>=78);
    return {entries,pageInfo:{hasMore:false}};
  }}});
  assert.equal(calls,1);
  assert.equal(rows.length,78);
  assert.deepEqual(rows[0],{id:"0",updated:updatedAt,finished:null,used:20,maximum:40});
  assert.equal(rows[1].finished,Date.parse(updatedAt));
});

test("deduplicates pages and ignores archives, background agents and invalid dates",async()=>{
  const pages=[];
  const row={agent:{id:"first",attentionReason:"finished",attentionTimestamp:"invalid"}};
  const result=await listSummaries({agents:{list:async({page})=>{
    pages.push(page.cursor);
    return page.cursor?{entries:[row,{agent:{id:"second"}},{agent:{id:"hidden",background:true}}],
      pageInfo:{hasMore:false}}:{entries:[row,{agent:{id:"old",archivedAt:"2026-12-01"}}],
      pageInfo:{hasMore:true,nextCursor:"next"}};
  }}});
  assert.deepEqual(pages,[undefined,"next"]);
  assert.deepEqual(result.map(r=>r.id),["first","second"]);
  assert.equal(result[0].finished,null);
  await assert.rejects(listSummaries({agents:{list:async()=>({
    entries:[],pageInfo:{hasMore:true,nextCursor:"loop"}
  })}}),/cursor/);
});

test("clients share list and DB reads, only changed agents need history",async()=>{
  let now=0,calls=0;
  const ids=[],live=new Map();
  const read=createSummaryReader(live,keys=>{ids.push(keys);return new Map([["a",1]])},()=>now);
  const entries=["a","b","c"].map(id=>({agent:{id,updatedAt:"1"}}));
  Object.assign(entries[2].agent,{attentionReason:"finished",attentionTimestamp:"2026-12-29T05:00:00Z"});
  const host={agents:{list:async()=>{calls++;return {entries,pageInfo:{hasMore:false}}}}};
  const [first,second]=await Promise.all([read(host),read(host)]);
  assert.equal(calls,1);
  assert.equal(first,second);
  assert.equal(first[0].finished,1);
  live.set("b",5);
  assert.equal((await read(host))[1].finished,5);
  now=30000;
  await read(host);
  assert.deepEqual(ids,[["a","b"]]);
  entries[0].agent.updatedAt="2";
  now+=30000;
  await read(host);
  assert.deepEqual(ids,[["a","b"],["a"]]);
});
