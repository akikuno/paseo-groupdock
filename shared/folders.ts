import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** The installation that handles folder requests. */
export const folderHostRpc = defineRpc({
  name: "folders.host",
  input: z.object({}),
  output: z.object({ hostId: z.string().min(1) }),
});

/** Lists the folders inside a folder on the daemon machine, to pick one for a new project. */
export const listFoldersRpc = defineRpc({
  name: "folders.list",
  input: z.object({
    hostId: z.string().min(1),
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

/** Creates one folder directly inside `parent` on the daemon machine. Never touches an existing one. */
export const createFolderRpc = defineRpc({
  name: "folders.create",
  input: z.object({ hostId: z.string().min(1), parent: z.string(), name: z.string() }),
  output: z.discriminatedUnion("status", [
    z.object({ status: z.literal("created"), path: z.string() }),
    z.object({ status: z.literal("exists") }),
    z.object({ status: z.literal("invalidName") }),
  ]),
});
