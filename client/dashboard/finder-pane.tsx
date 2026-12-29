import {Text} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {useAgent} from "@getpaseo/plugin/client";
import {useQuery} from "@tanstack/react-query";
import {useT} from "../i18n";
import {findChatFinder} from "./chat-finder";
import {SidePane,type PaneSize,type Side} from "./side-pane";

type AgentRef=Exclude<Parameters<typeof useAgent>[0],string|null|undefined>;
export type Finding={ref:AgentRef,name:string,side:Side};

/** Chat Finder beside the cards, for the conversation of the card it was opened from. */
export function FinderPane({finding,size,theme,narrow,escape,openChat,close}:{
  finding:Finding,size:PaneSize,theme:PluginTheme,narrow:boolean,escape:boolean,openChat:(agentId:string)=>void,close:()=>void
}){
  const t=useT();
  const {id,hostId}=finding.ref;
  const finder=useQuery({queryKey:["agent-dashboard","finder",hostId,id],queryFn:async()=>({Finder:await findChatFinder(id,hostId)}),
    staleTime:0,gcTime:0,retry:false,refetchOnWindowFocus:false,structuralSharing:false});
  const Finder=finder.data?.Finder;
  return <SidePane testID="finder-pane" side={finding.side} size={size} theme={theme} narrow={narrow} escape={escape} close={close}
    title={t("cards.findIn",{name:finding.name})}>
    {Finder?<Finder key={hostId+id} agentId={id} hostId={hostId} theme={theme} openChat={openChat}/>
      :<Text style={{padding:16,color:theme.colors.foregroundMuted}}>{finder.isPending?t("cards.fileLoading"):t("cards.findMissing")}</Text>}
  </SidePane>;
}
