import {useCallback,useMemo,useState} from "react";
import {Image,Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {openExternalUrl,useRpc} from "@getpaseo/plugin/client";
import {DocumentFrame,HtmlFrame,Icon,ScrollView} from "@getpaseo/plugin/client/ui";
import {useQuery} from "@tanstack/react-query";
import {listLinkedFolder,loadWordViewer,readLinkedFile} from "../../shared/dashboard/file";
import {useT} from "../i18n";
import {IS_WEB,useBlobUrl} from "../web";
import {asText,fileKind,onlyDownloads,type FileLink} from "./file-link";
import {findPdfReader} from "./pdf-glide";
import {HtmlPage,Notice} from "./html-page";
import {useOpenPage} from "./open-page";
import {LookPanel,MarkdownPage} from "./reader";
import {PAGES,type Look} from "./reader-look";
import {SidePane,type PaneSize,type Side} from "./side-pane";
import {wordPage} from "./word";
import {downloadCard} from "./download";

export type OpenFile=FileLink&{workspaceId:string,directory:string,side:Side,/** The folder it was chosen in. */from?:OpenFile,/** Shows the download instead of the content. */download?:boolean};
/** Text beyond this is cut: a longer one would stall the cards behind it. */
const TEXT_LIMIT=300000;

function WordDocument({bytes,c,fallback}:{bytes:Uint8Array,c:PluginTheme["colors"],fallback:React.ReactNode}){
  const t=useT();
  const load=useRpc(loadWordViewer);
  const viewer=useQuery({queryKey:["agent-dashboard","word-viewer"],queryFn:()=>load({}),staleTime:Infinity,retry:1});
  const html=useMemo(()=>viewer.data&&wordPage(viewer.data,bytes,c.surface0),[viewer.data,bytes,c.surface0]);
  const [state,setState]=useState<"loading"|"ready"|"failed">("loading");
  if(state==="failed"||viewer.isError)return fallback;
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

function Content({file,look,bytes,c,fallback,openPage}:{openPage?:()=>void,file:OpenFile,look:Look,bytes:Uint8Array,c:PluginTheme["colors"],fallback:React.ReactNode}){
  const t=useT();
  const {kind,type}=fileKind(file.path);
  const url=useBlobUrl(kind==="pdf"||kind==="image"?bytes:null,type);
  const text=useMemo(()=>kind==="pdf"||kind==="image"||kind==="word"?null:asText(bytes),[bytes,kind]);
  const [failed,setFailed]=useState(false);
  if(failed)return fallback;
  if(kind==="pdf")return url?<DocumentFrame url={url}/>:null;
  if(kind==="image")return url?<Image source={{uri:url}} onError={()=>setFailed(true)} resizeMode="contain" style={{flex:1,margin:12}}/>:null;
  if(kind==="word")return <WordDocument bytes={bytes} c={c} fallback={fallback}/>;
  if(text===null)return fallback;
  if(kind==="html")return <HtmlPage html={text} c={c} open={openPage}/>;
  const shown=text.slice(0,TEXT_LIMIT);
  const cut=shown.length<text.length && <Text style={{color:kind==="markdown"&&look.page!=="auto"?PAGES[look.page].muted:c.foregroundMuted,paddingTop:12}}>{t("cards.fileCut")}</Text>;
  if(kind==="markdown")return <MarkdownPage text={shown} look={look} note={cut}/>;
  return <ScrollView style={{flex:1}} contentContainerStyle={{padding:16}}>
    <Text selectable style={{color:c.foreground,fontFamily:"monospace",fontSize:13,lineHeight:19}}>{shown}</Text>
    {cut}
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
function Download({hostId,file,theme}:{hostId:string,file:OpenFile,theme:PluginTheme}){
  const t=useT();
  const {workspaceId,directory,path}=file;
  const q=useQuery({queryKey:["groupdock","download",hostId,workspaceId,directory,path],
    queryFn:()=>downloadCard(hostId,workspaceId,directory,path),retry:false,gcTime:0,refetchOnWindowFocus:false});
  const data=q.data;
  return <ScrollView style={{flex:1}} contentContainerStyle={{flexGrow:1,padding:20,justifyContent:"center"}}>
    {data?<data.Card theme={theme} workspaceId={workspaceId} path={data.path} name={data.name} size={data.size}/>:
      <Text style={{color:theme.colors.foregroundMuted}}>{q.isPending?t("cards.fileLoading"):q.isError?t("cards.downloadFailed"):t("cards.downloadMissing")}</Text>}
  </ScrollView>;
}

export function FilePane({hostId,file,look,change,size,theme,narrow,escape,show,download,openInWorkspace,close}:{
  hostId:string,file:OpenFile,look:Look,change:(change:Partial<Look>)=>void,size:PaneSize,theme:PluginTheme,narrow:boolean,escape:boolean,
  show:(file:OpenFile)=>void,/** Downloads without this pane; false when it cannot. */download:(file:OpenFile)=>boolean,openInWorkspace:(isFolder:boolean)=>void,close:()=>void
}){
  const t=useT();
  const c=theme.colors;
  const read=useRpc(readLinkedFile);
  const list=useRpc(listLinkedFolder);
  const {directory,path,workspaceId}=file;
  const [downloading,setDownloading]=useState(!!file.download);
  const [looking,setLooking]=useState(false);
  const readBytes=useCallback(()=>read({directory,path}),[read,directory,path]);
  // PDF Glide reads the file itself, page by page. Without it, PDFs open in the browser's own viewer.
  const query=useQuery({queryKey:["agent-dashboard","file",hostId,workspaceId,directory,path],
    queryFn:async()=>{
      // Avoid transferring an entire archive just to discover that it has no preview.
      if(onlyDownloads(path)){
        const folder=await list({directory,path}).catch(()=>null);
        return folder?{folder}:{binary:true};
      }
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
  const readable=!downloading&&!!shown?.bytes&&fileKind(path).kind==="markdown";
  const styling=looking&&readable;
  const browser=useOpenPage(directory,path);
  const openPage=IS_WEB&&!downloading&&!!shown?.bytes&&fileKind(path).kind==="html"?()=>void browser.open():undefined;
  const fallback=<Download key={query.dataUpdatedAt} hostId={hostId} file={file} theme={theme}/>;
  return <SidePane testID="file-pane" over={styling?escape=><LookPanel look={look} change={change} escape={escape} close={()=>setLooking(false)} c={c}/>:undefined} side={file.side} size={size} theme={theme} narrow={narrow} escape={escape} close={close} title={path}
    back={downloading?{icon:"ArrowLeft",label:t("cards.folderBack"),press:()=>setDownloading(false)}:file.from&&{icon:"ArrowLeft",label:t("cards.folderBack"),press:()=>show(file.from!)}}
    actions={[...(readable?[{icon:"ALargeSmall",label:t("cards.reader"),press:()=>setLooking(on=>!on)}]:[]),
      ...(openPage?[{icon:"Globe",label:t("cards.openBrowser"),press:openPage}]:[]),
      ...(!downloading&&!shown?.folder&&!shown?.binary&&!query.isError?[{icon:"Download",label:t("cards.download"),press:()=>{if(!download(file))setDownloading(true)}}]:[]),
      {icon:"RefreshCw",label:t("cards.fileReload"),press:()=>{setDownloading(false);void query.refetch()}},
      {icon:"ArrowUpRight",label:t("cards.openWorkspace"),press:()=>openInWorkspace(!!shown?.folder)}]}>
    {browser.notice && openPage && <Notice testID="page-notice" c={c} {...(typeof browser.notice==="object"
      ?{title:t("cards.openBrowserReady"),lines:[],action:{icon:"Globe",label:t("cards.openBrowser"),press:()=>{
        if(typeof browser.notice==="object"&&browser.notice)void openExternalUrl(browser.notice.url);
        browser.dismiss();
      }}}
      :{title:t("cards.openBrowserFailed"),lines:[t(browser.notice==="refused"?"cards.openBrowserRefused":"cards.openBrowserWhere")],
        action:{icon:"X",label:t("cards.fileClose"),press:browser.dismiss}})}/>}
    {downloading||shown?.binary||query.isError?fallback
        :shown?.Reader?<shown.Reader key={query.dataUpdatedAt} workspaceId={workspaceId} path={path} theme={theme} readBytes={readBytes}/>
        :shown?.folder?<FolderList folder={shown.folder} c={c} choose={next=>show({workspaceId,directory,side:file.side,path:next,from:file})}/>
        :shown?.bytes?<Content key={path+query.dataUpdatedAt} file={file} look={look} bytes={shown.bytes} c={c} fallback={fallback} openPage={openPage}/>
        :<Text style={{padding:16,color:c.foregroundMuted}}>{t("cards.fileLoading")}</Text>}
  </SidePane>;
}
