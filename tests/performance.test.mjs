import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createChatQueue} from "../client/dashboard/chat-queue.ts";
import {readFinalReplies} from "../server/dashboard/completions.ts";

test("a 3-column grid starts no chats on the header press, then the top card, then one visible chat per tick",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue();
  const mounted=[];
  const leave=Array.from({length:18},(_,i)=>queue.enqueue(Math.floor(i/3),i,()=>mounted.push(i)));
  const visible=(...rows)=>queue.onViewableItemsChanged({viewableItems:rows.map(index=>({index}))});
  assert.deepEqual(mounted,[]);
  t.mock.timers.tick(32);
  t.mock.timers.tick(1000);
  // The others wait until the top card is there.
  assert.deepEqual(mounted,[0]);
  leave[0]();
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,1]);
  t.mock.timers.tick(32);
  t.mock.timers.tick(1000);
  assert.deepEqual(mounted,[0,1,2]);
  visible(3);
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,1,2,9]);
  visible(5);
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,1,2,9,15]);
});

test("settings pauses pending chat mounts, including the batch released by the first chat",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue(true);
  const mounted=[];
  const done=[0,1,2].map(i=>queue.enqueue(0,i,()=>mounted.push(i)));
  t.mock.timers.tick(32);
  queue.setPaused(true);
  done[0]();
  t.mock.timers.tick(5000);
  assert.deepEqual(mounted,[0]);
  queue.setPaused(false);
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,1,2]);
});

test("in a browser the other visible chats start at once after the top card",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue(true);
  const mounted=[];
  const leave=Array.from({length:9},(_,i)=>queue.enqueue(Math.floor(i/3),i,()=>mounted.push(i)));
  queue.onViewableItemsChanged({viewableItems:[{index:0},{index:1}]});
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0]);
  leave[0]();
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,1,2,3,4,5]);
});

test("a top card scrolled off the screen before it is there does not hold the others",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue(true);
  const mounted=[];
  for(let i=0;i<6;i++)queue.enqueue(Math.floor(i/3),i,()=>mounted.push(i));
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0]);
  queue.onViewableItemsChanged({viewableItems:[{index:1}]});
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,3,4,5]);
});

test("a top card that goes away before it is there does not hold the others",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue(true);
  const mounted=[];
  const leave=queue.enqueue(0,0,()=>mounted.push(0));
  queue.enqueue(0,1,()=>mounted.push(1));
  t.mock.timers.tick(32);
  leave();
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,[0,1]);
});

test("rapid switching cancels the old category before any of its composers mount",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue();
  const mounted=[];
  for(let i=0;i<10;i++){
    const cancel=queue.enqueue(0,0,()=>mounted.push(i));
    t.mock.timers.tick(10);
    cancel();
  }
  queue.enqueue(0,0,()=>mounted.push("selected"));
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,["selected"]);
});

test("a new column count moves a waiting chat to its new row without a new queue",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=createChatQueue();
  const mounted=[];
  // The fourth card waits in the second row of three columns, then joins the first row of four.
  const cancel=queue.enqueue(1,3,()=>mounted.push("second row"));
  t.mock.timers.tick(100);
  assert.deepEqual(mounted,[]);
  cancel();
  queue.enqueue(0,3,()=>mounted.push("first row"));
  t.mock.timers.tick(32);
  assert.deepEqual(mounted,["first row"]);
});

test("prior completed reply survives new work, intermediate messages, other scopes and retired rows",()=>{
  const db=new DatabaseSync(":memory:");
  try{
    db.exec(`
      CREATE TABLE timeline_scopes(id INTEGER,agent_id TEXT,subagent_id TEXT);
      CREATE TABLE timeline_rows(scope_id INTEGER,seq_start INTEGER,retired_by INTEGER,item_type TEXT,row TEXT);
      INSERT INTO timeline_scopes VALUES (1,'main',NULL),(2,'main','helper'),(3,'new',NULL);
    `);
    const put=db.prepare("INSERT INTO timeline_rows VALUES(?,?,?,?,?)");
    const row=(minute,final=true)=>JSON.stringify({
      timestamp:"2026-12-29T05:"+minute+":00+09:00",turnMetrics:final?[{label:"Model"}]:undefined
    });
    put.run(1,1,null,"assistant_message",row(20));
    put.run(1,2,null,"assistant_message",row(32));
    put.run(1,3,6,"assistant_message",row(33));
    put.run(1,4,null,"user_message",row(34));
    put.run(1,5,null,"assistant_message",row(35,false));
    put.run(2,1,null,"assistant_message",row(36));
    put.run(3,1,null,"assistant_message",row(37,false));
    db.exec("PRAGMA query_only=ON");
    const result=readFinalReplies(db,["main","new","missing"]);
    assert.deepEqual([...result],[["main",Date.parse("2026-12-29T05:32:00+09:00")]]);
  }finally{db.close()}
});
