/** Red, green, and blue of a `#rrggbb`, `rgb()`, or `rgba()` color; null for any other notation. */
function channels(color: string): number[] | null {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(color);
  if (hex) return hex.slice(1).map((part) => Number.parseInt(part, 16));
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(color);
  return rgb ? rgb.slice(1).map(Number) : null;
}

/**
 * `color` laid over `surface` at `amount` (0 to 1), as a solid color: stuck headings must hide the rows
 * scrolling under them, so a see-through tint does not do. Unreadable colors give the plain surface.
 */
export function tint(surface: string, color: string, amount: number): string {
  const base = channels(surface);
  const over = channels(color);
  if (!base || !over) return surface;
  return `rgb(${base.map((value, index) => Math.round(value + (over[index] - value) * amount)).join(", ")})`;
}
