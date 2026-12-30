import {useMemo,useState} from "react";
import {Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {HtmlFrame,Icon} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {IS_WEB} from "../web";
import {checksForFrame,pageReport,probedPage,type PageReport} from "./html-probe";

export function Notice({testID,title,lines,action,c}:{
  testID:string,title:string,lines:string[],action?:{icon:string,label:string,press:()=>void},c:PluginTheme["colors"]
}){
  return <View testID={testID} accessibilityRole="alert" style={{paddingHorizontal:16,paddingVertical:12,gap:6,backgroundColor:c.surface1,borderBottomWidth:1,borderColor:c.border}}>
    <Text style={{color:c.foreground,fontSize:14,fontWeight:"600"}}>{title}</Text>
    {lines.map(line=><Text key={line} selectable style={{color:c.foreground,fontSize:13,lineHeight:19}}>{line}</Text>)}
    {action && <Pressable accessibilityRole="button" onPress={action.press}
      style={({pressed})=>({alignSelf:"flex-start",minHeight:34,marginTop:4,paddingHorizontal:12,flexDirection:"row",alignItems:"center",gap:6,borderWidth:1,borderColor:c.border,borderRadius:6,backgroundColor:pressed?c.surface2:c.surface0})}>
      <Icon name={action.icon} size={16} color={c.foreground}/>
      <Text style={{color:c.foreground,fontSize:13}}>{action.label}</Text>
    </Pressable>}
  </View>;
}

/**
 * An HTML file, isolated like Paseo's own preview: scripts run, but without network, storage or navigation.
 * A page that shows nothing there is explained, so that it is not taken for a failure of the pane.
 */
export function HtmlPage({html,c,open}:{html:string,c:PluginTheme["colors"],open?:()=>void}){
  const t=useT();
  const page=useMemo(()=>probedPage(html),[html]);
  const [report,setReport]=useState<PageReport|null>(null);
  const [left,setLeft]=useState(false);
  const reasons=()=>{
    const found=[
      ...(left?[t("cards.pageLeft")]:[]),
      ...(report?.errors.length?[t("cards.pageErrors",{errors:report.errors.join(" / ")})]:[]),
      ...(report?.missing.length?[t("cards.pageMissing",{files:report.missing.join(", ")})]:[]),
      // In the phone apps the page is not inside another one.
      ...(IS_WEB&&checksForFrame(html)?[t("cards.pageFramed")]:[])
    ];
    return found.length?found:[t("cards.pageSilent")];
  };
  return <View style={{flex:1}}>
    {(left||report?.blank) && <Notice testID="page-blank" c={c} title={t("cards.pageBlank")} lines={[t("cards.pageBlankWhy"),...reasons()]}
      action={open&&{icon:"Globe",label:t("cards.openBrowser"),press:open}}/>}
    {/* Pages expect a browser's white behind them. */}
    <View style={{flex:1,backgroundColor:"#fff"}}><HtmlFrame testID="html-page" html={page} fill
      onMessage={message=>{const next=pageReport(message);if(next)setReport(next)}}
      onError={event=>{if(event.type==="navigation")setLeft(true)}}/></View>
  </View>;
}
