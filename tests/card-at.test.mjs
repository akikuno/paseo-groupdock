import test from "node:test";
import assert from "node:assert/strict";
import {cardAt} from "../client/dashboard/card-at.ts";

test("a phone keeps the card being read, and its place when that card is gone",()=>{
  assert.equal(cardAt(["a","b","c"],"b",0),1);
  assert.equal(cardAt(["c","a","b"],"b",1),2); // Reordered: follow the card.
  assert.equal(cardAt(["a","c"],"b",1),1);
  assert.equal(cardAt(["a"],"b",2),0);
  assert.equal(cardAt(["a","b"],null,0),0);
  assert.equal(cardAt([],"b",3),0);
});
