import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as pins from "../shared/pinned-order.ts";
import * as rows from "../shared/workspace-order.ts";
import * as filters from "../shared/filters.ts";
import * as groups from "../shared/groups.ts";
import * as plugin from "@getpaseo/plugin";
import * as zod from "zod";

// Run the production hooks against revisioned snapshots, without a daemon.
function fixture(){
  const api={},states=new Map(),calls=[];
  let slot=0;
  const refs=[];
  const effect=f=>f();
  const mocks={
    react:{useMemo:f=>f(),useEffect:effect,useLayoutEffect:effect,useRef:value=>refs[slot++]??={current:value}},
    "@getpaseo/plugin/client":{usePaseo:()=>api,useSettings:d=>({...states.get(d)})},
    "@getpaseo/plugin":plugin,zod,"./filters":filters,"./groups":groups,
    "../groups":{useGroups:()=>({state:{status:"ready"}})},
    "../marks":{useMarks:()=>({status:"ready"})},
    "../../shared/workspace-order":rows,"../../shared/pinned-order":pins
  };
  function load(file){
    const source=readFileSync(new URL("../"+file+".ts",import.meta.url),"utf8");
    const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
    const exports={};
    new Function("exports","require",outputText)(exports,id=>mocks[id]);
    return exports;
  }
  const display=mocks["../../shared/display-settings"]=load("shared/display-settings");
  mocks["../copy-to-host"]=load("client/copy-to-host");
  const {useGroupDock}=load("client/dashboard/groupdock");
  const render=(start=0)=>{slot=start;return useGroupDock()};
  const definitions=[display.displaySettings,rows.workspaceOrderSettings,pins.pinnedOrderSettings];
  const devices=[display.deviceDisplaySettings,rows.deviceWorkspaceOrderSettings,pins.devicePinnedOrderSettings];
  for(const d of [...definitions,...devices])states.set(d,{status:"ready",revision:"missing",values:d.schema.parse({}),
    reload:async()=>{},save:async(values,rev)=>{calls.push([d.id,rev,values]);return true}});
  return {render,calls,hosts:definitions.map(d=>states.get(d)),devices:devices.map(d=>states.get(d))};
}
const move={kind:"workspace",order:{workspaces:{projects:{a:["y","x"]}}}};
test("two surfaces share legacy copies and cannot save a drag before migration",async()=>{
  const {render,calls,devices,hosts}=fixture();
  const old=[{manualOrder:true},{projects:{a:["old"]}},{order:["p"]}];
  devices.forEach((d,i)=>Object.assign(d,{revision:"legacy",values:i===0?{...old[i],indentation:"default"}:old[i]}));
  const dock=render();
  render(20);
  assert.equal(await dock.applyMove(move),false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,3);
  hosts.forEach((h,i)=>{
    const [,rev,value]=calls.find(([id])=>id===["display","workspace-order","pinned-order"][i]);
    assert.equal(rev,"missing");
    if(i===0)assert.equal(value.indentation,"large");
    for(const key of Object.keys(old[i]))assert.deepEqual(value[key],old[i][key]);
    h.revision="host";
  });
  render(40);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,3);
});
test("no legacy settings: writes work immediately and row conflicts never enable manual order",async()=>{
  const {render,hosts,calls}=fixture();
  assert.equal(await render().applyMove(move),true);
  assert.deepEqual(calls.map(c=>c[0]),["workspace-order","display"]);
  hosts[1].save=async()=>false;
  assert.equal(await render().applyMove(move),false);
  assert.equal(calls.length,2);
});
test("display conflict retries only against fresh values and respects another sort choice",async()=>{
  for(const changedSort of [false,true]){
    const {render,hosts,calls}=fixture();
    const display=hosts[0],save=display.save;
    display.save=async()=>{
      display.save=save;
      display.values={...display.values,showHosts:!display.values.showHosts,...(changedSort?{sort:display.values.sort==="name"?"created":"name"}:{})};
      display.revision="new";
      render();
      return false;
    };
    assert.equal(await render().applyMove(move),!changedSort);
    assert.equal(calls.length,changedSort?1:2);
    if(!changedSort){
      assert.equal(calls[1][1],"new");
      assert.equal(calls[1][2].showHosts,display.values.showHosts);
      assert.equal(calls[1][2].manualOrder,true);
    }
  }
});

test("pending device lookup blocks writes to a missing host but not display or an existing host",async()=>{
  const {render,devices,hosts,calls}=fixture();
  devices[2].status="loading";
  const dock=render(),pin={kind:"pinned",order:{pinned:{order:["y","x"]}}};
  assert.equal(dock.isPending,false);
  assert.equal(await dock.applyMove(pin),false);
  assert.equal(calls.length,0);
  hosts[2].revision="exists";
  assert.equal(await render().applyMove(pin),true);
  assert.equal(calls[0][1],"exists");
});

test("reload after a failed display save: never retry the stale revision or roll rows back",async()=>{
  for(const enabled of [true,false]){
    const {render,hosts,calls}=fixture();
    const display=hosts[0];
    let attempts=0,reloads=0;
    display.revision="v1";
    display.save=async()=>{attempts++;render();return false};
    display.reload=async()=>{
      reloads++;
      if(enabled){
        display.revision="v2";
        display.values={...display.values,manualOrder:true};
      }
      render();
    };
    assert.equal(await render().applyMove(move),enabled);
    assert.equal(attempts,1);
    assert.equal(reloads,1);
    assert.deepEqual(calls.map(c=>c[0]),["workspace-order"]);
  }
});
