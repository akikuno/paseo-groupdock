import {test} from "node:test";
import assert from "node:assert/strict";
import {findPdfReader} from "../client/dashboard/pdf-glide.ts";

const KEY=Symbol.for("paseo-pdf-reader.embed");
test("no reader without PDF Glide",async()=>{
  delete globalThis[KEY];
  assert.equal(await findPdfReader("w","a.pdf"),null);
});
test("the host that has the file supplies the reader; a failing one is passed over",async()=>{
  const Reader=()=>null,asked=[];
  globalThis[KEY]=new Set([
    {find:async()=>{throw new Error("offline")}},
    {find:async()=>null},
    {find:async pdf=>{asked.push(pdf);return Reader}},
  ]);
  assert.equal(await findPdfReader("w","a.pdf"),Reader);
  assert.deepEqual(asked,[{workspaceId:"w",path:"a.pdf"}]);
  delete globalThis[KEY];
});
