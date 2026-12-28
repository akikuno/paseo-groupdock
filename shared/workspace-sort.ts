import type { PluginWorkspaceSnapshot as Snapshot } from "@getpaseo/plugin";
import type { SortOrder } from "./display-settings";

function workspaceLabel(workspace: Snapshot): string {
  return workspace.title ?? workspace.name;
}

/** Newest first; workspaces without the timestamp sort last. */
export function byTimeDesc(a: string | null, b: string | null): number {
  const left = a ? Date.parse(a) : Number.NaN;
  const right = b ? Date.parse(b) : Number.NaN;
  if (Number.isNaN(left)) return Number.isNaN(right) ? 0 : 1;
  if (Number.isNaN(right)) return -1;
  return right - left;
}

export const SORTERS: Record<SortOrder, (a: Snapshot, b: Snapshot) => number> = {
  name: (a, b) => workspaceLabel(a).localeCompare(workspaceLabel(b)),
  lastActivity: (a, b) => byTimeDesc(a.lastPromptAt, b.lastPromptAt) || SORTERS.name(a, b),
  created: (a, b) => byTimeDesc(a.createdAt, b.createdAt) || SORTERS.name(a, b),
};

export const byPinnedAt = (a: Snapshot, b: Snapshot) => byTimeDesc(a.pinnedAt, b.pinnedAt) || SORTERS.name(a, b);
