import {useEffect,useMemo,useRef,useState} from "react";
import {Pressable,Text,View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {usePaseo,useProject,useProjects,type ProjectRef} from "@getpaseo/plugin/client";
import {Modal,TextInput,useToast} from "@getpaseo/plugin/client/ui";
import {groupOfProject,sortByProjectOrder,type Group} from "../../shared/groups";
import {sameWorkspace} from "../../shared/host-route";
import {GroupAddModal,type CreatedInGroup} from "../group-add";
import {Button} from "../group-editor";
import {useT} from "../i18n";
import type {useGroupDock} from "./groupdock";

/** How long a new workspace may take to show in the list before it is opened without that. */
const LISTING_WAIT=5000;

type Listed=readonly {key:string|number,title?:string|null,items:readonly {id:string,hostId:string}[]}[];

/** The sidebar's dialog: pick a project of the chosen group, or a folder. Without a group it lists every project. */
export function NewWorkspace({hostId,group,order,groups,theme,open,pick,close}:{
  hostId:string,group:Group|null,order:ReturnType<typeof useGroupDock>,groups:Listed,theme:PluginTheme,
  open:(workspaceId:string)=>void,pick:(project:ProjectRef)=>void,close:()=>void
}){
  const t=useT();
  const toast=useToast();
  const all=useProjects();
  const doc=order.data.groups;
  const [created,setCreated]=useState<CreatedInGroup|null>(null);
  const projects=useMemo(()=>{
    const titles=new Map(groups.map(g=>[String(g.key),g.title]));
    // A project without workspaces has no title here; it can still be reached as a folder.
    const listed=all.flatMap(ref=>{
      const title=titles.get(ref.key);
      const own=groupOfProject(doc,ref.key);
      return title&&(!group||own?.id===group.id||own?.parentId===group.id)?[{key:ref.key,title,ref}]:[];
    });
    return sortByProjectOrder(listed,doc.projectOrder,p=>p.key);
  },[all,groups,doc,group]);
  // As in the sidebar: once the new workspace is listed, its project joins the group and it opens.
  const {moveProject}=order;
  useEffect(()=>{
    if(!created)return;
    const project=groups.find(g=>g.items.some(w=>sameWorkspace(w,created)));
    if(!project)return;
    const key=String(project.key);
    if(created.groupId&&!groupOfProject(doc,key)){
      void moveProject(key,created.groupId).then(moved=>{
        if(!moved)toast.show(t("groupAdd.moveFailed"),{variant:"error"});
      });
    }
    close();
    open(created.workspaceId);
  },[created,groups,doc,moveProject,toast,t,close,open]);
  // The workspace exists from the moment it is created. When the list never shows it (a background workspace, a slow
  // host), waiting on would leave this dialog closed but in place, and the add button dead: open the workspace anyway.
  const latest=useRef({close,open,toast,t});
  latest.current={close,open,toast,t};
  useEffect(()=>{
    if(!created)return;
    const timer=setTimeout(()=>{
      const {close,open,toast,t}=latest.current;
      // Its project could not be found to join the group; say so, as when that move fails.
      if(created.groupId)toast.show(t("groupAdd.moveFailed"),{variant:"error"});
      close();
      open(created.workspaceId);
    },LISTING_WAIT);
    return ()=>clearTimeout(timer);
  },[created]);
  return <GroupAddModal fixedHostId={hostId} group={group} open={!created} projects={projects} onNewWorkspace={pick}
    onCreated={setCreated} onClose={()=>{if(!created)close()}} theme={theme}/>;
}

/** Plugins cannot open Paseo's own New workspace page from a screen, so ask for what it needs most: a name and isolation. */
export function NewInProject({project,theme,open,close}:{
  project:ProjectRef,theme:PluginTheme,open:(workspaceId:string)=>void,close:()=>void
}){
  const t=useT();
  const info=useProject(project);
  const paseo=usePaseo();
  const c=theme.colors;
  const name=useRef("");
  const busy=useRef(false);
  const [pending,setPending]=useState(false);
  const [separate,setSeparate]=useState(false);
  const [error,setError]=useState<string|null>(null);
  async function create(){
    if(!info||busy.current)return;
    busy.current=true;
    setPending(true);setError(null);
    try{
      const workspace=await paseo.workspaces.create({
        title:name.current.trim()||undefined,
        source:separate?{kind:"worktree",projectId:project.id,cwd:info.rootPath,action:"branch-off"}
          :{kind:"directory",projectId:project.id,path:info.rootPath}
      });
      close();
      open(workspace.id);
    }catch(failure){
      setError(failure instanceof Error?failure.message:String(failure));
      setPending(false);
      busy.current=false;
    }
  }
  const option=(label:string,detail:string,value:boolean)=>
    <Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{checked:separate===value}} disabled={pending} onPress={()=>setSeparate(value)}
      style={{padding:10,gap:2,borderRadius:6,borderWidth:1,borderColor:separate===value?c.foreground:c.border}}>
      <Text style={{color:c.foreground,fontSize:13,fontWeight:"600"}}>{separate===value?"✓ ":""}{label}</Text>
      <Text style={{color:c.foregroundMuted,fontSize:12}}>{detail}</Text>
    </Pressable>;
  return <Modal open title={t("cards.newIn",{project:info?.displayName??""})} onOpenChange={next=>{if(!next&&!busy.current)close()}}>
    <Modal.Content contentContainerStyle={{padding:16,gap:10}}>
      <TextInput autoFocus defaultValue="" onChangeText={text=>{name.current=text}} onSubmitEditing={()=>void create()}
        editable={!pending} maxLength={200} placeholder={t("cards.nameOptional")} placeholderTextColor={c.foregroundMuted} accessibilityLabel={t("cards.workspaceName")}
        style={{color:c.foreground,fontSize:16,borderWidth:1,borderColor:c.border,paddingHorizontal:10,borderRadius:6,height:44}}/>
      {info?.kind==="git" && <>
        {option(t("cards.inFolder"),t("cards.inFolderDetail"),false)}
        {option(t("cards.inWorktree"),t("cards.inWorktreeDetail"),true)}
      </>}
      {error && <Text style={{color:c.statusDanger,fontSize:13}}>{error}</Text>}
      <View style={{flexDirection:"row",justifyContent:"flex-end",gap:8}}>
        <Button label={t("cards.cancel")} disabled={pending} onPress={close} theme={theme}/>
        <Button label={pending?t("cards.creating"):t("cards.createOpen")} tone="primary" disabled={pending||!info} onPress={()=>void create()} theme={theme}/>
      </View>
    </Modal.Content>
  </Modal>;
}
