import test from "node:test";
import assert from "node:assert/strict";
import {agentTabs,tabStore,isMainConversation} from "../client/dashboard/tabs.ts";

test("unvisited workspace shows its main conversation without restoring Advisor history",()=>{
  const root={id:"primary",hostId:"host",workspace:{key:"experiment"},status:"idle",background:false};
  const owners=new Map([["root","experiment"],["external","different"]]);
  const child={...root,parentAgentId:"primary",parentAgent:{key:"root",hostId:"host"}};
  for(const count of [3,6,16]){
    const agents=[root,...Array.from({length:count},(_,i)=>({
      ...child,id:String(i),status:count===16&&i<3?"idle":"closed"
    }))];
    assert.deepEqual(agents.filter(a=>isMainConversation(a,owners)),[root]);
  }
  assert.equal(isMainConversation({...root,background:true},owners),false);
  // Not loaded, but still a conversation of the workspace.
  assert.equal(isMainConversation({...root,status:"closed"},owners),true);
  assert.equal(isMainConversation({...child,parentAgent:null},owners),false);
  assert.equal(isMainConversation({...child,parentAgent:{key:"external",hostId:"host"}},owners),true);
});

function tab(id,agentId=id,paneId="main",panelId="paseo/agent"){
  return {id,paneId,panelId,params:{agentId}};
}

test("uses main pane order, skips unrelated panels and hidden Explorer tabs, deduplicates splits",()=>{
  const state={
    panes:[{kind:"main",tabIds:["b","a","other"]},{kind:"main",tabIds:["copy"]}],
    tabs:[tab("a"),tab("b"),tab("other","other","main","custom/tool"),
      tab("hidden","hidden","explorer"),tab("copy","b","right"),tab("phone","c",null)],
    focusedTabId:"copy"
  };
  const view=agentTabs(state);
  assert.equal(view.focused,"b");
  assert.deepEqual([...view.open],[["b","copy"],["a","a"],["c","phone"]]);
});

test("live layout updates follow focus, order and closing the last tab without falling back to history",()=>{
  let ids=["x","y"],active="x",notify,updates=0;
  const handle={
    get:()=>({panes:[{kind:"main",tabIds:ids}],tabs:ids.map(id=>tab(id)),focusedTabId:active}),
    subscribe:listener=>{notify=listener;return ()=>{notify=null}}
  };
  const store=tabStore([{id:"w",key:"host:w"}],()=>handle);
  const stop=store.subscribe(()=>updates++);
  const view=()=>store.read().get("host:w");
  assert.equal(view().focused,"x");
  notify();
  assert.equal(updates,0);
  active="y";notify();
  assert.equal(view().focused,"y");
  ids=["y","x"];notify();
  assert.deepEqual([...view().open.keys()],ids);
  ids=[];notify();
  assert.equal(view().open.size,0);
  assert.equal(updates,3);
  stop();
  assert.equal(notify,null);
});
