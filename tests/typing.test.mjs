import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const {outputText}=ts.transpileModule(readFileSync(new URL("../client/dashboard/phone.tsx",import.meta.url),"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}});

function start(OS,phone){
  const values=[],heard={};let slot=0,stop;
  const useState=v=>{const i=slot++;if(!(i in values))values[i]=v;return [values[i],next=>{values[i]=next}]};
  const Keyboard={addListener:(name,run)=>{heard[name]=run;return {remove(){delete heard[name]}}}};
  const modules={react:{useState,useRef:v=>useState({current:v})[0],useCallback:f=>f,useEffect:run=>{const i=slot++;if(!(i in values)){values[i]=1;stop=run()}}},
    "react-native":{Keyboard,Platform:{OS}}};
  const exports={};
  new Function("exports","require",outputText)(exports,id=>modules[id]??{});
  return {heard,stop:()=>stop?.(),render:()=>{slot=0;return exports.useTyping(phone)}};
}

test("a phone's card is left to the conversation while its composer has the keyboard, and only then",t=>{
  t.mock.timers.enable({apis:["Date"],now:100000});
  const app=start("android",true);
  app.render();
  // The search field opens the keyboard too.
  app.heard.keyboardDidShow();
  assert.equal(app.render().typing,false);
  app.render().touch();
  t.mock.timers.tick(400);
  app.heard.keyboardDidShow();
  assert.equal(app.render().typing,true);
  app.heard.keyboardDidHide();
  assert.equal(app.render().typing,false);
  t.mock.timers.tick(5000);
  app.heard.keyboardDidShow();
  assert.equal(app.render().typing,false);
  app.stop();
  assert.deepEqual(Object.keys(app.heard),[]);
  for(const [os,phone] of [["web",true],["ios",false]]){
    const other=start(os,phone);
    other.render();
    assert.deepEqual(Object.keys(other.heard),[],os);
  }
});
