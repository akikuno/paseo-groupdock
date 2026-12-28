import test from "node:test";
import assert from "node:assert/strict";
import {planMove,positions,fixedOrder,hiddenKeys,categoryFor,workspaceRows} from "../client/dashboard/order.ts";
import {groupsSettings} from "../shared/groups.ts";
import {marksSettings} from "../shared/marks.ts";
function orderFixture(doc){
  return {...doc,groups:groupsSettings.schema.parse({...doc.groups,
    groups:doc.groups.groups.map(g=>({name:g.id,...g}))}),marks:marksSettings.schema.parse(doc.marks),
    display:{sort:"created",grouping:"project",manualOrder:true,...doc.display},
    pinned:{order:[],...doc.pinned},workspaces:{projects:{},...doc.workspaces}};
}

test("GroupDock sidebar reference: one card per visible workspace, not per project or tab",()=>{
  const doc=orderFixture({
    groups:{groups:[{id:"projects"},{id:"addons"},{id:"applications"}],
      membership:{ts:"projects",cr:"projects",ic:"projects",web:"addons",plugins:"addons",boost:"applications"}},
    marks:{starred:{projects:["ts"]},hidden:{workspaces:["hidden"]}},workspaces:{},pinned:{},display:{}
  });
  const groups=[
    ["boost","2027年度申請予定"],["web","hidden","TileNest","Project Dock and Tab"],
    ["plugins","Paseoプラグイン開発"],["cr","CReONE"],["ic","ICHIMYAKU"],["ts","論文執筆"]
  ].map(([key,...names])=>({key,items:names.map(key=>({key}))}));
  const rows=workspaceRows(groups,positions(groups,[],doc),hiddenKeys(groups,doc));
  assert.deepEqual(rows.map(x=>x.key),["論文執筆","CReONE","ICHIMYAKU","TileNest",
    "Project Dock and Tab","Paseoプラグイン開発","2027年度申請予定"]);
});

test("category colors follow GroupDock and unlisted workspaces retain their slots",()=>{
  const doc=orderFixture({groups:{groups:[{id:"g",name:"申請書",color:"yellow"},{id:"child",parentId:"g",color:null}],
    membership:{a:"g",b:"child"}},marks:{},workspaces:{projects:{a:["z","x"]}},pinned:{},display:{}});
  assert.deepEqual(categoryFor(doc.groups,"a","gray"),{name:"申請書",color:"#eab308"});
  assert.equal(categoryFor(doc.groups,"b","gray").color,"#eab308");
  assert.equal(categoryFor(doc.groups,"unknown","gray"),undefined);
  const items=["x","y","z"].map(key=>({key}));
  assert.deepEqual([...positions([{key:"a",items}],[],doc).keys()],["z","y","x"]);
});

test("hidden group covers nested projects, plus direct project and workspace marks",()=>{
  const doc=orderFixture({groups:{groups:[{id:"root"},{id:"child",parentId:"root"}],membership:{a:"child"}},
    marks:{hidden:{groups:["root"],projects:["b"],workspaces:["c1"]}},workspaces:{},pinned:{},display:{}});
  const groups=["a","b","c","d"].map(key=>({key,items:[{key:key+"1"}]}));
  assert.deepEqual(hiddenKeys(groups,doc),new Set(["a1","b1","c1"]));
});

test("GroupDock groups, stars, manual order and pins survive status updates",()=>{
  const doc=orderFixture({
    groups:{groups:[{id:"first"},{id:"second"}],membership:{a:"second",b:"first",c:"first"}},
    marks:{starred:{projects:["c"]}},workspaces:{projects:{b:["b2","b1"]}},
    pinned:{},display:{}
  });
  const groups=["a","b","c"].map(key=>({key,items:[1,2].map(i=>({key:key+i}))}));
  const index=positions(groups,[{key:"a2"}],doc);
  const agents=groups.flatMap(g=>g.items.map(workspace=>({workspace,id:workspace.key,createdAt:"1"})));
  for(const status of ["running","error","idle","initializing"]){
    Object.assign(agents[0],{status,lastActivityAt:new Date().toISOString()});
    assert.deepEqual([...agents].sort(fixedOrder(index)).map(a=>a.id),["a2","c1","c2","b2","b1","a1"]);
  }
});

test("children precede direct projects and manual order is opt-in",()=>{
  const doc=orderFixture({groups:{groups:[{id:"root"},{id:"child",parentId:"root"}],
    membership:{a:"root",b:"child"}},marks:{},workspaces:{projects:{a:["y","x"]}},display:{manualOrder:false}});
  const groups=[{key:"a",items:[{key:"x"},{key:"y"}]},{key:"b",items:[{key:"sub"}]}];
  assert.deepEqual([...positions(groups,[],doc).keys()],["sub","x","y"]);
});

