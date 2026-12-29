import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {useSettings} from "@getpaseo/plugin/client";
import {Icon,Markdown,ScrollView,useToast} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {hasFont,useDismiss,useStyleSheet} from "../web";
import {FONTS,MARGINS,PAGES,USUAL_LOOK,nextSize,readerCss,readerSettings,type Look,type Page} from "./reader-look";

type Colors=PluginTheme["colors"];
const READER="markdown-reader";

/** The look of Markdown files on this device, held by the screen so that closing a file loses no change. A change shows at once and is saved when no other save runs. */
export function useLook():[Look,(change:Partial<Look>)=>void]{
  const t=useT();
  const toast=useToast();
  const settings=useSettings(readerSettings);
  const [chosen,setChosen]=useState<Partial<Look>>({});
  const [saves,setSaves]=useState(0);
  const saving=useRef(false),tried=useRef("");
  const saved=settings.status==="ready"?settings.values:USUAL_LOOK;
  const look={...saved,...chosen};
  const wanted=JSON.stringify(look);
  const revision=settings.status==="ready"?settings.revision:undefined;
  useEffect(()=>{
    if(settings.status!=="ready"||saving.current||wanted===JSON.stringify({...settings.values}))return;
    const attempt=wanted+revision;
    // Once per revision, so that a failing save does not repeat.
    if(tried.current===attempt)return;
    tried.current=attempt;
    saving.current=true;
    settings.save(look,settings.revision).catch(()=>false).then(ok=>{if(!ok)toast.show(t("cards.saveFailed"))})
      .finally(()=>{saving.current=false;setSaves(n=>n+1)});
  },[wanted,revision,saves,settings.status]);
  return [look,change=>{
    if(settings.status==="error"||settings.status==="invalid")toast.show(t("cards.saveFailed"));
    setChosen(before=>({...before,...change}));
  }];
}

export function MarkdownPage({text,look,note}:{text:string,look:Look,note?:ReactNode}){
  useStyleSheet(useMemo(()=>readerCss(`[data-testid="${READER}"]`,look),[JSON.stringify(look)]));
  // Room for the marks of a list, which stand outside its text.
  return <ScrollView style={{flex:1,backgroundColor:look.page==="auto"?undefined:PAGES[look.page].background}}
    contentContainerStyle={{paddingVertical:16,paddingHorizontal:MARGINS[look.margins]}}>
    <View testID={READER}><Markdown>{text}</Markdown></View>
    {note}
  </ScrollView>;
}

function Choice({on,press,c,page,children}:{on:boolean,press:()=>void,c:Colors,/** Shows this page's own colours. */page?:Page,children:ReactNode}){
  return <Pressable accessibilityRole="radio" accessibilityState={{checked:on}} onPress={press}
    style={{flexGrow:1,minHeight:40,paddingHorizontal:10,alignItems:"center",justifyContent:"center",borderRadius:8,
      borderWidth:2,borderColor:on?page?.text??c.foreground:page?.background??c.border,backgroundColor:page?.background??c.surface1}}>{children}</Pressable>;
}

