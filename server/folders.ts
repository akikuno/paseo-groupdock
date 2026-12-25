import { access, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { listFoldersRpc } from "../shared/folders";

const IS_WINDOWS = process.platform === "win32";

async function listDrives(): Promise<RpcOutput<typeof listFoldersRpc>> {
  const letters = Array.from({ length: 26 }, (_, index) => `${String.fromCharCode(65 + index)}:\\`);
  const found = await Promise.all(
    letters.map((drive) =>
      access(drive).then(
        () => drive,
        () => null,
      ),
    ),
  );
  return { path: "", parent: null, folders: found.flatMap((drive) => (drive ? [{ name: drive, path: drive }] : [])) };
}

export async function listFolders(input: RpcInput<typeof listFoldersRpc>): Promise<RpcOutput<typeof listFoldersRpc>> {
  const typed = input.path?.trim();
  if (typed === "" && IS_WINDOWS) return listDrives();
  if (typed && !path.isAbsolute(typed)) throw new Error(`Not an absolute path: ${typed}`);
  const target = path.resolve(typed === undefined ? homedir() : typed || "/");
  const entries = await readdir(target, { withFileTypes: true });
  const folders = await Promise.all(
    entries
      .filter((entry) => !entry.name.startsWith(".") && !entry.name.startsWith("$"))
      .map(async (entry) => {
        const full = path.join(target, entry.name);
        // Links count when they lead to a folder.
        const isFolder =
          entry.isDirectory() || (entry.isSymbolicLink() && (await stat(full).then((info) => info.isDirectory(), () => false)));
        return isFolder ? [{ name: entry.name, path: full }] : [];
      }),
  );
  const above = path.dirname(target);
  return {
    path: target,
    parent: above !== target ? above : IS_WINDOWS ? "" : null,
    folders: folders.flat().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
  };
}
