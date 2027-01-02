import type { PluginTheme } from "@getpaseo/plugin";
import { type RefObject, useEffect, useRef, useState } from "react";
import { BackHandler, Linking, Platform, type View, type ViewStyle } from "react-native";

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface DomElement {
  parentElement: DomElement | null;
  contains(other: unknown): boolean;
  setPointerCapture(pointerId: number): void;
}
declare const window: {
  matchMedia?(query: string): { matches: boolean };
  addEventListener(type: PointerEventName, listener: (event: PointerMove) => void, capture: boolean): void;
  removeEventListener(type: PointerEventName, listener: (event: PointerMove) => void, capture: boolean): void;
  open(url: string, target: string, features: string): unknown;
  readonly document: { querySelector(selector: string): unknown };
  getComputedStyle(element: DomElement): { backgroundColor: string };
  addEventListener(type: "click", listener: (event: DomEvent) => void, capture: boolean): void;
  removeEventListener(type: "click", listener: (event: DomEvent) => void, capture: boolean): void;
  addEventListener(type: "keydown", listener: (event: KeyEvent) => void, capture?: boolean): void;
  removeEventListener(type: "keydown", listener: (event: KeyEvent) => void, capture?: boolean): void;
};
interface DomEvent {
  stopPropagation(): void;
  preventDefault(): void;
}
type PointerEventName = "pointermove" | "pointerup" | "pointercancel";
interface PointerMove {
  target: unknown;
  pointerId: number;
  pointerType: string;
  pageX: number;
  pageY: number;
}
interface KeyEvent {
  key: string;
  defaultPrevented: boolean;
}

export const IS_WEB = Platform.OS === "web";

/** A mouse or trackpad can hover here, whatever the window width. */
export const CAN_HOVER = IS_WEB && window.matchMedia?.("(any-hover: hover)").matches === true;

/** Web: run `onEscape` while `active`, so a popover or tooltip can be dismissed from the keyboard. Skipped when something inside used the key. */
export function useEscapeKey(active: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!IS_WEB || !active) return;
    const onKey = (event: KeyEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onEscape();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, onEscape]);
}

/** As `useEscapeKey`, for something that stays open behind dialogs: the key then belongs to the dialog. */
export function useEscapeKeyBehindDialogs(active: boolean, onEscape: () => void): void {
  // Looked up before the dialog handles the key, since it may be gone right after.
  const dialog = useRef(false);
  useEffect(() => {
    if (!IS_WEB || !active) return;
    const look = (event: KeyEvent) => {
      if (event.key === "Escape") dialog.current = window.document.querySelector('[aria-modal="true"]') !== null;
    };
    window.addEventListener("keydown", look, true);
    return () => window.removeEventListener("keydown", look, true);
  }, [active]);
  useEscapeKey(active, () => { if (!dialog.current) onEscape(); });
}

/** Closes something opened over the cards with Escape or, on Android, with the back button instead of leaving the screen. */
export function useDismiss(close: () => void, escape = true): void {
  useEscapeKeyBehindDialogs(escape, close);
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => { latest.current(); return true; });
    return () => back.remove();
  }, []);
}

export async function openExternal(url: string): Promise<void> {
  if (IS_WEB) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  await Linking.openURL(url);
}

/**
 * Web: the browser still fires `click` on the heading after a mouse drag ends, which react-native-web turns into
 * a press (toggling the dropped group or project, or opening the dropped workspace). Swallow that one click.
 */
export function swallowNextClick(): void {
  if (!IS_WEB) return;
  const swallow = (event: DomEvent) => {
    event.stopPropagation();
    event.preventDefault();
    remove();
  };
  const remove = () => {
    window.removeEventListener("click", swallow, true);
    clearTimeout(timer);
  };
  window.addEventListener("click", swallow, true);
  // No click follows when the pointer is released outside the window.
  const timer = setTimeout(remove, 100);
}

