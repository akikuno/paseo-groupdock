import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Lists the folders inside a folder on the daemon machine, to pick one for a new project. */
export const listFoldersRpc = defineRpc({
  name: "folders.list",
  input: z.object({
    /** Absolute path. Null: the home folder. Empty: the drives (Windows) or the root. */
    path: z.string().nullable(),
  }),
  output: z.object({
    path: z.string(),
    /** The folder above; null at the top. */
    parent: z.string().nullable(),
    folders: z.array(z.object({ name: z.string(), path: z.string() })),
  }),
});
