import type {ReactNode} from "react";
import {Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {Icon} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {useDismiss} from "../web";

export type Side="left"|"right";
export type PaneAction={icon:string,label:string,press:()=>void};

/** Something opened from a card, over the half of the screen away from it. The cards stay as they are. */
export function SidePane({testID,side,theme,narrow,escape,title,back,actions=[],close,children}:{
  testID:string,side:Side,theme:PluginTheme,narrow:boolean,/** Escape closes it, unless it ends something else first. */escape:boolean,
  title:string,back?:PaneAction,actions?:readonly PaneAction[],close:()=>void,children:ReactNode
}){
  const t=useT();
  const c=theme.colors;
  useDismiss(close,escape);
  const button=({icon,label,press}:PaneAction)=>
    <Pressable key={icon} accessibilityRole="button" accessibilityLabel={label} onPress={press} style={{height:narrow?46:34,minWidth:narrow?44:undefined,justifyContent:"center",paddingHorizontal:8,flexDirection:"row",alignItems:"center",gap:4}}>
      <Icon name={icon} size={16} color={c.foreground}/>
      {!narrow && <Text style={{color:c.foreground,fontSize:12}}>{label}</Text>}
    </Pressable>;
  return <View testID={testID} style={{position:"absolute",top:0,bottom:0,[side]:0,width:narrow?"100%":"50%",zIndex:3,
    backgroundColor:c.surface0,borderColor:c.foregroundMuted,[side==="left"?"borderRightWidth":"borderLeftWidth"]:narrow?0:2}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:4,paddingLeft:back?4:12,paddingRight:4,backgroundColor:c.surface1,borderBottomWidth:1,borderColor:c.border}}>
      {back && button(back)}
      <Text numberOfLines={1} ellipsizeMode="head" style={{flex:1,minWidth:0,color:c.foreground,fontSize:13,fontWeight:"600"}}>{title}</Text>
      {actions.map(button)}
      {button({icon:"X",label:t("cards.fileClose"),press:close})}
    </View>
    <View style={{flex:1,minHeight:0}}>{children}</View>
  </View>;
}
