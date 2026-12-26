import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import { useListSizes } from "./touch";

/** A count centered in a heading-button-wide column (headings without a + button), under the new group button. */
export function CountColumn({ count, theme, marginRight }: { count: number; theme: PluginTheme; marginRight?: number }) {
  const { buttonWidth } = useListSizes();
  return (
    <View style={{ minWidth: buttonWidth, marginRight, alignItems: "center" }}>
      <CountChip count={count} theme={theme} />
    </View>
  );
}

/**
 * A heading's item count as a small rounded chip; grows sideways for longer numbers. With a color, the
 * number takes the color over a faded fill of it (as the host tag), so the chip reads as a status.
 */
export function CountChip({
  count,
  theme,
  marginRight,
  color,
}: {
  count: number;
  theme: PluginTheme;
  marginRight?: number;
  color?: string;
}) {
  const { chip, chipFont, z } = useListSizes();
  return (
    <View
      style={{
        minWidth: chip,
        height: chip,
        paddingHorizontal: z(4),
        marginRight,
        borderRadius: 4,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backgroundColor: color ? "transparent" : theme.colors.surface2,
      }}
    >
      {/* Faded fill: the color at low opacity, behind the number. */}
      {color ? (
        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color, opacity: 0.15 }} />
      ) : null}
      <Text style={{ color: color ?? theme.colors.foregroundMuted, fontSize: chipFont, lineHeight: chip, fontWeight: "600" }}>
        {count}
      </Text>
    </View>
  );
}
