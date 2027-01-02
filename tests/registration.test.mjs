import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import React from "react";
import {createCollectionQuery} from "../node_modules/@getpaseo/plugin/dist/client/query.js";
import {ja} from "./ja.mjs";
import * as fileLinks from "../client/dashboard/file-link.ts";
import * as tabs from "../client/dashboard/tabs.ts";
import * as order from "../client/dashboard/order.ts";
import * as sorters from "../shared/workspace-sort.ts";
import {marksSettings} from "../shared/marks.ts";
import * as filtering from "../shared/filters.ts";
import * as status from "../client/dashboard/status.ts";
import * as plugin from "@getpaseo/plugin";
import * as zod from "zod";

test("Settings Back only traverses the settings opened from this GroupDock history entry",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const source=readFileSync(new URL("../client/web.ts",import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
  const listeners=new Map(),events=[],exports={};
  const entries=["/groupdock","/settings/general","/settings/hosts/current"].map((path,index)=>
    ({key:String(index),index,url:"https://test.invalid"+path,sameDocument:true}));
  const win={
    document:{querySelector:s=>s==='[data-testid="sidebar-settings"]'?{click:()=>{
      events.push("open");
      win.navigation.currentEntry=entries[1];
      win.location.pathname="/settings/general";
    }}:null},
    navigation:{currentEntry:entries[0],entries:()=>entries},
    location:{pathname:"/groupdock"},history:{go:n=>events.push(n)},
    addEventListener:(name,fn)=>listeners.set(name,fn),
    removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name)}
  };
  new Function("require","exports","globalThis","window",outputText)(()=>({Platform:{OS:"web"}}),exports,win,win);
  const click={target:{closest:s=>s.includes("settings-back-to-workspace")},preventDefault(){},stopPropagation(){}};
  function open(){
    assert.equal(exports.openHostSettings(on=>events.push(on)),true);
    win.navigation.currentEntry=entries[2];
    win.location.pathname="/settings/hosts/current";
  }
  open();
  listeners.get("click")(click);
  assert.deepEqual(events,["open",true,-2]);
  // Only a completed history change releases the queue. Canceling an unsaved-edit prompt keeps the visit.
  win.location.pathname="/groupdock";win.navigation.currentEntry=entries[0];
  listeners.get("popstate")();
  assert.equal(events.at(-1),false);
  assert.equal(listeners.size,0);
  open();
  entries[1].url="https://test.invalid/workspace";
  listeners.get("click")(click);
  assert.deepEqual(events.slice(4),["open",true,false]);
  assert.equal(listeners.size,0);
});

