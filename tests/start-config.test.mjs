import test from "node:test";
import assert from "node:assert/strict";
import {startConfig,startable} from "../client/dashboard/start-config.ts";

const models=[{id:"old",legacy:true},{id:"big",isDefault:true,thinkingOptions:[{id:"low"},{id:"high"}]},{id:"small"},{id:"gone",isSelectable:false}];
const claude={provider:"claude",status:"ready",enabled:true,models};
const used=(model,updatedAt,extra)=>({provider:"claude",model,updatedAt,...extra});

test("offers only providers that can start a conversation",()=>{
  assert.deepEqual(startable([claude,{...claude,enabled:false},{...claude,status:"unavailable"},{...claude,models:[]},{...claude,models:[models[3]]}]),[claude]);
});

test("starts with the model last used in an own conversation of the provider",()=>{
  assert.deepEqual(startConfig(claude,[used("small","2026-01-02"),used("big","2026-01-03",{thinkingOptionId:"high"}),
    used("small","2026-01-04",{parentAgentId:"x"}),used("small","2026-01-05",{background:true}),
    used("gone","2026-01-06"),{provider:"codex",model:"small",updatedAt:"2026-01-07"}]),{provider:"claude/big",thinkingOptionId:"high"});
  assert.deepEqual(startConfig(claude,[used("small","2026-01-02",{thinkingOptionId:"high"})]),{provider:"claude/small"});
});

test("falls back to the default, then to a current model",()=>{
  assert.deepEqual(startConfig(claude,[]),{provider:"claude/big"});
  assert.deepEqual(startConfig({...claude,models:[models[0],models[2]]},[]),{provider:"claude/small"});
  assert.deepEqual(startConfig({...claude,models:[models[0]]},[]),{provider:"claude/old"});
});
