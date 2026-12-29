import type {PluginWorkspaceLayout,PluginWorkspaceLayoutState,WorkspaceRef} from "@getpaseo/plugin/client";
import type {PluginAgentSnapshot} from "@getpaseo/plugin";

export function tabOrder(ids:readonly string[],saved:readonly string[]=[]){
  const rest=new Set(ids);
  return [...saved.filter(id=>rest.delete(id)),...rest];
}

/** Move visible tabs only. Hidden and filtered conversations keep their slots. */
export function moveTab(order:string[],visible:string[],from:string,to:string){
  const shown=new Set(visible),next=order.filter(id=>shown.has(id));
  const i=next.indexOf(from),j=next.indexOf(to);
  if(i<0||j<0||i===j)return order;
  next.splice(i,1);next.splice(j,0,from);
  let k=0;
  return order.map(id=>shown.has(id)?next[k++]:id);
}

// React Native Web filters drag props on Pressable. Bind on its DOM node only.
type Drag={preventDefault():void;stopPropagation():void;dataTransfer?:{setData(type:string,value:string):void}};
type Node={draggable:boolean;style:{outline:string};ondragstart:((e:Drag)=>void)|null;
  ondragover:((e:Drag)=>void)|null;ondragleave:(()=>void)|null;ondragend:(()=>void)|null;ondrop:((e:Drag)=>void)|null};
let active:{scope:object,id:string}|null=null;
export function bindTab(node:unknown,scope:object,id:string,move:(from:string,to:string)=>void){
  const el=node as Node;
  if(!el||!("draggable" in el))return;
  el.draggable=true;
  el.ondragstart=e=>{e.stopPropagation();active={scope,id};e.dataTransfer?.setData("application/x-groupdock-tab","tab")};
  el.ondragover=e=>{
    if(active?.scope!==scope||active.id===id)return;
    e.preventDefault();el.style.outline="2px solid currentColor";
  };
  el.ondragleave=()=>{el.style.outline=""};
  el.ondragend=()=>{active=null;el.style.outline=""};
  el.ondrop=e=>{
    el.style.outline="";
    if(active?.scope!==scope)return;
    e.preventDefault();e.stopPropagation();
    const from=active.id;active=null;
    if(from!==id)move(from,id);
  };
}

// The native layout can be empty until the first workspace visit on a device.
// Reconstruct only main conversations, never the entire agent history. A closed one is only not loaded
// (after a restart of Paseo, for example): Paseo opens a tab for it too, and it goes on when it is shown.
export function isMainConversation(a:PluginAgentSnapshot,owners:ReadonlyMap<string,string>){
  if(a.background)return false;
  if(!a.parentAgentId && !a.parentAgent)return true;
  if(!a.parentAgent)return false;
  const owner=owners.get(a.parentAgent.key);
  return a.parentAgent.hostId!==a.hostId || (owner!==undefined && owner!==a.workspace.key);
}

// A session can outlive its tab. Only a real agent panel on this device
// represents a tab, even when another panel also has an agentId parameter.
export function agentTabs(state:PluginWorkspaceLayoutState){
  const tabs=new Map(state.tabs.map(t=>[t.id,t]));
  const ids=state.panes.filter(p=>p.kind==="main").flatMap(p=>p.tabIds);
  ids.push(...state.tabs.filter(t=>t.paneId===null).map(t=>t.id));
  const open=new Map<string,string>();
  let focused:string|null=null;
  for(const id of ids){
    const tab=tabs.get(id);
    const agent=tab?.params.agentId;
    if(tab?.panelId!=="paseo/agent"||typeof agent!=="string"||!agent) continue;
    if(!open.has(agent)||id===state.focusedTabId) open.set(agent,id);
    if(id===state.focusedTabId) focused=agent;
  }
  return {open,focused};
}

// One external store for the entire grid. Update only the changed workspace,
// without re-fetching timelines or remounting the other composers.
export function tabStore(workspaces:readonly WorkspaceRef[],layout:(id:string)=>PluginWorkspaceLayout){
  const handles=workspaces.map(w=>({key:w.key,handle:layout(w.id)}));
  let snapshot=new Map(handles.map(({key,handle})=>[key,agentTabs(handle.get())]));
  return {
    read:()=>snapshot,
    subscribe(notify:()=>void){
      const releases=handles.map(({key,handle})=>{
        const refresh=()=>{
          const next=agentTabs(handle.get()),old=snapshot.get(key);
          const order=[...next.open.keys()];
          if(old?.focused===next.focused && old.open.size===next.open.size &&
            [...old.open].every(([agent,id],i)=>next.open.get(agent)===id && order[i]===agent))return;
          snapshot=new Map(snapshot).set(key,next);
          notify();
        };
        const release=handle.subscribe(refresh);
        refresh();
        return release;
      });
      return ()=>releases.forEach(release=>release());
    }
  };
}