test("Dashboard registration, workspace tabs, editing, iPad input, visibility and completion order",async()=>{
  const source = readFileSync(new URL("../client/dashboard/index.tsx",import.meta.url),"utf8");
  const {outputText} = ts.transpileModule(source,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020
  }});
  const exports = {};
  const target={hostId:"host",key:"session",id:"agent"};
  const workspace={key:"workspace",hostId:"host",id:"w1"},second={key:"second-workspace",hostId:"host",id:"w2"};
  let active="tab-agent";
  let extra=false;
  let unvisited=false;
  let wide=false;
  let reloaded;
  const workspaceLayout=id=>({
    get:()=>{
      const ids=unvisited?[]:id==="w1"?(extra?["agent","0"]:["agent"]):["second"];
      return {panes:[{kind:"main",tabIds:ids.map(i=>"tab-"+i)}],focusedTabId:id==="w1"?active:"tab-second",
        tabs:ids.map(agentId=>({id:"tab-"+agentId,paneId:"main",panelId:"paseo/agent",params:{agentId}}))};
    },
    focus:id=>{active=id}
  });
  const values=[];
  const changes=[];
  const updatedAt="2026-12-28T11:00:00Z";
  const other={...target,key:"other",id:"second"};
  function useState(initial){
    const i=slot++;
    if(!(i in values)) values[i]=initial;
    return [values[i],v=>values[i]=typeof v==="function"?v(values[i]):v];
  }
  function find(node,id){
    if(Array.isArray(node)){for(const n of node){const hit=find(n,id);if(hit)return hit}return}
    if(!node?.props)return;
    return node.props.testID===id?node:find(node.props.children,id);
  }
  let slot=0;
  function useEffect(run,deps){
    const i=slot++,old=values[i];
    if(old&&deps.every((d,j)=>Object.is(d,old[j])))return;
    values[i]=deps;
    run();
  }
  let running=true;
  const saved=[];
  const destinations=[];
  let onCompleted;
  let prefs={};let platform="web";
  const doc={
    groups:{groups:[{id:"home",name:"共同研究",color:"green"},{id:"other",name:"業務"}],membership:{project:"home"},projectOrder:[]},
    marks:marksSettings.schema.parse({}),display:{sort:"created"},workspaces:{projects:{}},pinned:{order:[]}
  };
  const swipes=[];
  let openedSettings=0;
  let linkClick,chatCss;let hostUsage=true;let dragOptions;const moves=[];
  const weekly=[{label:"Fable",percent:76,retained:false}];
  const dock={data:doc,applyMove:async move=>{moves.push(move);return true},marks:{
    has:(kind,type,k)=>doc.marks[kind][type].includes(k),
    toggle:async(kind,type,k)=>{
      const list=doc.marks[kind][type];
      doc.marks[kind][type]=list.includes(k)?list.filter(x=>x!==k):[...list,k];
      return true;
    }
  }};
  const modules = {"@getpaseo/plugin":plugin,zod,react:{default:React,useMemo:fn=>fn(),useSyncExternalStore:(_,read)=>read(),useEffect,useState,useRef:v=>useState({current:v})[0]},
    "../../shared/workspace-sort":sorters,"./groupdock":{useGroupDock:()=>dock},
    "react-native":{AppState:{currentState:"active"},TextInput:"TextInput",ScrollView:"ScrollView",Text:"Text",View:"View",Pressable:"Pressable"},
    "@getpaseo/plugin/client":{useSubscription:(_,input,receive)=>{onCompleted=receive},useSettings:()=>({status:"ready",values:prefs,save:async v=>{prefs=v;saved.push(v.columns);return true}}),
      useRpc:()=>()=>{},useHosts:()=>[{serverId:"host"}],useWorkspaces:q=>q.groupBy?[{key:"project",items:[workspace,second,...(wide?Array.from({length:11},(_,n)=>({hostId:"host",id:`w${n+3}`,key:`w${n+3}`})):[])]}]:[],
      useAgent:r=>({...r,status:"running",workspace:r===other?second:workspace}),
      useWorkspace:w=>({name:unvisited?"実験":"test",projectDisplayName:unvisited?(w===workspace?"MONOSASHI":"chiRAT"):null,project:{key:"project"}}),
      usePaseo:()=>({workspaces:{ref:w=>({
        setTitle:title=>changes.push([w.key,title]),setPinned:async pin=>{changes.push([w.key,pin])}
      })}}),
      useAgents:q=>createCollectionQuery()([target,other,...Array.from({length:16},(_,j)=>({key:String(j),id:String(j),hostId:"host"}))]
        .map(ref=>({ref,id:ref.id,workspace:ref===other?second:workspace,hostId:"host",updatedAt,createdAt:updatedAt,
          parentAgentId:ref===target||ref===other?null:target.id,parentAgent:ref===target||ref===other?null:target,
          lastActivityAt:ref===target?"2026-12-28T09:00:00Z":"2026-12-27T10:00:00Z",
          status:ref===other||ref===target&&!running?"idle":"running"})),q)},
    "@tanstack/react-query":{useQuery:({queryKey})=>queryKey[1]==="weekly"?{data:weekly}:queryKey[1]==="overview"?{async refetch(){return {data:reloaded??this.data}},data:[
      {id:other.id,updated:updatedAt,used:7,maximum:10,finished:Date.parse("2026-12-28T10:00:00Z")},
      {id:target.id,updated:updatedAt,finished:Date.parse("2026-12-28T09:00:00Z")}
    ]}:{}},
    "../../shared/filters":filtering,
    "../i18n":{useT:()=>ja,useLocale:()=>"ja-JP"},"../marks":{useSaveOrTell:()=>saving=>saving},"../mark-buttons":{STAR_COLOR:"gold"},
    "./drag":{useCardDrag:options=>{dragOptions=options;return {dragging:null,target:null,card:()=>()=>{},row:()=>({}),grip:()=>null}}},
    "./usage":{meterColor:()=>"gray"},"./file-link":fileLinks,"./reader":{useLook:()=>[{},()=>{}]},"./file-pane":{FilePane:"FilePane"},"./download":{downloadQueue:()=>undefined},"./download-notice":{DownloadNotice:"DownloadNotice"},"./start-chat":{StartChat:"StartChat"},"./phone":{CardBar:"CardBar",CardJump:"CardJump",CardMenu:"CardMenu",CardPager:"CardPager",Dismiss:"Dismiss",useTyping:()=>({typing:false,touch(){}})},"./card-at":{cardAt:()=>0},"./finder-pane":{FinderPane:"FinderPane"},
    "../web":{CARD_ID:"card:",IS_WEB:true,useStyleSheet:css=>{chatCss=css},chatState:()=>"text",onCardLink:open=>{linkClick=open;return ()=>{}},openHostSettings:()=>++openedSettings,clearSettingsVisit(){},openHostUsage:()=>hostUsage,labelCloseButton:()=>{},useEscapeKeyBehindDialogs:()=>{}},
    // Each conversation is told that a list scrolls around it.
    "./swipes":{useOwnSwipes:(_,on)=>{swipes.push(on)}},
    "./chat-queue":{createChatQueue:()=>({enqueue:()=>()=>{},onViewableItemsChanged(){}})},
    "./order":order,"./status":status,
    "./tabs":tabs,"../../shared/dashboard/usage":{},"../../shared/dashboard/summary":{},"../../shared/dashboard/order":{},"../../shared/dashboard/schedules":{},
    "@getpaseo/plugin/client/ui":{
    useToast:()=>({show(){}}),Modal:{Content:"Content"},ScrollView:"ScrollView",TextInput:"TextInput",FlatList:"FlatList",Icon:"Icon",SidebarRow:"SidebarRow",ComposerPill:"ComposerPill",AgentChat:()=>null
  }};
  // The chat of a card is the real one, so that its props are checked on the way to Paseo's.
  const chat=ts.transpileModule(readFileSync(new URL("../client/dashboard/deferred-chat.tsx",import.meta.url),"utf8"),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText;
  modules["./deferred-chat"]={};
  new Function("require","exports",chat)(id=>id==="react/jsx-runtime"?{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
    :id==="react"?{memo:type=>({type}),useCallback:fn=>fn,useEffect:()=>{},useState,useRef:v=>useState({current:v})[0]}:modules[id]??{},modules["./deferred-chat"]);
  new Function("require","exports",outputText)(id=>modules[id]??{},exports);
  const items = new Map();
  const add = key=>item=>{
    items.set(key,item);
    return ()=>items.delete(key);
  };
  const cleanup = exports.default({workspaceLayout,addScreen:add("main"),addSidebarHeaderItem:add("sidebar"),
    addComposerPillItem:add("pill")});
  assert.equal(typeof cleanup,"function");
  for(const surface0 of ["#fff","#111"]){
    active="tab-agent"; extra=false;
    const foreground=surface0==="#fff"?"#111":"#fff";
    const root=()=>{
      slot=0;
      const page=items.get("main").Component({navigation:{openAgent:d=>destinations.push(d)},layout:{compact:false,platform},host:{id:"host"},theme:{colors:{surface0,foreground,accent:"green"}}});
      return page.type(page.props);
    };
    // The list's items are rows of cards. The checks below read the cards, so show them one by one.
    const render=()=>{
      const grid=find(root().props.children,"tile-grid");
      const {data:rows,renderItem,keyExtractor}=grid.props;
      return {...grid,props:{...grid.props,rows,rowKeys:rows.map(keyExtractor),data:rows.flat(),
        renderItem:({index})=>rows.flatMap((row,at)=>renderItem({item:row,index:at}).props.children)[index]}};
    };
    const screen=render();
    assert.equal(screen.props.style.backgroundColor,surface0);
    assert.equal(screen.props.data.length,2);
    // The dashboard controls stay above the scrolling cards, including on tablets.
    const dashboardHeader=()=>find(root().props.children,"dashboard-header");
    const list=dashboardHeader();
    assert.equal(screen.props.ListHeaderComponent,undefined);
    assert.equal(find(screen,"toolbar"),undefined);
    assert.ok(find(list,"toolbar"));
    const gear=find(list,"paseo-settings");
    assert.equal(gear.props.accessibilityLabel,"Paseoの設定");
    const beforeSettings=openedSettings;
    gear.props.onPress();
    assert.equal(openedSettings,beforeSettings+1);
    const [allGroups,categories]=find(list,"groups").props.children.props.children;
    assert.equal(allGroups.props.children.props.children.join(""),'すべて 2');
    assert.equal(categories[0].props.style.borderBottomColor,"#22c55e");
    const meters=find(list,"usage").props.children;
    const usageSlots=values.length;
    const usageView=()=>{slot=usageSlots;return meters.type(meters.props).props.children};
    const meter=usageView()[0].props.children[1][0];
    // The host's own usage window opens; without it, the plugin's.
    hostUsage=true;usageView()[0].props.onPress();
    assert.equal(usageView()[1],false);
    hostUsage=false;usageView()[0].props.onPress();
    assert.equal(usageView()[1].props.meters[0].label,"Fable");
    usageView()[1].props.close();
    assert.equal(usageView()[1],false);
    hostUsage=true;
    weekly.push({label:"Antigravity",percent:4,retained:false});
    const bar=usageView()[0];
    assert.equal(bar.props.children[1][1].props.children[0].props.children,"Antigravity");
    bar.props.onPress();
    const detail=usageView()[1].props;
    assert.equal(ja("cards.meter",{name:detail.meters[1].label}),"Antigravity・週間");
    assert.equal(detail.meters[1].percent,4);
    detail.close();
    weekly.pop();
    values.length=usageSlots;
    assert.equal(meter.props.children[0].props.children,"Fable");
    assert.equal(meter.props.children[1].props.children.props.style.width,"76%");
    categories[1].props.onPress();
    assert.equal(render().props.data.length,0);
    categories[0].props.onPress();
    assert.equal(render().props.data.length,2);
    find(list,"status").props.children[0].props.onPress();
    allGroups.props.onPress();
    const selected=find(list,"status").props.children[0];
    assert.equal(selected.props.accessibilityState.selected,true);
    assert.equal(selected.props.children.props.style.color,foreground);
    assert.equal(screen.props.initialNumToRender,1);
    // Otherwise text of a card cannot be selected on Android.
    assert.equal(screen.props.removeClippedSubviews,false);
    assert.equal(screen.props.maxToRenderPerBatch,1);
    const tiles=()=>{const {data,renderItem}=render().props;return data.map((item,index)=>renderItem({item,index}))};
    const cardAt=(i=0)=>tiles()[i].props.children[0];
    const parts=(i=0)=>{const card=cardAt(i),start=slot,view=card.type(card.props);
      values.length=slot=start; // Forget the state of the card itself.
      return view.props.children};
    const timeline=(i=0)=>{
      const child=parts(i).at(-2).props.children.props.children;
      const start=slot;
      const loading=child.type.type(child.props);
      assert.equal(loading.type,"Pressable");
      assert.equal(child.props.index,i);
      loading.props.onPress();
      slot=start;
      const ready=child.type.type(child.props).props.children[0].props.children;
      values.length=start;
      assert.deepEqual(swipes.splice(0),[false,true]);
      return ready;
    };
    const filters=find(list,"status").props.children;
    assert.deepEqual(filters.map(b=>b.props.children.props.children),["すべて","作業中","エラー","完了"]);
    assert.equal(filters[1].props.accessibilityLabel,"作業中・起動予定・承認待ち");
    assert.equal(filters[3].props.accessibilityLabel,"応答完了・待機中・セッション終了");
    assert.equal(cardAt().props.sessions.length,1); // 17 sessions, only one open tab.
    assert.equal(cardAt().type(cardAt().props).props.style.borderColor,"#22c55e");
    assert.equal(parts().at(-1).props.children[0].props.children,"test");
    // A fresh tablet has workspace records but no local tab layout yet.
    unvisited=true;
    running=false;
    assert.deepEqual(cardAt().props.sessions,[target]);
    assert.deepEqual(cardAt(1).props.sessions,[other]);
    assert.equal(timeline().props.agentId,target.id);
    assert.equal(timeline(1).props.agentId,other.id);
    assert.equal(parts().at(-1).props.children[0].props.children,"MONOSASHI › 実験");
    assert.equal(parts(1).at(-1).props.children[0].props.children,"chiRAT › 実験");
    filters[3].props.onPress();
    assert.equal(render().props.data.length,2);
    filters[1].props.onPress();
    assert.equal(render().props.data.length,0);
    filters[0].props.onPress();
    unvisited=false;
    running=true;
    extra=true;
    assert.equal(cardAt().props.sessions.length,2);
    assert.equal(cardAt(1).props.sessions.length,1);
    assert.equal(cardAt(1).props.controls.usage,70);
    // Each card has a host-owned composer. Neither pressing it nor switching
    // agents mounts a message dialog, opens a screen, or needs a send bridge.
    for(platform of ["ios","android","web"]){
      const heading=parts()[0].props.children[0];
      const name="長い名前".repeat(30),project="project".repeat(30);
      const title=heading.type({...heading.props,name,project,pinned:true});
      const labels=find(title,"card-labels");
      if(platform==="web")assert.equal(labels,undefined);
      else{
        // Keep the actions outside the bounded label row on native tablets and phones.
        assert.equal(labels.props.style.maxWidth,"100%");
        assert.equal(labels.props.style.overflow,"hidden");
        assert.equal(Object.assign({},...title.props.style).flexWrap,"wrap");
        const [prefix,menu]=labels.props.children.props.children;
        const status=labels.props.children.props.children.at(-1);
        assert.equal(menu.props.onPress,heading.props.controls.workspaceMenu);
        assert.equal(menu.props.style.flex,1);
        assert.equal(menu.props.children[0].props.children,name);
        for(const label of [prefix,menu.props.children[0],status.props.children[1]]){
          assert.equal(label.props.numberOfLines,1);
          assert.equal(label.props.ellipsizeMode,"tail");
        }
        assert.equal(find(heading.type({...heading.props,name,project:name}),"card-project"),undefined);
        assert.ok(find(title,"card-group"));
        assert.deepEqual(title.props.children.at(-1).props.children.slice(-2).map(b=>b.props.name),["ArrowUpRight","EyeOff"]);
      }
      // Android gives a conversation its swipes by itself (swipes.ts).
      const held=platform==="ios";
      for(const [i,ref] of [target,other].entries()){
        const chat=timeline(i);
        assert.equal(chat.type,modules["@getpaseo/plugin/client/ui"].AgentChat);
        assert.equal(chat.props.agentId,ref.id);
        assert.equal(chat.props.hostId,ref.hostId);
        assert.equal(chat.props.composer.controls,"all");
        const body=parts(i).at(-2).props;
        assert.equal(body.testID,"groupdock-chat");
        assert.ok(chatCss.trimStart().startsWith(`[data-testid="${body.testID}"] a[href]`));
        assert.match(chatCss.split("}")[0],/text-decoration-line:\s*underline !important/);
        const nativeScroll=[];
        const gridRef=render().props.ref;
        const previous=gridRef.current;
        gridRef.current={setNativeProps:({scrollEnabled})=>nativeScroll.push(scrollEnabled)};
        body.onTouchStart();
        assert.equal(render().props.scrollEnabled,!held);
        body.onTouchEnd({nativeEvent:{touches:[{}]}});
        assert.equal(render().props.scrollEnabled,!held);
        if(i===0)body.onTouchEnd({nativeEvent:{touches:[]}});
        else body.onTouchCancel();
        assert.equal(render().props.scrollEnabled,true);
        assert.deepEqual(nativeScroll,held?[false,true]:[]);
        // A second finger must not unlock the grid. A fresh swipe on a
        // header must recover even if a disappearing chat missed touchEnd.
        body.onTouchStart();
        const capture=root().props.children.props.onStartShouldSetResponderCapture;
        assert.equal(capture({nativeEvent:{touches:[{},{}]}}),false);
        assert.equal(render().props.scrollEnabled,!held);
        assert.equal(capture({nativeEvent:{touches:[{}]}}),false);
        assert.equal(render().props.scrollEnabled,true);
        gridRef.current=previous;
        assert.equal(Array.isArray(root().props.children),false);
        assert.equal(timeline(i).props.agentId,ref.id);
        assert.ok(parts(i).at(-2).props.style.height>=(platform==="web"?400:540));
      }
    }
    assert.deepEqual(destinations,[]);
    filters[1].props.onPress();
    categories[1].props.onPress();
    assert.equal(render().props.data.length,0);
    allGroups.props.onPress();
    assert.equal(render().props.data.length,1);
    parts().at(-2).props.onPointerDown();
    running=false;
    assert.equal(timeline().props.agentId,target.id);
    filters[0].props.onPress();
    const alternative=cardAt().props.sessions.find(r=>r.id==="0");
    cardAt().props.pick(alternative);
    assert.equal(timeline().props.agentId,"0");
    assert.equal(active,"tab-0");
    // Search the active tab, even when Chat Finder was not loaded at dashboard startup.
    const history=()=>find(parts(),"card-history");
    const finder=()=>root().props.children.props.children.find(n=>n?.type==="FinderPane");
    assert.equal(history().props.children[1].props.children,"履歴検索");
    history().props.onPress();
    assert.equal(finder().props.finding.ref.id,"0");
    assert.equal(finder().props.finding.ref.hostId,"host");
    // The card can change tabs while the reader is open. Back must restore its source.
    cardAt().props.pick(target);
    assert.equal(active,"tab-agent");
    finder().props.openChat("0");
    assert.equal(active,"tab-0");
    assert.equal(finder(),undefined);
    history().props.onPress();
    finder().props.openChat("agent");
    assert.equal(active,"tab-agent");
    assert.equal(finder(),undefined);
    history().props.onPress();
    finder().props.openChat("not-on-a-card");
    assert.deepEqual(destinations.splice(0),[{agentId:"not-on-a-card",serverId:"host"}]);
    assert.equal(finder(),undefined);
    active="tab-agent"; // A change in Paseo must flow back to the grid.
    assert.equal(timeline().props.agentId,target.id);
    const picker=()=>find(dashboardHeader(),"columns").props.children;
    const widgets=()=>{const p=picker();return p.type(p.props).props.children};
    for(const count of [1,2,3,4,6,8,12]){
      picker();
      const start=slot;
      assert.equal(widgets().length,4); // No separate apply button.
      widgets()[1].props.onChangeText(count===6?"６":String(count));
      // Enter and leaving the field both apply the number.
      widgets()[1].props[count%2?"onSubmitEditing":"onBlur"]();
      render();await Promise.resolve();
      values.length=start;
      assert.equal(picker().props.columns,count);
      assert.ok(tiles().every(tile=>tile.props.style.width===String(100/count)+"%"));
      assert.equal(timeline().props.agentId,target.id);
    }
    assert.deepEqual(saved.splice(0),[1,2,3,4,6,8,12]);
    picker();
    const start=slot;
    for(const invalid of ["","0","-3","2.5","2e3","9007199254740992"]){
      widgets()[1].props.onChangeText(invalid);
      widgets()[1].props.onBlur();
      assert.equal(widgets()[1].props.value,"12"); // Back to the current number.
    }
    values.length=start;
    widgets()[0].props.onPress();
    render();await Promise.resolve();
    values.length=start;
    // Pressing ＋ straight after typing counts from the typed number, saved once.
    widgets()[1].props.onChangeText("11");
    widgets()[3].props.onPointerDown();
    widgets()[1].props.onBlur();
    widgets()[3].props.onPress();
    render();await Promise.resolve();
    values.length=start;
    assert.deepEqual(saved.splice(0),[11,12]);
    wide=true;
    assert.equal(render().props.data.length,13);
    // Rows keep their place and cards their key, and the list is never rebuilt for a column count.
    assert.deepEqual(render().props.rows.map(row=>row.length),[12,1]);
    assert.deepEqual(render().props.rowKeys,["0","1"]);
    assert.equal(render().props.numColumns,undefined);
    assert.equal(render().key,null);
    assert.equal(tiles()[12].key,render().props.data[12].key);
    assert.equal(tiles()[12].props.style.width,String(100/12)+"%");
    wide=false;
    const modal=()=>root().props.children[1];
    const assertNoChat=node=>{
      if(Array.isArray(node)) return node.forEach(assertNoChat);
      if(!node?.props) return;
      assert.notEqual(node.type,modules["@getpaseo/plugin/client/ui"].AgentChat);
      assertNoChat(node.props.children);
    };
    const content=()=>modal().props.children.props.children;
    const controls=()=>cardAt().props.controls;
    const header=()=>dashboardHeader().props.children;
    const sort=()=>find(header(),"sort").props.children;
    const timeButton=sort().props.children[1];
    running=true;
    categories[1].props.onPress();
    assert.equal(render().props.data.length,0);
    // The order applies inside the chosen group and status; neither is reset.
    assert.equal(timeButton.props.onPress(),undefined);
    assert.equal(render().props.data.length,0);
    const chosenGroup=()=>find(header(),"groups").props.children.props.children[1].map(b=>b.props.accessibilityState.selected);
    assert.deepEqual(chosenGroup(),[false,true]);
    sort().props.children[0].props.onPress();
    assert.deepEqual(chosenGroup(),[false,true]);
    categories[0].props.onPress();
    filters[3].props.onPress();
    sort().props.children[1].props.onPress();
    assert.deepEqual(chosenGroup(),[true,false]);
    assert.deepEqual(render().props.data.map(w=>w.key),[second.key]);
    filters[0].props.onPress();
    assert.deepEqual(render().props.data.map(w=>w.key),[second.key,workspace.key]);
    sort().props.children[0].props.onPress();
    assert.deepEqual(chosenGroup(),[true,false]);
    assert.deepEqual(render().props.data.map(w=>w.key),[workspace.key,second.key]);
    sort().props.children[1].props.onPress();
    assert.equal(render().props.data.length,2);
    assert.equal(render().props.data[0].key,second.key);
    assert.equal(controls().completed,Date.parse("2026-12-28T10:00:00Z"));
    assert.equal(cardAt(1).props.controls.completed,Date.parse("2026-12-28T09:00:00Z"));
    assert.equal(sort().props.children[1].props.accessibilityState.selected,true);
    onCompleted({id:target.id,finished:Date.parse("2026-12-28T12:00:00Z")});
    sort().props.children[1].props.onPress();
    assert.equal(render().props.data[0].key,second.key);
    assert.equal(cardAt(1).props.controls.completed,Date.parse("2026-12-28T09:00:00Z"));
    await sort().props.children[2].props.onPress();
    assert.equal(render().props.data[0].key,workspace.key);
    assert.equal(controls().completed,Date.parse("2026-12-28T12:00:00Z"));
    // A completion missed while suspended is picked up from the RPC.
    reloaded=[{id:other.id,updated:updatedAt,finished:Date.parse("2026-12-28T13:00:00Z")}];
    await sort().props.children[2].props.onPress();
    assert.equal(render().props.data[0].key,second.key);
    const pendingRefresh=sort().props.children[2].props.onPress();
    sort().props.children[0].props.onPress();
    await pendingRefresh;
    assert.equal(sort().props.children[0].props.accessibilityState.selected,true);
    reloaded=undefined;
    running=true;
    assert.equal(render().props.data[0].key,workspace.key);
    // Dropping a card saves the sidebar's workspace order; 完了順 cannot be arranged.
    assert.equal(dragOptions.enabled,true);
    await dragOptions.drop({key:second.key,over:workspace.key,after:false});
    const [move]=moves.splice(0);
    assert.equal(move.kind,"workspace");
    assert.deepEqual(move.order.workspaces.projects.project,[second.key,workspace.key]);
    assert.equal(move.order.display.manualOrder,true);
    sort().props.children[1].props.onPress();
    render();
    assert.equal(dragOptions.enabled,false);
    sort().props.children[0].props.onPress();
    // A file link opens beside the cards, which stay; web links and unknown cards are left to Paseo.
    const outer=()=>{const children=root().props.children;return Array.isArray(children)?children[0]:children};
    const pane=()=>outer().props.children.find(n=>n?.type==="FilePane");
    render();
    assert.equal(linkClick("https://example.com",workspace.key,"left"),false);
    assert.equal(linkClick("page.html","elsewhere","left"),false);
    assert.equal(linkClick("page.html:3",workspace.key,"right"),true);
    const beforeLink=values.length;
    const resolver=outer().props.children.find(n=>typeof n?.type==="function"&&n.props.link);
    resolver.type(resolver.props);
    values.length=beforeLink;
    assert.deepEqual(pane().props.file,{path:"page.html",lineStart:3,workspaceId:workspace.id,directory:"",side:"left"});
    assert.equal(render().props.data.flat().length,2);
    pane().props.close();
    assert.equal(pane(),undefined);
    // Stars and pins show on the card and are switched there.
    const marksOnCard=()=>{const card=parts()[0].props.children[0];const row=card.type(card.props).props.children[1];
      return row.props.children.map(m=>m.type(m.props))};
    assert.deepEqual(marksOnCard().map(m=>m.props.testID),["card-star","card-pin"]);
    await marksOnCard()[0].props.onPress();
    assert.equal(marksOnCard()[0].props.testID,"card-star-on");
    assert.equal(marksOnCard()[0].props.children.props.children,"★");
    await marksOnCard()[0].props.onPress();
    // A starred project lights the same star; pressing it opens the menu instead of changing the whole project.
    await dock.marks.toggle("starred","projects","project");
    assert.equal(marksOnCard()[0].props.testID,"card-star-on");
    marksOnCard()[0].props.onPress();
    assert.equal(cardAt().props.controls.starred,false);
    assert.ok(modal());
    modal().props.close();
    await dock.marks.toggle("starred","projects","project");
    marksOnCard()[1].props.onPress();
    assert.deepEqual(changes.splice(0),[[workspace.key,true]]);
    controls().workspaceMenu();
    const dashboardSlots=values.length;
    const actions=modal().type(modal().props);
    assertNoChat(actions);
    const menu=actions.props.children.props.children;
    menu[1].props.onChangeText("  実験  ");
    await menu[2].props.onPress();
    values.length=dashboardSlots; // The modal unmounts, disposing its hooks.
    controls().workspaceMenu();
    await modal().type(modal().props).props.children.props.children[3].props.onPress();
    values.length=dashboardSlots;
    assert.deepEqual(changes.splice(0),[[workspace.key,"実験"],[workspace.key,true]]);
    // The folder on a card goes directly to the project-wide picker, including when ungrouped.
    const groupChip=()=>{
      const title=parts()[0].props.children[0];
      return find(title.type({...title.props,controls:{...title.props.controls,showGroupName:true}}),"card-group");
    };
    allGroups.props.onPress();
    delete doc.groups.membership.project;
    assert.equal(groupChip().props.accessibilityLabel,"グループに追加");
    groupChip().props.onPress();
    assert.equal(modal().props.groupsOnly,true);
    const groupMenu=modal().type(modal().props);
    assert.equal(groupMenu.props.title,"プロジェクトの移動先");
    dock.moveProject=async(key,id)=>{assert.equal(key,"project");doc.groups.membership[key]=id;return true};
    await find(groupMenu,"group-choice-other").props.onPress();
    values.length=dashboardSlots;
    assert.equal(groupChip().props.children[1].props.children,"業務");
    groupChip().props.onPress();
    assert.equal(find(modal().type(modal().props),"group-choice-other").props.disabled,true);
    modal().props.close();
    values.length=dashboardSlots;
    doc.groups.membership.project="home";
    categories[0].props.onPress();
    const option=find(parts(),"card-tabs").props.children[0].props.children[0];
    const tab=option.type(option.props);
    assert.equal(tab.props.onLongPress,undefined);
    let picks=0,opens=0;
    const probe=option.type({...option.props,pick:()=>picks++,controls:{...option.props.controls,editTab:()=>opens++}});
    probe.props.onPress();
    probe.props.onPress();
    probe.props.onContextMenu({preventDefault(){},nativeEvent:{button:2,pointerType:"touch"}});
    assert.deepEqual([picks,opens],[2,0]);
    tab.props.onContextMenu({preventDefault(){},nativeEvent:{button:2,pointerType:"mouse"}});
    const arrows=content()[5].props.children;
    assert.equal(arrows[0].props.disabled,true);
    await arrows[1].props.onPress();
    assert.deepEqual(cardAt().props.sessions.map(r=>r.id),["0","agent"]);
    assert.equal(timeline().props.agentId,target.id);
    cardAt().props.controls.reorder("agent","0");
    await Promise.resolve();
    assert.deepEqual(cardAt().props.sessions.map(r=>r.id),["agent","0"]);
    tab.props.onContextMenu({preventDefault(){},nativeEvent:{button:2}});
    assertNoChat(modal());
    content()[1].props.onChangeText("編集長");
    await content()[2].props.onPress();
    assert.equal(controls().prefs.aliases[target.key],"編集長");
    // Search: tab names count, the chosen group stays, and hidden cards are found.
    const searchFor=text=>find(header(),"search").props.children.props.search(text);
    searchFor(" 編集 ");
    assert.deepEqual(render().props.data.map(w=>w.key),[workspace.key]);
    await dock.marks.toggle("hidden","workspaces",workspace.key);
    assert.equal(render().props.data.length,1);
    categories[1].props.onPress();
    assert.equal(render().props.data.length,0);
    const everywhere=header().find(x=>x?.props?.children?.props?.children==="すべてのグループから探す（1件）");
    everywhere.props.onPress();
    assert.equal(render().props.data.length,1);
    searchFor("見つからない");
    assert.equal(render().props.data.length,0);
    searchFor("");
    assert.equal(render().props.data.length,1);
    await dock.marks.toggle("hidden","workspaces",workspace.key);
    assert.equal(render().props.data.length,2);
    tab.props.onContextMenu({preventDefault(){},nativeEvent:{button:2}});
    await content()[4].props.onPress();
    assert.equal(cardAt().props.sessions.length,1);
    assert.equal(prefs.columns,12);
    await cardAt().props.controls.toggleCard();
    assert.equal(render().props.data.length,1);
    const manage=find(header(),"manage");
    assert.equal(manage.props.accessibilityLabel,"非表示の項目（2）");
    searchFor("見つからない");
    categories[1].props.onPress();
    manage.props.onPress();
    const hiddenList=(overrides={})=>{
      const view=modal();
      return view.type({...view.props,...overrides});
    };
    const listSlots=values.length;
    const hiddenListView=hiddenList();
    assertNoChat(hiddenListView);
    assert.equal(render().props.data.length,0);
    assert.deepEqual(chosenGroup(),[false,true]);
    assert.deepEqual(modal().props.cards,[workspace]);
    assert.deepEqual(modal().props.tabs,[target]);
    const showCard="restore-card-"+workspace.key,showTab="restore-tab-"+target.key;
    assert.equal(find(hiddenListView,showCard).props.children[1].props.children,"再表示");
    assert.equal(find(hiddenListView,"restore-card-"+second.key),undefined);
    assert.equal(find(hiddenListView,"restore-all-tabs"),undefined);
    await find(hiddenList({save:async()=>false}),showTab).props.onPress();
    assert.equal(hiddenList().props.title,"非表示の項目（2）");
    assert.ok(find(hiddenList(),showTab));
    await find(hiddenList(),showTab).props.onPress();
    assert.equal(prefs.hiddenTabs.length,0);
    assert.deepEqual(doc.marks.hidden.workspaces,[workspace.key]);
    assert.equal(hiddenList().props.title,"非表示の項目（1）");
    assert.equal(find(hiddenList(),showTab),undefined);
    await find(hiddenList(),showCard).props.onPress();
    assert.deepEqual(doc.marks.hidden.workspaces,[]);
    assert.equal(hiddenList().props.title,"非表示の項目（0）");
    assert.equal(hiddenList().props.children.props.children[0].props.children,"非表示の項目はありません。");
    find(hiddenList(),"hidden-done").props.onPress();
    values.length=listSlots;
    assert.deepEqual(chosenGroup(),[false,true]);
    allGroups.props.onPress();
    assert.equal(render().props.data.length,0);
    searchFor("");
    assert.equal(render().props.data.length,2);
    prefs.hiddenTabs=[target.key,other.key];
    find(header(),"manage").props.onPress();
    await find(hiddenList(),"restore-all-tabs").props.onPress();
    assert.deepEqual(prefs.hiddenTabs,[]);
    modal().props.close();
    saved.length=0;
    prefs={};values.length=0;
  }
  const opened = [];
  for (const key of ["sidebar","pill"]) {
    const button = items.get(key).Component({openScreen:input=>opened.push(input.screenId)});
    if(key==="pill") assert.equal(button.props.label,"GroupDock");
    button.props.onPress();
  }
  assert.deepEqual(opened,[items.get("main").id,items.get("main").id]);
  cleanup();
  assert.equal(items.size,0);
});

