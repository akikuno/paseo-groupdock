import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const {outputText}=ts.transpileModule(readFileSync(new URL("../client/dashboard/swipes.ts",import.meta.url),"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});

/** React Native's elements as far as they are used: `children` has a length and numbers, but is no array. */
const element=(tagName,...children)=>({tagName,isConnected:true,given:[],children:{...children,length:children.length},setNativeProps(props){this.given.push(props)}});
const view=(...children)=>element("RN:View",...children),scroll=(...children)=>element("RN:ScrollView",...children);
const history=(...children)=>({...scroll(...children),id:"agent-chat-scroll-native-virtualized"});

function start(OS,on,chat){
  const box={current:chat};let kept,clean;
  const modules={react:{useRef:v=>kept??={current:v},useEffect:run=>{clean??=run()??(()=>{})}},"react-native":{Platform:{OS}}};
  const exports={};
  new Function("exports","require",outputText)(exports,id=>modules[id]);
  return {box,touch:exports.useOwnSwipes(box,on),leave:()=>clean()};
}
const on={nestedScrollEnabled:true};

test("Android: a conversation keeps its swipes as soon as Paseo shows it, and again when it is shown anew",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const card=start("android",true,view(element("RN:Paragraph")));
  t.mock.timers.tick(700);
  const code=scroll(),messages=history(view(code)),pills=scroll(),chat=(...lists)=>view(view(view(...lists)),view(pills));
  card.box.current=chat(messages);
  t.mock.timers.tick(100);
  assert.deepEqual([messages.given,pills.given],[[on],[on]]);
  // What scrolls inside the messages is Paseo's own affair.
  assert.deepEqual(code.given,[]);
  // Neither time nor touches set it again while the messages stay.
  t.mock.timers.tick(10000);
  card.touch();
  assert.equal(messages.given.length,1);
  const next=history();
  messages.isConnected=false;
  card.box.current=chat(next);
  card.touch();
  assert.deepEqual(next.given,[on]);
});
test("Android: a queued message can appear before history without taking its swipes",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const queue=scroll(),messages=history();
  const card=start("android",true,view(view(),view(queue)));
  t.mock.timers.tick(50);
  card.box.current=view(view(messages),view(queue));
  t.mock.timers.tick(100);
  // Ready before the first touch, even while the queue stays mounted.
  assert.deepEqual(messages.given,[on]);
  card.touch();
  assert.deepEqual(queue.given,[on]);
  assert.deepEqual(messages.given,[on]);
});
test("Android: stop looking on an error screen, but handle a later retry even with an unfamiliar list ID",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const card=start("android",true,view());
  for(let i=0;i<60;i++)t.mock.timers.tick(1000);
  const later=scroll();
  card.box.current=view(later);
  t.mock.timers.tick(2000);
  assert.deepEqual(later.given,[]);
  card.touch();
  card.touch();
  assert.deepEqual(later.given,[on]);
  const next=scroll();
  card.box.current=view(next,later);
  card.touch();
  assert.deepEqual(next.given,[on]);
  assert.deepEqual(later.given,[on]);
});
test("Android: a card that leaves is not looked at any more",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const card=start("android",true,view()),messages=scroll();
  card.leave();
  card.box.current=view(messages);
  t.mock.timers.tick(60000);
  assert.deepEqual(messages.given,[]);
});
test("iOS, browsers and the pages of a phone are left alone",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const [os,inList] of [["ios",true],["web",true],["android",false]]){
    const messages=scroll(),card=start(os,inList,view(messages));
    t.mock.timers.tick(5000);
    assert.equal(card.touch,undefined,os);
    assert.deepEqual(messages.given,[],os);
  }
});
