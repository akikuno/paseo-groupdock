import {GROUP_COLOR_VALUES} from "../../shared/group-colors.ts";
import {sortByProjectOrder,topLevelGroups,subgroupsOf,parentOf} from "../../shared/groups.ts";
import {starredFirst} from "../../shared/marks.ts";
import {applyStoredOrder,moveKey} from "../../shared/pinned-order.ts";
import {mergeVisibleOrder} from "../../shared/filters.ts";
import type {Order} from "../../shared/dashboard/order";
type Item={key:string,hostId?:string};
export function workspaceRows<T extends Item>(groups:readonly {items:readonly T[]}[],
    index:Map<string,number>,hidden:Set<string>,category?:Set<string>,matches?:Set<string>){
  return groups.flatMap(g=>g.items).filter(w=>!hidden.has(w.key)
    && (!category||category.has(w.key)) && (!matches||matches.has(w.key)))
    .sort((a,b)=>index.get(a.key)!-index.get(b.key)!);
}
type Group={key:string|number,items:readonly Item[]};

type Category=Order["groups"]["groups"][number];

export function groupColor(groups:Category[],group:Category,muted:string){
  const color=group.color??groups.find(g=>g.id===group.parentId)?.color;
  return !color||color==="gray"?muted:GROUP_COLOR_VALUES[color];
}

export function categoriesInOrder(order:Order){
  const first=(g:Category)=>order.marks.starred.groups.includes(g.id);
  const visible=(g:Category)=>!order.marks.hidden.groups.includes(g.id);
  return starredFirst(topLevelGroups(order.groups).filter(visible),first).flatMap(root=>
    [root,...starredFirst(subgroupsOf(order.groups,root.id).filter(visible),first)]);
}

export function categoryFor(doc:Order["groups"]|undefined,project:string|undefined,muted:string){
  if(!doc || !project) return;
  const group=doc.groups.find(g=>g.id===doc.membership[project]);
  if(!group) return;
  return {name:group.name, color:groupColor(doc.groups,group,muted)};
}

export function hiddenKeys(groups:readonly Group[],order?:Order,manage=false){
  const keys=new Set(manage?[]:order?.marks.hidden.workspaces);
  if(!order) return keys;
  const {hidden}=order.marks;
  for(const project of groups){
    const id=order.groups.membership[project.key];
    const group=order.groups.groups.find(g=>g.id===id);
    const parent=group?parentOf(order.groups,group)?.id:undefined;
    if(hidden.projects.includes(String(project.key)) || hidden.groups.includes(id) ||
        (parent && hidden.groups.includes(parent))){
      for(const w of project.items) keys.add(w.key);
    }
  }
  return keys;
}

/** Hosts in their configured order, when the sidebar clusters ungrouped projects by host: several hosts with Show hosts on. */
function hostRanks(groups:readonly Group[],order:Order,hosts:readonly string[]|undefined){
  if(!hosts||!order.display.showHosts||new Set(groups.map(g=>g.items[0]?.hostId??"")).size<2)return;
  return new Map(hosts.map((id,i)=>[id,i]));
}

/**
 * Every workspace in the sidebar's order: pins, then projects group by group. `hosts` are the configured host ids.
 * Hidden groups keep the place the sidebar gives them while it shows hidden items; `hiddenKeys` takes them out.
 */
export function positions(groups:readonly Group[],pins:readonly Item[],order:Order,hosts?:readonly string[]){
  const {marks,groups:doc}=order;
  const starredGroup=new Set(marks.starred.groups),starredProject=new Set(marks.starred.projects);
  const starredWorkspace=new Set(marks.starred.workspaces);
  const first=(g:Category)=>starredGroup.has(g.id);
  // GroupDock renders subgroups before projects directly in their parent.
  const ids=starredFirst(topLevelGroups(doc),first).flatMap(g=>[...starredFirst(subgroupsOf(doc,g.id),first).map(child=>child.id),g.id]);
  const rank=new Map(ids.map((id,i)=>[id,i]));
  const ranks=hostRanks(groups,order,hosts);
  // Ungrouped projects come last, by host where the sidebar does so.
  const place=(g:Group)=>{
    const group=rank.get(doc.membership[g.key]);
    return group!==undefined?[group,0]:[ids.length,ranks?ranks.get(g.items[0]?.hostId??"")??Number.MAX_SAFE_INTEGER:0];
  };
  const projects=starredFirst(sortByProjectOrder(groups,doc.projectOrder,g=>String(g.key)),g=>starredProject.has(String(g.key)))
    .map(g=>({g,at:place(g)})).sort((a,b)=>a.at[0]-b.at[0]||a.at[1]-b.at[1]);
  const list=[...applyStoredOrder(pins,order.pinned.order,w=>w.key)];
  const pinned=new Set(list.map(w=>w.key));
  for(const {g} of projects){
    const manual=order.display.manualOrder?order.workspaces.projects[g.key]:undefined;
    const rows=manual?applyStoredOrder(g.items,manual,w=>w.key):g.items;
    list.push(...starredFirst(rows.filter(w=>!pinned.has(w.key)),w=>starredWorkspace.has(w.key)));
  }
  return new Map(list.map((w,i)=>[w.key,i]));
}

// Only an explicit sort or refresh creates a new snapshot. Keep ties in sidebar
// order and append new workspaces until the next refresh.
export function freezeOrder(index:ReadonlyMap<string,number>,times:ReadonlyMap<string,number>){
  const keys=[...index.keys()].sort((a,b)=>(times.get(b)??0)-(times.get(a)??0));
  return {positions:new Map(keys.map((key,i)=>[key,i])),times:new Map(times)};
}

