import test from "node:test";
import assert from "node:assert/strict";
import {weeklyMeters} from "../server/dashboard/usage.ts";
import {weeklyUsage} from "../shared/dashboard/usage.ts";

test("weekly usage keeps Fable separate and sends no account details",()=>{
  const report={status:"available",windows:[
    {id:"weekly",label:"Weekly",usedPct:46,resetsAt:"2027-01-01T01:00:00.000Z"},
    {id:"weekly_model_fable",label:"Weekly · Fable",usedPct:76},
    {id:"5h",label:"5h",usedPct:80}
  ]};
  const meters=weeklyMeters([
    {sourceId:"claude",sourceLabel:"Claude",account:"private",report},
    {sourceId:"codex",sourceLabel:"Codex",report:{status:"available",windows:[
      {id:"weekly",label:"Weekly",remainingPct:58}
    ]}}
  ]);
  assert.deepEqual(weeklyUsage.output.parse(meters),[
    {label:"Codex",percent:42,retained:false},
    {label:"Claude",percent:46,retained:false,resets:"2027-01-01T01:00:00.000Z"},
    {label:"Fable",percent:76,retained:false}
  ]);
});

test("retained usage is flagged and missing values do not appear as zero",()=>{
  const entry={sourceId:"codex",sourceLabel:"Codex",report:{status:"error"}};
  const lastSuccessful={report:{status:"available",windows:[
    {id:"weekly",label:"Weekly",usedPct:0},{id:"weekly",label:"Weekly",usedPct:null}
  ]}};
  assert.deepEqual(weeklyMeters([entry,{...entry,lastSuccessful}]),[
    {label:"Codex",percent:0,retained:true}
  ]);
});
