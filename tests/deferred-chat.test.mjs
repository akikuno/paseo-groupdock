import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import {createChatQueue} from "../client/dashboard/chat-queue.ts";

// Runs the production component with just enough of React: state, refs, and effects with their cleanup.
const code=ts.transpileModule(readFileSync(new URL("../client/dashboard/deferred-chat.tsx",import.meta.url),"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText;
function load(screen){
  let now;
  const hook=make=>{const i=now.slot++;return now.values[i]??=make()};
  const react={memo:type=>type,useCallback:fn=>hook(()=>fn),useRef:v=>hook(()=>({current:v})),
    useState:v=>{const card=now,cell=hook(()=>({v}));return [cell.v,next=>{const to=typeof next==="function"?next(cell.v):next;if(to!==cell.v){cell.v=to;card.render()}}]},
    useEffect:(run,deps)=>{const cell=hook(()=>({}));if(cell.deps&&deps.every((d,i)=>Object.is(d,cell.deps[i])))return;now.effects.push(()=>{cell.clean?.();cell.deps=deps;cell.clean=run()})}};
  const modules={react,"react/jsx-runtime":{jsx:(type,props,key)=>({type,props,key}),jsxs:(type,props,key)=>({type,props,key})},
    "react-native":{Pressable:"Pressable",Text:"Text",View:"View"},"@getpaseo/plugin/client/ui":{AgentChat:"AgentChat"},
    "../i18n":{useT:()=>key=>key},"../web":{chatState:()=>screen.state},"./swipes":{useOwnSwipes(){}}};
  const exports={};
  new Function("require","exports",code)(id=>modules[id],exports);
  return props=>{
    const card={values:[],busy:false,again:false,render(){
      if(card.busy){card.again=true;return}
      card.busy=true;
      do{
        card.again=false;const before=now;now=card;card.slot=0;card.effects=[];
        card.view=exports.DeferredChat(props);now=before;
        for(const effect of card.effects)effect();
      }while(card.again);
      card.busy=false;
    },leave(){for(const cell of card.values)cell?.clean?.()},
    /** The key of the mounted chat, or null while it only waits. */
    get chat(){return card.view.type==="Pressable"?null:card.view.props.children[0].props.children.key}};
    card.render();
    return card;
  };
}
const setup=(t,state)=>{
  t.mock.timers.enable({apis:["setTimeout","Date"]});
  const screen={state},mount=load(screen),queue=createChatQueue(true);
  return {screen,cards:[0,1].map(index=>mount({queue,row:0,index,hostId:"h",agentId:"a"+index,muted:"gray",preview:false}))};
};

test("the top card is mounted anew until the chat code is there, and never again after that",t=>{
  const {screen,cards:[top,other]}=setup(t,"code");
  t.mock.timers.tick(32);
  t.mock.timers.tick(50);t.mock.timers.tick(50);
  assert.ok(top.chat>=2);
  assert.equal(other.chat,null);
  screen.state="text";
  t.mock.timers.tick(50);
  const kept=top.chat;
  t.mock.timers.tick(32);
  assert.notEqual(other.chat,null);
  // The same mark shown later for another reason must not cost a draft.
  screen.state="code";
  t.mock.timers.tick(5000);
  assert.equal(top.chat,kept);
});
test("chat code that does not come holds the others for a limited time only",t=>{
  const {cards:[top,other]}=setup(t,"code");
  for(let i=0;i<300;i++)t.mock.timers.tick(50);
  assert.equal(other.chat,null);
  for(let i=0;i<150;i++)t.mock.timers.tick(50);
  assert.notEqual(other.chat,null);
  const kept=top.chat;
  for(let i=0;i<20;i++)t.mock.timers.tick(50);
  assert.equal(top.chat,kept);
});
test("a conversation without text, a press on a waiting card and a card that leaves let the others start",t=>{
  const {cards:[,other]}=setup(t,"empty");
  t.mock.timers.tick(32);
  other.view.props.onPress();
  assert.notEqual(other.chat,null);
  const {cards:[first,second]}=(()=>{t.mock.timers.reset();return setup(t,"empty")})();
  t.mock.timers.tick(32);
  first.leave();
  t.mock.timers.tick(32);
  assert.notEqual(second.chat,null);
  const {cards:[,late]}=(()=>{t.mock.timers.reset();return setup(t,"empty")})();
  for(let i=0;i<30;i++)t.mock.timers.tick(50);
  assert.notEqual(late.chat,null);
});
