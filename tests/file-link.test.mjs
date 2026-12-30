import test from "node:test";
import assert from "node:assert/strict";
import {asText,fileKind,onlyDownloads,parseFileLink} from "../client/dashboard/file-link.ts";

test("file links in a conversation become paths; web addresses stay with Paseo",()=>{
  for(const href of ["https://example.com/a.html","mailto:a@example.com","//cdn.example.com/a.pdf","#top","","vscode://file/a"])
    assert.equal(parseFileLink(href),null,href);
  for(const [href,expected] of [
    ["page.html",{path:"page.html"}],["docs/%E8%B3%87%E6%96%99.pdf",{path:"docs/資料.pdf"}],["100%.md",{path:"100%.md"}],
    ["note.md:12",{path:"note.md",lineStart:12}],["note.md:12:4",{path:"note.md",lineStart:12}],
    ["src/a.ts#L3-L9",{path:"src/a.ts",lineStart:3,lineEnd:9}],["a.ts:3-9",{path:"a.ts",lineStart:3,lineEnd:9}],
    ["E:/work/page.html",{path:"E:/work/page.html"}],["E:\\work\\a.ts:7",{path:"E:\\work\\a.ts",lineStart:7}],
    ["file:///E:/work/page.html",{path:"E:/work/page.html"}],["file:///home/me/a.pdf",{path:"/home/me/a.pdf"}],
    ["/home/me/a.html#part",{path:"/home/me/a.html"}]
  ])assert.deepEqual(parseFileLink(href),expected,href);
});

test("files show by type, and binary content is not taken for text",()=>{
  assert.deepEqual(["a.HTM","b.pdf","c.PNG","d.md","e.py","Makefile","f.constructor","g.DOCX"].map(p=>fileKind(p).kind),
    ["html","pdf","image","markdown","text","text","text","word"]);
  assert.equal(asText(new TextEncoder().encode("日本語")),"日本語");
  assert.equal(asText(new Uint8Array([80,75,0,4])),null);
  assert.equal(asText(new Uint8Array([0xff,0xfe,0x41])),null);
});

test("archives and installers only download; files with a preview or an unknown type are opened",()=>{
  for(const p of ["./Dock-Parallel-0.2.0.zip","a.tar.GZ","b.xpi","c.xlsx","E:\\x\\d.7z"])assert.equal(onlyDownloads(p),true,p);
  for(const p of ["a.html","b.docx","c.pdf","zip","d.zip/","e.zip.md","f.constructor","g.bin"])assert.equal(onlyDownloads(p),false,p);
});

import {readFileSync,constants} from "node:fs";
import {posix,win32} from "node:path";
import ts from "typescript";

// Exercise the handler without contacting the filesystem for any requested path.
const handler=ts.transpileModule(readFileSync(new URL("../server/dashboard/file.ts",import.meta.url),"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function reader({path=posix,size=3,regular=true,data=[1,2,3]}={}){
  const calls={opens:0,closes:0,read:0};
  const stat=async()=>({size,isFile:()=>regular});
  const open=async(name,flags)=>{
    calls.opens++;
    calls.flags=flags;
    return {stat,close:async()=>{calls.closes++},readFile:async()=>new Uint8Array(data),
      read:async(buffer,offset,length)=>{
        const part=data.slice(calls.read,calls.read+Math.min(length,2));
        buffer.set(part,offset);
        calls.read+=part.length;
        return {bytesRead:part.length};
      }};
  };
  const modules={"node:fs/promises":{open,stat},"node:fs":{constants:{...constants,O_NONBLOCK:2048}},
    "node:path":path,"../../shared/dashboard/file":{FILE_LIMIT:3,FOLDER_LIMIT:2}};
  const exports={};
  new Function("exports","require",handler)(exports,id=>modules[id]);
  return {calls,read:(file,directory=path===posix?"/work":"C:\\work")=>exports.linkedFile({directory,path:file})};
}
test("file preview rejects special files before opening and Windows network paths before access",async()=>{
  const special=reader({regular:false});
  await assert.rejects(special.read("pipe"));
  assert.equal(special.calls.opens,0);
  const windows=reader({path:win32});
  for(const path of ["\\\\host\\share\\x","//host/share/x","\\\\.\\pipe\\x"])
    await assert.rejects(windows.read(path));
  await assert.rejects(windows.read("file","\\\\host\\share"));
  assert.equal(windows.calls.opens,0);
  assert.deepEqual([...await windows.read("D:\\other\\file")],[1,2,3]);
});
test("file preview bounds reads even if the file grows, closes handles and handles short reads",async()=>{
  const growing=reader({data:[1,2,3,4,5]});
  await assert.rejects(growing.read("growing"));
  assert.ok(growing.calls.read<=4);
  assert.equal(growing.calls.closes,1);
  const large=reader({size:4});
  await assert.rejects(large.read("large"));
  assert.equal(large.calls.read,0);
  assert.equal(large.calls.closes,large.calls.opens);
  const normal=reader();
  assert.deepEqual([...await normal.read("/other/file")],[1,2,3]);
  assert.equal(normal.calls.closes,1);
  assert.ok(normal.calls.flags&2048);
});

test("a linked folder lists folders first and stops at the limit; a file is no folder",async()=>{
  const entry=(name,folder)=>({name,isDirectory:()=>folder});
  const list=directory=>{
    const exports={},modules={"node:fs":{constants},"node:path":posix,"../../shared/dashboard/file":{FILE_LIMIT:3,FOLDER_LIMIT:2},
      "node:fs/promises":{stat:async()=>({isDirectory:()=>directory}),readdir:async()=>[entry("b10",false),entry("b2",false),entry("z",true)]}};
    new Function("exports","require",handler)(exports,id=>modules[id]);
    return exports.linkedFolder({directory:"/work",path:"out/"});
  };
  assert.deepEqual(await list(true),{folder:"/work/out/",entries:[{name:"z",folder:true},{name:"b2",folder:false}],total:3});
  assert.equal(await list(false),null);
});
