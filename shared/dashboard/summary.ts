import {defineRpc,defineSubscription} from "@getpaseo/plugin";
import {z} from "zod";

export const completions=defineSubscription({
  name:"dashboard.completions",
  input:z.object({}),
  event:z.object({id:z.string(),finished:z.number()})
});

// No prompts, titles, or timeline entries cross this RPC.
export const summaries=defineRpc({
  name:"dashboard.summaries",
  input:z.object({}),
  output:z.array(z.object({
    id:z.string(),updated:z.string(),finished:z.number().nullable(),
    used:z.number().nullable(),maximum:z.number().nullable()
  }))
});
