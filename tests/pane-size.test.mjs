import test from "node:test";
import assert from "node:assert/strict";
import {namesFit,paneShare} from "../client/dashboard/pane-size.ts";

test("A pane takes half the screen by default, and leaves room for itself and the cards",()=>{
  assert.equal(paneShare(undefined,1600),0.5);
  assert.equal(paneShare(0.7,1600),0.7);
  assert.equal(paneShare(0,1600),0.2);
  assert.equal(paneShare(1,1600),0.8);
  // Chosen on a wider window.
  assert.equal(paneShare(0.8,1280),0.75);
  assert.equal(paneShare(0.2,0),0.5);
});
test("The buttons of a narrow pane show icons only",()=>{
  const names=["文字と背景","ダウンロード","再読み込み","ワークスペースを開く","閉じる"];
  assert.equal(namesFit(names,320),false);
  assert.equal(namesFit(names,780),true);
  assert.equal(namesFit(["閉じる"],320),true);
});
