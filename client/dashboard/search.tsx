import {useEffect,useState} from "react";
import {View} from "react-native";
import type {PluginTheme} from "@getpaseo/plugin";
import {SearchBox} from "../search-box";

/** The sidebar's search box. Cards hold live conversations, so the grid follows once typing pauses. */
export function SearchField({search,theme}:{search:(query:string)=>void,theme:PluginTheme}){
  const [text,setText]=useState("");
  useEffect(()=>{
    if(!text){search("");return}
    const timer=setTimeout(()=>search(text),200);
    return ()=>clearTimeout(timer);
  },[text,search]);
  return <View style={{flex:1,flexDirection:"row"}}><SearchBox value={text} onChange={setText} theme={theme}/></View>;
}
