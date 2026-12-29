import {useEffect,useState} from "react";
import {Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {usePaseo,type WorkspaceRef} from "@getpaseo/plugin/client";
import {Icon,ProviderIcon} from "@getpaseo/plugin/client/ui";
import {useQuery} from "@tanstack/react-query";
import {useT} from "../i18n";
import {startConfig,startable} from "./start-config";

/** The conversations being created, by workspace: closing and opening this row again must not start a second one. */
const creating=new Map<string,{provider:string,done:Promise<unknown>}>();

/**
 * Starts a conversation in a card: one button for each provider that is ready. The conversation is created without a
 * message, so the card shows Paseo's own composer, where the model and mode can still be changed before the first one.
 */
export function StartChat({workspace,colors:c,touch,started,close}:{
  workspace:WorkspaceRef,colors:PluginTheme["colors"],touch:boolean,started:(agentId:string)=>void,close?:()=>void
}){
  const t=useT();
  const paseo=usePaseo();
  const [pending,setPending]=useState(()=>creating.get(workspace.key)?.provider??null);
  useEffect(()=>{
    let shown=true;
    void creating.get(workspace.key)?.done.then(()=>{if(shown)setPending(null)});
    return ()=>{shown=false};
  },[workspace.key]);
  const [error,setError]=useState<string|null>(null);
  // Every card asks the same question, so they share the answer.
  const providers=useQuery({queryKey:["agent-dashboard","providers",workspace.hostId],staleTime:60000,retry:1,
    queryFn:async()=>startable((await paseo.providers.waitForReady()).entries)});
  async function start(entry:NonNullable<typeof providers.data>[number]){
    if(creating.has(workspace.key))return;
    setPending(entry.provider);setError(null);
    const made=(async()=>{
      // The model last used with this provider is the likeliest choice; without the list, its default will do.
      const used=await paseo.agents.list().then(list=>list.entries.map(e=>e.agent),()=>[]);
      return paseo.workspaces.ref(workspace).agents.create({config:startConfig(entry,used)});
    })();
    const settled=()=>{creating.delete(workspace.key)};
    creating.set(workspace.key,{provider:entry.provider,done:made.then(settled,settled)});
    try{
      const agent=await made;
      // It exists now, so a failure to show it is not one to start it: it is among the tabs either way.
      try{started(agent.id)}catch(failure){console.error(failure)}
      close?.();
    }catch(failure){
      setError(failure instanceof Error?failure.message:String(failure));
    }finally{
      setPending(null);
    }
  }
  const height=touch?42:30;
  return <View testID="start-chat" style={{gap:6,paddingVertical:4}}>
    <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8}}>
      <Text style={{color:c.foregroundMuted,fontSize:13}}>{t("cards.startWith")}</Text>
      {providers.data?.map(entry=>{
        const name=entry.label||entry.provider;
        return <Pressable key={entry.provider} accessibilityRole="button" accessibilityLabel={t("cards.startWithName",{name})}
          accessibilityState={{disabled:pending!==null,busy:pending===entry.provider}} disabled={pending!==null} onPress={()=>void start(entry)}
          style={{height,flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:10,borderRadius:8,borderWidth:1,borderColor:c.border,
            backgroundColor:c.surface2,opacity:pending!==null&&pending!==entry.provider?0.4:1}}>
          <ProviderIcon provider={entry.provider} hostId={workspace.hostId} size={touch?18:15} color={c.foreground}/>
          <Text style={{color:c.foreground,fontSize:13,fontWeight:"600"}}>{pending===entry.provider?t("cards.startingChat"):name}</Text>
        </Pressable>;
      })}
      {providers.isPending && <Text style={{color:c.foregroundMuted,fontSize:13}}>{t("cards.providersLoading")}</Text>}
      {close && <Pressable accessibilityRole="button" accessibilityLabel={t("cards.cancel")} onPress={close}
        style={{width:height,height,alignItems:"center",justifyContent:"center"}}>
        <Icon name="X" size={touch?18:15} color={c.foregroundMuted}/>
      </Pressable>}
    </View>
    {(providers.isError||providers.data?.length===0) && <Pressable accessibilityRole="button" onPress={()=>void providers.refetch()}>
      <Text style={{color:c.statusWarning,fontSize:13}}>{t("cards.noProviders")}</Text>
    </Pressable>}
    {error && <Text accessibilityRole="alert" style={{color:c.statusDanger,fontSize:13}}>{t("cards.startFailed",{error})}</Text>}
  </View>;
}
