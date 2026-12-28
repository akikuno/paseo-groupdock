import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useContext, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { MarkKind } from "../shared/marks";
import { useT } from "./i18n";
import { MarksContext, useMarks } from "./marks";
import { useListSizes } from "./touch";
import { CAN_HOVER } from "./web";
import { MenuItem } from "./workspace-actions";

/** Star color, on every theme. */
export const STAR_COLOR = "#eab308";

export function MarkIcon({ icon, color, size }: { icon: string; color: string; size: number }) {
  if (icon === "★" || icon === "📌") {
    return <Text accessible={false} style={{ fontSize: size + 2, lineHeight: size + 6, color }}>{icon}</Text>;
  }
  return <Icon name={icon} color={color} size={size} />;
}

function MarkButton({
  icon,
  label,
  color,
  onPress,
  onHoverChange,
  theme,
}: {
  icon: string;
  label: string;
  color?: string;
  onPress(): void;
  onHoverChange(hovered: boolean): void;
  theme: PluginTheme;
}) {
  const { mark, icon: iconSize } = useListSizes();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onHoverIn={() => {
        setHovered(true);
        onHoverChange(true);
      }}
      onHoverOut={() => {
        setHovered(false);
        onHoverChange(false);
      }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: mark,
        height: mark,
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed || hovered ? theme.colors.border : "transparent",
      })}
    >
      <MarkIcon icon={icon} color={color ?? (hovered ? theme.colors.foreground : theme.colors.foregroundMuted)} size={Math.min(iconSize, mark - 6)} />
    </Pressable>
  );
}

/**
 * One-click hide, star and pin buttons of a heading or workspace row. They show while the row is hovered;
 * a star that is set, and the button that shows a hidden item again, always show. Touch has no hover,
 * so there the same actions are in the ⋯ menu (`MarkMenuItems`).
 */
export function MarkButtons({
  kind,
  id,
  name,
  visible,
  pin,
  onHoverChange,
  theme,
}: {
  kind: MarkKind;
  id: string;
  name: string;
  /** The row is hovered. */
  visible: boolean;
  pin?: { pinned: boolean; toggle(): void };
  /** The buttons report their own hover, since hovering them fires the row's hover-out on web. */
  onHoverChange(hovered: boolean): void;
  theme: PluginTheme;
}) {
  const t = useT();
  const { has, toggle } = useContext(MarksContext);
  const { mark, markInset } = useListSizes();
  const starred = has("starred", kind, id);
  const hidden = has("hidden", kind, id);
  if (!visible && !pin?.pinned && !starred && !hidden) return null;
  // A button that shows at rest must not move when hovering brings in the others, or a click meant for a set
  // star lands on another button: the others keep their place on its right, and appear on its left.
  const keepPlace = CAN_HOVER;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginVertical: markInset }}>
      {visible || hidden ? (
        <MarkButton
          icon={hidden ? "Eye" : "EyeOff"}
          label={t(hidden ? "marks.unhideName" : "marks.hideName", { name })}
          onPress={() => void toggle("hidden", kind, id)}
          onHoverChange={onHoverChange}
          theme={theme}
        />
      ) : null}
      {visible || starred ? (
        <MarkButton
          icon={starred ? "★" : "Star"}
          label={t(starred ? "marks.unstarName" : "marks.starName", { name })}
          color={starred ? STAR_COLOR : undefined}
          onPress={() => void toggle("starred", kind, id)}
          onHoverChange={onHoverChange}
          theme={theme}
        />
      ) : keepPlace && hidden ? (
        <View style={{ width: mark }} />
      ) : null}
      {pin && (visible || pin.pinned) ? (
        <MarkButton
          icon={pin.pinned ? "📌" : "Pin"}
          label={t(pin.pinned ? "marks.unpinName" : "marks.pinName", { name })}
          onPress={pin.toggle}
          onHoverChange={onHoverChange}
          theme={theme}
        />
      ) : pin && keepPlace && (hidden || starred) ? (
        <View style={{ width: mark }} />
      ) : null}
    </View>
  );
}

/** The star and hide items of a ⋯ menu, for touch and keyboard. */
export function MarkMenuItems({
  kind,
  id,
  disabled,
  onDone,
  theme,
}: {
  kind: MarkKind;
  id: string;
  disabled: boolean;
  /** Runs once the change is saved. */
  onDone(): void;
  theme: PluginTheme;
}) {
  const t = useT();
  const { has, toggle } = useMarks();
  const starred = has("starred", kind, id);
  const hidden = has("hidden", kind, id);
  const run = async (mark: "starred" | "hidden") => {
    if (await toggle(mark, kind, id)) onDone();
  };
  return (
    <>
      <MenuItem
        label={t(starred ? "marks.unstar" : "marks.star")}
        icon={starred ? "★" : "Star"}
        iconColor={starred ? STAR_COLOR : undefined}
        disabled={disabled}
        onPress={() => void run("starred")}
        theme={theme}
      />
      <MenuItem
        label={t(hidden ? "marks.unhide" : "marks.hide")}
        icon={hidden ? "Eye" : "EyeOff"}
        disabled={disabled}
        onPress={() => void run("hidden")}
        theme={theme}
      />
    </>
  );
}
