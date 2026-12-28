import type {PluginHandlerContext} from "@getpaseo/plugin/server";

type Paseo=PluginHandlerContext["paseo"];
export async function listSummaries(paseo:Paseo){
  const result=[];
  let cursor:string|null=null;
  const seen=new Set<string>();
  const cursors=new Set<string>();
  do {
    const page:Awaited<ReturnType<Paseo["agents"]["list"]>>=await paseo.agents.list({
      page:cursor?{limit:200,cursor}:{limit:200},
      sort:[{key:"updated_at",direction:"desc"}]
    });
    for(const {agent:a} of page.entries){
      if(a.archivedAt || a.background || seen.has(a.id)) continue;
      seen.add(a.id);
      const finished=a.attentionReason==="finished" && a.attentionTimestamp
        ?Date.parse(a.attentionTimestamp):NaN;
      result.push({
        id:a.id,updated:a.updatedAt,
        finished:Number.isFinite(finished)?finished:null,
        used:a.lastUsage?.contextWindowUsedTokens??null,
        maximum:a.lastUsage?.contextWindowMaxTokens??null
      });
    }
    if(!page.pageInfo.hasMore) break;
    const next=page.pageInfo.nextCursor;
    if(!next||cursors.has(next)) throw new Error("Invalid agent list cursor");
    cursors.add(next);
    cursor=next;
  }while(cursor);
  return result;
}

type Rows=Awaited<ReturnType<typeof listSummaries>>;

// Share concurrent requests across clients. Keep history only for unchanged
// agents, and expire misses so a temporarily unavailable DB can recover.
export function createSummaryReader(completed:ReadonlyMap<string,number>,
    read:(ids:readonly string[])=>Map<string,number>, now=Date.now){
  let cache=new Map<string,{updated:string,time:number|null,expires:number}>();
  let flight:Promise<Rows>|undefined;
  let last:Rows|undefined;
  let expires=0;
  async function collect(paseo:Paseo){
    const rows=await listSummaries(paseo);
    const next:typeof cache=new Map();
    const missing:string[]=[];
    const at=now();
    for(const row of rows){
      const prior=cache.get(row.id);
      if(completed.has(row.id)||row.finished!==null) continue;
      if(prior && prior.updated===row.updated && prior.expires>at) next.set(row.id,prior);
      else missing.push(row.id);
    }
    const history=missing.length?read(missing):new Map<string,number>();
    for(const row of rows){
      row.finished=completed.get(row.id)??row.finished??next.get(row.id)?.time??history.get(row.id)??null;
      if(!next.has(row.id)) next.set(row.id,{updated:row.updated,time:row.finished,
        expires:row.finished===null?at+60000:Infinity});
    }
    cache=next;
    last=rows;
    expires=at+5000;
    return rows;
  }
  return (paseo:Paseo)=>{
    if(last&&now()<expires) return Promise.resolve(last.map(row=>{
      const finished=completed.get(row.id);
      return finished===undefined?row:{...row,finished};
    }));
    return flight??=collect(paseo).finally(()=>{flight=undefined});
  };
}