/** Theme, font, size and spacing in one panel over the page, like the "Aa" of an e-book reader. The page behind it shows each choice. */
export function LookPanel({look,change,escape,close,c}:{look:Look,change:(change:Partial<Look>)=>void,escape:boolean,close:()=>void,c:Colors}){
  const t=useT();
  useDismiss(close,escape);
  const fonts=useMemo(()=>(Object.keys(FONTS) as (keyof typeof FONTS)[]).filter(f=>{
    const needs=FONTS[f].needs;
    return !needs||needs.some(hasFont);
  }),[]);
  const heading=(text:string)=><Text style={{color:c.foregroundMuted,fontSize:12,marginTop:6}}>{text}</Text>;
  const words=(text:string,color=c.foreground,fontFamily?:string)=><Text style={{color,fontSize:13,fontFamily}}>{text}</Text>;
  const row=(children:ReactNode,label:string)=><View accessibilityRole="radiogroup" accessibilityLabel={label} style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{children}</View>;
  const spacing=(key:"lines"|"margins")=>row((["normal","wide","wider"] as const).map(v=>
    <Choice key={v} c={c} on={look[key]===v} press={()=>change({[key]:v})}>{words(t(`cards.spacing_${v}`))}</Choice>),t(`cards.reader_${key}`));
  const size=(step:1|-1)=>{
    const next=nextSize(look.size,step);
    return <Pressable accessibilityRole="button" accessibilityLabel={t(step>0?"cards.sizeUp":"cards.sizeDown")} disabled={next===null}
      onPress={()=>next!==null&&change({size:next})}
      style={{flex:1,minHeight:40,alignItems:"center",justifyContent:"center",borderRadius:8,borderWidth:1,borderColor:c.border,backgroundColor:c.surface1,opacity:next===null?0.4:1}}>
      <Text style={{color:c.foreground,fontSize:step>0?22:14}}>A</Text>
    </Pressable>;
  };
  return <>
    <Pressable accessibilityLabel={t("cards.fileClose")} onPress={close} style={{position:"absolute",top:0,bottom:0,left:0,right:0,zIndex:1}}/>
    <View testID="look-panel" style={{position:"absolute",top:8,right:8,width:320,maxWidth:"95%",maxHeight:"96%",zIndex:2,
      backgroundColor:c.surface2,borderWidth:1,borderColor:c.foregroundMuted,borderRadius:12,overflow:"hidden"}}>
      <ScrollView contentContainerStyle={{padding:12,gap:6}}>
        <View style={{flexDirection:"row",alignItems:"center"}}>
          <Text style={{flex:1,color:c.foreground,fontSize:14,fontWeight:"700"}}>{t("cards.reader")}</Text>
          <Pressable accessibilityRole="button" onPress={()=>change(USUAL_LOOK)} style={{minHeight:32,justifyContent:"center",paddingHorizontal:8}}>{words(t("cards.readerReset"),c.foregroundMuted)}</Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("cards.fileClose")} onPress={close} style={{width:32,height:32,alignItems:"center",justifyContent:"center"}}><Icon name="X" size={16} color={c.foreground}/></Pressable>
        </View>
        {heading(t("cards.reader_page"))}
        {row(<>
          <Choice c={c} on={look.page==="auto"} press={()=>change({page:"auto"})}>{words(t("cards.page_auto"))}</Choice>
          <View style={{width:"100%"}}/>
          {(Object.keys(PAGES) as (keyof typeof PAGES)[]).map(p=>
            <Choice key={p} c={c} on={look.page===p} press={()=>change({page:p})} page={PAGES[p]}>{words((look.page===p?"✓ ":"")+t(`cards.page_${p}`),PAGES[p].text)}</Choice>)}
        </>,t("cards.reader_page"))}
        {heading(t("cards.reader_font"))}
        {row(<>
          <Choice c={c} on={look.font==="default"} press={()=>change({font:"default"})}>{words(t("cards.font_default"))}</Choice>
          {fonts.map(f=><Choice key={f} c={c} on={look.font===f} press={()=>change({font:f})}>{words(t(`cards.font_${f}`),c.foreground,FONTS[f].css)}</Choice>)}
        </>,t("cards.reader_font"))}
        {heading(t("cards.reader_size"))}
        <View style={{flexDirection:"row",alignItems:"center",gap:6}}>
          {size(-1)}
          <Text testID="look-size" style={{width:44,textAlign:"center",color:c.foreground,fontSize:14}}>{look.size}</Text>
          {size(1)}
        </View>
        {heading(t("cards.reader_lines"))}
        {spacing("lines")}
        {heading(t("cards.reader_margins"))}
        {spacing("margins")}
      </ScrollView>
    </View>
  </>;
}
