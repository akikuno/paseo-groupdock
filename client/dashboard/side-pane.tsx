import {useMemo,useRef,useState,type ReactNode} from "react";
import {PanResponder,Pressable,Text,View,type ViewStyle} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {Icon} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {CAN_HOVER,useDismiss,useEscapeKey} from "../web";
import {namesFit,paneShare} from "./pane-size";

export type Side="left"|"right";
export type PaneAction={icon:string,label:string,press:()=>void};
export type PaneSize={/** Width of the screen behind the pane. */frame:number,/** The part of it chosen for panes. */share?:number,choose:(share:number|undefined)=>void};

const web=(style:object)=>style as ViewStyle;
/** Width of the strip that takes the pointer, next to the pane so that it covers no scroll bar in it. */
const HANDLE=CAN_HOVER?12:20;
const DOUBLE_PRESS=350;

/** Dragging the pane's inner edge changes its width; pressing it twice brings back the half. */
function useResize(side:Side,size:PaneSize){
  const [moving,setMoving]=useState<number|null>(null);
  const share=paneShare(moving??size.share,size.frame);
  const live=useRef({side,size,share});
  live.current={side,size,share};
  const drag=useRef<{from:number,to:number|null}|null>(null);
  const pressed=useRef(0);
  const {cancel,handlers}=useMemo(()=>{
    const cancel=()=>{drag.current=null;setMoving(null)};
    const responder=PanResponder.create({
      onStartShouldSetPanResponder:()=>true,
      onPanResponderTerminationRequest:()=>false,
      onPanResponderGrant:()=>{
        const from=live.current.share;
        drag.current={from,to:null};
        // From the press on: a document in the pane would take the moves of the pointer.
        setMoving(from);
      },
      onPanResponderMove:(_,g)=>{
        const d=drag.current;
        if(!d||d.to===null&&Math.abs(g.dx)<3)return;
        const {side,size}=live.current;
        d.to=paneShare(d.from+(side==="left"?g.dx:-g.dx)/size.frame,size.frame);
        setMoving(d.to);
      },
      onPanResponderRelease:()=>{
        const d=drag.current;
        cancel();
        if(!d)return;
        const now=Date.now(),twice=now-pressed.current<DOUBLE_PRESS;
        pressed.current=d.to===null&&!twice?now:0;
        if(d.to!==null)live.current.size.choose(d.to);
        else if(twice)live.current.size.choose(undefined);
      },
      onPanResponderTerminate:cancel
    });
    return {cancel,handlers:responder.panHandlers};
  },[]);
  useEscapeKey(moving!==null,cancel);
  return {share,resizing:moving!==null,handlers};
}

/** Something opened from a card, over the side of the screen away from it. The cards stay as they are. */
export function SidePane({testID,side,size,theme,narrow,escape,title,back,actions=[],over,close,children}:{
  testID:string,side:Side,size:PaneSize,theme:PluginTheme,narrow:boolean,/** Escape closes it, unless it ends something else first. */escape:boolean,
  title:string,back?:PaneAction,actions?:readonly PaneAction[],
  /** Something shown over the content, which may close with Escape while `escape` holds. */over?:(escape:boolean)=>ReactNode,close:()=>void,children:ReactNode
}){
  const t=useT();
  const c=theme.colors;
  const {share,resizing,handlers}=useResize(side,size);
  useDismiss(close,escape&&!resizing&&!over);
  const width=`${share*100}%` as const;
  const named=!narrow&&namesFit([...(back?[back.label]:[]),...actions.map(a=>a.label),t("cards.fileClose")],share*size.frame);
  const button=({icon,label,press}:PaneAction)=>
    <Pressable key={icon} accessibilityRole="button" accessibilityLabel={label} onPress={press} style={{height:narrow?46:34,minWidth:narrow?44:named?undefined:34,justifyContent:"center",paddingHorizontal:8,flexDirection:"row",alignItems:"center",gap:4}}>
      <Icon name={icon} size={16} color={c.foreground}/>
      {named && <Text style={{color:c.foreground,fontSize:12}}>{label}</Text>}
    </Pressable>;
  return <><View testID={testID} style={{position:"absolute",top:0,bottom:0,[side]:0,width:narrow?"100%":width,zIndex:3,
    backgroundColor:c.surface0,borderColor:c.foregroundMuted,[side==="left"?"borderRightWidth":"borderLeftWidth"]:narrow?0:2}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:4,paddingLeft:back?4:12,paddingRight:4,backgroundColor:c.surface1,borderBottomWidth:1,borderColor:c.border}}>
      {back && button(back)}
      <Text numberOfLines={1} ellipsizeMode="head" style={{flex:1,minWidth:0,color:c.foreground,fontSize:13,fontWeight:"600"}}>{title}</Text>
      {actions.map(button)}
      {button({icon:"X",label:t("cards.fileClose"),press:close})}
    </View>
    <View style={{flex:1,minHeight:0}}>{children}{over?.(escape&&!resizing)}</View>
  </View>
  {!narrow && resizing && <View testID="pane-shield" style={web({position:"absolute",top:0,bottom:0,left:0,right:0,zIndex:4,cursor:"col-resize",userSelect:"none"})}/>}
  {!narrow && <View testID="pane-resize" accessibilityLabel={t("cards.paneResize")} {...handlers}
    style={web({position:"absolute",top:0,bottom:0,[side]:width,width:HANDLE,zIndex:5,justifyContent:"center",alignItems:side==="left"?"flex-start":"flex-end",
      cursor:"col-resize",touchAction:"none",userSelect:"none"})}>
    <View pointerEvents="none" style={{width:6,height:48,borderRadius:3,backgroundColor:resizing?c.foreground:c.foregroundMuted}}/>
  </View>}
  </>;
}
