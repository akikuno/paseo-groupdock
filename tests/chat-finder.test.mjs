import test from "node:test";
import assert from "node:assert/strict";
import {findChatFinder} from "../client/dashboard/chat-finder.ts";

const KEY=Symbol.for("paseo-chat-finder.embed");
test("Chat Finder comes from the conversation's own host",async()=>{
  delete globalThis[KEY];
  assert.equal(await findChatFinder("a","one"),null);
  const One=()=>null,Two=()=>null;
  const on=(host,Finder)=>({has:async(_,id)=>id===host,Finder});
  globalThis[KEY]=new Set([{has:async()=>{throw new Error("offline")},Finder:()=>null},on("one",One),on("two",Two)]);
  assert.equal(await findChatFinder("a","one"),One);
  assert.equal(await findChatFinder("a","two"),Two);
  assert.equal(await findChatFinder("a","three"),null);
  delete globalThis[KEY];
});
