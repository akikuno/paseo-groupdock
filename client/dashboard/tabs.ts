import type {PluginWorkspaceLayout,PluginWorkspaceLayoutState,WorkspaceRef} from "@getpaseo/plugin/client";
import type {PluginAgentSnapshot} from "@getpaseo/plugin";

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
