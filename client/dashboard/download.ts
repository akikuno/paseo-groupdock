import type {ComponentType} from "react";
import type {PluginTheme} from "@getpaseo/plugin";

const key=Symbol.for("paseo-large-download.embed");
/** A row of Large Download's queue. Finished rows stay until they are started again or removed. */
type Row={workspaceId:string,path:string,progress:{phase:string,sent:number,size:number}};
export type Queue={
  start:(file:{workspaceId:string,path:string,name:string,size:number})=>void,remove:(row:Row)=>void,
  subscribe:(listener:()=>void)=>()=>void,snapshot:()=>readonly Row[]
};
type Entry={
  /** Since Large Download 0.5.1. */
  queue?:Queue;
  hostId:string;
  size:(workspaceId:string,path:string)=>Promise<number>;
  Card:ComponentType<{theme:PluginTheme,workspaceId:string,path:string,name:string,size:number}>;
};

// Preserve absolute paths outside the root for the provider's own realpath check.
export function downloadPath(directory:string,path:string){
  const windows=/^[a-z]:[\\/]/i.test(directory);
  const normalize=(s:string)=>windows?s.replaceAll("\\","/"):s;
  const root=normalize(directory).replace(/\/$/,"")+"/";
  const full=normalize(path);
  const inside=windows?full.toLowerCase().startsWith(root.toLowerCase()):full.startsWith(root);
  return directory&&inside?full.slice(root.length):full;
}

function findEntry(hostId:string){
  const entries=(globalThis as unknown as Record<symbol,Set<Entry>>)[key];
  return Array.from(entries??[]).find(e=>e.hostId===hostId);
}
/** The queue that downloads without a pane, when this host's Large Download offers it. */
export const downloadQueue=(hostId:string)=>findEntry(hostId)?.queue;

export type DownloadState={state:"active",percent:number|null}|{state:"done"|"stopped"|"failed"};
/** What a row means to someone waiting for the file. A row that is gone, or idle, was cancelled. */
export function downloadState(row:Row|undefined):DownloadState{
  const phase=row?.progress.phase;
  if(!row||phase==="idle")return {state:"stopped"};
  if(phase==="done")return {state:"done"};
  if(phase==="downloading"||phase==="saving"||phase==="queued"||phase==="preparing"){
    const {sent,size}=row.progress;
    return {state:"active",percent:size>0&&phase!=="queued"&&phase!=="preparing"?Math.floor(Math.min(1,sent/size)*100):null};
  }
  return {state:"failed"};
}

export async function downloadCard(hostId:string,workspaceId:string,directory:string,source:string){
  const entry=findEntry(hostId);
  if(!entry)return null;
  const path=downloadPath(directory,source);
  const name=path.split("/").at(-1)||"download";
  return {Card:entry.Card,queue:entry.queue,size:await entry.size(workspaceId,path),path,name};
}
