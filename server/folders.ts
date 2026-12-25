import { access, mkdir, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { createFolderRpc, listFoldersRpc } from "../shared/folders";

const IS_WINDOWS = process.platform === "win32";

/** One plain folder name: no separators, and nothing Windows would refuse or silently rename. */
function isFolderName(name: string): boolean {
  if (!name || name === "." || name === ".." || /[/\0]/.test(name)) return false;
  if (!IS_WINDOWS) return true;
  return (
    !/[<>:"\\|?*\u0001-\u001f]/.test(name) &&
    !name.endsWith(".") &&
    !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])\s*(\.|$)/i.test(name)
  );
}

export async function createFolder(input: RpcInput<typeof createFolderRpc>): Promise<RpcOutput<typeof createFolderRpc>> {
  if (!path.isAbsolute(input.parent)) throw new Error(`Not an absolute path: ${input.parent}`);
  const name = input.name.trim();
  if (!isFolderName(name)) return { status: "invalidName" };
  const target = path.join(path.resolve(input.parent), name);
  try {
    // Not recursive: an existing folder is reported, and a missing parent is an error.
    await mkdir(target);
  } catch (failure) {
    if ((failure as NodeJS.ErrnoException).code === "EEXIST") return { status: "exists" };
    throw failure;
  }
  return { status: "created", path: target };
}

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
  // Taken as it is: a POSIX folder name may end in a space.
  const typed = input.path ?? undefined;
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
