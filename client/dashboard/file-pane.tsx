import {useCallback,useMemo,useState} from "react";
import {Image,Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {openExternalUrl,useRpc} from "@getpaseo/plugin/client";
import {DocumentFrame,HtmlFrame,Icon,Markdown,ScrollView} from "@getpaseo/plugin/client/ui";
import {useQuery} from "@tanstack/react-query";
import {listLinkedFolder,loadWordViewer,readLinkedFile} from "../../shared/dashboard/file";
import {useT} from "../i18n";
import {useBlobUrl,useEscapeKeyBehindDialogs} from "../web";
import {asText,fileKind,type FileLink} from "./file-link";
import {findPdfReader} from "./pdf-glide";
import {wordPage} from "./word";

export type OpenFile=FileLink&{workspaceId:string,directory:string,side:"left"|"right",/** The folder it was chosen in. */from?:OpenFile};
/** Text beyond this is cut: a longer one would stall the cards behind it. */
const TEXT_LIMIT=300000;

function WordDocument({bytes,c}:{bytes:Uint8Array,c:PluginTheme["colors"]}){
  const t=useT();
  const load=useRpc(loadWordViewer);
  const viewer=useQuery({queryKey:["agent-dashboard","word-viewer"],queryFn:()=>load({}),staleTime:Infinity,retry:1});
  const html=useMemo(()=>viewer.data&&wordPage(viewer.data,bytes,c.surface0),[viewer.data,bytes,c.surface0]);
  const [state,setState]=useState<"loading"|"ready"|"failed">("loading");
  if(state==="failed"||viewer.isError)return <Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.fileBinary")}</Text>;
  return <View style={{flex:1}}>
    {state==="loading" && <Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.fileLoading")}</Text>}
    {html && <HtmlFrame testID="word-document" html={html} fill onMessage={message=>{
      const {ready,failed,open}=(message??{}) as {ready?:boolean,failed?:string,open?:string};
      if(ready)setState("ready");
      else if(failed)setState("failed");
      else if(typeof open==="string"&&/^(https?|mailto):/i.test(open))void openExternalUrl(open);
    }}/>}
  </View>;
}

function Content({file,bytes,c}:{file:OpenFile,bytes:Uint8Array,c:PluginTheme["colors"]}){
  const t=useT();
  const {kind,type}=fileKind(file.path);
  const url=useBlobUrl(kind==="pdf"||kind==="image"?bytes:null,type);
  const text=useMemo(()=>kind==="pdf"||kind==="image"||kind==="word"?null:asText(bytes),[bytes,kind]);
  if(kind==="pdf")return url?<DocumentFrame url={url}/>:null;
  if(kind==="image")return url?<Image source={{uri:url}} resizeMode="contain" style={{flex:1,margin:12}}/>:null;
  if(kind==="word")return <WordDocument bytes={bytes} c={c}/>;
  if(text===null)return <Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.fileBinary")}</Text>;
  // Same isolation as Paseo's own HTML preview: scripts run, but without network, storage or navigation.
  // Pages expect a browser's white behind them.
  if(kind==="html")return <View style={{flex:1,backgroundColor:"#fff"}}><HtmlFrame html={text} fill/></View>;
  const shown=text.slice(0,TEXT_LIMIT);
  return <ScrollView style={{flex:1}} contentContainerStyle={{padding:16}}>
    {kind==="markdown"?<Markdown>{shown}</Markdown>
      :<Text selectable style={{color:c.foreground,fontFamily:"monospace",fontSize:13,lineHeight:19}}>{shown}</Text>}
    {shown.length<text.length && <Text style={{color:c.foregroundMuted,paddingTop:12}}>{t("cards.fileCut")}</Text>}
  </ScrollView>;
}

type Folder={folder:string,entries:{name:string,folder:boolean}[],total:number};
function FolderList({folder,c,choose}:{folder:Folder,c:PluginTheme["colors"],choose:(path:string)=>void}){
  const t=useT();
  return <ScrollView testID="folder-list" style={{flex:1}} contentContainerStyle={{paddingVertical:8}}>
    {folder.entries.map(e=><Pressable key={e.name} accessibilityRole="button" onPress={()=>choose(folder.folder+e.name)}
      style={({pressed})=>({minHeight:34,paddingHorizontal:16,paddingVertical:6,flexDirection:"row",alignItems:"center",gap:8,backgroundColor:pressed?c.surface2:"transparent"})}>
      <Icon name={e.folder?"Folder":"File"} size={16} color={c.foregroundMuted}/>
      <Text style={{flex:1,minWidth:0,color:c.foreground,fontSize:13}}>{e.name}</Text>
    </Pressable>)}
    {!folder.entries.length && <Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.folderEmpty")}</Text>}
    {folder.total>folder.entries.length && <Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.folderCut",{shown:folder.entries.length,total:folder.total})}</Text>}
  </ScrollView>;
}

/** A linked file or folder beside the cards, which stay as they are. The arrow opens it in its workspace instead. */
export function FilePane({file,theme,narrow,escape,show,openInWorkspace,close}:{
  file:OpenFile,theme:PluginTheme,narrow:boolean,/** Escape closes it, unless it ends something else first. */escape:boolean,
  show:(file:OpenFile)=>void,openInWorkspace:(isFolder:boolean)=>void,close:()=>void
}){
  const t=useT();
  const c=theme.colors;
  const read=useRpc(readLinkedFile);
  const list=useRpc(listLinkedFolder);
  const {directory,path,workspaceId}=file;
  const readBytes=useCallback(()=>read({directory,path}),[read,directory,path]);
  // PDF Glide reads the file itself, page by page. Without it, PDFs open in the browser's own viewer.
  const query=useQuery({queryKey:["agent-dashboard","file",workspaceId,directory,path],
    queryFn:async()=>{
      const Reader=fileKind(path).kind==="pdf"?await findPdfReader(workspaceId,path):null;
      if(Reader)return {Reader};
      try{return {bytes:await readBytes()}}
      catch(error){
        const folder=await list({directory,path}).catch(()=>null);
        if(folder)return {folder};
        throw error;
      }
    },staleTime:0,gcTime:0,retry:false,refetchOnWindowFocus:false,structuralSharing:false});
  const shown=query.data;
  useEscapeKeyBehindDialogs(escape,close);
  const button=(name:string,label:string,press:()=>void)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press} style={{height:34,paddingHorizontal:8,flexDirection:"row",alignItems:"center",gap:4}}>
      <Icon name={name} size={16} color={c.foreground}/>
      {!narrow && <Text style={{color:c.foreground,fontSize:12}}>{label}</Text>}
    </Pressable>;
  return <View testID="file-pane" style={{position:"absolute",top:0,bottom:0,[file.side]:0,width:narrow?"100%":"50%",zIndex:3,
    backgroundColor:c.surface0,borderColor:c.foregroundMuted,[file.side==="left"?"borderRightWidth":"borderLeftWidth"]:narrow?0:2}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:4,paddingLeft:file.from?4:12,paddingRight:4,backgroundColor:c.surface1,borderBottomWidth:1,borderColor:c.border}}>
      {file.from && button("ArrowLeft",t("cards.folderBack"),()=>show(file.from!))}
      <Text numberOfLines={1} ellipsizeMode="head" style={{flex:1,minWidth:0,color:c.foreground,fontSize:13,fontWeight:"600"}}>{file.path}</Text>
      {button("RefreshCw",t("cards.fileReload"),()=>void query.refetch())}
      {button("ArrowUpRight",t("cards.openWorkspace"),()=>openInWorkspace(!!shown?.folder))}
      {button("X",t("cards.fileClose"),close)}
    </View>
    <View style={{flex:1,minHeight:0}}>
      {query.isError?<Text style={{padding:16,color:c.statusDanger}}>{t("cards.fileFailed",{reason:query.error instanceof Error?query.error.message:String(query.error)})}</Text>
        :shown?.Reader?<shown.Reader key={query.dataUpdatedAt} workspaceId={workspaceId} path={path} theme={theme} readBytes={readBytes}/>
        :shown?.folder?<FolderList folder={shown.folder} c={c} choose={next=>show({workspaceId,directory,side:file.side,path:next,from:file})}/>
        :shown?.bytes?<Content key={path+query.dataUpdatedAt} file={file} bytes={shown.bytes} c={c}/>
        :<Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.fileLoading")}</Text>}
    </View>
  </View>;
}
