import type {ComponentType} from "react";
import type {PluginTheme} from "@getpaseo/plugin";

// PDF Glide (paseo-pdf-reader, v0.21.0 or later) offers its reader to other plugins under this key,
// one entry for each connected host that runs it.
const KEY=Symbol.for("paseo-pdf-reader.embed");

export type PdfReader=ComponentType<{workspaceId:string,path:string,theme:PluginTheme,readBytes:()=>Promise<Uint8Array>}>;
type Entry={find:(pdf:{workspaceId:string,path:string})=>Promise<PdfReader|null>};

/** PDF Glide's reader for this file, or null when it is not installed or cannot open the file. */
export async function findPdfReader(workspaceId:string,path:string):Promise<PdfReader|null>{
  const entries=(globalThis as unknown as Record<symbol,Iterable<Entry>|undefined>)[KEY]??[];
  for(const entry of [...entries]){
    const reader=await entry.find({workspaceId,path}).catch(()=>null);
    if(reader)return reader;
  }
  return null;
}
