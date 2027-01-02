import {existsSync} from "node:fs";
import {join} from "node:path";
import {execCommand} from "@getpaseo/plugin/server";
import {z} from "zod";

const report=z.object({
  status:z.string(),
  windows:z.array(z.object({
    id:z.string(),label:z.string(),durationSeconds:z.number().nullish(),
    usedPct:z.number().nullish(),remainingPct:z.number().nullish(),resetsAt:z.string().nullish()
  })).optional()
});
const entry=z.object({
  sourceId:z.string(),sourceLabel:z.string(),report,
  lastSuccessful:z.object({report}).nullish()
});

export function weeklyMeters(entries:unknown){
  if(!Array.isArray(entries)) throw new Error("Expected usage reports");
  const meters:{label:string,percent:number,retained:boolean,resets?:string}[]=[];
  const counts=new Map<string,number>();
  for(const value of entries){
    const parsed=entry.safeParse(value);
    if(!parsed.success)continue;
    const source=parsed.data;
    const retained=source.report.status!=="available";
    const current=retained?source.lastSuccessful?.report:source.report;
    const antigravity=source.sourceId==="antigravity";
    const windows=(current?.windows??[]).flatMap(w=>{
      if(w.durationSeconds!==604800 && !/^weekly($|_)/.test(w.id) && !(antigravity&&w.id.endsWith("-weekly")))return [];
      const used=w.usedPct??(w.remainingPct==null?null:100-w.remainingPct);
      return used==null?[]:[{w,used}];
    });
    // These are independent limits. Show the fullest weekly window per account,
    // keeping its own reset time and comparing the percentages before rounding.
    if(antigravity)windows.sort((a,b)=>b.used-a.used||Number(!!b.w.resetsAt)-Number(!!a.w.resetsAt));
    for(const {w,used} of antigravity?windows.slice(0,1):windows){
      const provider=source.sourceId==="claude"?"Claude":source.sourceLabel;
      const name=antigravity?"Antigravity":w.id==="weekly_model_fable"?"Fable":
        w.id==="weekly"||w.label==="Weekly"?provider:provider+" "+w.label.replace(/^Weekly · /,"");
      const count=(counts.get(name)??0)+1;
      counts.set(name,count);
      meters.push({label:count===1?name:name+" ("+count+")",
        percent:Math.round(Math.max(0,Math.min(100,used))),retained,...(w.resetsAt?{resets:w.resetsAt}:{})});
    }
  }
  const priority=(name:string)=>name==="Codex"?0:name==="Claude"?1:name==="Fable"?2:3;
  return meters.sort((a,b)=>priority(a.label)-priority(b.label)||a.label.localeCompare(b.label));
}

async function readUsage(){
  const bundled=process.platform==="win32"&&process.env.LOCALAPPDATA
    ?join(process.env.LOCALAPPDATA,"Programs","Paseo","resources","bin","paseo.cmd"):null;
  // The daemon shares its quota cache with the sidebar. Never force a refresh.
  const {stdout}=await execCommand(bundled&&existsSync(bundled)?bundled:"paseo",
    ["usage","--json"],{timeout:15000,maxBuffer:2*1024*1024});
  return weeklyMeters(JSON.parse(stdout));
}

// A single request serves every dashboard connected to this plugin host.
let cached:Promise<ReturnType<typeof weeklyMeters>>|undefined;
let expires=0;
export function getWeeklyUsage(){
  if(!cached||Date.now()>=expires){
    expires=Date.now()+60000;
    cached=readUsage().catch(()=>{
      cached=undefined;
      throw new Error("週間使用率を取得できませんでした");
    });
  }
  return cached;
}