/** Loads a client module with stand-ins for what it imports. */
function load(path,modules){
  const {outputText}=ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}});
  const exports={};
  const element=(type,props)=>({type,props});
  const runtime={"react/jsx-runtime":{jsx:element,jsxs:element,Fragment:"Fragment"}};
  new Function("require","exports",outputText)(id=>modules[id]??runtime[id]??{},exports);
  return exports;
}

test("a card can retry Chat Finder on its own host after the plugin starts late",async()=>{
  const Finder=()=>null;
  const requests=[];
  let available=false,query;
  const result={refetch:()=>{query=result.queryFn().then(value=>{result.data=value});return query}};
  const {FinderPane}=load("../client/dashboard/finder-pane.tsx",{
    "../i18n":{useT:()=>ja},"./side-pane":{SidePane:"SidePane"},
    "react-native":{View:"View",Text:"Text",Pressable:"Pressable"},
    "@tanstack/react-query":{useQuery:({queryFn})=>{result.queryFn=queryFn;return result}},
    "./chat-finder":{findChatFinder:async(id,host)=>{requests.push([id,host]);return available?Finder:null}}
  });
  const openChat=()=>{};
  const panel=()=>FinderPane({finding:{ref:{id:"test",hostId:"remote"},name:"例",side:"right"},theme:{colors:{}},openChat});
  panel();
  await result.refetch();
  const [message,retry]=panel().props.children.props.children;
  assert.match(message.props.children,/Chat Finder/);
  assert.equal(retry.props.testID,"finder-retry");
  available=true;
  retry.props.onPress();
  await query;
  const child=panel().props.children;
  assert.equal(child.type,Finder);
  assert.equal(child.props.agentId,"test");
  assert.equal(child.props.hostId,"remote");
  assert.equal(child.props.openChat,openChat);
  assert.deepEqual(requests,[["test","remote"],["test","remote"]]);
});

