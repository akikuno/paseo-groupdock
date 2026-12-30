import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";

/** A file a conversation links to, read on the host. A relative path starts at the workspace's directory. */
export const readLinkedFile=defineRpc({
  name:"dashboard.file",
  input:z.object({directory:z.string(),path:z.string().min(1)}),
  output:z.instanceof(Uint8Array)
});
/** The contents of a linked folder, folders first, or null when the path is not a folder. */
export const listLinkedFolder=defineRpc({
  name:"dashboard.folder",
  input:z.object({directory:z.string(),path:z.string().min(1)}),
  output:z.object({
    /** Absolute, ending in the host's separator. */
    folder:z.string(),
    entries:z.array(z.object({name:z.string(),folder:z.boolean()})),
    total:z.number()
  }).nullable()
});
/** Serves an HTML file to the browser of the host itself. `id` is what the address answers with when it is the right computer. */
export const openLinkedPage=defineRpc({
  name:"dashboard.page",
  input:z.object({directory:z.string(),path:z.string().min(1)}),
  output:z.object({origin:z.string(),id:z.string(),page:z.string()})
});
/** A longer list is cut; the workspace's own file list has the rest. */
export const FOLDER_LIMIT=1000;
/** The scripts that lay out a Word file, sent only when one is opened. */
export const loadWordViewer=defineRpc({name:"dashboard.word",input:z.object({}),output:z.array(z.string())});
/** Larger files open in their workspace, where Paseo streams them. */
export const FILE_LIMIT=30*1024*1024;
