import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** A Paseo schedule that has not ended, reduced to what its row in the sidebar shows. */
export const scheduleSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Folder of a schedule that starts a new agent each time; null for a heartbeat. */
  cwd: z.string().nullable(),
  /** Start of the ID of the agent a heartbeat wakes; null for a schedule that starts new agents. */
  agentId: z.string().nullable(),
  paused: z.boolean(),
  nextRunAt: z.string().nullable(),
  /** The next run is past due by the host's clock. */
  overdue: z.boolean(),
  lastRunAt: z.string().nullable(),
  /** The latest run. Null before the first one, and always for heartbeats: Paseo's command has no run history for them. */
  lastRun: z.object({ status: z.string(), startedAt: z.string().nullable(), endedAt: z.string().nullable() }).nullable(),
});
export type Schedule = z.output<typeof scheduleSchema>;

export const schedulesRpc = defineRpc({
  name: "schedules.list",
  input: z.object({}),
  output: z.object({
    /** The host the schedules belong to; null when Paseo does not tell the plugin. */
    hostId: z.string().nullable(),
    schedules: z.array(scheduleSchema),
  }),
});

function normalizePath(path: string): string {
  const slashed = path.replace(/\\/g, "/").replace(/\/+$/, "");
  // Windows paths ignore case.
  return /^([a-z]:|\/\/)/i.test(slashed) ? slashed.toLowerCase() : slashed;
}

/** The entry whose root is `folder` or the closest folder above it. */
export function closestRoot<T extends { readonly root: string }>(folder: string, entries: readonly T[]): T | null {
  const target = normalizePath(folder);
  let best: T | null = null;
  let bestLength = -1;
  for (const entry of entries) {
    const root = normalizePath(entry.root);
    if ((target === root || target.startsWith(`${root}/`)) && root.length > bestLength) {
      best = entry;
      bestLength = root.length;
    }
  }
  return best;
}

export type ScheduleState = "running" | "failed" | "overdue" | "paused" | "waiting";

/**
 * Whether an agent created at `createdAt` belongs to the run in progress. Agents of earlier runs can stay and
 * take new prompts; a run never overlaps the one before it. `lastRunAt` is when that one ended, except for a
 * run cut off by a restart of Paseo, which only has its own end.
 */
export function startedAfterLastRun(schedule: Schedule, createdAt: string): boolean {
  return [schedule.lastRunAt, schedule.lastRun?.endedAt].every((ended) => !ended || Date.parse(createdAt) > Date.parse(ended));
}

/** `agentRunning`: the agent of this schedule's run, or the agent this heartbeat wakes, is working now. */
export function scheduleState(schedule: Schedule, agentRunning: boolean): ScheduleState {
  if (schedule.agentId === null) {
    if (agentRunning || schedule.lastRun?.status === "running") return "running";
  } else if (agentRunning && (schedule.overdue || !schedule.nextRunAt)) {
    // Still at work when the next turn is due (it follows once the agent is free), or on the last turn.
    return "running";
  }
  if (schedule.paused) return "paused";
  if (schedule.overdue) return "overdue";
  return schedule.lastRun?.status === "failed" ? "failed" : "waiting";
}
