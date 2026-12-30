import {constants} from "node:fs";
import {open,readdir,stat} from "node:fs/promises";
import {isAbsolute,resolve,sep} from "node:path";
import {FILE_LIMIT,FOLDER_LIMIT} from "../../shared/dashboard/file";

export function localTarget({directory,path}:{directory:string,path:string}){
  if(!isAbsolute(path)&&!isAbsolute(directory))throw new Error("The workspace has no directory");
  const target=resolve(directory,path);
  // Keep local absolute paths, but a chat link must not initiate UNC access
  // or open a Windows device/pipe. Check before even asking for metadata.
  if(target.startsWith("\\\\"))throw new Error("Only local files can be previewed");
  return target;
}

export async function linkedFolder(link:{directory:string,path:string}){
  const target=localTarget(link);
  if(!(await stat(target)).isDirectory())return null;
  const entries=(await readdir(target,{withFileTypes:true})).map(e=>({name:e.name,folder:e.isDirectory()}));
  entries.sort((a,b)=>Number(b.folder)-Number(a.folder)||a.name.localeCompare(b.name,undefined,{numeric:true}));
  return {folder:target.endsWith(sep)?target:target+sep,entries:entries.slice(0,FOLDER_LIMIT),total:entries.length};
}

export async function linkedFile(link:{directory:string,path:string}){
  const target=localTarget(link);
  // Opening a FIFO for reading can block before fstat. Also use nonblocking
  // open in case the path changes between stat and open on POSIX.
  if(!(await stat(target)).isFile())throw new Error("Not a file");
  const file=await open(target,constants.O_RDONLY|(constants.O_NONBLOCK??0));
  try{
    const info=await file.stat();
    if(!info.isFile())throw new Error("Not a file");
    if(info.size>FILE_LIMIT)throw new Error("The file is too large to show here");
    // Never let readFile follow a growing file beyond the checked size.
    const bytes=new Uint8Array(info.size);
    let offset=0;
    while(offset<bytes.length){
      const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,null);
      if(!bytesRead)return bytes.slice(0,offset);
      offset+=bytesRead;
    }
    if((await file.read(new Uint8Array(1),0,1,null)).bytesRead)
      throw new Error("The file changed while reading. Reload to try again.");
    return bytes;
  }finally{await file.close()}
}
