import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

const markLists = z.object({
  /** Group and subgroup ids. */
  groups: z.array(z.string()).default([]),
  /** Project keys (`ProjectRef.key`, host-qualified). */
  projects: z.array(z.string()).default([]),
  /** Workspace ref keys. */
  workspaces: z.array(z.string()).default([]),
});

/**
 * Host-scoped (shared across devices) stars and hidden items. A starred item goes first among its
 * siblings, at its own level of the hierarchy. A hidden item leaves the list until hidden items are shown.
 */
export const marksSettings = defineSettings({
  id: "marks",
  scope: "host",
  version: 1,
  schema: z.object({
    starred: markLists.default({ groups: [], projects: [], workspaces: [] }),
    hidden: markLists.default({ groups: [], projects: [], workspaces: [] }),
  }),
});

export type MarksState = z.output<typeof marksSettings.schema>;
export type Mark = keyof MarksState;
export type MarkKind = keyof MarksState["starred"];

export const EMPTY_MARKS: MarksState = marksSettings.schema.parse({});

/** Starred items first; both parts keep their order. Returns `items` itself when nothing is starred. */
export function starredFirst<T>(items: readonly T[], isStarred: (item: T) => boolean): readonly T[] {
  const starred = items.filter(isStarred);
  if (starred.length === 0) return items;
  return [...starred, ...items.filter((item) => !isStarred(item))];
}
