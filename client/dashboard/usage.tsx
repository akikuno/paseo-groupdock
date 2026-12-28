import {Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {Modal} from "@getpaseo/plugin/client/ui";
import {useLocale,useT,type Translate} from "../i18n";

export type Meter={label:string,percent:number,retained:boolean,resets?:string};
export const meterColor=(percent:number,c:PluginTheme["colors"])=>
  percent>=95?c.statusDanger:percent>=85?c.statusWarning:c.foregroundMuted;

/** When a meter resets: how long from `now`, in minutes under an hour, and the local time. Past times say so. */
export const resetText=(time:string,t:Translate,locale:string,now=Date.now())=>{
  const ms=Date.parse(time)-now;
  const at=new Date(time).toLocaleString(locale,{weekday:"short",month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"});
  // Not a number for an unreadable time: say nothing about how long is left.
  if(!(ms>0))return t("cards.reset",{at});
  // Whole minutes still to go, so the last seconds read as one minute and never as none.
  const minutes=Math.ceil(ms/60000);
  if(minutes<60)return t("cards.resetsIn",{left:t("cards.minutes",{m:minutes}),at});
  const left=Math.round(minutes/60);
  const days=left>=24?t("cards.days",{d:Math.floor(left/24)}):"";
  const hours=left%24?t("cards.hours",{h:left%24}):"";
  return t("cards.resetsIn",{left:(days+hours).trim(),at});
};

/** For apps without the host's usage button to open: the same weekly numbers with their reset times. */
export function UsageModal({meters,host,c,close}:{meters:readonly Meter[],host:string,c:PluginTheme["colors"],close:()=>void}){
  const t=useT();
  const locale=useLocale();
  return <Modal open title={t("cards.usage")} onOpenChange={open=>{if(!open)close()}}>
    <Modal.Content>
      <Text style={{color:c.foregroundMuted,fontSize:13}}>{host}</Text>
      {meters.map(m=><View key={m.label} style={{gap:6,padding:14,borderWidth:1,borderColor:c.border,borderRadius:8}}>
        <View style={{flexDirection:"row",justifyContent:"space-between",gap:8}}>
          <Text style={{flexShrink:1,color:c.foreground,fontSize:15,fontWeight:"600"}}>{t("cards.meter",{name:m.label})}</Text>
          <Text style={{color:c.foreground,fontSize:15}}>{t("cards.used",{percent:m.percent})}{m.retained?t("cards.last"):""}</Text>
        </View>
        <View style={{height:6,borderRadius:3,backgroundColor:c.surface2}}>
          <View style={{height:6,borderRadius:3,width:`${m.percent}%`,backgroundColor:meterColor(m.percent,c)}}/>
        </View>
        {m.resets && <Text style={{color:c.foregroundMuted,fontSize:13}}>{resetText(m.resets,t,locale)}</Text>}
      </View>)}
    </Modal.Content>
  </Modal>;
}
