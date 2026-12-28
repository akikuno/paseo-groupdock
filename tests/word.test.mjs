import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {wordPage,base64} from "../client/dashboard/word.ts";
import {fileKind} from "../client/dashboard/file-link.ts";
import {JSZIP,DOCX_PREVIEW} from "../server/vendor/word-viewer.ts";

test("Word viewer scripts match the npm browser builds and include license notices",()=>{
  const digest=s=>createHash("sha256").update(s).digest("hex");
  assert.equal(digest(JSZIP),"7f839b2d4688b845c105ebf5d2f9803075f91ea0fe72bdaac176c3a04dd3d2c1");
  assert.equal(digest(DOCX_PREVIEW),"c4a133c65a112799e35b143c572dfff9e923a3bf39b5fd3b07a06aa0f8f530c2");
  const licenses=readFileSync(new URL("../server/vendor/LICENSES.txt",import.meta.url),"utf8");
  for(const author of ["Knightley","Baydalka","Puzrin","Calvin Metcalf","Barnesandnoble.com"])
    assert.ok(licenses.includes(author));
});

test("Word markup keeps document bytes and arbitrary colors out of HTML syntax",()=>{
  const bytes=new TextEncoder().encode("</ScRiPt><script>bad()</script>".repeat(500));
  assert.deepEqual(new Uint8Array(Buffer.from(base64(bytes),"base64")),bytes);
  const html=wordPage(['const s="</ScRiPt>";'],bytes,"</style><script>bad()</script>");
  assert.equal(html.match(/<\/script>/gi).length,2);
  assert.ok(!html.includes("bad()"));
  assert.equal(fileKind("a.DOCM").kind,"word");
  assert.equal(fileKind("a.doc").kind,"text");
});

async function run(bytes,part){
  const html=wordPage([],bytes,"#fff");
  const code=html.match(/<script>([\s\S]+)<\/script>/)[1];
  const messages=[],events={};
  const JSZip={loadAsync:async()=>({files:{part}})};
  const docx={renderAsync:async bytes=>{
    const zip=await JSZip.loadAsync(bytes);
    await zip.files.part.async("string");
  }};
  const root={style:{},querySelectorAll:()=>[]};
  await new Function("window","document","addEventListener","JSZip","docx","return "+code)(
    {parent:{postMessage:m=>messages.push(m)}},{getElementById:()=>root},(key,fn)=>events[key]=fn,JSZip,docx);
  return {messages,click:(href,isTrusted)=>events.click({isTrusted,preventDefault(){},target:{closest:()=>({getAttribute:()=>href})}})};
}
test("Word preview rejects excessive archive counts, oversized parts and excess actual output",async()=>{
  const bytes=new Uint8Array(22);
  bytes.set([80,75,5,6]);
  bytes[11]=17;
  assert.match((await run(bytes,{})).messages[0].failed,/Too many/);
  const part={_data:{uncompressedSize:13*1024*1024}};
  assert.match((await run(new Uint8Array(),part)).messages[0].failed,/too large/);
  let paused=false;
  part._data.uncompressedSize=1;
  part.internalStream=()=>({on(_,fn){this.fn=fn},pause(){paused=true},async accumulate(){this.fn({length:13*1024*1024})}});
  assert.match((await run(new Uint8Array(),part)).messages[0].failed,/expansion/);
  assert.equal(paused,true);
});
test("only trusted web and mail clicks request an external handler",async()=>{
  const {messages,click}=await run(new Uint8Array(),{internalStream:()=>({on(){},async accumulate(){}})});
  click("https://example.org",false);
  click("mailto:demo@example.invalid",false);
  click("file:///some/file",true);
  click("#%xx",true);
  click("https://example.org",true);
  click("mailto:demo@example.invalid",true);
  assert.deepEqual(messages,[{ready:true},{open:"https://example.org/"},{open:"mailto:demo@example.invalid"}]);
});
