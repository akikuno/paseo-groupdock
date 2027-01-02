import React, {useEffect, useMemo, useRef, useState, useSyncExternalStore} from "react";
import {AppState, Pressable, Text, View, type FlatList as NativeFlatList, type ScrollView as NativeScrollView} from "react-native";
import {CARD_ID,IS_WEB,clearSettingsVisit,labelCloseButton,onCardLink,openHostSettings,openHostUsage,useStyleSheet} from "../web";
import {GroupEditorModal} from "../group-editor";
import {WorkspaceActionsModal} from "../workspace-actions";
import {matchesSearch,normalizeQuery} from "../../shared/filters";
import {NewInProject,NewWorkspace} from "./create";
import {StartChat} from "./start-chat";
import {CardBar,CardJump,CardMenu,CardPager,Dismiss,useTyping} from "./phone";
import {cardAt} from "./card-at";
import {SearchField} from "./search";
import {UsageModal,meterColor} from "./usage";
import {FilePane,type OpenFile} from "./file-pane";
import {onlyDownloads,parseFileLink} from "./file-link";
import {downloadQueue} from "./download";
import {DownloadNotice} from "./download-notice";
import {useLook} from "./reader";
import {FinderPane,type Finding} from "./finder-pane";
import {DragLabel,DropBar,useCardDrag} from "./drag";
import {useLocale,useT} from "../i18n";
import {STAR_COLOR} from "../mark-buttons";
import {useSaveOrTell} from "../marks";
import {useAgent, useAgents, useHosts, useWorkspaces, useWorkspace, usePaseo, type PluginClientContext,type ProjectRef,
  type PluginScreenProps, type PluginSidebarItemProps} from "@getpaseo/plugin/client";
// Paseo's own ScrollView keeps a sideways swipe on a strip from opening the sidebar; the one of React Native does not.
import {FlatList, Icon, Modal, ScrollView, TextInput, ComposerPill, SidebarRow, useToast} from "@getpaseo/plugin/client/ui";
import {rank, percent, statusFilter, statusLabel} from "./status";
import {useRpc,useSettings,useSubscription} from "@getpaseo/plugin/client";
import {defineSettings} from "@getpaseo/plugin";
import {z} from "zod";
import {useQuery} from "@tanstack/react-query";
import {weeklyUsage} from "../../shared/dashboard/usage";
import {bindTab,isMainConversation,moveTab,tabOrder,tabStore} from "./tabs";
import {createChatQueue} from "./chat-queue";
import {DeferredChat,type ChatQueue} from "./deferred-chat";
import {completions,summaries} from "../../shared/dashboard/summary";
import {upcoming} from "../../shared/dashboard/schedules";

function subscribeToAppState(notify:()=>void){
  const subscription=AppState.addEventListener("change",notify);
  return ()=>subscription.remove();
}
function useForeground(){
  return useSyncExternalStore(subscribeToAppState,()=>AppState.currentState!=="background");
}
import {useGroupDock} from "./groupdock";
import {SORTERS,byPinnedAt} from "../../shared/workspace-sort";
import type {ViewProps} from "react-native";
import {categoriesInOrder,freezeOrder,planMove,positions,hiddenKeys,groupColor,categoryFor,workspaceRows} from "./order";
import type {Order} from "../../shared/dashboard/order";
type Ref = Exclude<Parameters<typeof useAgent>[0],string>;
const layoutSettings=defineSettings({id:"tile-layout",scope:"device",version:1,
  schema:z.object({columns:z.number().int().min(1).optional(),hiddenTabs:z.array(z.string()).optional(),
    tabOrder:z.record(z.string(),z.array(z.string())).optional(),
    aliases:z.record(z.string(),z.string()).optional(),
    /** Part of the screen for a file or Chat Finder beside the cards; null for the usual half. */
    paneShare:z.number().min(0).max(1).nullable().optional()})});

