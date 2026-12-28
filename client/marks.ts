import { useSettings } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { createContext, useCallback, useMemo } from "react";
import { toggleEntry } from "../shared/filters";
import { useT } from "./i18n";
import { EMPTY_MARKS, type Mark, type MarkKind, marksSettings } from "../shared/marks";

/** Passes a save's result on, and tells the user when it failed: the change is gone from the list otherwise without a word. */
export function useSaveOrTell() {
  const toast = useToast();
  const t = useT();
  return useCallback(
    async (saving: Promise<boolean>): Promise<boolean> => {
      const saved = await saving.catch(() => false);
      if (!saved) toast.show(t("common.saveFailed"), { variant: "error" });
      return saved;
    },
    [toast, t],
  );
}

/** Host-scoped stars and hidden items, with lookups and a toggle. */
export function useMarks() {
  const state = useSettings(marksSettings);
  const save = useSaveOrTell();
  const values = state.status === "ready" ? state.values : EMPTY_MARKS;
  const sets = useMemo(() => {
    const of = (mark: Mark) => ({
      groups: new Set(values[mark].groups),
      projects: new Set(values[mark].projects),
      workspaces: new Set(values[mark].workspaces),
    });
    return { starred: of("starred"), hidden: of("hidden") };
  }, [values]);
  const has = useCallback((mark: Mark, kind: MarkKind, id: string) => sets[mark][kind].has(id), [sets]);
  const toggle = useCallback(
    (mark: Mark, kind: MarkKind, id: string): Promise<boolean> => {
      if (state.status !== "ready") return save(Promise.resolve(false));
      const lists = state.values[mark];
      return save(
        state.save({ ...state.values, [mark]: { ...lists, [kind]: toggleEntry(lists[kind], id) } }, state.revision),
      );
    },
    [state, save],
  );
  return useMemo(() => ({ has, toggle, values, status: state.status }), [has, toggle, values, state.status]);
}

export type Marks = ReturnType<typeof useMarks>;

/** The view's marks, shared with every heading and row so each does not read the settings itself. */
export const MarksContext = createContext<Marks>({ has: () => false, toggle: () => Promise.resolve(false), values: EMPTY_MARKS, status: "loading" });