/**
 * Web: a mouse pressed on `ref` that moves fast can leave it before a drag starts, and the element then gets
 * no more moves. Hand it the pointer once it is outside and more than `threshold` from the press (page
 * coordinates). Not before that, since a captured pointer would also take the clicks of the buttons inside.
 */
export function keepPointer(ref: RefObject<View | null>, press: { pageX: number; pageY: number }, threshold: number): void {
  if (!IS_WEB) return;
  const element = ref.current as unknown as DomElement | null;
  if (!element) return;
  const onMove = (event: PointerMove) => {
    if (event.pointerType === "touch") return stop();
    if (element.contains(event.target)) return;
    if (Math.abs(event.pageX - press.pageX) <= threshold && Math.abs(event.pageY - press.pageY) <= threshold) return;
    stop();
    element.setPointerCapture(event.pointerId);
  };
  const stop = () => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
}

const isTransparent = (color: string) => color === "" || color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color);

/**
 * Web: the first opaque background behind `ref` (the host's sidebar surface, which the plugin theme does not
 * expose), so stuck headings cover the rows scrolling under them. Native and unmeasured: `surface0`.
 */
export function useSurfaceBehind(ref: RefObject<View | null>, theme: PluginTheme): string {
  const [color, setColor] = useState(theme.colors.surface0);
  useEffect(() => {
    if (!IS_WEB) return;
    let element = ref.current as unknown as DomElement | null;
    while (element) {
      const background = window.getComputedStyle(element).backgroundColor;
      if (!isTransparent(background)) {
        setColor(background);
        return;
      }
      element = element.parentElement;
    }
    setColor(theme.colors.surface0);
  }, [ref, theme]);
  return color;
}

/**
 * Sticky heading style: pinned at `top` of the scroll view while its block scrolls (CSS sticky).
 * Web and desktop only; React Native's ScrollView cannot pin nested headings, so native stays unpinned.
 */
export function stickyStyle(top: number, background: string, zIndex: number): ViewStyle | undefined {
  if (!IS_WEB) return undefined;
  return { position: "sticky", top, zIndex, backgroundColor: background } as unknown as ViewStyle;
}

interface StyleNode {
  textContent: string | null;
  remove(): void;
}
interface Page {
  createElement(tag: "style"): StyleNode;
  head: { appendChild(node: StyleNode): void };
}

/**
 * Paseo's header closes a plugin screen with a bare "×", which on Windows sits next to the window's own "×".
 * No plugin API can label it, so a style shows words in its place, only above our own list. When Paseo renames
 * these test IDs the rule stops matching and its "×" is back. Returns the cleanup.
 */
export function labelCloseButton(label: string, color: string): () => void {
  const page = (globalThis as { document?: Page }).document;
  if (!IS_WEB || !page) return () => {};
  // Scope the rule to this header once. A global :has() selector otherwise needs
  // to track the whole conversation tree even while another screen is opening.
  type Header = {setAttribute(name:string,value:string):void;removeAttribute(name:string):void};
  type Element = Header & { closest(selector:string):Element|null; parentElement:Element|null; querySelector(selector:string):Element|null };
  const doc = page as Page & Pick<Element,"querySelector">;
  const body = doc.querySelector('[data-testid="tile-grid"]')?.closest('[data-testid="plugin-surface-body"]');
  const button = body?.parentElement?.querySelector('[data-testid="plugin-surface-close"]');
  if (!button) return () => {};
  button.setAttribute("data-groupdock-close", "");
  const close = '[data-groupdock-close]';
  const style = page.createElement("style");
  style.textContent = `
${close} { width: auto !important; padding: 0 8px !important; }
${close} svg { display: none; }
${close}::after { content: ${JSON.stringify(label)}; font: 13px system-ui, sans-serif; white-space: nowrap; color: ${color}; opacity: 0.8; }
${close}:hover::after { opacity: 1; }
`;
  page.head.appendChild(style);
  return () => {
    style.remove();
    button.removeAttribute("data-groupdock-close");
  };
}

