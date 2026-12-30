import type {PluginServerContext} from "@getpaseo/plugin/server";
import {upcoming} from "../../shared/dashboard/schedules";
import {upcomingRuns} from "./schedules";
import {completions,summaries} from "../../shared/dashboard/summary";
import {previousCompletions} from "./completions";
import {createSummaryReader} from "./summary";
import {weeklyUsage} from "../../shared/dashboard/usage";
import {getWeeklyUsage} from "./usage";
import {listLinkedFolder,loadWordViewer,openLinkedPage,readLinkedFile} from "../../shared/dashboard/file";
import {linkedFile,linkedFolder} from "./file";
import {createPageServer} from "./page-server";
import {DOCX_PREVIEW,JSZIP} from "../vendor/word-viewer";

export default function contribute(server:PluginServerContext) {
  const completed=new Map<string,number>();
  const listeners=new Set<(event:{id:string,finished:number})=>Promise<void>>();
  const stop=server.addHook("agent.turn.after",async({agent,outcome})=>{
    if(agent.background||outcome.kind!=="completed")return;
    const event={id:agent.id,finished:Date.now()};
    completed.set(agent.id,event.finished);
    for(const push of listeners)void push(event).catch(()=>listeners.delete(push));
  });
  server.handle(completions,(_,context)=>{
    const send=(event:{id:string,finished:number})=>context.push(event);
    listeners.add(send);
    return ()=>{listeners.delete(send)};
  });
  server.handle(upcoming,()=>upcomingRuns());
  const readSummaries=createSummaryReader(completed,previousCompletions);
  server.handle(summaries,(_, {paseo})=>readSummaries(paseo));
  server.handle(weeklyUsage,()=>getWeeklyUsage());
  server.handle(readLinkedFile,linkedFile);
  server.handle(listLinkedFolder,linkedFolder);
  const pages=createPageServer();
  server.handle(openLinkedPage,link=>pages.open(link));
  server.handle(loadWordViewer,async()=>[JSZIP,DOCX_PREVIEW]);
  return ()=>{stop();listeners.clear();pages.close()};
}
