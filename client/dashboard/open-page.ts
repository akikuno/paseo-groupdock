import {useCallback,useState} from "react";
import {openExternalUrl,useRpc} from "@getpaseo/plugin/client";
import {openLinkedPage} from "../../shared/dashboard/file";

/** Longer than a device needs, for a browser that first asks whether local addresses may be used. */
const REACH=15000;
/** After this, browsers no longer take opening a page for the result of a press, and may block it silently. */
const PRESS=3000;
export type PageNotice="refused"|"unreachable"|{url:string};

/** Whether this device is the one that serves the page. Elsewhere the address leads nowhere, or to something else. */
async function reaches(origin:string,id:string){
  const stop=new AbortController();
  const timer=setTimeout(()=>stop.abort(),REACH);
  try{
    const answer=await fetch(origin+"/.groupdock",{signal:stop.signal});
    return answer.ok&&await answer.text()===id;
  }catch{return false}
  finally{clearTimeout(timer)}
}

/** Opens an HTML file in the browser of the computer that has it. */
export function useOpenPage(directory:string,path:string){
  const serve=useRpc(openLinkedPage);
  const [notice,setNotice]=useState<PageNotice|null>(null);
  const open=useCallback(async()=>{
    setNotice(null);
    const pressed=Date.now();
    try{
      const {origin,id,page}=await serve({directory,path});
      if(!await reaches(origin,id))setNotice("unreachable");
      else if(Date.now()-pressed>PRESS)setNotice({url:origin+page});
      else await openExternalUrl(origin+page);
    }catch{setNotice("refused")}
  },[serve,directory,path]);
  return {open,notice,dismiss:useCallback(()=>setNotice(null),[])};
}
