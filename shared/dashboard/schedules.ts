import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";

export const upcoming = defineRpc({
  name:"dashboard.upcoming",
  input:z.object({}),
  output:z.array(z.tuple([z.string(),z.number()]))
});
