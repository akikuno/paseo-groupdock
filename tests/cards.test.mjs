import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {bindTab,moveTab,tabOrder} from "../client/dashboard/tabs.ts";
import {downloadCard,downloadPath,downloadQueue,downloadState} from "../client/dashboard/download.ts";

test("saved conversation order preserves filtered positions and appends new tabs",()=>{
  const ids=tabOrder(["a","b","c","d"],["gone","b","a","a","c"]);
  assert.deepEqual(ids,["b","a","c","d"]);
  assert.deepEqual(moveTab(ids,["b","c","d"],"b","d"),["c","a","d","b"]);
  assert.deepEqual(moveTab(ids,["b","c","d"],"d","b"),["d","a","b","c"]);
  assert.equal(moveTab(ids,["b","c"],"d","b"),ids);
});

test("tab drags stay inside one card",()=>{
  const moves=[],scope={},e={stopPropagation(){},preventDefault(){}};
  const node=(group,id)=>{
    const el={draggable:false,style:{}};
    bindTab(el,group,id,(a,b)=>moves.push([a,b]));
    return el;
  };
  const a=node(scope,"a"),b=node(scope,"b"),other=node({},"b");
  a.ondragstart(e);other.ondrop(e);a.ondragend();
  assert.deepEqual(moves,[]);
  a.ondragstart(e);b.ondragover(e);b.ondrop(e);a.ondragend();
  assert.deepEqual(moves,[["a","b"]]);
});

test("only the matching host can supply a download, with a workspace-relative path",async()=>{
  const symbol=Symbol.for("paseo-large-download.embed");
  const Card=()=>null;
  assert.equal(await downloadCard("A","ws","/work","a.zip"),null);
  globalThis[symbol]=new Set([{hostId:"B",size:()=>assert.fail()},{hostId:"A",Card,size:async(w,p)=>{
    assert.equal(w,"ws");
    if(p!=="docs/資料.zip")throw Error("outside");
    return 80000000;
  }}]);
  try{
    assert.deepEqual(await downloadCard("A","ws","E:\\Work","E:/Work/docs/資料.zip"),
      {Card,queue:undefined,path:"docs/資料.zip",name:"資料.zip",size:80000000});
    assert.equal(downloadPath("/work","/work2/file.xlsx"),"/work2/file.xlsx");
    await assert.rejects(downloadCard("A","ws","/work","/other/file"),/outside/);
  }finally{delete globalThis[symbol]}
});

test("all nine Paseo locales have the same card strings and substitutions",()=>{
  const cards=lang=>JSON.parse(readFileSync(new URL("../client/locales/"+lang+".json",import.meta.url))).cards;
  const check=(expected,actual)=>{
    assert.deepEqual(Object.keys(actual).sort(),Object.keys(expected).sort());
    for(const [key,value] of Object.entries(expected)){
      if(typeof value==="object"){check(value,actual[key]);continue}
      assert.ok(actual[key].trim(),key);
      const args=s=>(s.match(/{{\w+}}/g)??[]).sort();
      assert.deepEqual(args(actual[key]),args(value),key);
    }
  };
  for(const language of ["ja","zh-CN","ko","fr","es","pt-BR","ru","ar"])check(cards("en"),cards(language));
});

test("a download without a pane needs the matching host's queue, and its rows tell when to leave",()=>{
  const symbol=Symbol.for("paseo-large-download.embed"),queue={};
  globalThis[symbol]=new Set([{hostId:"old"},{hostId:"A",queue}]);
  try{
    assert.equal(downloadQueue("A"),queue);
    assert.equal(downloadQueue("old"),undefined);
    assert.equal(downloadQueue("B"),undefined);
  }finally{delete globalThis[symbol]}
  const row=(phase,sent=0,size=0)=>downloadState({progress:{phase,sent,size}});
  assert.deepEqual(row("downloading",50,200),{state:"active",percent:25});
  assert.deepEqual(row("queued",0,200),{state:"active",percent:null});
  assert.deepEqual(row("saving",0,0),{state:"active",percent:null});
  assert.equal(row("done").state,"done");
  assert.equal(row("idle").state,"stopped");
  assert.equal(downloadState(undefined).state,"stopped");
  for(const phase of ["offline","paused","writeFailed","changed"])assert.equal(row(phase).state,"failed",phase);
});
