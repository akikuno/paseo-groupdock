import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useT } from "./i18n";
import { useListSizes } from "./touch";

/** Search field in the view header: search icon, query input, and a Clear button while a query is typed. Fills the free width. */
export function SearchBox({
  value,
  onChange,
  theme,
}: {
  value: string;
  onChange(value: string): void;
  theme: PluginSidebarViewProps["theme"];
}) {
  const t = useT();
  const sizes = useListSizes();
  const [clearHovered, setClearHovered] = useState(false);
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: sizes.z(6),
        height: sizes.tool,
        paddingLeft: sizes.z(8),
        paddingRight: 2,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Icon name="Search" color={theme.colors.foregroundMuted} size={Math.min(sizes.icon, sizes.toolIcon)} />
      <TextInput
        value={value}
        onChangeText={onChange}
        onKeyPress={(event) => {
          if (event.nativeEvent.key === "Escape") onChange("");
        }}
        placeholder={t("search.placeholder")}
        placeholderTextColor={theme.colors.foregroundMuted}
        accessibilityLabel={t("search.placeholder")}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{
          flex: 1,
          minWidth: 0,
          paddingVertical: 0,
          color: theme.colors.foreground,
          fontSize: sizes.text,
          lineHeight: sizes.textLine,
          borderWidth: 0,
          backgroundColor: "transparent",
          // Web: no focus ring on the input; the search box border already frames it.
          outlineWidth: 0,
          outlineStyle: "none" as "solid",
        }}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("search.clear")}
          onPress={() => {
            setClearHovered(false);
            onChange("");
          }}
          onHoverIn={() => setClearHovered(true)}
          onHoverOut={() => setClearHovered(false)}
          style={({ pressed }) => ({
            width: sizes.tool - 4,
            height: sizes.tool - 4,
            borderRadius: 4,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed || clearHovered ? theme.colors.surface2 : "transparent",
          })}
        >
          <Icon name="X" color={clearHovered ? theme.colors.foreground : theme.colors.foregroundMuted} size={Math.min(sizes.icon, sizes.toolIcon)} />
        </Pressable>
        ) : null}
    </View>
  );
}
