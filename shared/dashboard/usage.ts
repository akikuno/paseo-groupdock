import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";

// Account identifiers and raw CLI responses stay on the host.
export const weeklyUsage=defineRpc({
  name:"dashboard.weekly",
  input:z.object({}),
  output:z.array(z.object({
    label:z.string(),percent:z.number().int().min(0).max(100),retained:z.boolean(),resets:z.string().optional()
  }))
});