type HistoryEntry = { key: string; url: string; index: number; sameDocument: boolean };
type SettingsWindow = {
  document: { querySelector(selector: string): { click(): void } | null };
  navigation?: { currentEntry?: HistoryEntry; entries(): HistoryEntry[] };
  history: { go(delta: number): void };
  location: { pathname: string };
  addEventListener(type: "click" | "popstate", listener: (event: LinkClick) => void, capture: boolean): void;
  removeEventListener(type: "click" | "popstate", listener: (event: LinkClick) => void, capture: boolean): void;
};
let endVisit: (() => void) | undefined;
export function clearSettingsVisit() {
  endVisit?.();
  endVisit = undefined;
}

/** Paseo's desktop Back button opens the last workspace. Only for a visit from
 * our gear, use browser Back instead, including Paseo's unsaved-edits guard.
 * The plugin stays loaded while the dashboard itself can be unmounted. */
function watchSettingsVisit(win: SettingsWindow, origin: HistoryEntry | undefined, pause: (value: boolean) => void) {
  const nav = win.navigation;
  if (!nav || !origin || origin.index < 0) return;
  const isSettings = (path: string) => /^\/settings(?:\/|$)/.test(path);
  const leave = () => {
    if (!isSettings(win.location.pathname)) clearSettingsVisit();
  };
  const click = (event: LinkClick) => {
    if (!isSettings(win.location.pathname)) return clearSettingsVisit();
    if (!event.target?.closest?.('[data-testid="settings-back-to-workspace"],[data-testid="settings-render-error-back"]')) return;
    const current = nav.currentEntry;
    const entries = nav.entries();
    const from = entries.findIndex(e => e.key === origin.key && e.sameDocument);
    if (!current || from < 0 || current.index <= from ||
      !entries.slice(from+1,current.index+1).every(e => e.sameDocument && isSettings(new URL(e.url).pathname))) {
      clearSettingsVisit();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    win.history.go(from - current.index);
  };
  pause(true);
  // Never stall chat loading if the host ignores navigation or replaces its history.
  const check = setTimeout(leave, 1500);
  win.addEventListener("click", click, true);
  win.addEventListener("popstate", leave, false);
  endVisit = () => {
    clearTimeout(check);
    pause(false);
    win.removeEventListener("click", click, true);
    win.removeEventListener("popstate", leave, false);
  };
}

/** client.openSettings only opens plugin pages. The host's own button stays mounted
 * when the desktop sidebar is collapsed. */
export function openHostSettings(pause: (value: boolean) => void): boolean {
  if (!IS_WEB) return false;
  const win = globalThis as unknown as SettingsWindow;
  const button = win.document?.querySelector('[data-testid="sidebar-settings"]');
  if (!button) return false;
  clearSettingsVisit();
  // The sidebar handler can push a new history entry before click() returns.
  const origin = win.navigation?.currentEntry;
  button.click();
  watchSettingsVisit(win, origin, pause);
  return true;
}

/**
 * Web: opens Paseo's own usage window by pressing its button in the sidebar's footer; plugins have no call for it.
 * False when that button is not on screen (native, a closed sidebar, or the footer item is turned off).
 */
export function openHostUsage(): boolean {
  if (!IS_WEB) return false;
  const page = (globalThis as unknown as { document: { querySelector(selector: string): { click(): void; getClientRects(): { length: number } } | null } }).document;
  const button = page.querySelector('[data-testid="sidebar-usage"]');
  if (!button?.getClientRects().length) return false;
  button.click();
  return true;
}

interface LinkClick {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target: { closest?(selector: string): LinkElement | null } | null;
  preventDefault(): void;
  stopPropagation(): void;
}
interface LinkElement {
  id: string;
  getAttribute(name: string): string | null;
  closest(selector: string): LinkElement | null;
  getBoundingClientRect(): { left: number; width: number };
}

/** DOM id prefix of a card, followed by its workspace key. */
export const CARD_ID = "groupdock-card:";

/**
 * Web: calls `open` for a plain click on a link in a card's conversation, before Paseo's own handler leaves this
 * screen for the workspace. Plugins get no such event from the chat. `side` is the half of
 * the list the card is in. `open` returns false to leave the click to Paseo.
 * Native links keep Paseo's behaviour. Returns the cleanup.
 */
export function onCardLink(open: (href: string, card: string, side: "left" | "right") => boolean): () => void {
  if (!IS_WEB) return () => {};
  const page = globalThis as unknown as {
    addEventListener(type: "click", listener: (event: LinkClick) => void, capture: boolean): void;
    removeEventListener(type: "click", listener: (event: LinkClick) => void, capture: boolean): void;
  };
  const onClick = (event: LinkClick) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target?.closest?.("a[href]");
    const card = link?.closest(`[id^="${CARD_ID}"]`);
    const href = link?.getAttribute("href");
    const list = card?.closest('[data-testid="tile-grid"]');
    if (!card || !list || !href) return;
    const middle = (element: LinkElement) => {
      const { left, width } = element.getBoundingClientRect();
      return left + width / 2;
    };
    const side = middle(card) > middle(list) ? "right" : "left";
    if (!open(href, card.id.slice(CARD_ID.length), side)) return;
    event.preventDefault();
    event.stopPropagation();
  };
  page.addEventListener("click", onClick, true);
  return () => page.removeEventListener("click", onClick, true);
}

