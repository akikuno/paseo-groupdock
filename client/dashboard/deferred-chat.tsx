import {memo,useCallback,useEffect,useRef,useState} from "react";
import {Pressable,Text,View} from "react-native";
import {AgentChat} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {chatState} from "../web";
import type {createChatQueue} from "./chat-queue";
import {useOwnSwipes} from "./swipes";

export type ChatQueue=ReturnType<typeof createChatQueue>;
const composer={controls:"all"} as const;
/** How often a starting chat is looked at, how long the others wait for the text of the top card, and for the code. */
const LOOK=50,TEXT_WAIT=1000,CODE_WAIT=20000;

/**
 * Web: Paseo downloads its chat code when the first chat is shown. React draws a chat that waited for it only when
 * nothing else is left to do, which takes seconds while agents write. Until the code was seen to be there, a waiting
 * chat is therefore mounted anew: a new one is drawn at once. Nothing of a conversation exists before that.
 */
let codeThere=false;

export const DeferredChat=memo(function DeferredChat({queue,row,index,hostId,agentId,muted,preview,inList}:{
  queue:ChatQueue,row:number,index:number,hostId:string,agentId:string,muted:string,
  /** Without a composer Paseo does not take the conversation as seen, so its notice stays. */preview:boolean,
  /** The card is in a list that scrolls up and down, as the conversation does. */inList:boolean
}){
  const t=useT();
  const [ready,setReady]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [waiting,setWaiting]=useState(false);
  const box=useRef<View>(null);
  const release=useRef<(()=>void)|null>(null);
  const settled=useCallback(()=>{release.current?.();release.current=null},[]);
  useEffect(()=>{
    if(ready)return;
    const leave=queue.enqueue(row,index,()=>{release.current=leave;setReady(true)});
    // Once it started, it holds its turn until its text is there.
    return ()=>{if(release.current!==leave)leave()};
  },[ready,queue,row,index]);
  useEffect(()=>settled,[settled]);
  const touched=useOwnSwipes(box,ready&&inList);
  useEffect(()=>{
    if(!ready)return;
    const began=Date.now();
    let drawn=0,timer:ReturnType<typeof setTimeout>|undefined;
    const look=()=>{
      const state=chatState(box.current),now=Date.now();
      if(state==="code"&&!codeThere&&now-began<CODE_WAIT){
        setWaiting(true);
        setAttempt(n=>n+1);
      }else{
        setWaiting(false);
        // Still absent when the wait is over: this chat is left to React, and the others may start.
        if(state==="code")return settled();
        codeThere=true;
        drawn||=now;
        if(state!=="empty"||now-drawn>=TEXT_WAIT)return settled();
      }
      timer=setTimeout(look,LOOK);
    };
    look();
    return ()=>clearTimeout(timer);
  },[ready,settled]);
  // Once loaded, keep the live composer mounted while its card is mounted.
  if(ready) return <View ref={box} onTouchStart={touched} style={{flex:1,minHeight:0}}>
    <View style={{flex:1,minHeight:0,opacity:waiting?0:1}}>
      <AgentChat key={attempt} hostId={hostId} agentId={agentId} composer={preview?false:composer}/>
    </View>
    {waiting && <View pointerEvents="none" style={{position:"absolute",top:0,bottom:0,left:0,right:0,alignItems:"center",justifyContent:"center"}}>
      <Text style={{color:muted,fontSize:13}}>{t("cards.loadingChat")}</Text>
    </View>}
  </View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={t("cards.loadFirst")}
    onPress={()=>setReady(true)} style={{flex:1,alignItems:"center",justifyContent:"center"}}>
    <Text style={{color:muted,fontSize:13}}>{t("cards.loadingChat")}</Text>
  </Pressable>;
});
