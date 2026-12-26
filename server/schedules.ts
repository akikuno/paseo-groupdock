import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { RpcOutput } from "@getpaseo/plugin";
import { execCommand } from "@getpaseo/plugin/server";
import { z } from "zod";
import type { Schedule, schedulesRpc } from "../shared/schedules";

/**
 * Paseo's plugin API has no schedules yet, so they are read with the `paseo schedule` command. Only
 * `ls` and `inspect` are used, which change nothing.
 */

/** Every connected app asks; answers this recent are shared. */
const SHARE_MS = 3_000;
/** `ls` shows when a run starts or ends, so details are kept until then, but no longer than this (a manual run starts unseen). */
const DETAILS_MS = 5 * 60_000;
/** A schedule that could not be read at all is tried again sooner. */
const RETRY_MS = 60_000;
/** Paseo starts runs a few seconds late at most; past this, a run counts as missed. */
const OVERDUE_MS = 3 * 60_000;

const listSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string().nullish(),
    /** "new-agent:<provider>/<model>" or "agent:<short agent ID>". */
    target: z.string(),
    status: z.string(),
    nextRunAt: z.string().nullish(),
    lastRunAt: z.string().nullish(),
  }),
);
type Listed = z.output<typeof listSchema>[number];

const detailsSchema = z.object({
  target: z.object({ config: z.object({ cwd: z.string() }) }),
  runs: z.array(z.object({ status: z.string(), startedAt: z.string().nullish(), endedAt: z.string().nullish() })).default([]),
});
type Details = Pick<Schedule, "cwd" | "lastRun">;

const paseoHome = () => process.env.PASEO_HOME ?? path.join(homedir(), ".paseo");

/** The command that came with the running Paseo app, else the one on PATH. */
function paseoCommand(): string {
  const told = process.env.PASEO_CLI;
  if (told && existsSync(told)) return told;
  const name = process.platform === "win32" ? "paseo.cmd" : "paseo";
  const app = path.dirname(process.execPath);
  const bundled = [path.join(app, "resources", "bin", name), path.join(app, "..", "Resources", "bin", name)];
  return bundled.find((file) => existsSync(file)) ?? "paseo";
}

async function runPaseo(args: string[]): Promise<unknown> {
  const { stdout } = await execCommand(paseoCommand(), ["schedule", ...args, "--json", "--home", paseoHome()], {
    timeout: 20_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(String(stdout));
}

const details = new Map<string, { signature: string; readAt: number; value: Details | null }>();
/** Whether this Paseo's `ls` knows `--all`, which adds heartbeats. */
let listsAll = true;

async function readList(): Promise<unknown> {
  if (!listsAll) return runPaseo(["ls"]);
  try {
    return await runPaseo(["ls", "--all"]);
  } catch (error) {
    const { message, stderr } = error as { message?: string; stderr?: unknown };
    if (!/unknown option/i.test(`${message} ${stderr}`)) throw error;
    listsAll = false;
    return runPaseo(["ls"]);
  }
}

/** Null when they cannot be read and never were. */
async function readDetails(listed: Listed): Promise<Details | null> {
  const signature = JSON.stringify([listed.status, listed.nextRunAt, listed.lastRunAt]);
  const known = details.get(listed.id);
  if (known && known.signature === signature && Date.now() - known.readAt < (known.value ? DETAILS_MS : RETRY_MS)) return known.value;
  let value: Details | null;
  try {
    const { target, runs } = detailsSchema.parse(await runPaseo(["inspect", listed.id]));
    const last = runs.at(-1);
    value = {
      cwd: target.config.cwd,
      lastRun: last ? { status: last.status, startedAt: last.startedAt ?? null, endedAt: last.endedAt ?? null } : null,
    };
  } catch (error) {
    console.error(`Could not read schedule ${listed.id}:`, error instanceof Error ? error.message : error);
    // The folder stays right; the outcome of a newer run is unknown. Kept like a success, so a lasting failure is not retried each time.
    value = known?.value ? { ...known.value, lastRun: known.signature === signature ? known.value.lastRun : null } : null;
  }
  details.set(listed.id, { signature, readAt: Date.now(), value });
  return value;
}

async function readSchedules(): Promise<Schedule[]> {
  const listed = listSchema
    .parse(await readList())
    .filter((entry) => entry.status === "active" || entry.status === "paused");
  for (const id of details.keys()) if (!listed.some((entry) => entry.id === id)) details.delete(id);
  const schedules: Schedule[] = [];
  // One command at a time: each starts a process.
  for (const entry of listed) {
    const agentId = /^(?:agent|self):(.+)/.exec(entry.target)?.[1] ?? null;
    let found: Details | null = { cwd: null, lastRun: null };
    if (agentId === null) {
      found = await readDetails(entry);
      if (!found) continue;
    }
    const paused = entry.status === "paused";
    schedules.push({
      id: entry.id,
      name: entry.name || entry.id,
      agentId,
      ...found,
      paused,
      nextRunAt: entry.nextRunAt ?? null,
      overdue: !paused && !!entry.nextRunAt && Date.now() - Date.parse(entry.nextRunAt) > OVERDUE_MS,
      lastRunAt: entry.lastRunAt ?? null,
    });
  }
  return schedules;
}

let shared: { result: Promise<Schedule[]>; endedAt: number | null } | null = null;

function sharedSchedules(): Promise<Schedule[]> {
  // A read still under way is always joined, so commands never pile up.
  if (shared && (shared.endedAt === null || Date.now() - shared.endedAt < SHARE_MS)) return shared.result;
  const current: NonNullable<typeof shared> = { result: readSchedules(), endedAt: null };
  const end = () => {
    current.endedAt = Date.now();
  };
  current.result.then(end, end);
  shared = current;
  return current.result;
}

/** The ID Paseo keeps in its home folder, for versions that do not tell plugins their host. */
async function storedHostId(): Promise<string | null> {
  // This variable overrides the file in Paseo too.
  const set = process.env.PASEO_SERVER_ID?.trim();
  if (set) return set;
  const id = await readFile(path.join(paseoHome(), "server-id"), "utf8").catch(() => "");
  return id.trim() || null;
}

export function listSchedules(toldHostId: string | undefined) {
  return async (): Promise<RpcOutput<typeof schedulesRpc>> => {
    return { hostId: toldHostId ?? (await storedHostId()), schedules: await sharedSchedules() };
  };
}
