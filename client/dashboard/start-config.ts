type Model={id:string,isDefault?:boolean,isSelectable?:boolean,legacy?:boolean,thinkingOptions?:readonly {id:string}[]};
type Entry={provider:string,status:string,enabled:boolean,label?:string,models?:readonly Model[]};
type Used={provider:string,model?:string|null,thinkingOptionId?:string|null,updatedAt:string,parentAgentId?:string|null,background?:boolean};

const usable=(entry:Entry)=>(entry.models??[]).filter(m=>m.isSelectable!==false);

/** The providers a conversation can start with now. */
export const startable=<E extends Entry>(entries:readonly E[])=>
  entries.filter(e=>e.enabled&&e.status==="ready"&&usable(e).length>0);

/** The model (and its thinking level) of the provider's latest own conversation, otherwise its default. The mode is left to Paseo. */
export function startConfig(entry:Entry,agents:readonly Used[]){
  const models=usable(entry);
  const last=agents.filter(a=>a.provider===entry.provider&&!a.parentAgentId&&!a.background&&models.some(m=>m.id===a.model))
    .reduce<Used|undefined>((best,a)=>!best||a.updatedAt>best.updatedAt?a:best,undefined);
  const model=models.find(m=>m.id===last?.model)??models.find(m=>m.isDefault)??models.find(m=>!m.legacy)??models[0];
  const thinking=model.thinkingOptions?.find(o=>o.id===last?.thinkingOptionId)?.id;
  return {provider:`${entry.provider}/${model.id}`,...(thinking?{thinkingOptionId:thinking}:{})};
}
