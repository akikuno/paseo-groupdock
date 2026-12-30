import {randomBytes} from "node:crypto";
import {realpath} from "node:fs/promises";
import {createServer,type IncomingMessage,type Server,type ServerResponse} from "node:http";
import type {AddressInfo} from "node:net";
import {basename,dirname,extname,join,sep} from "node:path";
import {linkedFile,localTarget} from "./file";

/**
 * What a page may load from its folder. Other files there are not served, and of HTML files only the
 * chosen one: another page would have the same origin, so scripts could read it through a frame.
 */
const TYPES:Record<string,string>={
  css:"text/css",js:"text/javascript",mjs:"text/javascript",wasm:"application/wasm",
  png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",avif:"image/avif",bmp:"image/bmp",ico:"image/x-icon",svg:"image/svg+xml",
  woff:"font/woff",woff2:"font/woff2",ttf:"font/ttf",otf:"font/otf",
  mp3:"audio/mpeg",wav:"audio/wav",ogg:"audio/ogg",m4a:"audio/mp4",mp4:"video/mp4",webm:"video/webm"
};
const PAGES=20,IDLE=60*60*1000;
const HTML=/^\.html?$/i;
type Page={folder:string,file:string,used:number};

/** The file a request asks for, or null when it leaves the folder or is hidden. */
async function requested(page:Page,pathname:string){
  const parts=pathname.split("/").slice(1).map(decodeURIComponent);
  if(parts.some(p=>!p||p.startsWith(".")||/[\\/:\0]/.test(p)))return null;
  const file=await realpath(join(page.folder,...parts));
  const root=page.folder.endsWith(sep)?page.folder:page.folder+sep;
  // A short name on Windows, or a link, can lead to a hidden folder.
  return file.startsWith(root)&&!file.slice(root.length).split(sep).some(p=>p.startsWith("."))?file:null;
}

/**
 * Shows an HTML file in the browser of this computer. Each page gets an address of its own under
 * .localhost: an origin apart from Paseo's and from other local servers', with their storage and cookies.
 * It listens on the loopback interface only, starts with the first page and ends with the plugin.
 */
export function createPageServer(){
  const pages=new Map<string,Page>();
  let started:Promise<Server>|undefined;
  let closed=false;

  async function answer(request:IncomingMessage,response:ServerResponse,port:number){
    const end=(status:number,body:string|Uint8Array="",headers:Record<string,string>={})=>{
      response.writeHead(status,{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",...headers});
      response.end(request.method==="HEAD"?undefined:body);
    };
    // The unguessable name also keeps out other sites that point their own name at this computer.
    const id=/^([0-9a-f]{32})\.localhost:(\d+)$/.exec(request.headers.host??"");
    const page=id&&Number(id[2])===port?pages.get(id[1]!):undefined;
    if(!page||Date.now()-page.used>IDLE)return end(404);
    if(request.method!=="GET"&&request.method!=="HEAD")return end(405);
    const {pathname}=new URL(request.url??"/","http://page");
    if(pathname==="/.groupdock")return end(200,id![1]!,{"Content-Type":"text/plain","Access-Control-Allow-Origin":"*"});
    // Scripts of the page may load the files beside it, but not fetch their contents.
    if(request.headers["sec-fetch-dest"]==="empty")return end(403);
    page.used=Date.now();
    try{
      const file=await requested(page,pathname);
      const type=file&&(file===page.file?"text/html":TYPES[extname(file).slice(1).toLowerCase()]);
      if(!file||!type)return end(404);
      end(200,await linkedFile({directory:page.folder,path:file}),{"Content-Type":type,"Cross-Origin-Resource-Policy":"same-origin"});
    }catch{end(404)}
  }

  const start=()=>started??=new Promise<Server>((resolve,reject)=>{
    const server=createServer((request,response)=>void answer(request,response,(server.address() as AddressInfo).port).catch(()=>response.destroy()));
    server.once("error",reject);
    server.listen(0,"127.0.0.1",()=>{server.unref();resolve(server)});
  }).catch(error=>{started=undefined;throw error});

  return {
    async open(link:{directory:string,path:string}){
      const file=await realpath(localTarget(link));
      if(file.startsWith("\\\\")||!HTML.test(extname(file)))throw new Error("Only local HTML files open in the browser");
      const server=await start();
      if(closed){server.close();throw new Error("GroupDock has stopped")}
      // An address that has expired never comes back.
      for(const [old,p] of pages)if(Date.now()-p.used>IDLE)pages.delete(old);
      // The same page keeps its address, and with it what it stored in the browser.
      let id=[...pages].find(([,p])=>p.file===file)?.[0];
      if(id)pages.get(id)!.used=Date.now();
      else{
        id=randomBytes(16).toString("hex");
        pages.set(id,{file,folder:dirname(file),used:Date.now()});
        if(pages.size>PAGES)pages.delete([...pages].sort((a,b)=>a[1].used-b[1].used)[0]![0]);
      }
      return {origin:`http://${id}.localhost:${(server.address() as AddressInfo).port}`,id,page:"/"+encodeURIComponent(basename(file))};
    },
    close(){
      closed=true;
      pages.clear();
      void started?.then(server=>{server.close();server.closeAllConnections()},()=>{});
    }
  };
}