type WorkspaceRef=Exclude<Parameters<typeof useWorkspace>[0],string>;
type Colors=PluginScreenProps["theme"]["colors"];
const filters=[
  {id:0,label:"cards.all",detail:"cards.allStates"},{id:2,label:"statusSection.working",detail:"cards.working"},{id:1,label:"cards.error"},
  {id:3,label:"statusSection.done",detail:"cards.idleDetail"}
] as const;
// A failing host chat should not take down the other workspaces.
class ChatBoundary extends React.Component<{children:React.ReactNode,c:Colors,message:string},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed) return this.props.children;
    return <Text style={{padding:16,color:this.props.c.foregroundMuted}}>
      {this.props.message}
    </Text>;
  }
}
// Everything of a card around its conversation, with the paddings of the grid.
const CARD_CHROME=136;
// Paseo sets link styles inline and only underlines on hover. Tint the surrounding
// text colour so the same rule follows light and dark themes without a re-render.
const CHAT_LINK='[data-testid="groupdock-chat"] a[href]:not([contenteditable="true"] *)';
const CHAT_LINK_CSS=`
${CHAT_LINK} {
  color: color-mix(in srgb, currentColor 45%, #087fff) !important;
  text-decoration-line: underline !important;
  text-decoration-color: currentColor !important;
  text-underline-offset: 0.18em;
}
${CHAT_LINK} :is(span, strong, em, code) { color: inherit !important; }
${CHAT_LINK}:is(:hover, :focus-visible) { text-decoration-thickness: 2px !important; }
`;
const viewability={itemVisiblePercentThreshold:1};
type Prefs=z.output<typeof layoutSettings.schema>;
type Controls={
  chooseGroup:()=>void,showGroupName:boolean,groups:Order["groups"],
  queue:ChatQueue,row:number,index:number,starred:boolean,projectStarred:boolean,
  toggleStar:()=>void,setPinned:(on:boolean)=>void,drag:{row:ViewProps,grip:React.ReactNode},
  usage:number|null,completed?:number,prefs:Prefs,editTab:(ref:Ref,title:string)=>void,
  toggleCard:()=>void, hidden:boolean, touch:boolean, chatHeight:number, find:(ref:Ref,name:string)=>void, workspaceMenu:()=>void, engage:()=>void,
  chatTouch:(active:boolean)=>void,
  reorder:(from:string,to:string)=>void,
  /** Phone: the card fills the screen, and this puts the way to the other cards around its address. */
  bar?:(address?:React.ReactNode)=>React.ReactNode, /** Leaves the whole card to the conversation. */typing:boolean, jumping:boolean, stopJump:()=>void,
  /** Phone: mounted beside the card on the screen, not seen yet. */
  aside:boolean,
  /** Shows a conversation just started in this card. Absent for a workspace of another host. */
  started?:(agentId:string)=>void
};
function Option({item,current,pick,c,controls,placed,scope}:{item:Ref,current:boolean,pick:(r:Ref)=>void,c:Colors,controls:Controls,placed?:(x:number)=>void,scope?:object}){
  const t=useT();
  const agent=useAgent(item);
  const title=agent?.title||t("cards.untitled");
  const shown=controls.prefs.aliases?.[item.key]||title;
  const open=()=>controls.editTab(item,title);
  const context={onContextMenu:(event:{preventDefault:()=>void,nativeEvent?:{button?:number,pointerType?:string}})=>{
    event.preventDefault();
    // Mobile browsers can synthesize a context menu after a long touch.
    if(event.nativeEvent?.button===2 && event.nativeEvent.pointerType!=="touch")open();
  }};
  return <Pressable {...context} ref={node=>{if(scope)bindTab(node,scope,item.id,controls.reorder)}} accessibilityRole="button" accessibilityState={{selected:current}} onLayout={event=>placed?.(event.nativeEvent.layout.x)}
    onPress={()=>pick(item)}
    style={{maxWidth:185,paddingHorizontal:8,justifyContent:"center",height:controls.touch?42:30,borderBottomWidth:2,borderBottomColor:current?c.foreground:c.border}}>
    <Text numberOfLines={1} style={{fontSize:13,color:current?c.foreground:c.foregroundMuted,fontWeight:current?"600":"400"}}>
      {shown}
    </Text>
  </Pressable>;
}
function IconButton({name,label,press,touch,c}:{name:string,label:string,press:()=>void,touch:boolean,c:Colors}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press}
    style={{width:touch?40:28,height:touch?42:28,alignItems:"center",justifyContent:"center"}}>
    <Icon name={name} size={touch?18:15} color={c.foregroundMuted}/>
  </Pressable>;
}
// Same signs as in the sidebar: an outline while off, a coloured star or pin on a chip while on.
function MarkButton({kind,on,press,touch,c}:{kind:"star"|"pin",on:boolean,press:()=>void,touch:boolean,c:Colors}){
  const t=useT();
  const label=kind==="star"?(on?t("cards.starOff"):t("cards.starOn")):on?t("cards.pinOff"):t("cards.pinOn");
  return <Pressable testID={`card-${kind}${on?"-on":""}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:on}} onPress={press}
    style={{width:touch?34:26,height:touch?34:24,borderRadius:6,alignItems:"center",justifyContent:"center",backgroundColor:on?c.surface2:"transparent"}}>
    {on?<Text style={{color:STAR_COLOR,fontSize:kind==="star"?(touch?19:16):touch?15:12}}>{kind==="star"?"★":"📌"}</Text>
      :<Icon name={kind==="star"?"Star":"Pin"} size={14} color={c.foregroundMuted}/>}
  </Pressable>;
}
// Project › workspace (the tabs below name the conversation), status, open and hide.
function CardTitle({controls,c,name,pinned,project,projectKey,open,openLabel,children}:{
  projectKey?:string,
  controls:Controls,c:Colors,name?:string|null,pinned:boolean,project?:string|null,open?:()=>void,openLabel:string,children?:React.ReactNode
}){
  const t=useT();
  const {touch}=controls;
  const {row,grip}=controls.drag;
  // A phone has no room for buttons that are off; the menu behind the name sets them there.
  const mark=(kind:"star"|"pin",on:boolean,press:()=>void)=>(on||!touch) && <MarkButton kind={kind} on={on} press={press} touch={touch} c={c}/>;
  // The star stands before the whole address, so it also shows the project's. That one covers other cards too: the menu switches it.
  const byProject=controls.projectStarred;
  const group=categoryFor(controls.groups,projectKey,c.foregroundMuted);
  const groupLabel=group?.name??t("cards.addToGroup");
  const groupButton=!!projectKey && <Pressable testID="card-group" accessibilityRole="button"
    accessibilityLabel={group?t("cards.group")+" · "+group.name+" · "+t("common.moveToGroup"):groupLabel}
    onPress={controls.chooseGroup}
    style={{flexDirection:"row",alignItems:"center",justifyContent:"center",alignSelf:"center",gap:4,
      height:touch?40:26,width:controls.showGroupName?undefined:touch?36:26,maxWidth:146,paddingHorizontal:6,
      backgroundColor:c.surface2,borderRadius:6,overflow:"hidden"}}>
    <Icon name={group?"Folder":"FolderPlus"} size={touch?16:14} color={group?.color??c.foregroundMuted}/>
    {controls.showGroupName && <Text numberOfLines={1} ellipsizeMode="tail" style={{flexShrink:1,minWidth:0,color:c.foreground,fontSize:12}}>{groupLabel}</Text>}
    {controls.showGroupName && <Icon name="ChevronDown" size={12} color={c.foregroundMuted}/>}
  </Pressable>;
  // On native, shrinking several rows by their intrinsic text widths can push the buttons off the card.
  // Give the workspace what remains after the project and state, even for an unbroken name.
  const labels=<>
    {!!project && project!==name && <Text testID="card-project" numberOfLines={1} ellipsizeMode="tail"
      style={{maxWidth:touch?"30%":undefined,flexShrink:touch?0:3,minWidth:0,color:c.foregroundMuted,fontSize:13}}>{project} ›</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={t("cards.manageWorkspace")} onPress={controls.workspaceMenu}
      style={{flex:touch?1:undefined,flexShrink:1,minWidth:0,overflow:touch?"hidden":undefined,flexDirection:"row",gap:3,height:touch?42:28,alignItems:"center"}}>
      <Text numberOfLines={1} ellipsizeMode="tail" style={{flexShrink:1,minWidth:0,color:c.foreground,fontSize:15,fontWeight:"700"}}>{name}</Text>
      <View style={{flexShrink:0}}><Icon name="ChevronDown" size={14} color={c.foregroundMuted}/></View>
    </Pressable>
    {!touch && groupButton}
    {!touch && <View style={{flex:1}}/>}
    {children}
  </>;
  return <View testID="card-title" {...row} style={[{flexDirection:"row",alignItems:"center",gap:touch?4:6},
    touch&&{flexWrap:"wrap",overflow:"hidden"},row.style]}>
    {grip}
    <View style={{flexDirection:"row",gap:2}}>
      {mark("star",controls.starred||byProject,byProject?controls.workspaceMenu:controls.toggleStar)}
      {mark("pin",pinned,()=>controls.setPinned(!pinned))}
    </View>
    {/* Leave room for the menu arrow. On very narrow cards the action buttons can move to the next line. */}
    {touch?<View testID="card-labels" style={{flexDirection:"row",alignItems:"center",gap:4,
      flexGrow:1,flexBasis:112,maxWidth:"100%",overflow:"hidden"}}>{labels}</View>:labels}
    <View style={{flexDirection:"row",marginLeft:touch?"auto":undefined,maxWidth:"100%",flexWrap:"wrap"}}>
      {touch && groupButton}
      {open && <IconButton name="ArrowUpRight" label={openLabel} press={open} touch={touch} c={c}/>}
      <IconButton name={controls.hidden?"Eye":"EyeOff"} label={controls.hidden?t("cards.showCard"):t("cards.hideCard")}
        press={controls.toggleCard} touch={touch} c={c}/>
    </View>
  </View>;
}
function EmptyWorkspace({item,c,navigation,controls}:{
  item:WorkspaceRef,c:Colors,navigation:PluginScreenProps["navigation"],controls:Controls
}){
  const t=useT();
  const w=useWorkspace(item);
  return <CardTitle controls={controls} c={c} name={w?.title||w?.name} pinned={!!w?.pinnedAt} project={w?.projectDisplayName} projectKey={w?.project?.key}
    openLabel={t("cards.openWorkspace")} open={navigation && (()=>navigation.openWorkspace({workspaceId:item.id,serverId:item.hostId}))}/>;
}
/** The dot of a conversation's state, as in the title of its card. */
function StateDot({state,c}:{state:number,c:Colors}){
  const color=state===0?c.statusWarning:state===1?c.statusDanger:state===2||state===3?c.accent:c.foregroundMuted;
  return <View style={{width:8,height:8,borderRadius:4,borderWidth:1.5,borderColor:color,backgroundColor:state<=2||state===4?color:"transparent"}}/>;
}
function ChatChoice({item,current,pick,c,controls}:{item:Ref,current:boolean,pick:()=>void,c:Colors,controls:Controls}){
  const t=useT();
  const a=useAgent(item);
  if(!a)return null;
  const state=rank(a);
  const name=controls.prefs.aliases?.[item.key]||a.title||t("cards.untitled");
  return <Pressable accessibilityRole="menuitem" accessibilityLabel={`${name}, ${t(statusLabel(state))}`} accessibilityState={{selected:current}} onPress={pick}
    style={{minHeight:controls.touch?46:30,flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:10,backgroundColor:current?c.surface2:"transparent"}}>
    <StateDot state={state} c={c}/>
    <Text numberOfLines={1} style={{flex:1,color:c.foreground,fontSize:13,fontWeight:current?"600":"400"}}>{name}</Text>
    {current && <Icon name="Check" size={14} color={c.foreground}/>}
  </Pressable>;
}
/** The conversations of a card, above its address. It stays in the card and leaves the conversation behind it mounted. */
function ChatList({sessions,target,pick,start,close,c,controls}:{
  sessions:readonly Ref[],target:Ref,pick:(r:Ref)=>void,start?:()=>void,close:()=>void,c:Colors,controls:Controls
}){
  const t=useT();
  const {touch}=controls;
  return <CardMenu testID="card-chats" c={c} touch={touch} height={controls.chatHeight-40} close={close}
    footer={start && <Pressable accessibilityRole="menuitem" onPress={()=>{close();start()}}
      style={{minHeight:touch?46:30,flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:8,borderTopWidth:1,borderTopColor:c.border}}>
      <Icon name="Plus" size={14} color={c.foregroundMuted}/>
      <Text style={{color:c.foreground,fontSize:13}}>{t("cards.startChat")}</Text>
    </Pressable>}>
    {sessions.map(r=><ChatChoice key={r.key} item={r} current={r.key===target.key} c={c} controls={controls} pick={()=>{close();pick(r)}}/>)}
  </CardMenu>;
}
const shortTime=(time:number,locale:string)=>
  new Date(time).toLocaleString(locale,{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
function Card({controls,workspace,sessions,pick,target,navigation,next,c}:{
  controls:Controls,workspace:WorkspaceRef,sessions:readonly Ref[],pick:(r:Ref)=>void,
  c:Colors,target:Ref,navigation:PluginScreenProps["navigation"],next?:number
}) {
  const t=useT();
  const locale=useLocale();
  const a = useAgent(target);
  const w = useWorkspace(a?.workspace ?? "");
  const usage=controls.usage;
  const [starting,setStarting]=useState(false);
  const [listing,setListing]=useState(false);
  // One list at a time: this one or that of the cards.
  useEffect(()=>{if(controls.jumping)setListing(false)},[controls.jumping]);
  // Bring the shown conversation's tab into view: a new one is the last of possibly many.
  const strip=useRef<NativeScrollView>(null);
  const places=useRef(new Map<string,number>());
  const reveal=(key:string)=>{
    const x=places.current.get(key);
    if(x!==undefined)strip.current?.scrollTo({x:Math.max(0,x-24),animated:false});
  };
  useEffect(()=>reveal(target.key),[target.key]);
  if (!a) return null;
  const i = rank(a,next);
  const muted=c.foregroundMuted;
  const category=categoryFor(controls.groups,w?.project?.key,muted);
  const project = w?.projectDisplayName || w?.name || a.cwd.split(/[\\/]/).pop();
  const workspaceName=w?.title||w?.name;
  const address=project && workspaceName && project!==workspaceName
    ?project+" › "+workspaceName:workspaceName||project;
  const {touch}=controls;
  const place=<Pressable testID="card-address" accessibilityRole="button" accessibilityLabel={t("cards.switchChat")} accessibilityState={{expanded:listing}} onPress={()=>{controls.stopJump();setListing(!listing)}}
    style={{flexDirection:"row",alignItems:"center",gap:6,minHeight:controls.bar?46:touch?36:22}}>
    <Text numberOfLines={1} style={{flexShrink:0,maxWidth:"60%",fontSize:12,fontWeight:"600",color:c.foreground}}>{address}</Text>
    <Text numberOfLines={1} style={{flexShrink:1,minWidth:0,fontSize:12,color:muted}}>› {controls.prefs.aliases?.[target.key]||a.title||t("cards.untitled")}</Text>
    <View style={{flexShrink:0}}><Icon name="ChevronsUpDown" size={12} color={muted}/></View>
  </Pressable>;
  return <View style={{flexGrow:1,...(controls.bar?{flexShrink:1,flexBasis:0,minHeight:0}:null),minWidth:0,backgroundColor:c.surface0,
    borderRadius:6,paddingHorizontal:10,paddingVertical:6,gap:4,borderWidth:category?.color?2:1,borderColor:category?.color??c.border}}>
    {/* Hidden, not removed: tabs keep their place. */}
    <View testID="card-head" style={{gap:4,display:controls.typing?"none":"flex"}}>
    <CardTitle controls={controls} c={c} name={workspaceName||project} pinned={!!w?.pinnedAt} projectKey={w?.project?.key}
      project={project} openLabel={t("cards.openSession")} open={navigation && (()=>navigation.openAgent({agentId:a.id,serverId:a.hostId}))}>
      <View style={{flexShrink:1,minWidth:touch?13:8,maxWidth:touch?"28%":undefined,overflow:touch?"hidden":undefined,
        flexDirection:"row",alignItems:"center",gap:5}}>
        <StateDot state={i} c={c}/>
        <Text numberOfLines={1} ellipsizeMode="tail" style={{flexShrink:1,minWidth:0,color:i>=5?muted:c.foreground,fontSize:13,fontWeight:"600"}}>{t(statusLabel(i))}</Text>
      </View>
    </CardTitle>
    <View testID="card-tabs" style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:4,minWidth:0}}>
      <ScrollView ref={strip} horizontal nestedScrollEnabled keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
        style={{height:touch?42:30,flex:1,minWidth:56}}>
        {sessions.map(r=><Option controls={controls} scope={sessions.length>1?strip:undefined} key={r.key} item={r} current={r.key===target.key} c={c} pick={pick}
          placed={x=>{places.current.set(r.key,x);if(r.key===target.key)reveal(r.key)}}/>)}
      </ScrollView>
      {controls.started && <IconButton name="Plus" label={t("cards.startChat")} press={()=>setStarting(!starting)} touch={touch} c={c}/>}
      {!!(next||controls.completed) && <Text numberOfLines={1} style={{flexShrink:1,color:muted,fontSize:12}}>
        {next?t("cards.next",{time:shortTime(next,locale)}):t("cards.finished",{time:shortTime(controls.completed!,locale)})}
      </Text>}
      {usage!=null && <View accessible accessibilityLabel={t("cards.context",{percent:usage})} style={{flexDirection:"row",alignItems:"center",gap:5}}>
        <View style={{width:36,height:4,borderRadius:2,backgroundColor:c.surface2}}>
          <View style={{height:4,borderRadius:2,width:`${Math.min(100,usage)}%`,backgroundColor:usage>=85?c.statusWarning:muted}}/>
        </View>
        <Text style={{color:muted,fontSize:12}}>{usage}%</Text>
      </View>}
      <Pressable testID="card-history" accessibilityRole="button" accessibilityLabel={t("cards.find")}
        onPress={()=>controls.find(target,controls.prefs.aliases?.[target.key]||a.title||t("cards.untitled"))}
        style={{height:touch?40:28,paddingHorizontal:7,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4,
          borderRadius:6,backgroundColor:c.surface2}}>
        <Icon name="Search" size={touch?17:14} color={c.foreground}/>
        <Text numberOfLines={1} style={{fontSize:12,fontWeight:"500",color:c.foreground}}>{t("cards.findShort")}</Text>
      </Pressable>
      <IconButton name="Ellipsis" label={t("cards.manageTab")} press={()=>controls.editTab(target,a.title||t("cards.untitled"))} touch={touch} c={c}/>
    </View>
    </View>
    {starting && controls.started && <StartChat workspace={workspace} colors={c} touch={touch} started={controls.started} close={()=>setStarting(false)}/>}
    {listing && <ChatList sessions={sessions} target={target} pick={pick} c={c} controls={controls}
      start={controls.started && (()=>setStarting(true))} close={()=>setListing(false)}/>}
    {/* Keep the host composer in the screen's provider tree. It owns IME,
        draft, dictation and sending. Native keyboard translation needs room. */}
    <View testID="groupdock-chat" onTouchStart={()=>{controls.chatTouch(true);controls.engage()}} onPointerDown={controls.engage}
      onTouchEnd={event=>{if(!event.nativeEvent.touches.length)controls.chatTouch(false)}}
      onTouchCancel={()=>controls.chatTouch(false)}
      style={{...(controls.bar?{flex:1,minHeight:0}:{height:controls.chatHeight,flexShrink:0}),overflow:"hidden",backgroundColor:c.surface0,
        borderTopWidth:1,borderColor:c.border}}>
      <ChatBoundary key={target.key} c={c} message={t("cards.chatFailed")}>
        <DeferredChat queue={controls.queue} row={controls.row} index={controls.index} hostId={target.hostId} agentId={target.id} muted={muted} preview={controls.aside&&a.requiresAttention} inList={!controls.bar}/>
      </ChatBoundary>
    </View>
    {controls.bar?<View style={{display:controls.typing?"none":"flex"}}>{controls.bar(place)}</View>:place}
  </View>;
}

/** Resolves a pressed link against its workspace's directory, on the side away from its card. */
function LinkedFile({link,open}:{link:{ref:WorkspaceRef,href:string,side:"left"|"right"},open:(file:OpenFile|null)=>void}){
  const w=useWorkspace(link.ref);
  const directory=w?.directory;
  useEffect(()=>{
    const parsed=parseFileLink(link.href);
    open(parsed&&{...parsed,workspaceId:link.ref.id,directory:directory??"",side:link.side==="right"?"left":"right"});
  },[link,directory]);
  return null;
}

function HeldLabel({item,...rest}:{item:WorkspaceRef}&Omit<React.ComponentProps<typeof DragLabel>,"name">){
  const w=useWorkspace(item);
  return <DragLabel {...rest} name={w?.title||w?.name||""}/>;
}

function WorkspaceActions({item,c,close,dock,more,create,groupsOnly,newGroup}:{
  groupsOnly:boolean,newGroup:()=>void,
  item:WorkspaceRef,c:Colors,close:()=>void,dock:ReturnType<typeof useGroupDock>,more:()=>void,create:(project:ProjectRef)=>void
}){
  const t=useT();
  const w=useWorkspace(item);
  const api=usePaseo();
  const initial=useRef(w?.title??w?.name??"");
  const name=useRef(initial.current);
  const busy=useRef(false);
  const [pending,setPending]=useState(false);
  const [failed,setFailed]=useState(false);
  type Action="title"|"pin"|"star"|"projectStar"|{group:string|null};
  const project=w?.project?.key;
  const current=project?dock.data.groups.membership[project]??null:null;
  async function save(action:Action){
    if(!w||busy.current)return;
    busy.current=true;
    setPending(true);setFailed(false);
    try{
      const handle=api.workspaces.ref(item);
      if(action==="pin")await handle.setPinned(!w.pinnedAt);
      else if(action==="title")await handle.setTitle(name.current.trim()||null);
      else {
        const ok=action==="star"?await dock.marks.toggle("starred","workspaces",item.key)
          :project && (action==="projectStar"?await dock.marks.toggle("starred","projects",project)
            :await dock.moveProject(project,action.group));
        if(!ok)throw new Error("GroupDock update failed");
      }
      close();
    }catch{
      setFailed(true);setPending(false);busy.current=false;
    }
  }
  const button=(label:string,action:Action|(()=>void))=>
    <Pressable accessibilityRole="button" disabled={pending||!w} onPress={()=>typeof action==="function"?action():save(action)}
      style={{padding:14,backgroundColor:c.surface2,borderRadius:6}}>
      <Text style={{color:c.foreground}}>{label}</Text>
    </Pressable>;
  const destinations=categoriesInOrder(dock.data);
  const chooser=<View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
    {destinations.map(g=>
      <Pressable key={g.id} testID={"group-choice-"+g.id} accessibilityRole="button" accessibilityState={{selected:current===g.id}}
        disabled={pending||current===g.id} onPress={()=>save({group:g.id})}
        style={{padding:12,maxWidth:"100%",backgroundColor:current===g.id?c.surface2:undefined,borderBottomWidth:3,
          borderBottomColor:groupColor(dock.data.groups.groups,g,c.foregroundMuted)}}>
        <Text style={{color:c.foreground}}>{current===g.id?"✓ ":""}{g.name}</Text>
      </Pressable>)}
    {current && button(t("cards.leaveGroup"),{group:null})}
    {groupsOnly && button(t("common.newGroupEllipsis"),newGroup)}
  </View>;
  const dismiss=(open:boolean)=>{if(!open&&!busy.current)close()};
  if(groupsOnly)return <Modal open title={t("cards.moveProjectTo")} onOpenChange={dismiss}>
    <Modal.Content>
      <Text style={{fontWeight:"600",color:c.foreground}}>{t("cards.wholeProject",{name:w?.projectDisplayName||w?.name||""})}</Text>
      <Text style={{color:c.foregroundMuted}}>{t("cards.alsoSidebar")}</Text>
      {project && chooser}
      {(failed||!project)&&<Text style={{color:c.statusDanger}}>{t("cards.updateFailed")}</Text>}
    </Modal.Content>
  </Modal>;
  return <Modal open title={t("cards.manageWorkspace")} onOpenChange={dismiss}>
    <Modal.Content>
      <Text style={{color:c.foregroundMuted}}>{t("cards.alsoSidebar")}</Text>
      <TextInput defaultValue={initial.current} onChangeText={text=>{name.current=text}}
        editable={!pending} placeholder={t("cards.emptyRestores")} accessibilityLabel={t("cards.workspaceName")}
        style={{color:c.foreground,fontSize:17,borderWidth:1,borderColor:c.border,padding:12,borderRadius:8,minHeight:48}}/>
      {button(t("cards.saveName"),"title")}
      {button(w?.pinnedAt?t("cards.pinOff"):t("cards.pinOn"),"pin")}
      {button(dock.marks.has("starred","workspaces",item.key)?t("cards.workspaceStarOff"):t("cards.workspaceStarOn"),"star")}
      {button(t("cards.moreActions"),more)}
      {project && <>
        <Text style={{fontWeight:"600",color:c.foreground}}>{t("cards.wholeProject",{name:w?.projectDisplayName??""})}</Text>
        {w?.project && button(t("cards.newInProject"),()=>create(w.project!))}
        {button(dock.marks.has("starred","projects",project)?t("cards.projectStarOff"):t("cards.projectStarOn"),"projectStar")}
        <Text style={{color:c.foregroundMuted}}>{t("cards.moveProjectTo")}</Text>
        {chooser}
      </>}
      {(failed||!w)&&<Text style={{color:c.statusDanger}}>{t("cards.updateFailed")}</Text>}
    </Modal.Content>
  </Modal>;
}

function WeeklyUsage({hostId,host,c}:{hostId:string,host:string,c:Colors}){
  const t=useT();
  const [open,setOpen]=useState(false);
  const active=useForeground();
  const load=useRpc(weeklyUsage);
  const query=useQuery({queryKey:["agent-dashboard","weekly",hostId],queryFn:()=>load({}),
    staleTime:60000,enabled:active,refetchInterval:active?60000:false,retry:2});
  if(!query.data?.length) return <Text style={{fontSize:12,color:c.foregroundMuted}}>
    {query.isPending?t("cards.usageLoading"):t("cards.usageUnknown")}
  </Text>;
  // Paseo's own usage window lists the two Antigravity limits separately.
  // In that case use the same summary as the dashboard, even with the sidebar open.
  const summarized=query.data.some(m=>m.label==="Antigravity");
  return <><Pressable testID="usage-open" accessibilityRole="button" accessibilityLabel={t("cards.usageDetails")} onPress={()=>{if(summarized||!openHostUsage())setOpen(true)}}
    style={{flexDirection:"row",flexShrink:1,alignSelf:"stretch",alignItems:"center",gap:8}}>
    <Text accessibilityLabel={t("cards.usageWeekly")} style={{fontSize:12,color:c.foregroundMuted}}>{t("cards.weekly")}</Text>
    {query.data.map(({label,percent,retained})=>
      <View key={label} style={{flexDirection:"row",alignItems:"center",gap:4}}>
        <Text style={{color:c.foregroundMuted,fontSize:12}}>{label}</Text>
        <View style={{height:4,width:24,borderRadius:2,backgroundColor:c.surface2}}>
          <View style={{height:4,width:`${percent}%`,borderRadius:2,
            backgroundColor:meterColor(percent,c)}}/>
        </View>
        <Text style={{color:c.foreground,fontSize:12,fontWeight:"600"}}>{percent}%{retained||query.isError?t("cards.last"):""}</Text>
      </View>)}
  </Pressable>
  {open && <UsageModal meters={query.data} host={host} c={c} close={()=>setOpen(false)}/>}</>;
}

function ColumnPicker({columns,apply,touch,c}:{columns:number,apply:(n:number)=>void,touch:boolean,c:Colors}){
  const t=useT();
  const [draft,setDraft]=useState(String(columns));
  useEffect(()=>setDraft(String(columns)),[columns]);
  // Pressing − or ＋ blurs the field first. Applying the draft then would
  // rebuild the grid under the pointer and lose the press.
  const pressing=useRef(false);
  const value=draft.trim().normalize("NFKC");
  const count=/^[0-9]+$/.test(value)?Number(value):0;
  const valid=Number.isSafeInteger(count)&&count>0;
  const step=(d:number)=>{
    pressing.current=false;
    const n=(valid?count:columns)+d;
    if(n<1||!Number.isSafeInteger(n))return;
    setDraft(String(n));
    apply(n);
  };
  const commit=()=>{
    setDraft(String(valid?count:columns));
    if(valid&&count!==columns)apply(count);
  };
  const button=(label:string,name:string,disabled:boolean,onPress:()=>void)=>
    <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={disabled}
      onPointerDown={()=>{pressing.current=!disabled}} onPress={onPress} style={{width:touch?40:26,height:touch?40:28,justifyContent:"center",alignItems:"center"}}>
      <Text style={{color:disabled?c.foregroundMuted:c.foreground,fontWeight:"600"}}>{label}</Text>
    </Pressable>;
  return <View style={{flexDirection:"row",alignItems:"center",backgroundColor:c.surface2,borderRadius:6}}>
    {button("−",t("cards.fewerColumns"),(valid?count:columns)<=1,()=>step(-1))}
    <TextInput accessibilityLabel={t("cards.columnCount")} value={draft} onChangeText={setDraft}
      keyboardType="number-pad" selectTextOnFocus returnKeyType="done" onSubmitEditing={commit}
      onFocus={()=>{pressing.current=false}} onBlur={()=>{if(!pressing.current)commit()}}
      style={{color:c.foreground,backgroundColor:c.surface0,borderWidth:1,borderColor:valid?c.border:c.statusDanger,
        borderRadius:4,height:touch?36:24,width:touch?44:32,padding:0,fontSize:touch?16:13,textAlign:"center"}}/>
    <Text style={{color:c.foreground,fontSize:12,marginLeft:4}}>{t("cards.columns")}</Text>
    {button("＋",t("cards.moreColumns"),false,()=>step(1))}
  </View>;
}

function HiddenCardName({item,c,secondary=false}:{item:WorkspaceRef,c:Colors,secondary?:boolean}){
  const w=useWorkspace(item);
  const name=w?.title||w?.name||item.id;
  const project=w?.projectDisplayName;
  return <Text numberOfLines={2} ellipsizeMode="middle" style={{color:secondary?c.foregroundMuted:c.foreground,fontSize:secondary?12:14}}>
    {project&&project!==name?project+" › "+name:name}
  </Text>;
}

function HiddenTabName({item,alias,c}:{item:Ref,alias?:string,c:Colors}){
  const a=useAgent(item);
  const t=useT();
  return <>
    <Text numberOfLines={2} style={{color:c.foreground,fontSize:14}}>{alias||a?.title||t("cards.untitled")}</Text>
    {a?.workspace && <HiddenCardName item={a.workspace} c={c} secondary/>}
  </>;
}

function HiddenItems({title,c,cards,tabs,prefs,restoreCard,save,close}:{
  title:string,c:Colors,cards:WorkspaceRef[],tabs:Ref[],prefs:Prefs,restoreCard:(key:string)=>Promise<boolean>,
  save:(patch:Partial<Prefs>)=>Promise<boolean>,close:()=>void
}){
  const t=useT();
  const busy=useRef(false);
  const [pending,setPending]=useState(false);
  const [failed,setFailed]=useState(false);
  async function restore(action:()=>Promise<boolean>){
    if(busy.current)return;
    busy.current=true;
    setPending(true);
    setFailed(false);
    try{setFailed(!await action())}
    catch{setFailed(true)}
    finally{busy.current=false;setPending(false)}
  }
  const heading=(label:string)=><Text style={{fontSize:13,fontWeight:"600",color:c.foregroundMuted}}>{label}</Text>;
  const row=(id:string,name:React.ReactNode,action:()=>Promise<boolean>)=>
    <View key={id} style={{flexDirection:"row",gap:12,alignItems:"center",paddingVertical:6,borderBottomWidth:1,borderBottomColor:c.border}}>
      <View style={{flex:1,minWidth:0,gap:2}}>{name}</View>
      <Pressable testID={id} accessibilityRole="button" disabled={pending} onPress={()=>restore(action)}
        style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:6,minHeight:42,maxWidth:"50%",
          paddingHorizontal:12,borderRadius:8,backgroundColor:c.surface2,opacity:pending?0.5:1}}>
        <Icon name="Eye" size={15} color={c.foreground}/>
        <Text style={{color:c.foreground,fontSize:13,fontWeight:"600",flexShrink:1}}>{t("cards.restore")}</Text>
      </Pressable>
    </View>;
  return <Modal open title={title} onOpenChange={open=>{if(!open)close()}}>
    <Modal.Content contentContainerStyle={{gap:10,padding:16}}>
      {cards.length+tabs.length===0
        ?<Text style={{color:c.foreground}}>{t("cards.noneHidden")}</Text>
        :<Text style={{color:c.foregroundMuted,fontSize:13}}>{t("cards.hiddenNote")}</Text>}
      {cards.length>0 && heading(t("cards.hiddenCards"))}
      {cards.map(w=>row("restore-card-"+w.key,<HiddenCardName item={w} c={c}/>,()=>restoreCard(w.key)))}
      {tabs.length>0 && heading(t("cards.hiddenChats"))}
      {tabs.map(r=>row("restore-tab-"+r.key,<HiddenTabName item={r} alias={prefs.aliases?.[r.key]} c={c}/>,
        ()=>save({hiddenTabs:prefs.hiddenTabs?.filter(key=>key!==r.key)})))}
      {tabs.length>1 && <Pressable testID="restore-all-tabs" accessibilityRole="button" disabled={pending}
        onPress={()=>restore(()=>save({hiddenTabs:[]}))} style={{minHeight:42,justifyContent:"center"}}>
        <Text style={{color:c.foreground}}>{t("cards.showAllTabs")}</Text>
      </Pressable>}
      {failed && <Text accessibilityRole="alert" style={{color:c.statusDanger}}>{t("common.saveFailed")}</Text>}
      <Pressable testID="hidden-done" accessibilityRole="button" onPress={close}
        style={{alignSelf:"flex-end",minHeight:42,paddingHorizontal:16,justifyContent:"center",backgroundColor:c.surface2,borderRadius:8}}>
        <Text style={{color:c.foreground,fontWeight:"600"}}>{t("cards.done")}</Text>
      </Pressable>
    </Modal.Content>
  </Modal>;
}

function Dashboard({navigation,host,theme,layout,client}:PluginScreenProps & {client:PluginClientContext}) {
  const t=useT();
  const settings=useSettings(layoutSettings);
  const [chosen,choose]=useState<number|null>(null);
  const [saveError,setSaveError]=useState(false);
  // A phone shows one card on the whole screen. A conversation scrolls up and down itself, and inside a list that does
  // the same the two compete for the finger (on Android the outer one wins), so there is no such list around it.
  const phone=layout.compact;
  const columns=phone?1:chosen??(settings.status==="ready"?settings.values.columns:undefined)??3;
  const saving=useRef(false);
  const [saves,setSaves]=useState(0);
  const prefs:Prefs=settings.status==="ready"?settings.values:{};
  const [chosenPane,setChosenPane]=useState<number|null>();
  const [manage,setManage]=useState(false);
  const [dialog,setDialog]=useState<{ref:Ref,title:string,workspace:string}|null>(null);
  const name=useRef("");
  const [managing,setManaging]=useState<{item:WorkspaceRef,groupsOnly:boolean}|null>(null);
  const [more,setMore]=useState<WorkspaceRef|null>(null);
  const [creating,setCreating]=useState(false);
  const [creatingIn,setCreatingIn]=useState<ProjectRef|null>(null);
  const [addingGroup,setAddingGroup]=useState(false);
  const [query,setQuery]=useState("");
  // A file linked in a card opens beside the cards; Paseo itself would leave this screen for the workspace.
  const [file,setFile]=useState<OpenFile|null>(null);
  const [linked,setLinked]=useState<{ref:WorkspaceRef,href:string,side:"left"|"right"}|null>(null);
  // Downloads under way, shown without a pane. A new number starts the same file again.
  const [downloads,setDownloads]=useState<{id:number,file:OpenFile,after:number}[]>([]);
  const nextDownload=useRef(0);
  // Counts what was opened, so that a late failure does not replace it.
  const opened=useRef(0);
  const endDownload=(id:number)=>setDownloads(list=>list.filter(d=>d.id!==id));
  const download=(file:OpenFile)=>{
    if(!downloadQueue(host.id))return false;
    const id=nextDownload.current++;
    setDownloads(list=>[...list.filter(d=>d.file.workspaceId!==file.workspaceId||d.file.path!==file.path),{id,file,after:opened.current}]);
    return true;
  };
  /** Shows a file beside the cards, or just downloads one that has no preview. */
  const openFile=(next:OpenFile)=>{
    if(onlyDownloads(next.path)&&download(next))return;
    setFile(next);setFinding(null);
  };
  // Chat Finder uses the same half of the screen, so the latest of the two is shown.
  const [finding,setFinding]=useState<Finding|null>(null);
  useEffect(()=>{opened.current++},[file,finding]);
  const cardRefs=useRef(new Map<string,WorkspaceRef>());
  useStyleSheet(CHAT_LINK_CSS);
  useEffect(()=>onCardLink((href,card,side)=>{
    const ref=cardRefs.current.get(card);
    // Files are read by this screen's host.
    if(!ref||ref.hostId!==host.id||!parseFileLink(href))return false;
    setLinked({ref,href,side});
    return true;
  }),[host.id]);
  const search=normalizeQuery(query);
  async function save(change:Partial<Prefs>){
    if(saving.current || settings.status!=="ready"){setSaveError(true);return false}
    saving.current=true;
    try {
      const ok=await settings.save({...prefs,...change},settings.revision);
      setSaveError(!ok);
      return ok;
    } catch {setSaveError(true);return false}
    finally {saving.current=false;setSaves(n=>n+1)}
  }
  // Show a new column count or pane width at once. Save the latest ones when no other save is
  // running, once per settings revision so a failing save does not repeat.
  const revision=settings.status==="ready"?settings.revision:undefined;
  const tried=useRef("");
  useEffect(()=>{
    if(settings.status!=="ready"||saving.current)return;
    const change:Partial<Prefs>={};
    if(chosen!==null&&chosen!==settings.values.columns)change.columns=chosen;
    if(chosenPane!==undefined&&chosenPane!==(settings.values.paneShare??null))change.paneShare=chosenPane;
    if(!Object.keys(change).length)return;
    const attempt=JSON.stringify([change,revision]);
    if(tried.current===attempt)return;
    tried.current=attempt;
    void save(change);
  },[chosen,chosenPane,revision,saves,settings.status]);
  const toggle=(keys:string[]=[],key:string)=>keys.includes(key)?keys.filter(k=>k!==key):[...keys,key];
  const mobile=layout.platform==="ios"||layout.platform==="android";
  const touch=mobile||layout.compact;
  const c=theme.colors;
  const muted=c.foregroundMuted;
  const order=useGroupDock();
  useEffect(()=>{
    if(!phone&&!order.isPending&&!order.isError)return labelCloseButton(t("cards.close"),theme.colors.foreground);
  },[phone,order.isPending,order.isError,t,theme.colors.foreground]);
  const {display,marks}=order.data;
  const groups=useWorkspaces({
    where:w=>display.showBackground||!w.background,
    orderBy:SORTERS[display.sort],
    groupBy:w=>({key:w.project?.key??w.ref.key,title:w.projectDisplayName??w.name})
  });
  const pins=useWorkspaces({where:w=>!!w.pinnedAt&&(display.showBackground||!w.background),orderBy:byPinnedAt});
  // Configured hosts in their order: the sidebar keeps ungrouped projects of several hosts together by host.
  const hostList=JSON.stringify(useHosts().map(h=>h.serverId));
  const hosts=useMemo(()=>JSON.parse(hostList) as string[],[hostList]);
  const index=useMemo(()=>positions(groups,pins,order.data,hosts),[groups,pins,order.data,hosts]);
  const projects=useMemo(()=>{
    const owners=new Map<string,(typeof groups)[number]>();
    for(const g of groups)for(const w of g.items)owners.set(w.key,g);
    return owners;
  },[groups]);
  // As in the sidebar, a search also finds hidden items.
  const hidden=useMemo(()=>search?new Set<string>():hiddenKeys(groups,order.data),[groups,order.data,search]);
  const active=useForeground();
  const fetchRuns = useRpc(upcoming);
  const runs = useQuery({queryKey:["agent-dashboard","upcoming",host.id],
    queryFn:()=>fetchRuns({}),enabled:active,refetchInterval:active?30000:false,retry:1});
  const times = new Map(runs.data);
  const now = Date.now();
  const next = (ref:{hostId:string,id:string})=>{
    const time = times.get(ref.id);
    return ref.hostId===host.id && time && time>now ? time : undefined;
  };
  const [filter,select] = useState(0);
  const [reading,setReading]=useState<{key:string,scope:string}|null>(null);
  const [jumping,setJumping]=useState(false);
  const [tools,setTools]=useState(false);
  const {typing:writing,touch:touchChat}=useTyping(phone);
  const typing=writing&&!tools;
  const [section,setSection]=useState("");
  const categories=useMemo(()=>categoriesInOrder(order.data),[order.data]);
  const activeGroup=categories.find(g=>g.id===section);
  const categoryKeys=new Set<string>();
  if(activeGroup){
    for(const group of groups){
      const id=order.data?.groups.membership[group.key];
      if(id===section || categories.some(g=>g.id===id && g.parentId===section)){
        for(const w of group.items) categoryKeys.add(w.key);
      }
    }
  }

  // The card on a phone stays while its conversation changes state, until another filter is chosen.
  const scope=JSON.stringify([filter,section,search]);
  const kept=phone&&reading?.scope===scope?reading.key:null;
  const store=useMemo(()=>tabStore(groups.flatMap(g=>g.items).filter(w=>w.hostId===host.id),
    id=>client.workspaceLayout(id)),[groups,client,host.id]);
  const layouts=useSyncExternalStore(store.subscribe,store.read);
  const inventory=useAgents({groupBy:a=>a.workspace.key});
  const owners=new Map(inventory.flatMap(g=>g.items.map(r=>[r.key,g.key] as const)));
  // Determine whether tabs exist before applying device visibility and status
  // filters. Hiding a tab must never pull another conversation into its place.
  const openTabs=useAgents({
    where:a=>!a.background && !!layouts.get(a.workspace.key)?.open.has(a.id),
    groupBy:a=>a.workspace.key
  });
  const hasTabs=new Set(openTabs.map(g=>g.key));
  const main=useAgents({
    where:a=>!hasTabs.has(a.workspace.key) && index.has(a.workspace.key) && isMainConversation(a,owners),
    groupBy:a=>a.workspace.key,
    orderBy:(a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)
  });
  const allTabs=[...openTabs,...main];
  const listed=new Set(allTabs.flatMap(g=>g.items.map(r=>r.key)));
  const [focused,setFocused]=useState<string|null>(null);
  // A conversation started here has not run yet; the filter it was started under may not take it away.
  const [started,setStarted]=useState<{id:string,scope:string}|null>(null);
  const foundWorkspaces=useWorkspaces({where:w=>!!search&&matchesSearch(w,search,host.label)});
  const foundTabs=useAgents({
    where:a=>!!search && listed.has(a.ref.key)
      && [a.title,prefs.aliases?.[a.ref.key]].some(title=>title?.toLowerCase().includes(search)),
    groupBy:a=>a.workspace.key
  });
  const found=search?new Set([...foundWorkspaces.map(w=>w.key),...foundTabs.map(g=>g.key)]):undefined;
  const [selected,setSelected]=useState<Record<string,string>>({});
  // Count exactly the rows offered for restoration, independent of the current filters.
  const hiddenCards=marks.hidden.workspaces.length?groups.flatMap(g=>g.items.filter(w=>order.marks.has("hidden","workspaces",w.key))):[];
  const hiddenTabKeys=new Set(prefs.hiddenTabs);
  const hiddenTabs=hiddenTabKeys.size?allTabs.flatMap(g=>g.items.filter(r=>hiddenTabKeys.has(r.key))):[];
  const hiddenTitle=t("cards.hiddenItems",{total:hiddenCards.length+hiddenTabs.length});
  const loadSummaries=useRpc(summaries);
  const stats=useQuery({queryKey:["agent-dashboard","overview",host.id],
    queryFn:()=>loadSummaries({}),staleTime:10000,enabled:active,refetchInterval:active?30000:false,retry:1});
  const summary=new Map(stats.data?.map(s=>[s.id,s]));
  const liveTimes=useRef(new Map<string,number>());
  useSubscription(completions,{},({id,finished})=>{
    liveTimes.current.set(id,finished);
  });
  const sessions = useAgents({
    where:a=>listed.has(a.ref.key) && !hiddenTabKeys.has(a.ref.key) && index.has(a.workspace.key) && !hidden.has(a.workspace.key)
      && (!activeGroup || categoryKeys.has(a.workspace.key))
      && (!filter || statusFilter(rank(a,next(a)))===filter ||
        focused===a.ref.key || started?.id===a.id&&started.scope===scope || kept===a.workspace.key),
    groupBy:a=>a.workspace.key
  });
  const mainByWorkspace=new Map(main.map(g=>[g.key,g.items]));
  const orderedIds=(key:string)=>tabOrder(mainByWorkspace.get(key)?.map(r=>r.id)??Array.from(layouts.get(key)?.open.keys()??[]),prefs.tabOrder?.[key]);
  const byWorkspace=new Map(sessions.map(g=>{
    const refs=new Map(g.items.map(r=>[r.id,r]));
    const ids=orderedIds(g.key);
    const ordered=ids.flatMap(id=>refs.get(id)??[]);
    return [g.key,ordered] as const;
  }));
  async function reorder(key:string,from:string,to:string){
    const ids=orderedIds(key);
    const next=moveTab(ids,(byWorkspace.get(key)??[]).map(r=>r.id),from,to);
    if(next===ids)return false;
    return save({tabOrder:{...prefs.tabOrder,[key]:next}});
  }
  const [snapshot,setSnapshot]=useState<ReturnType<typeof freezeOrder>|null>(null);
  const byCompletion=snapshot!==null;
  const [refreshing,setRefreshing]=useState(false);
  function capture(records=summary){
    const times=new Map<string,number>();
    for(const {key,items} of allTabs){
      let last=0;
      for(const r of items){
        if(r.hostId!==host.id||prefs.hiddenTabs?.includes(r.key))continue;
        last=Math.max(last,liveTimes.current.get(r.id)??0,records.get(r.id)?.finished??0);
      }
      times.set(key,last);
    }
    return freezeOrder(index,times);
  }
  async function refreshOrder(){
    if(refreshing||!snapshot)return;
    setRefreshing(true);
    try{
      const result=await stats.refetch({cancelRefetch:false});
      if(result.isError||!result.data)return;
      const next=capture(new Map(result.data.map(row=>[row.id,row])));
      setSnapshot(current=>current===snapshot?next:current);
    }finally{setRefreshing(false)}
  }
  function recent(){
    if(byCompletion||stats.isPending)return;
    setFocused(null);
    setSnapshot(capture());
  }
  const matches=!filter?found:new Set([...byWorkspace.keys()].filter(key=>!found||found.has(key)));
  const refs=workspaceRows(groups,index,hidden,activeGroup?categoryKeys:undefined,matches);
  // The chosen group stays chosen while searching; say so when only other groups match.
  const elsewhere=search&&activeGroup&&!refs.length?workspaceRows(groups,index,hidden,undefined,matches).length:0;
  if(snapshot) refs.sort((a,b)=>(snapshot.positions.get(a.key)??Infinity)-(snapshot.positions.get(b.key)??Infinity));
  const lastAt=useRef({scope,at:0});
  const at=cardAt(refs.map(w=>w.key),reading?.key??null,lastAt.current.scope===scope?lastAt.current.at:0);
  const shown=phone?refs[at]:undefined;
  useEffect(()=>{
    if(!shown)return;
    lastAt.current={scope,at};
    if(reading?.key!==shown.key||reading.scope!==scope)setReading({key:shown.key,scope});
  },[shown,scope,at,reading]);
  useEffect(()=>setJumping(false),[scope]);
  const show=(w:WorkspaceRef|undefined)=>{setFocused(null);setJumping(false);if(w)setReading({key:w.key,scope})};
  const [page,setPage]=useState(0);
  const api=usePaseo();
  const toast=useToast();
  const saveOrTell=useSaveOrTell();
  const projectOf=(key:string)=>projects.get(key);
  const nameOf=(id:string|null|undefined)=>order.data.groups.groups.find(g=>g.id===id)?.name;
  const list=useRef<NativeFlatList<readonly WorkspaceRef[]>>(null);
  const scroll=useRef({offset:0,content:0});
  const plan=(drop:{key:string,over:string,after:boolean})=>
    planMove({groups,pins,order:order.data,hosts,visible:refs.map(r=>r.key),...drop});
  const drag=useCardDrag({
    // 完了順 is a reading order; only GroupDock's own order can be arranged.
    enabled:!phone&&!snapshot&&refs.length>1&&!order.isPending&&!order.isError,vertical:columns===1,
    scrollBy:distance=>{
      const s=scroll.current;
      s.offset=Math.max(0,Math.min(s.content-page,s.offset+distance));
      list.current?.scrollToOffset({offset:s.offset,animated:false});
    },
    drop:async drop=>{
      const move=plan(drop);
      if(!move)return;
      setFocused(null);
      const moved=await saveOrTell(order.applyMove(move));
      if(moved&&move.group!==undefined)toast.show(effect(move));
    }
  });
  // iOS: the list of cards stays still while a finger is on a conversation, without
  // claiming the responder from the composer. On Android this comes too late: see swipes.ts.
  const [inChat,setInChat]=useState(false);
  const chatActive=useRef(false);
  function chatTouch(active:boolean){
    if(layout.platform!=="ios"||phone||chatActive.current===active)return;
    chatActive.current=active;
    // Apply immediately, before a dashboard render can delay the first move.
    list.current?.setNativeProps?.({scrollEnabled:!active&&!drag.locked});
    setInChat(active);
  }
  function effect(move:ReturnType<typeof plan>){
    if(!move)return t("cards.noMove");
    if(move.kind==="pinned")return t("cards.movePinned");
    const project=groups.find(g=>String(g.key)===move.project)?.title??"";
    if(move.kind==="workspace")return t("cards.moveInside",{project});
    if(move.group===undefined)return t("cards.moveProject",{project});
    return move.group?t("cards.moveToGroup",{project,group:nameOf(move.group)??""}):t("cards.moveOut",{project});
  }
  const planned=drag.target?plan(drag.target):null;
  cardRefs.current=new Map(refs.map(r=>[r.key,r]));
  // The list's items are rows of cards, so it stays mounted whatever the column count: a FlatList with numColumns
  // must be rebuilt for a new count, and rebuilds a whole row when one of its cards changes.
  const rows:WorkspaceRef[][]=[];
  for(let i=0;i<refs.length;i+=columns)rows.push(refs.slice(i,i+columns));
  // The list is never handed an empty array. Once it had no item, it renders the rows that come back only after its
  // idle work runs, seconds later when a mouse press emptied it; with one (empty) row left it fills the window at once.
  if(!rows.length)rows.push([]);
  const queue=useMemo(()=>createChatQueue(IS_WEB),[]);
  // A single row of cards uses the rest of the window, so conversations get the
  // free space. Native apps keep a fixed height: their keyboard resizes the page.
  // On phones page includes the toolbar. Elsewhere it measures just the list.
  const [phoneToolbar,setPhoneToolbar]=useState(0);
  const [bar,setBar]=useState(0);
  const [frameWidth,setFrameWidth]=useState(0);
  const [look,changeLook]=useLook();
  const paneSize={frame:frameWidth,share:(chosenPane===undefined?prefs.paneShare:chosenPane)??undefined,choose:(share?:number)=>setChosenPane(share??null)};
  const chatHeight=phone?Math.max(120,page-phoneToolbar-86):mobile?560:refs.length>columns?420:Math.max(420,page-CARD_CHROME);
  function pick(w:WorkspaceRef,ref:Ref){
    if(!hasTabs.has(w.key)){
      setFocused(null);
      setSelected(old=>({...old,[w.key]:ref.id}));
      return;
    }
    const layout=layouts.get(w.key);
    const tabId=layout?.open.get(ref.id);
    if(tabId && layout?.focused!==ref.id){
      setFocused(null);
      client.workspaceLayout(w.id).focus(tabId);
    }
  }
  /** A conversation chosen in Chat Finder: its card when there is one, otherwise its own screen. */
  function openChat(agentId:string){
    const at=refs.findIndex(w=>w.hostId===finding?.ref.hostId&&byWorkspace.get(w.key)?.some(r=>r.id===agentId));
    setFinding(null);
    if(at<0){navigation?.openAgent({agentId,serverId:finding?.ref.hostId??host.id});return}
    pick(refs[at],byWorkspace.get(refs[at].key)!.find(r=>r.id===agentId)!);
    if(phone)show(refs[at]);
    else if(agentId!==finding?.ref.id)list.current?.scrollToIndex({index:Math.floor(at/columns),animated:true});
  }
  function tile(w:WorkspaceRef,row:number,position:number){
    const choices=byWorkspace.get(w.key)??[];
    const layout=layouts.get(w.key);
    const preferred=hasTabs.has(w.key)?layout?.focused:selected[w.key];
    const choice=choices.find(s=>s.id===preferred && !prefs.hiddenTabs?.includes(s.key))??choices.find(s=>!prefs.hiddenTabs?.includes(s.key));
    const info=choice && choice.hostId===host.id?summary.get(choice.id):undefined;
    const controls:Controls={
      queue,row,index:position,starred:order.marks.has("starred","workspaces",w.key),
      projectStarred:order.marks.has("starred","projects",String(projectOf(w.key)?.key)),
      toggleStar:()=>order.marks.toggle("starred","workspaces",w.key),
      setPinned:on=>{void saveOrTell(api.workspaces.ref(w).setPinned(on).then(()=>true))},
      drag:{row:drag.row(w.key),grip:drag.grip(w.key,muted,touch)},
      usage:percent(info?.used??undefined,info?.maximum??undefined),completed:snapshot?.times.get(w.key),
      engage:()=>{touchChat();setTools(false);if(choice)setFocused(choice.key)},chatTouch,
      workspaceMenu:()=>setManaging({item:w,groupsOnly:false}),
      chooseGroup:()=>setManaging({item:w,groupsOnly:true}),groups:order.data.groups,
      showGroupName:!touch?bar/columns>=380:!phone&&bar/columns>=500,
      find:(ref,name)=>{
        setFile(null);setTools(false);setJumping(false);
        setFinding({ref,name,side:(position%columns+0.5)/columns>0.5?"left":"right"});
      },
      prefs,touch,chatHeight,
      bar:phone?address=><CardBar at={position} count={refs.length} go={to=>show(refs[to])} list={()=>{setTools(false);setJumping(!jumping)}} listing={jumping} c={c}>{address}</CardBar>:undefined,
      aside:phone&&w.key!==shown?.key,typing,jumping,stopJump:()=>setJumping(false),
      hidden:order.marks.has("hidden","workspaces",w.key),
      toggleCard:()=>order.marks.toggle("hidden","workspaces",w.key),
      started:w.hostId===host.id?agentId=>{
        setFocused(null);
        setStarted({id:agentId,scope});
        // One open tab hides the conversations without one, so open it only where the card already follows the tabs.
        if(hasTabs.has(w.key))client.workspaceLayout(w.id).open({panelId:"paseo/agent",params:{agentId}});
        else setSelected(old=>({...old,[w.key]:agentId}));
      }:undefined,
      reorder:(from,to)=>void reorder(w.key,from,to),
      editTab:(ref,title)=>{name.current=prefs.aliases?.[ref.key]??title;setDialog({ref,title,workspace:w.key})}
    };
    const r=choice;
    if(!r){
      const project=projectOf(w.key)?.key;
      const color=categoryFor(order.data?.groups,project===undefined?undefined:String(project),muted)?.color;
      return <View style={{flexGrow:1,borderRadius:6,paddingHorizontal:10,paddingVertical:6,gap:4,borderWidth:color?2:1,borderColor:color??c.border}}>
        <EmptyWorkspace item={w} c={c} navigation={navigation} controls={controls}/>
        {allTabs.some(g=>g.key===w.key && g.items.length>0 && g.items.every(t=>prefs.hiddenTabs?.includes(t.key))) &&
          <Text style={{color:muted,fontSize:13}}>{t("cards.noTabsShown")}</Text>}
        {!allTabs.some(g=>g.key===w.key && g.items.length>0) && <>
          <Text style={{color:muted,fontSize:13}}>{t("cards.noChats")}</Text>
          {controls.started && <StartChat workspace={w} colors={c} touch={touch} started={controls.started}/>}
        </>}
        {choices.map(ref=><Option key={ref.key} item={ref} current={false} pick={()=>{}} c={c} controls={controls}/>)}
        {controls.bar && <><View style={{flex:1}}/>{controls.bar()}</>}
      </View>;
    }
    return <Card controls={controls} workspace={w} sessions={choices} pick={ref=>pick(w,ref)}
      c={c} target={r} next={next(r)} navigation={navigation}/>;
  }
  if(order.isPending) return <Text style={{color:c.foreground}}>{t("cards.loadingOrder")}</Text>;
  if(order.isError) return <Text style={{color:c.statusWarning}}>{t("cards.orderFailed")}</Text>;
  // One frame per question the toolbar answers: which state, which group, in
  // what order. Usage is only read, so it keeps apart at the right edge.
  const height=touch?40:28;
  // Whatever can be pressed sits in a frame, one segment per choice; names of the frames stay outside as plain text.
  // The theme's border is too faint for that, so the lines take a half-transparent text colour.
  const line=/^#[0-9a-f]{6}$/i.test(muted)?muted+"80":muted;
  const split={borderLeftWidth:1,borderLeftColor:line};
  const frame={flexDirection:"row",alignItems:"center",borderWidth:1,borderColor:line,borderRadius:8,overflow:"hidden"} as const;
  const cluster=(id:string,label:string,children:React.ReactNode)=>
    <View key={id} accessibilityLabel={label} style={{flexDirection:"row",alignItems:"center",gap:6,maxWidth:phone?undefined:"100%"}}>
      <Text style={{fontSize:12,color:muted}}>{label}</Text>
      <View testID={id} style={{...frame,flexWrap:phone?"nowrap":"wrap",flexShrink:1}}>{children}</View>
    </View>;
  const usage=<View key="usage" testID="usage" style={{...frame,height:height+2,paddingHorizontal:8}}><WeeklyUsage hostId={host.id} host={host.label} c={c}/></View>;
  const groupTab=(id:string,name:string,color?:string,starred=false)=>{
    const on=(activeGroup?.id??"")===id;
    return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:on}}
      onPress={()=>{setFocused(null);setSection(id)}}
      style={{height,justifyContent:"center",paddingHorizontal:9,...(id?split:null),backgroundColor:on?c.surface2:"transparent",
        borderBottomWidth:on?3:2,borderBottomColor:color??(on?c.foreground:"transparent")}}>
      <Text style={{fontSize:13,color:c.foreground,fontWeight:on?"700":"400"}}>{starred?<Text style={{color:STAR_COLOR}}>★ </Text>:null}{name}{on?` ${refs.length}`:""}</Text>
    </Pressable>;
  };
  const choice=(label:string,on:boolean,press:()=>void,extra?:{detail?:string,disabled?:boolean,split?:boolean})=>
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={extra?.detail} accessibilityState={{selected:on}}
      disabled={extra?.disabled} onPress={press}
      style={{height,justifyContent:"center",paddingHorizontal:9,...(extra?.split?split:null),backgroundColor:on?c.surface2:"transparent"}}>
      <Text style={{fontSize:13,color:extra?.disabled?muted:c.foreground,fontWeight:on?"600":"400"}}>{label}</Text>
    </Pressable>;
  const add=<Pressable key="new" testID="new" accessibilityRole="button" onPress={()=>setCreating(true)}
    style={{...frame,height:height+2,gap:4,paddingHorizontal:8}}>
    <Icon name="Plus" size={touch?18:14} color={c.foreground}/>
    <Text numberOfLines={1} style={{fontSize:13,fontWeight:"600",color:c.foreground}}>{t("cards.add")}</Text>
  </Pressable>;
  const find=<View key="search" testID="search" style={{...frame,...(phone?{flex:1}:{width:190})}}><SearchField search={setQuery} theme={theme}/></View>;
  const statusPart=cluster("status",t("cards.state"),filters.map(f=>
    choice(t(f.label),f.id===filter,()=>{setFocused(null);select(f.id)},{detail:"detail" in f?t(f.detail):undefined,split:f.id>0})));
  const groupTabs=<>
    {groupTab("",t("cards.all"))}
    {categories.map(g=>groupTab(g.id,g.name,groupColor(categories,g,muted),marks.starred.groups.includes(g.id)))}
    <View style={split}><IconButton name="FolderPlus" label={t("cards.newGroup")} press={()=>setAddingGroup(true)} touch={touch} c={c}/></View>
  </>;
  const groupPart=cluster("groups",t("cards.group"),groupTabs);
  const sortPart=cluster("sort",t("cards.order"),<>
    {choice(t("cards.byGroupDock"),!byCompletion,()=>setSnapshot(null))}
    {choice(stats.isPending?t("cards.completionLoading"):t("cards.byCompletion"),byCompletion,recent,{disabled:stats.isPending,split:true})}
    {byCompletion && <Pressable testID="refresh" accessibilityRole="button" accessibilityLabel={t("cards.refreshCompletion")} disabled={refreshing} onPress={refreshOrder}
      style={{...split,width:height,height,alignItems:"center",justifyContent:"center",opacity:refreshing?0.4:1}}>
      <Icon name="RefreshCw" size={touch?18:14} color={c.foreground}/>
    </Pressable>}
  </>);
  const columnPart=<View key="columns" testID="columns" style={frame}><ColumnPicker columns={columns} apply={choose} touch={touch} c={c}/></View>;
  const hiddenPart=<Pressable key="manage" testID="manage" accessibilityRole="button" accessibilityLabel={hiddenTitle}
    onPress={()=>{setTools(false);setManage(true)}} style={{...frame,height:height+2,gap:5,paddingHorizontal:8}}>
    <Icon name="EyeOff" size={touch?16:13} color={c.foreground}/>
    <Text style={{color:c.foreground,fontSize:13}}>{hiddenTitle}</Text>
  </Pressable>;
  const strip=(id:string,children:React.ReactNode)=><ScrollView key={id} horizontal showsHorizontalScrollIndicator={false}
    keyboardShouldPersistTaps="handled" contentContainerStyle={{alignItems:"center",gap:14}}>{children}</ScrollView>;
  // Beside the controls while that leaves them room, otherwise after them.
  const usageBeside=bar>=1200;
  const settingsButton=IS_WEB && <Pressable testID="paseo-settings" accessibilityRole="button" accessibilityLabel={t("cards.paseoSettings")}
    onPress={()=>{if(!openHostSettings(queue.setPaused))toast.show(t("cards.settingsHint"))}}
    style={{...frame,height:height+2,width:touch?44:34,justifyContent:"center"}}>
    <Icon name="Settings" size={touch?19:16} color={c.foreground}/>
  </Pressable>;
  const header=<View testID="dashboard-header" onLayout={phone?event=>setPhoneToolbar(event.nativeEvent.layout.height):undefined}
    style={{display:typing?"none":"flex",gap:4,marginHorizontal:5,marginBottom:4,zIndex:3}}>
    {phone?<View testID="toolbar" style={{gap:4}}>
      {/* Groups are what one swipes through here, so they have the row to themselves; the rest opens below on request. */}
      <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
        <View style={{flex:1,minWidth:0}}>{strip("groups-strip",<View testID="groups" style={frame}>{groupTabs}</View>)}</View>
        <Pressable testID="tools" accessibilityRole="button" accessibilityLabel={t("cards.tools")} accessibilityState={{expanded:tools}} onPress={()=>setTools(!tools)}
          style={{...frame,width:46,height:height+2,justifyContent:"center",backgroundColor:tools?c.surface2:"transparent"}}>
          <Icon name="SlidersHorizontal" size={18} color={c.foreground}/>
          {!tools && (filter>0||!!search||byCompletion) && <View testID="tools-active" style={{position:"absolute",top:6,right:6,width:8,height:8,borderRadius:4,backgroundColor:c.accent}}/>}
        </Pressable>
        {settingsButton}
      </View>
      {tools && <Dismiss close={()=>setTools(false)}/>}
      {/* Over the card, whose conversation keeps its height (the keyboard needs it). Hidden, not removed: the search field keeps its text. */}
      <View testID="tools-panel" style={{gap:6,display:tools?"flex":"none",position:"absolute",top:height+6,left:-5,right:-5,zIndex:3,padding:8,
        borderRadius:8,borderWidth:1,borderColor:c.border,backgroundColor:c.surface1}}>
        <View style={{flexDirection:"row",gap:8}}>{add}{find}</View>
        {strip("states",statusPart)}
        {strip("rest",[hiddenPart,sortPart,usage])}
      </View>
    </View>:<View testID="toolbar" onLayout={event=>setBar(event.nativeEvent.layout.width)} style={{flexDirection:"row",gap:16}}>
      <View style={{flex:1,minWidth:0,flexDirection:"row",flexWrap:"wrap",alignItems:"center",columnGap:16,rowGap:6}}>
        {add}{find}{statusPart}{groupPart}{sortPart}{columnPart}{hiddenPart}{!usageBeside && usage}
      </View>
      {usageBeside && usage}
      {settingsButton}
    </View>}
    {stats.isError && <Text style={{color:c.statusWarning}}>{t("cards.statsFailed")}</Text>}
    {saveError && <Text style={{color:c.statusWarning}}>{t("cards.deviceSaveFailed")}</Text>}
    {runs.isError && <Text style={{color:c.statusWarning}}>{t("cards.runsFailed")}</Text>}
    {elsewhere>0 && choice(t("cards.elsewhere",{found:elsewhere}),true,()=>setSection(""))}
    {!refs.length && <Text style={{color:muted}}>{runs.isPending?t("cards.runsLoading"):t("cards.noMatch")}</Text>}
  </View>;
  const held=drag.dragging!==null?refs.find(r=>r.key===drag.dragging):undefined;
  const grid=<View {...drag.handlers}
    onStartShouldSetResponderCapture={event=>{
      // A card removed mid-gesture can miss the release. Reset on the next first finger.
      if(mobile&&event.nativeEvent.touches.length===1)chatTouch(false);
      return drag.handlers?.onStartShouldSetResponderCapture?.(event)??false;
    }}
    onLayout={event=>setFrameWidth(event.nativeEvent.layout.width)} style={{flex:1,minHeight:0,overflow:"hidden",backgroundColor:c.surface0}}>
  {/* Keep the controls above the list. On short screens even a wrapped toolbar must leave room for cards. */}
  {!phone && <ScrollView style={{flexGrow:0,maxHeight:"45%"}} contentContainerStyle={{paddingHorizontal:6,paddingTop:6}}
    keyboardShouldPersistTaps="handled">{header}</ScrollView>}
  {/* Measure only the card viewport for drag positions and edge scrolling. */}
  <View ref={drag.frame} style={{flex:1,minHeight:0,overflow:"hidden"}}>
  {phone?<View testID="phone-card" onLayout={event=>setPage(event.nativeEvent.layout.height)} style={{flex:1,minHeight:0,padding:6}}>
    {header}
    {shown && <View style={{flex:1,minHeight:0}}>
      <CardPager cards={refs} at={at} settle={to=>show(refs[to])} load={rows=>queue.onViewableItemsChanged({viewableItems:rows.map(index=>({index}))})}
        render={(w,i)=><View nativeID={CARD_ID+w.key} style={{flex:1,minHeight:0,paddingHorizontal:2}}>{tile(w,i,i)}</View>}/>
      {jumping && <CardJump cards={refs} current={shown.key} starred={key=>order.marks.has("starred","workspaces",key)} height={chatHeight} c={c}
        go={key=>show(refs.find(w=>w.key===key))} close={()=>setJumping(false)}/>}
    </View>}
  </View>:<FlatList<readonly WorkspaceRef[]> ref={list} scrollEnabled={!drag.locked&&!inChat} scrollEventThrottle={16}
    onScroll={event=>{scroll.current.offset=event.nativeEvent.contentOffset.y}} onContentSizeChange={(_,height)=>{scroll.current.content=height}} testID="tile-grid" onLayout={event=>setPage(event.nativeEvent.layout.height)} data={rows}
    style={{flex:1,backgroundColor:c.surface0}} contentContainerStyle={{paddingHorizontal:6,paddingBottom:6}}
    // A row keeps its place and each card its key, so cards that stay in their row keep their conversation.
    keyExtractor={(row,i)=>columns===1&&row.length?row[0].key:String(i)} keyboardShouldPersistTaps="handled"
    // Rows far away are not measured yet: go near, then to the row itself.
    onScrollToIndexFailed={({index:row,averageItemLength})=>{
      list.current?.scrollToOffset({offset:averageItemLength*row,animated:false});
      setTimeout(()=>{if(row<rows.length)list.current?.scrollToIndex({index:row,animated:false})},150);
    }}
    // On Android a long press does not select text that was taken out of the window and put back.
    removeClippedSubviews={false}
    nestedScrollEnabled initialNumToRender={1} windowSize={3} maxToRenderPerBatch={1}
    viewabilityConfig={viewability} onViewableItemsChanged={queue.onViewableItemsChanged}
    renderItem={({item:row,index:at})=><View style={{flexDirection:"row"}}>
      {row.map((r,i)=><View key={r.key} nativeID={CARD_ID+r.key} ref={drag.card(r.key)} style={{width:`${100/columns}%`,padding:5,opacity:drag.dragging===r.key?0.45:1}}>
        {tile(r,at,at*columns+i)}
        {planned && drag.target?.over===r.key && <DropBar after={drag.target.after} vertical={columns===1} color={c.accent}/>}
      </View>)}
    </View>}/>}
    {held && <HeldLabel item={held} position={drag.position} effect={drag.target?effect(planned):t("cards.dragOn")} theme={theme}/>}
  </View>
    {linked && <LinkedFile key={linked.ref.key+linked.href} link={linked} open={next=>{setLinked(null);if(next)openFile(next)}}/>}
    {finding && !file && <FinderPane finding={finding} size={paneSize} theme={theme} narrow={frameWidth<900} escape={drag.dragging===null} openChat={openChat} close={()=>setFinding(null)}/>}
    {file && <FilePane key={JSON.stringify([host.id,file.workspaceId,file.path,file.download])} hostId={host.id} file={file} look={look} change={changeLook} size={paneSize} theme={theme} narrow={frameWidth<900} escape={drag.dragging===null} show={openFile} download={download} close={()=>setFile(null)} openInWorkspace={isFolder=>{
      const {path,lineStart,lineEnd}=file;
      if(!isFolder)client.workspaceLayout(file.workspaceId).open({panelId:"paseo/file",params:{path,...(lineStart?{lineStart}:{}),...(lineEnd?{lineEnd}:{})}});
      navigation?.openWorkspace({workspaceId:file.workspaceId,serverId:host.id});
    }}/>}
    {!!downloads.length && <View pointerEvents="box-none" style={{position:"absolute",top:8,left:8,right:8,zIndex:6,alignItems:"center",gap:6}}>
      {downloads.map(({id,file,after})=><DownloadNotice key={id} hostId={host.id} file={file} c={c} close={()=>endDownload(id)}
        details={()=>{endDownload(id);setFile({...file,download:true});setFinding(null)}}
        instead={()=>{if(after!==opened.current)return false;endDownload(id);setFile(file);setFinding(null);return true}}/>)}
    </View>}
  </View>;
  const openWorkspace=(workspaceId:string)=>navigation?.openWorkspace({workspaceId,serverId:host.id});
  if(manage)return <React.Fragment>{grid}
    <HiddenItems title={hiddenTitle} c={c} cards={hiddenCards} tabs={hiddenTabs} prefs={prefs} save={save}
      restoreCard={key=>order.marks.toggle("hidden","workspaces",key)} close={()=>setManage(false)}/>
  </React.Fragment>;
  if(creating) return <React.Fragment>{grid}
    <NewWorkspace group={activeGroup??null} order={order} groups={groups} theme={theme} open={openWorkspace}
      pick={project=>{setCreating(false);setCreatingIn(project)}} close={()=>setCreating(false)}/>
  </React.Fragment>;
  if(creatingIn) return <React.Fragment>{grid}
    <NewInProject key={creatingIn.key} project={creatingIn} theme={theme} open={openWorkspace} close={()=>setCreatingIn(null)}/>
  </React.Fragment>;
  if(addingGroup) return <React.Fragment>{grid}
    <GroupEditorModal open group={null} onClose={()=>setAddingGroup(false)} theme={theme}/>
  </React.Fragment>;
  if(more) return <React.Fragment>{grid}
    <WorkspaceActionsModal key={more.key} reference={more} initialPage="menu" onClose={()=>setMore(null)} theme={theme}/>
  </React.Fragment>;
  if(managing) return <React.Fragment>{grid}
    <WorkspaceActions key={managing.item.key} item={managing.item} groupsOnly={managing.groupsOnly} newGroup={()=>setAddingGroup(true)}
      dock={order} c={c} close={()=>setManaging(null)}
      more={()=>{setManaging(null);setMore(managing.item)}} create={project=>{setManaging(null);setCreatingIn(project)}}/>
  </React.Fragment>;
  if(!dialog) return <React.Fragment>{grid}</React.Fragment>;
  const {ref,title}=dialog;
  const tabs=byWorkspace.get(dialog.workspace)??[];
  const tabIndex=tabs.findIndex(tab=>tab.key===ref.key);
  const close=()=>setDialog(current=>current===dialog?null:current);
  const shift=async(index:number)=>{if(tabIndex>=0&&tabs[index]&&await reorder(dialog.workspace,ref.id,tabs[index].id))close()};
  const change=async(patch:Partial<Prefs>)=>{if(await save(patch))close()};
  const alias=(value:string)=>{
    const aliases={...prefs.aliases};
    if(value.trim() && value.trim()!==title) aliases[ref.key]=value.trim();
    else delete aliases[ref.key];
    return change({aliases});
  };
  const button=(label:string,press:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled}
    onPress={press} style={{padding:13,backgroundColor:c.surface2,borderRadius:6}}>
      <Text style={{color:disabled?muted:c.foreground}}>{label}</Text>
    </Pressable>;
  const field={color:c.foreground,fontSize:17,borderWidth:1,borderColor:c.border,padding:12,borderRadius:8,minHeight:48,flexShrink:0};
  return <React.Fragment>{grid}
    <Modal open title={t("cards.manageTab")} onOpenChange={open=>{if(!open)close()}}>
      <Modal.Content>
        <Text style={{color:muted}}>{t("cards.nameHere")}</Text>
        <TextInput key={ref.key} selectTextOnFocus defaultValue={prefs.aliases?.[ref.key]??title}
          onChangeText={text=>{name.current=text}} maxLength={120} style={field}/>
        {button(t("cards.saveTabName"),()=>alias(name.current))}
        {button(t("cards.restoreName"),()=>alias(""))}
        {button(prefs.hiddenTabs?.includes(ref.key)?t("cards.showTab"):t("cards.hideTab"),()=>change({hiddenTabs:toggle(prefs.hiddenTabs,ref.key)}))}
        {tabs.length>1&&tabIndex>=0&&<View style={{flexDirection:"row",flexWrap:"wrap"}}>
          {button(t("cards.moveEarlier"),()=>shift(tabIndex-1),tabIndex===0)}
          {button(t("cards.moveLater"),()=>shift(tabIndex+1),tabIndex===tabs.length-1)}
        </View>}
        {saveError&&<Text style={{color:c.statusDanger}}>{t("cards.saveFailed")}</Text>}
      </Modal.Content>
    </Modal>
  </React.Fragment>;
}

function Item({currentScreen,openScreen}:PluginSidebarItemProps) {
  return <SidebarRow icon="LayoutDashboard" active={currentScreen?.screenId==="main"}
    onPress={()=>openScreen({screenId:"main"})}/>;
}

export default function contribute(client:PluginClientContext): () => void {
  const title = "GroupDock";
  const removeScreen = client.addScreen({id:"main",title,Component:props=><Dashboard {...props} client={client}/>});
  const removeSidebar = client.addSidebarHeaderItem({id:"main",title,Component:Item});
  const removePill = client.addComposerPillItem({
    id:"dashboard",
    title,
    Component:({openScreen}) => (
      <ComposerPill icon="LayoutDashboard" label={title} title={title}
        onPress={()=>openScreen({screenId:"main"})}/>
    ),
  });
  return () => {
    clearSettingsVisit();
    removePill();
    removeSidebar();
    removeScreen();
  };
}
