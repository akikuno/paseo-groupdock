import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {Icon} from "@getpaseo/plugin/client/ui";
import {useT} from "../i18n";
import {downloadCard,downloadPath,downloadQueue,downloadState} from "./download";
import type {OpenFile} from "./file-pane";

const DONE_FOR=4000;
const none=()=>()=>{};
const empty:never[]=[];

/** Downloads a file at once and says how it goes. It leaves by itself when the file is through. */
export function DownloadNotice({hostId,file,c,close,details,instead}:{
  hostId:string,file:OpenFile,c:PluginTheme["colors"],close:()=>void,/** Opens the pane on the download. */details:()=>void,
  /** Opens the file itself, as nothing could start; false when something else was opened meanwhile. */instead:()=>boolean
}){
  const t=useT();
  const [queue]=useState(()=>downloadQueue(hostId));
  const rows=useSyncExternalStore(queue?.subscribe??none,queue?.snapshot??(()=>empty));
  const [started,setStarted]=useState(false);
  const [refused,setRefused]=useState(false);
  const {workspaceId,directory,path}=file;
  const target=downloadPath(directory,path);
  const name=target.split("/").at(-1);
  const actions=useRef({close,instead});
  actions.current={close,instead};
  useEffect(()=>{
    let gone=false;
    const refuse=()=>{if(!gone&&!actions.current.instead())setRefused(true)};
    // Files outside the workspace, missing ones and folders end here: the pane tells which.
    downloadCard(hostId,workspaceId,directory,path).then(found=>{
      if(gone)return;
      if(!found?.queue)return refuse();
      found.queue.start({workspaceId,path:found.path,name:found.name,size:found.size});
      setStarted(true);
    }).catch(refuse);
    return ()=>{gone=true};
  },[hostId,workspaceId,directory,path]);
  const row=rows.find(r=>r.workspaceId===workspaceId&&r.path===target);
  const now=refused?{state:"failed" as const}:started?downloadState(row):{state:"active" as const,percent:null};
  useEffect(()=>{
    if(now.state==="stopped")actions.current.close();
    if(now.state!=="done")return;
    const timer=setTimeout(()=>actions.current.close(),DONE_FOR);
    return ()=>clearTimeout(timer);
  },[now.state]);
  const failed=now.state==="failed",active=now.state==="active";
  return <View testID="download-notice" accessibilityLiveRegion="polite" style={{width:"100%",maxWidth:420,overflow:"hidden",backgroundColor:c.surface1,borderWidth:1,borderColor:c.foregroundMuted,borderRadius:8}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:10,paddingLeft:12}}>
      <Icon name={failed?"CircleAlert":active?"Download":"Check"} size={18} color={c.foreground}/>
      <View style={{flex:1,minWidth:0,paddingVertical:8}}>
        <Text numberOfLines={1} ellipsizeMode="middle" style={{color:c.foreground,fontSize:13,fontWeight:"600"}}>{name}</Text>
        <Text style={{color:c.foregroundMuted,fontSize:12}}>{failed?t("cards.downloadStopped"):now.state==="active"
          ?t("cards.downloadActive")+(now.percent===null?"":` ${now.percent}%`):t("cards.downloadDone")}</Text>
      </View>
      {failed && <Pressable accessibilityRole="button" onPress={details} style={{minHeight:44,paddingHorizontal:10,justifyContent:"center"}}>
        <Text style={{color:c.foreground,fontSize:13,fontWeight:"600"}}>{t("cards.downloadDetails")}</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={t(active?"cards.downloadCancel":"cards.fileClose")}
        onPress={()=>{if(active&&started&&row)queue?.remove(row);close()}} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}}>
        <Icon name="X" size={16} color={c.foreground}/>
      </Pressable>
    </View>
    {now.state==="active" && <View style={{height:3,width:`${now.percent??0}%`,backgroundColor:c.foreground}}/>}
  </View>;
}
