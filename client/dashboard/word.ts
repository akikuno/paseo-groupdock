/** Base64 in steps: one call with every byte would exceed the argument limit. */
export function base64(bytes:Uint8Array):string{
  let binary="";
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}

/**
 * A page that lays out a Word file. It runs in HtmlFrame, which has no network, storage or navigation,
 * so the document stays apart from the app. It posts {ready}, {failed} or {open:url}.
 */
export function wordPage(scripts:readonly string[],bytes:Uint8Array,background:string):string{
  const inline=(code:string)=>`<script>${code.replace(/<\/(script)/gi,"<\\/$1")}</script>`;
  const color=/^[#(),.% a-z0-9-]+$/i.test(background)?background:"transparent";
  return `<style>html,body{margin:0;background:${color}}
.docx-wrapper{background:transparent!important;padding:16px!important}
.docx-wrapper>section.docx{box-shadow:none!important;outline:1px solid rgba(128,128,128,.35);margin-bottom:16px!important}</style>
<div id="document"></div>
${scripts.map(inline).join("\n")}
${inline(`(async()=>{
  const post=message=>window.parent.postMessage(message,"*"),root=document.getElementById("document");
  addEventListener("click",event=>{
    const link=event.target.closest?.("a[href]");
    if(!link)return;
    event.preventDefault();
    if(!event.isTrusted)return;
    const href=link.getAttribute("href");
    try{
      if(href.startsWith("#"))document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView();
      else if(/^(https?|mailto):/i.test(href))post({open:new URL(href).href});
    }catch{/* Ignore malformed bookmarks and URLs. */}
  },true);
  // docx-preview makes link targets only of bookmarks inside a paragraph. Move the ones between
  // paragraphs into the paragraph after them. On any doubt the text stays as it was.
  function placeBookmarks(text){
    try{
      const xml=new DOMParser().parseFromString(text,"application/xml");
      let paragraph=null,moved=false;
      for(const node of [...xml.getElementsByTagName("*")].reverse()){
        if(node.localName==="p")paragraph=node;
        else if(node.localName==="bookmarkStart"&&paragraph&&!node.closest("p")){
          const first=paragraph.firstElementChild;
          paragraph.insertBefore(node,first?.localName==="pPr"?first.nextSibling:first);
          moved=true;
        }
      }
      return moved?new XMLSerializer().serializeToString(xml):text;
    }catch{return text}
  }
  try{
    const binary=atob(${JSON.stringify(base64(bytes))});
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    // Reject excessive part counts before JSZip allocates an object for each entry.
    const view=new DataView(bytes.buffer),maxParts=4096;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
      if(view.getUint32(i,true)!==0x06054b50)continue;
      if(view.getUint16(i+10,true)>maxParts)throw new Error("Too many Word parts");
      break;
    }
    // docx-preview uses JSZip.loadAsync and entry.async. Bound both declared
    // sizes and actual stream output, including repeated reads of one part.
    const load=JSZip.loadAsync.bind(JSZip),MiB=1024*1024;
    let remaining=96*MiB;
    JSZip.loadAsync=async(...args)=>{
      const zip=await load(...args),parts=Object.values(zip.files);
      if(parts.length>maxParts)throw new Error("Too many Word parts");
      for(const part of parts){
        if(part.dir)continue;
        part.async=(type,progress)=>new Promise((resolve,reject)=>{
          const limit=type==="string"?12*MiB:30*MiB;
          const size=part._data?.uncompressedSize;
          if(size>limit||size>remaining)throw new Error("Word part too large");
          const stream=part.internalStream(type);
          let read=0;
          stream.on("data",chunk=>{
            read+=chunk.length;
            remaining-=chunk.length;
            if(read>limit||remaining<0){
              stream.pause();
              reject(new Error("Word expansion limit exceeded"));
            }
          });
          stream.accumulate(progress)
            .then(data=>resolve(type==="string"&&part.name==="word/document.xml"?placeBookmarks(data):data),reject);
        });
      }
      return zip;
    };
    await docx.renderAsync(bytes,root,undefined,{useBase64URL:true,renderAltChunks:false});
    // Pages keep their paper size; a narrower pane shows them smaller.
    const fit=()=>{
      root.style.zoom=1;
      let widest=0;
      for(const page of root.querySelectorAll("section.docx"))widest=Math.max(widest,page.offsetWidth);
      if(widest)root.style.zoom=Math.min(1,document.documentElement.clientWidth/(widest+32));
    };
    fit();
    addEventListener("resize",fit);
    post({ready:true});
  }catch(error){post({failed:String(error?.message??error)})}
})()`)}`;
}
