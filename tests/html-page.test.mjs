import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync,symlinkSync} from "node:fs";
import {createRequire} from "node:module";
import {request} from "node:http";
import {tmpdir} from "node:os";
import {join} from "node:path";
import ts from "typescript";
import {checksForFrame,pageReport,probedPage} from "../client/dashboard/html-probe.ts";

const script=code=>`<body></body><script>${code}</script>`;
test("a page that asks whether it is in a frame is recognised, other uses of top and parent are not",()=>{
  for(const code of ["if (window !== top || x) return;","if(top!=self)stop()","if (window.self === window.top) run()","if(parent!==window){}",
    "if (top.location !== self.location) top.location=self.location","if(window.frameElement)hide()","window.top === window.self && run()","if (self.parent != self) x()"])
    assert.equal(checksForFrame(script(code)),true,code);
  for(const code of ["if(node.parent!==window.x)run()","const top=box.top; if(top!==0)move()","if (el.parent === self.root) x()","if(top!==windowHeight)x()","a.top!==window.innerHeight"])
    assert.equal(checksForFrame(script(code)),false,code);
  assert.equal(checksForFrame("<p>window !== top</p>"),false);
});

test("the probe keeps the doctype first, is one line of valid script and leaves the page as it was",()=>{
  const html="<!-- note -->\n<!DOCTYPE html>\n<html><p>a</p></html>";
  const page=probedPage(html);
  const probe=/<script>(.*?)<\/script>/.exec(page);
  assert.ok(page.startsWith("<!-- note -->\n<!DOCTYPE html><script>"));
  assert.equal(page.replace(probe[0],""),html);
  assert.match(probe[1],/OFFSET=2;/);
  new Function(probe[1]);
});

test("messages of a page are bounded and other messages are ignored",()=>{
  for(const m of [null,1,"x",{},{groupdockPage:null},{groupdockPage:{blank:"yes"}}])assert.equal(pageReport(m),null);
  assert.deepEqual(pageReport({groupdockPage:{blank:true,errors:["a",2,"b","c","d"],missing:"x"}}),{blank:true,errors:["a","b","c"],missing:[]});
  assert.equal(pageReport({groupdockPage:{blank:true,errors:["x".repeat(999)]}}).errors[0].length,200);
});

function load(path,modules={}){
  const {outputText}=ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={},real=createRequire(import.meta.url);
  new Function("exports","require",outputText)(exports,id=>modules[id]??real(id));
  return exports;
}
const file=load("../server/dashboard/file.ts",{"../../shared/dashboard/file":{FILE_LIMIT:1000,FOLDER_LIMIT:9}});
const {createPageServer}=load("../server/dashboard/page-server.ts",{"./file":file});

test("an address that has expired does not come back when the page is opened again",async t=>{
  const root=mkdtempSync(join(tmpdir(),"groupdock-"));
  const pages=createPageServer();
  try{
    writeFileSync(join(root,"a.html"),"a");
    t.mock.timers.enable({apis:["Date"],now:0});
    const link={directory:root,path:"a.html"},first=await pages.open(link);
    t.mock.timers.tick(59*60*1000);
    assert.equal((await pages.open(link)).id,first.id);
    t.mock.timers.tick(61*60*1000);
    assert.notEqual((await pages.open(link)).id,first.id);
  }finally{pages.close();rmSync(root,{recursive:true,force:true})}
});

test("the page server gives a page and its assets to its own address only",async()=>{
  const root=mkdtempSync(join(tmpdir(),"groupdock-"));
  const pages=createPageServer();
  try{
    for(const d of ["css",".hidden"])mkdirSync(join(root,"site",d),{recursive:true});
    for(const [name,text] of [["secret.html","s"],["site/資料.html","page"],["site/css/a.css","css"],["site/key.txt","k"],["site/other.html","o"],["site/.hidden/a.css","h"],["site/.env.html","e"],["site/big.js","x".repeat(1001)]])
      writeFileSync(join(root,name),text);
    let linked=true;
    try{symlinkSync(root,join(root,"site","up"),"junction");symlinkSync(join(root,"site",".hidden"),join(root,"site","alias"),"junction")}catch{linked=false}
    const opened=await pages.open({directory:root,path:"site/資料.html"});
    assert.deepEqual(await pages.open({directory:root,path:join(root,"site","資料.html")}),opened);
    const {port,host}=new URL(opened.origin);
    const get=(path,{headers={},method="GET"}={})=>new Promise((resolve,reject)=>request({host:"127.0.0.1",port,path,method,headers:{host,...headers}},r=>{
      let body="";r.on("data",d=>body+=d).on("end",()=>resolve({status:r.statusCode,body,headers:r.headers}));
    }).on("error",reject).end());
    const page=await get(opened.page);
    assert.deepEqual([page.status,page.body,page.headers["content-type"],page.headers["access-control-allow-origin"]],[200,"page","text/html",undefined]);
    assert.equal((await get("/css/a.css?v=1")).body,"css");
    assert.equal((await get("/.groupdock")).body,opened.id);
    for(const path of ["/","/key.txt","/other.html","/.env.html","/../secret.html","/%2e%2e/secret.html","/..%2fsecret.html","/..%5csecret.html","/css","/none.js","/big.js","/%zz","/css/a.css:x.css",...(linked?["/up/secret.html","/alias/a.css"]:[])])
      assert.equal((await get(path)).status,404,path);
    for(const other of ["127.0.0.1:"+port,"localhost:"+port,"0".repeat(32)+".localhost:"+port,opened.id+".localhost:1",opened.id+".example.com:"+port])
      for(const path of [opened.page,"/.groupdock"])assert.equal((await get(path,{headers:{host:other}})).status,404,other);
    assert.equal((await get("/css/a.css",{headers:{"sec-fetch-dest":"empty"}})).status,403);
    assert.equal((await get(opened.page,{method:"POST"})).status,405);
    await assert.rejects(pages.open({directory:root,path:"site/key.txt"}));
    if(process.platform==="win32")await assert.rejects(pages.open({directory:root,path:"\\\\host\\share\\a.html"}));
    pages.close();
    await new Promise(r=>setTimeout(r,50));
    await assert.rejects(get(opened.page));
  }finally{pages.close();rmSync(root,{recursive:true,force:true})}
});