/** Web: an object URL for `bytes` while mounted; null on native and without bytes. */
export function useBlobUrl(bytes: Uint8Array | null, type: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!IS_WEB || !bytes) return;
    const page = globalThis as unknown as {
      Blob: new (parts: Uint8Array[], options: { type: string }) => unknown;
      URL: { createObjectURL(blob: unknown): string; revokeObjectURL(url: string): void };
    };
    const next = page.URL.createObjectURL(new page.Blob([bytes], { type }));
    setUrl(next);
    return () => {
      setUrl(null);
      page.URL.revokeObjectURL(next);
    };
  }, [bytes, type]);
  return url;
}

/** Web: adds these rules to the page while mounted. */
export function useStyleSheet(css: string): void {
  useEffect(() => {
    const page = (globalThis as { document?: Page }).document;
    if (!IS_WEB || !page || !css) return;
    const style = page.createElement("style");
    style.textContent = css;
    page.head.appendChild(style);
    return () => style.remove();
  }, [css]);
}

/** Web: whether the device has the font, seen from text in it being unlike text in both fallbacks. False on native. */
export function hasFont(name: string): boolean {
  if (!IS_WEB) return false;
  const page = (globalThis as unknown as {
    document: { createElement(tag: "canvas"): { getContext(type: "2d"): { font: string; measureText(text: string): { width: number } } | null } };
  }).document;
  const context = page.createElement("canvas").getContext("2d");
  if (!context) return false;
  const width = (font: string) => {
    context.font = `72px ${font}`;
    return context.measureText("mmmiiiWWW.,012").width;
  };
  return ["monospace", "serif"].every((fallback) => width(`"${name}",${fallback}`) !== width(fallback));
}

/**
 * Web: what a mounted conversation shows: `code` while Paseo still downloads its chat, `empty` before any text of the
 * conversation, `text` after. `unknown` on native, where the chat needs no download. Read from Paseo's own marks: when
 * they are renamed, a conversation counts as `empty` and nothing waits for the download.
 */
export function chatState(ref: View | null): "unknown" | "code" | "empty" | "text" {
  if (!IS_WEB) return "unknown";
  const box = ref as unknown as { querySelector(selector: string): unknown } | null;
  if (box?.querySelector('[data-testid="file-preview-loading"]')) return "code";
  return box?.querySelector(".enrm-text") ? "text" : "empty";
}
