import test from "node:test";
import assert from "node:assert/strict";
import {PAGES,SIZES,USUAL_LOOK,nextSize,readerCss} from "../client/dashboard/reader-look.ts";

const light=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};

test("Text, links and quotes are readable on every page colour",()=>{
  for(const [name,p] of Object.entries(PAGES))for(const color of [p.text,p.muted,p.link])for(const behind of [p.background,p.tint])
    assert.ok(contrast(color,behind)>=4.5,`${name} ${color} on ${behind}`);
});
test("Markdown looks as in Paseo until something is chosen",()=>{
  assert.equal(readerCss("#x",USUAL_LOOK),"");
  const css=readerCss("#x",{...USUAL_LOOK,page:"sepia",size:30});
  assert.match(css,/zoom:2\}/);
  assert.ok(css.includes(PAGES.sepia.text));
  assert.ok(!css.includes("font-family"));
  for(const line of css.trim().split("\n"))assert.ok(line.startsWith("#x"));
});
test("Text sizes stop at both ends",()=>{
  assert.equal(nextSize(15,1),17);assert.equal(nextSize(15,-1),13);
  assert.equal(nextSize(SIZES[0],-1),null);assert.equal(nextSize(SIZES.at(-1),1),null);
});