type Session={workspace:Item,createdAt:string,id:string};
export function fixedOrder(index:Map<string,number>){
  const pos=(a:Session)=>index.get(a.workspace.key)??index.size;
  return (a:Session,b:Session)=>pos(a)-pos(b)||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id);
}

// A host may know more keys than this device. Keep missing keys (including
// temporarily pinned siblings) in their saved slots, even in automatic mode.
function retainMissing(stored:readonly string[],current:string[]){
  const present=new Set(current);
  const result:string[]=[];
  let i=0;
  for(const key of stored){
    if(!present.has(key))result.push(key);
    else if(i<current.length)result.push(current[i++]);
  }
  return result.concat(current.slice(i));
}

export interface Move {
  /** The documents after the drop; `kind` says which of them changed. */
  order:Order;
  kind:"pinned"|"workspace"|"project";
  project:string;
  /** Set when the project also changes group; null takes it out of its group. */
  group?:string|null;
}

/**
 * What dropping card `key` beside card `over` means in the sidebar's own order: pins among pins, workspaces inside
 * their project, and otherwise the whole project, which joins the group it is dropped in. Null when nothing would move.
 */
export function planMove({groups,pins,order,visible,key,over,after,hosts}:{
  groups:readonly Group[],pins:readonly Item[],order:Order,visible:readonly string[],key:string,over:string,after:boolean,
  /** Configured host ids, as for `positions`. */
  hosts?:readonly string[]
}):Move|null{
  if(key===over)return null;
  const pinned=new Set(pins.map(w=>w.key));
  if(pinned.has(key)!==pinned.has(over))return null;
  const owner=new Map<string,Group>();
  for(const g of groups)for(const w of g.items)owner.set(w.key,g);
  const own=owner.get(key),other=owner.get(over);
  if(!own||!other)return null;
  const project=String(own.key);
  // The list keeps some siblings together whatever the saved order (stars first), so only the moved item's own section is saved.
  const place=(keys:readonly string[],id:string,beside:string,section:(k:string)=>unknown)=>{
    const index=keys.filter(k=>k!==id).indexOf(beside)+(after?1:0);
    return moveKey(keys,id,index).filter(k=>section(k)===section(id));
  };
  let move:Move;
  if(pinned.has(key)){
    const full=applyStoredOrder(pins,order.pinned.order,w=>w.key).map(w=>w.key);
    const next=retainMissing(order.pinned.order,mergeVisibleOrder(full,place(visible.filter(k=>pinned.has(k)),key,over,()=>"")));
    move={kind:"pinned",project,order:{...order,pinned:{...order.pinned,order:next}}};
  }else if(own===other){
    const stored=order.display.manualOrder?order.workspaces.projects[project]:undefined;
    const full=(stored?applyStoredOrder(own.items,stored,w=>w.key):own.items).map(w=>w.key).filter(k=>!pinned.has(k));
    const inside=new Set(full),starred=new Set(order.marks.starred.workspaces);
    const next=retainMissing(order.workspaces.projects[project]??[],
      mergeVisibleOrder(full,place(visible.filter(k=>inside.has(k)),key,over,k=>starred.has(k))));
    move={kind:"workspace",project,order:{...order,display:{...order.display,manualOrder:true},
      workspaces:{...order.workspaces,projects:{...order.workspaces.projects,[project]:next}}}};
  }else{
    const target=String(other.key);
    const known=new Set(order.groups.groups.map(g=>g.id));
    const groupOf=(k:string)=>{const id=order.groups.membership[k];return id&&known.has(id)?id:null};
    const group=groupOf(target);
    const {[project]:_old,...rest}=order.groups.membership;
    const membership=group===groupOf(project)?order.groups.membership:group?{...rest,[project]:group}:rest;
    const shown=[...new Set(visible.filter(k=>!pinned.has(k)).map(k=>String(owner.get(k)?.key)))]
      .filter(k=>k===project||groupOf(k)===group);
    const saved=new Set(order.groups.projectOrder);
    const full=[...order.groups.projectOrder,...groups.map(g=>String(g.key)).filter(k=>!saved.has(k))];
    // Ungrouped projects of several hosts stay with their host, as in the sidebar.
    const ranks=group===null?hostRanks(groups,order,hosts):undefined;
    const hostOf=new Map(groups.map(g=>[String(g.key),g.items[0]?.hostId??""]));
    const starred=new Set(order.marks.starred.projects);
    const section=(k:string)=>`${ranks?hostOf.get(k)??"":""}|${starred.has(k)}`;
    const projectOrder=mergeVisibleOrder(full,place(shown,project,target,section));
    move={kind:"project",project,order:{...order,groups:{...order.groups,membership,projectOrder}},
      ...(group===groupOf(project)?{}:{group})};
  }
  if(move.group===undefined){
    const now=positions(groups,pins,order,hosts),then=positions(groups,pins,move.order,hosts);
    // Enabling manual order can also move unrelated projects. Those changes
    // must never turn a drop in place into a write.
    const affected=move.kind==="project"?visible:visible.filter(k=>move.kind==="pinned"
      ?pinned.has(k):owner.get(k)===own&&!pinned.has(k));
    const sorted=(index:Map<string,number>)=>[...affected].sort((a,b)=>index.get(a)!-index.get(b)!);
    const before=sorted(now);
    if(sorted(then).every((k,i)=>k===before[i]))return null;
  }
  return move;
}
