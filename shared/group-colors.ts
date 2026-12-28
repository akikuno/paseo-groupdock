import type { GroupColor } from "./groups";

/**
 * Display colors for named group colors, matching the Tailwind-named palette Paseo uses for labels.
 * Gray follows the theme so it stays legible in light and dark mode.
 */
export const GROUP_COLOR_VALUES: Record<Exclude<GroupColor, "gray">, string> = {
  red: "#ef4444",
  orange: "#f97316",
  yellow: "#eab308",
  green: "#22c55e",
  teal: "#14b8a6",
  blue: "#3b82f6",
  purple: "#a855f7",
  pink: "#ec4899",
};
