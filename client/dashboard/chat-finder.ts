import type {ComponentType} from "react";
import type {PluginTheme} from "@getpaseo/plugin";

// Chat Finder (paseo-chat-finder, v0.2.0 or later) offers its search to other plugins under this key,
// one entry for each connected host that runs it.
const KEY=Symbol.for("paseo-chat-finder.embed");

export type ChatFinder=ComponentType<{agentId:string,hostId:string,theme:PluginTheme,openChat:(agentId:string)=>void}>;
type Entry={has:(agentId:string,hostId:string)=>Promise<boolean>,Finder:ChatFinder};
const entries=()=>[...((globalThis as unknown as Record<symbol,Iterable<Entry>|undefined>)[KEY]??[])];

/** Chat Finder's search on the conversation's own host, or null when it does not run there. */
export async function findChatFinder(agentId:string,hostId:string):Promise<ChatFinder|null>{
  const all=entries();
  const has=await Promise.all(all.map(entry=>entry.has(agentId,hostId).catch(()=>false)));
  return all.find((_,i)=>has[i])?.Finder??null;
}
