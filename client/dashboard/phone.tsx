import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import {Keyboard,Platform,Pressable,Text,View,type FlatList as NativeFlatList} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {useWorkspace,type WorkspaceRef} from "@getpaseo/plugin/client";
import {FlatList,Icon,ScrollView} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {useDismiss} from "../web";

type Colors=PluginTheme["colors"];

/** How long a card rests before its neighbours load their conversations, so that they do not do so under a swipe. */
const REST=500;

/**
 * The cards side by side, one to a screen: a swipe sideways anywhere on a card goes to the next, as in Trello, and up and
 * down scrolls the conversation. The device itself pages the list, and the neighbours are mounted before they are needed.
 */
export function CardPager({cards,at,settle,load,render}:{
  cards:readonly WorkspaceRef[],at:number,/** A swipe ended on this card. */settle:(at:number)=>void,
  /** These cards may load their conversations. */load:(cards:readonly number[])=>void,render:(card:WorkspaceRef,at:number)=>ReactNode
}){
  const [size,setSize]=useState({width:0,height:0});
  const {width,height}=size;
  const list=useRef<NativeFlatList<WorkspaceRef>>(null);
  // Where the list stands; `at` follows it after a swipe, and it follows `at` otherwise.
  const place=useRef(at);
  const key=cards[at]?.key;
  const shown=useRef(key);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{
    const same=shown.current===key,from=place.current;
    shown.current=key;
    // What is typed must not go to the conversation that was left.
    if(!same)Keyboard.dismiss();
    if(!width||from===at)return;
    place.current=at;
    // The same card at another place (the order changed) must not seem to move.
    list.current?.scrollToOffset({offset:at*width,animated:!same&&Math.abs(at-from)===1});
  },[at,key,width]);
  const loading=useRef(load);
  loading.current=load;
  useEffect(()=>{
    loading.current([at]);
    const rest=setTimeout(()=>loading.current([at,at+1,at-1]),REST);
    return ()=>clearTimeout(rest);
  },[at,key]);
  const x=useRef(0);
  const wait=(ms:number)=>{clearTimeout(timer.current);timer.current=setTimeout(()=>latest.current(x.current),ms)};
  const arrive=(x:number)=>{
    clearTimeout(timer.current);
    const to=Math.max(0,Math.min(cards.length-1,Math.round(x/width)));
    if(to===place.current)return;
    place.current=to;
    shown.current=cards[to]?.key;
    Keyboard.dismiss();
    settle(to);
  };
  const latest=useRef(arrive);
  latest.current=arrive;
  return <View testID="card-pager" style={{flex:1,minHeight:0}} onLayout={event=>{
    const {width,height}=event.nativeEvent.layout;
    setSize(old=>old.width===width&&old.height===height?old:{width,height});
  }}>
    {/* Paseo's own list: on a phone it also keeps a swipe on it from opening the sidebar. */}
    {width>0 && <FlatList<WorkspaceRef> key={width} ref={list} horizontal pagingEnabled data={cards} keyExtractor={w=>w.key} initialScrollIndex={at}
      getItemLayout={(_,index)=>({length:width,offset:width*index,index})} windowSize={3} initialNumToRender={1} maxToRenderPerBatch={1}
      // Android would take the cards beside the screen out of the window, and a long press no longer selects text that was.
      removeClippedSubviews={false}
      showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" directionalLockEnabled nestedScrollEnabled style={{flex:1}}
      onScrollBeginDrag={()=>clearTimeout(timer.current)} onMomentumScrollBegin={()=>clearTimeout(timer.current)}
      onMomentumScrollEnd={event=>arrive(event.nativeEvent.contentOffset.x)}
      // A finger lifted exactly on a card gives no momentum, and browsers never tell when a scroll ends.
      onScrollEndDrag={()=>wait(400)} scrollEventThrottle={32}
      onScroll={event=>{x.current=event.nativeEvent.contentOffset.x;if(Platform.OS==="web")wait(120)}}
      renderItem={({item,index})=><View accessibilityElementsHidden={index!==at} importantForAccessibility={index===at?"auto":"no-hide-descendants"}
        aria-hidden={index!==at} style={{width,height}}>{render(item,index)}</View>}/>}
  </View>;
}

/** A keyboard that opens within this time of a touch on a conversation was opened by its composer. */
const FOCUS=2000;

/**
 * Whether the keyboard of a phone app is open for a conversation. Paseo limits its composer to a part of what the keyboard
 * leaves of the conversation's height, which on a card is about one line, so the card then drops everything around it.
 * Browsers do not count: their composer does not depend on the keyboard.
 */