test("time to a usage reset: minutes under an hour, never zero hours, past times without a countdown",()=>{
  const {resetText}=load("../client/dashboard/usage.tsx",{react:{default:React},"../i18n":{}});
  const now=Date.parse("2026-12-29T03:00:00Z");
  const left=ms=>resetText(new Date(now+ms).toISOString(),ja,"ja-JP",now).split(" · ")[0];
  const minute=60000,hour=60*minute;
  assert.equal(left(20*minute),"20分後にリセット");
  assert.equal(left(29*minute+59000),"30分後にリセット");
  assert.equal(left(1000),"1分後にリセット");
  assert.equal(left(59*minute),"59分後にリセット");
  assert.equal(left(59*minute+30000),"1時間後にリセット");
  assert.equal(left(90*minute),"2時間後にリセット");
  assert.equal(left(24*hour),"1日後にリセット");
  assert.equal(left(50*hour),"2日2時間後にリセット");
  // Already reset, or a time that cannot be read: the time alone.
  assert.match(left(0),/^リセット /);
  assert.match(left(-20*minute),/^リセット /);
  assert.match(resetText("soon",ja,"ja-JP",now),/^リセット /);
});

test("a new workspace that never shows in the list is still opened, and the add dialog is released",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  // A small stand-in for React's hooks: state by call order, effects run after each render with their cleanups.
  const values=[];let slot=0,effects=[];
  const useState=initial=>{const i=slot++;if(!(i in values))values[i]=initial;return [values[i],v=>{values[i]=v}]};
  const useEffect=(run,deps)=>{
    const i=slot++,old=values[i];
    if(old&&deps.every((d,j)=>Object.is(d,old.deps[j])))return;
    effects.push(()=>{old?.stop?.();values[i]={deps,stop:run()}});
  };
  const shown=[];
  const {NewWorkspace}=load("../client/dashboard/create.tsx",{
    react:{default:React,useState,useEffect,useMemo:fn=>fn(),useRef:v=>useState({current:v})[0]},
    "@getpaseo/plugin/client":{useProjects:()=>[]},"@getpaseo/plugin/client/ui":{useToast:()=>({show:text=>shown.push(text)})},
    "../../shared/groups":{groupOfProject:()=>null,sortByProjectOrder:list=>list},"../group-add":{GroupAddModal:"GroupAddModal"},
    "../i18n":{useT:()=>ja}});
  for(const groupId of [null,"g"]){
    values.length=0;shown.length=0;
    const calls=[];
    let listed=[];
    const render=()=>{
      slot=0;effects=[];
      // The screen hands over new functions on every render; the wait must not start again with them.
      const view=NewWorkspace({group:null,order:{data:{groups:{projectOrder:[]}},moveProject:async()=>true},groups:listed,theme:{},
        open:id=>calls.push("open "+id),pick(){},close:()=>calls.push("close")});
      effects.forEach(run=>run());
      return view;
    };
    render().props.onCreated({groupId,workspaceId:"w9",projectId:null});
    assert.equal(render().props.open,false);
    t.mock.timers.tick(3000);
    render();
    t.mock.timers.tick(1999);
    assert.deepEqual(calls,[]);
    t.mock.timers.tick(1);
    assert.deepEqual(calls,["close","open w9"]);
    // Its project never joined the group it was created from.
    assert.deepEqual(shown,groupId?[ja("groupAdd.moveFailed")]:[]);
    // Listed in time: opened once, and the wait is over.
    values.length=0;calls.length=0;
    render().props.onCreated({groupId:null,workspaceId:"w9",projectId:null});
    render();
    listed=[{key:"p",title:"p",items:[{id:"w9"}]}];
    render();
    assert.deepEqual(calls,["close","open w9"]);
  }
});
