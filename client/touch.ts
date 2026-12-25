import { useLayoutEffect, useSyncExternalStore } from "react";

/** Control sizes that differ between a wide window (mouse) and a phone or narrow window (finger). */
export interface ControlSizes {
  readonly touch: boolean;
  /** Icon button of a heading or row: width, height, and the vertical inset that lets it reach into the row's padding. */
  readonly buttonWidth: number;
  readonly buttonHeight: number;
  readonly buttonInset: number;
  /** Icon inside those buttons and menus. */
  readonly icon: number;
  /** View header buttons and search field. */
  readonly tool: number;
  readonly toolIcon: number;
  /** Star, pin, and hide buttons on a heading or row. */
  readonly mark: number;
  readonly markInset: number;
  readonly chip: number;
  readonly chipFont: number;
  /** Menu and dialog rows, fields, and buttons. */
  readonly menuRow: number;
  readonly field: number;
  readonly text: number;
  readonly textLine: number;
  readonly preferenceRow: number;
}

const POINTER: ControlSizes = {
  touch: false,
  buttonWidth: 28,
  buttonHeight: 28,
  buttonInset: -3,
  icon: 14,
  tool: 28,
  toolIcon: 16,
  mark: 24,
  markInset: -3,
  chip: 16,
  chipFont: 10,
  menuRow: 36,
  field: 32,
  text: 13,
  textLine: 18,
  preferenceRow: 34,
};

/** Rows and buttons at least 44 high, the smallest comfortable finger target; 16px text, as in Paseo's own mobile sidebar. */
const TOUCH: ControlSizes = {
  touch: true,
  buttonWidth: 40,
  buttonHeight: 44,
  buttonInset: -4,
  icon: 18,
  tool: 40,
  toolIcon: 20,
  mark: 36,
  markInset: -7,
  chip: 20,
  chipFont: 12,
  menuRow: 48,
  field: 44,
  text: 16,
  textLine: 22,
  preferenceRow: 44,
};

// A store, not a React context: native sheets can render dialog content outside the view's tree.
let compactLayout = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const getCompact = () => compactLayout;

/**
 * Reports the view's layout to every `useSizes`, and returns the view's own sizes. Set while rendering, so
 * the components below are right from their first render; mounted ones elsewhere are told after the commit.
 */
export function useReportCompact(compact: boolean): ControlSizes {
  compactLayout = compact;
  useLayoutEffect(() => {
    for (const listener of listeners) listener();
  }, [compact]);
  return compact ? TOUCH : POINTER;
}

export function useSizes(): ControlSizes {
  return useSyncExternalStore(subscribe, getCompact, getCompact) ? TOUCH : POINTER;
}
