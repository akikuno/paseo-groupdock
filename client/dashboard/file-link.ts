export type FileLink={path:string,lineStart?:number,lineEnd?:number};

/** The file a link in a conversation points at, or null for web addresses, mail and anchors. */
export function parseFileLink(href:string):FileLink|null{
  let path=href.trim();
  if(!path||path.startsWith("#")||path.startsWith("//"))return null;
  if(/^file:/i.test(path))path=path.replace(/^file:(\/\/(localhost)?(?=\/))?/i,"");
  // A single letter before the colon is a Windows drive; "name.md:12" is a line, not a scheme.
  else if(/^[a-z][a-z0-9+.-]+:/i.test(path)&&!/^[^/\\:]+\.[a-z0-9]+:\d+/i.test(path))return null;
  try{path=decodeURIComponent(path)}catch{/* A name with a bare "%" is already plain. */}
  if(/^\/[a-z]:[/\\]/i.test(path))path=path.slice(1);
  const at=/(?:#L(\d+)(?:-L?(\d+))?|:(\d+)(?:-(\d+)|:\d+)?)$/i.exec(path);
  if(!at)return {path:path.replace(/#[^/\\]*$/,"")||path};
  const start=Number(at[1]??at[3]),end=at[2]??at[4];
  return {path:path.slice(0,at.index),lineStart:start,...(end?{lineEnd:Number(end)}:{})};
}

export type FileKind="html"|"pdf"|"word"|"image"|"markdown"|"text";
const IMAGES:Record<string,string>={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",bmp:"image/bmp",avif:"image/avif",svg:"image/svg+xml"};
export function fileKind(path:string):{kind:FileKind,type:string}{
  const extension=/\.([^./\\]+)$/.exec(path)?.[1].toLowerCase()??"";
  if(extension==="html"||extension==="htm")return {kind:"html",type:"text/html"};
  if(extension==="pdf")return {kind:"pdf",type:"application/pdf"};
  if(extension==="docx"||extension==="docm")return {kind:"word",type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
  if(extension==="md"||extension==="markdown")return {kind:"markdown",type:"text/markdown"};
  return Object.hasOwn(IMAGES,extension)?{kind:"image",type:IMAGES[extension]}:{kind:"text",type:"text/plain"};
}

/** Text for display, or null for binary content. */
export function asText(bytes:Uint8Array):string|null{
  if(bytes.subarray(0,8000).includes(0))return null;
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes)}
  catch{return null}
}

const NO_PREVIEW=new Set(("zip 7z rar gz tar bz2 tbz2 xz txz zst tgz lz4 xls xlsx xlsm ppt pptx pptm doc odt ods odp "
  +"exe msi dmg pkg deb rpm appimage apk aab ipa iso img xpi crx vsix jar whl bam cram bcf bw bigwig bb bigbed 2bit sra "
  +"h5 hdf5 h5ad loom rds rda rdata npy npz parquet feather sqlite sqlite3").split(" "));
/** Files known by their name to have no preview: they are only downloaded, and never read just to find that out. */
export const onlyDownloads=(path:string)=>NO_PREVIEW.has(/\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase()??"");
