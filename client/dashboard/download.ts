import type {ComponentType} from "react";
import type {PluginTheme} from "@getpaseo/plugin";

const key=Symbol.for("paseo-large-download.embed");
type Entry={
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

export async function downloadCard(hostId:string,workspaceId:string,directory:string,source:string){
  const entries=(globalThis as unknown as Record<symbol,Set<Entry>>)[key];
  const entry=Array.from(entries??[]).find(e=>e.hostId===hostId);
  if(!entry)return null;
  const path=downloadPath(directory,source);
  const name=path.split("/").at(-1)||"download";
  return {Card:entry.Card,size:await entry.size(workspaceId,path),path,name};
}
