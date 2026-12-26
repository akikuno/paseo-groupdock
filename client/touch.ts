import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { ZOOM_DEFAULT, zoomBox, zoomText } from "../shared/display-settings";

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

/** Sizes of the list and the view header: the control sizes at this device's zoom. Dialogs keep the plain ones. */
export interface ListSizes extends ControlSizes {
  /** Percent, for `densityMetrics` and text. */
  readonly zoom: number;
  /** A padding, gap, or box size at the zoom. */
  z(size: number): number;
}

/** The view header and a row's buttons share one line, so they stop growing before they push the rest out. */
const LINE_ZOOM_MAX = 130;

function listSizes(compact: boolean, zoom: number): ListSizes {
  const base = compact ? TOUCH : POINTER;
  const line = Math.min(zoom, LINE_ZOOM_MAX);
  const z = (size: number) => zoomBox(size, zoom);
  return {
    ...base,
    zoom,
    z,
    buttonWidth: zoomBox(base.buttonWidth, line),
    buttonHeight: z(base.buttonHeight),
    buttonInset: z(base.buttonInset),
    icon: z(base.icon),
    tool: zoomBox(base.tool, line),
    toolIcon: zoomBox(base.toolIcon, line),
    mark: zoomBox(base.mark, line),
    markInset: zoomBox(base.markInset, line),
    chip: z(base.chip),
    chipFont: zoomText(base.chipFont, zoom),
    text: zoomText(base.text, line),
    textLine: zoomBox(base.textLine, line),
  };
}

// A store, not a React context: native sheets can render dialog content outside the view's tree.
let current = listSizes(false, ZOOM_DEFAULT);
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const getCompact = () => current.touch;
const getSizes = () => current;

/**
 * Reports the view's layout and zoom to every `useSizes` and `useListSizes`, and returns the view's own sizes.
 * Set while rendering, so the components below are right from their first render; mounted ones elsewhere are
 * told after the commit.
 */
export function useReportLayout(compact: boolean, zoom: number): ListSizes {
  const sizes = useMemo(() => listSizes(compact, zoom), [compact, zoom]);
  current = sizes;
  useLayoutEffect(() => {
    for (const listener of listeners) listener();
  }, [sizes]);
  return sizes;
}

/** Sizes for dialogs: they follow the layout, not the zoom. */
export function useSizes(): ControlSizes {
  return useSyncExternalStore(subscribe, getCompact, getCompact) ? TOUCH : POINTER;
}

/** Sizes for the list and the view header. */
export function useListSizes(): ListSizes {
  return useSyncExternalStore(subscribe, getSizes, getSizes);
}