export function useTyping(phone:boolean){
  const [typing,setTyping]=useState(false);
  const touched=useRef(-Infinity);
  const watch=phone&&Platform.OS!=="web";
  useEffect(()=>{
    if(!watch)return;
    const opened=Keyboard.addListener("keyboardDidShow",()=>{if(Date.now()-touched.current<FOCUS)setTyping(true)});
    const closed=Keyboard.addListener("keyboardDidHide",()=>setTyping(false));
    return ()=>{opened.remove();closed.remove();setTyping(false)};
  },[watch]);
  return {typing,touch:useCallback(()=>{touched.current=Date.now()},[])};
}

/** While shown, Escape and Android's back button close what it belongs to. */
export function Dismiss({close}:{close:()=>void}){
  useDismiss(close);
  return null;
}

/** A list at the foot of a card, over its conversation, which stays mounted. On touch the row below stays free to switch lists. */
export function CardMenu({testID,c,touch,height,close,footer,children}:{
  testID:string,c:Colors,touch:boolean,height:number,close:()=>void,footer?:ReactNode,children:ReactNode
}){
  const t=useT();
  useDismiss(close);
  return <View testID={testID} pointerEvents="box-none" style={{position:"absolute",top:0,left:0,right:0,bottom:0,zIndex:2}}>
    <Pressable accessibilityLabel={t("cards.close")} onPress={close} style={{position:"absolute",top:0,left:0,right:0,bottom:touch?54:0}}/>
    <View accessibilityRole="menu" style={{position:"absolute",left:10,right:10,bottom:touch?54:32,maxHeight:height,
      borderRadius:8,borderWidth:1,borderColor:c.border,backgroundColor:c.surface1,overflow:"hidden"}}>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{flexGrow:0,flexShrink:1}}>{children}</ScrollView>
      {footer}
    </View>
  </View>;
}

function CardChoice({item,current,starred,pick,c}:{item:WorkspaceRef,current:boolean,starred:boolean,pick:()=>void,c:Colors}){
  const w=useWorkspace(item);
  const name=w?.title||w?.name||"";
  const project=w?.projectDisplayName;
  return <Pressable accessibilityRole="menuitem" accessibilityState={{selected:current}} onPress={pick}
    style={{minHeight:46,flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:12,backgroundColor:current?c.surface2:"transparent"}}>
    <Text numberOfLines={1} style={{flex:1,color:c.foreground,fontSize:14,fontWeight:current?"700":"400"}}>
      {starred?"★ ":""}{project&&project!==name?<Text style={{color:c.foregroundMuted,fontWeight:"400"}}>{project} › </Text>:null}{name}
    </Text>
    {current && <Icon name="Check" size={16} color={c.foreground}/>}
  </Pressable>;
}

/** Every card in the order of the sidebar, to go to one directly. */
export function CardJump({cards,current,starred,go,close,height,c}:{
  cards:readonly WorkspaceRef[],current:string,starred:(key:string)=>boolean,go:(key:string)=>void,close:()=>void,height:number,c:Colors
}){
  return <CardMenu testID="card-jump" c={c} touch height={height} close={close}>
    {cards.map(w=><CardChoice key={w.key} item={w} current={w.key===current} starred={starred(w.key)} c={c} pick={()=>{close();go(w.key)}}/>)}
  </CardMenu>;
}

/** The foot of a phone's card, within reach of the thumb: previous card, address, position, next card. */
export function CardBar({at,count,go,list,listing,c,children}:{
  at:number,count:number,go:(at:number)=>void,list:()=>void,listing:boolean,c:Colors,children?:ReactNode
}){
  const t=useT();
  const step=(icon:string,label:string,to:number)=>{
    const off=to<0||to>=count;
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:off}} disabled={off} onPress={()=>go(to)}
      style={{width:46,height:46,alignItems:"center",justifyContent:"center",opacity:off?0.3:1}}>
      <Icon name={icon} size={22} color={c.foreground}/>
    </Pressable>;
  };
  return <View testID="card-bar" style={{flexDirection:"row",alignItems:"center",marginHorizontal:-6}}>
    {step("ChevronLeft",t("cards.previousCard"),at-1)}
    <View style={{flex:1,minWidth:0}}>{children}</View>
    <Pressable testID="card-position" accessibilityRole="button" accessibilityLabel={t("cards.listCards")} accessibilityState={{expanded:listing}} onPress={list}
      style={{minWidth:46,height:46,paddingHorizontal:4,alignItems:"center",justifyContent:"center"}}>
      <Text style={{color:c.foreground,fontSize:13,fontWeight:"600"}}>{count?at+1:0}/{count}</Text>
    </Pressable>
    {step("ChevronRight",t("cards.nextCard"),at+1)}
  </View>;
}