test("dropping a card changes the sidebar order that card belongs to",()=>{
  const doc=orderFixture({groups:{groups:[{id:"one"},{id:"two"}],membership:{a:"one",b:"one",c:"two"},projectOrder:["gone","b","a"]},
    marks:{starred:{workspaces:["a1"]}},pinned:{order:[]},display:{manualOrder:false}});
  const groups=[["a",4],["b",1],["c",1],["d",1]].map(([key,n])=>({key,title:key,items:Array.from({length:n},(_,i)=>({key:key+(i+1)}))}));
  const pins=[{key:"a4"},{key:"c1"}];
  const shown=order=>[...positions(groups,pins,order).keys()];
  assert.deepEqual(shown(doc),["a4","c1","b1","a1","a2","a3","d1"]);
  const move=(key,over,after,visible=shown(doc))=>planMove({groups,pins,order:doc,visible,key,over,after});
  // Inside a project: its workspaces, in Manual order.
  const inside=move("a3","a2",false);
  assert.equal(inside.kind,"workspace");
  assert.deepEqual(shown(inside.order),["a4","c1","b1","a1","a3","a2","d1"]);
  // Stars stay first, pins keep to pins, and a drop in place changes nothing.
  assert.equal(move("a3","a1",false).order.workspaces.projects.a.indexOf("a3")<move("a3","a1",false).order.workspaces.projects.a.indexOf("a2"),true);
  assert.equal(move("a2","a1",false),null);
  assert.equal(move("a4","a2",false),null);
  assert.equal(move("a2","a3",false),null);
  assert.deepEqual(shown(move("c1","a4",false).order).slice(0,2),["c1","a4"]);
  // Another project of the group: the whole project, keeping projects not listed now.
  const project=move("a2","b1",false);
  assert.equal(project.kind,"project");
  assert.equal(project.group,undefined);
  assert.deepEqual(shown(project.order),["a4","c1","a1","a2","a3","b1","d1"]);
  assert.equal(project.order.groups.projectOrder.includes("gone"),true);
  // Another group: the project joins it, or leaves its group beside an ungrouped one.
  const joined=move("d1","b1",true);
  assert.equal(joined.group,"one");
  assert.deepEqual(shown(joined.order),["a4","c1","b1","d1","a1","a2","a3"]);
  const left=move("b1","d1",true);
  assert.equal(left.group,null);
  assert.equal("b" in left.order.groups.membership,false);
  assert.deepEqual(shown(left.order),["a4","c1","a1","a2","a3","d1","b1"]);
  // Cards hidden by a filter keep their places.
  assert.deepEqual(move("a3","a1",true,["a1","a3"]),null);
  assert.deepEqual(doc.workspaces.projects,{});
});

test("ungrouped projects of several hosts stay together by host, as in the sidebar",()=>{
  const groups=[["a","east"],["b","west"],["c","east"],["d","west"],["e","west"]]
    .map(([key,hostId])=>({key,title:key,items:[{key:key+"1",hostId}]}));
  const fixture=(extra={})=>orderFixture({groups:{groups:[{id:"g"}],membership:{e:"g"},projectOrder:["a","b","c","d"]},
    marks:{starred:{projects:["d"]}},display:{showHosts:true,...extra}});
  const doc=fixture(),hosts=["west","east"];
  const shown=order=>[...positions(groups,[],order,hosts).keys()];
  // Grouped first; then the hosts in their configured order, each with its starred projects first.
  assert.deepEqual(shown(doc),["e1","d1","b1","a1","c1"]);
  assert.deepEqual([...positions(groups,[],fixture({showHosts:false}),hosts).keys()],["e1","d1","a1","b1","c1"]);
  assert.deepEqual([...positions(groups,[],doc).keys()],["e1","d1","a1","b1","c1"]);
  const move=(key,over,after)=>planMove({groups,pins:[],order:doc,visible:shown(doc),hosts,key,over,after});
  // A drop among another host's projects changes nothing that is shown, so nothing is saved.
  assert.equal(move("a1","b1",false),null);
  // Only the project's own host is saved: the other host's projects keep their slots in the stored order.
  const swapped=move("c1","b1",false);
  assert.deepEqual(swapped.order.groups.projectOrder,["c","b","a","d","e"]);
  assert.deepEqual(shown(swapped.order),["e1","d1","b1","c1","a1"]);
  // Leaving a group for the ungrouped projects lands in the project's own host.
  const left=move("e1","c1",false);
  assert.equal(left.group,null);
  assert.deepEqual(shown(left.order),["d1","b1","e1","a1","c1"]);
});

test("a hidden group keeps its place in the order, where a search shows it like the sidebar does",()=>{
  const doc=orderFixture({groups:{groups:[{id:"one"},{id:"two"},{id:"sub",parentId:"two"}],membership:{a:"one",b:"two",c:"sub"}},
    marks:{hidden:{groups:["one"]},starred:{groups:["two"]}},display:{}});
  const groups=["x","a","b","c"].map(key=>({key,items:[{key:key+"1"}]}));
  assert.deepEqual([...positions(groups,[],doc).keys()],["c1","b1","a1","x1"]);
  assert.deepEqual(hiddenKeys(groups,doc),new Set(["a1"]));
});

test("a card drop preserves absent workspace and pin slots, including a temporarily pinned sibling",()=>{
  const groups=[{key:"a",items:["x","y","p"].map(key=>({key}))}];
  const order=orderFixture({groups:{groups:[]},marks:{},pinned:{order:["x","absent","y"]},
    workspaces:{projects:{a:["x","absent","p","y"]}}});
  const move=pins=>planMove({groups,order,pins,visible:["x","y"],key:"y",over:"x",after:false});
  assert.deepEqual(move(groups[0].items.slice(0,2)).order.pinned.order,["y","absent","x"]);
  assert.deepEqual(move([{key:"p"}]).order.workspaces.projects.a,["y","absent","p","x"]);
  order.display.manualOrder=false;
  assert.deepEqual(move([{key:"p"}]).order.workspaces.projects.a,["y","absent","p","x"]);
});

test("an in-place drop cannot turn on another project's dormant manual order",()=>{
  const groups=["a","b"].map(key=>({key,items:[1,2].map(i=>({key:key+i}))}));
  const order=orderFixture({groups:{groups:[]},marks:{},display:{manualOrder:false},
    workspaces:{projects:{a:["a2","a1"],b:["b2","b1"]}}});
  const args={groups,order,pins:[],visible:["a1","a2","b1","b2"],key:"a1",over:"a2"};
  assert.equal(planMove({...args,after:false}),null);
  assert.deepEqual(planMove({...args,after:true}).order.workspaces.projects.b,["b2","b1"]);
});
