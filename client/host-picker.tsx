import { defineSettings, type PluginTheme } from "@getpaseo/plugin";
import { useHosts, useSettings, type PluginHostSummary } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import { useT } from "./i18n";
import { MenuItem } from "./workspace-actions";

export const hostChoice = defineSettings({
  id: "project-host",
  scope: "device",
  version: 1,
  schema: z.object({ serverId: z.string().min(1).nullable().default(null) }),
});

export function HostOptions({ theme, selected, disabled, onPick }: {
  theme: PluginTheme;
  selected: string | null;
  disabled?: boolean;
  onPick(id: string): void;
}) {
  const t = useT();
  const hosts = useHosts();
  return (
    <View>
      {hosts.map((host) => (
        <MenuItem
          key={host.serverId}
          icon={host.serverId === selected ? "Check" : "Monitor"}
          label={host.status === "online" ? host.label : t("groupAdd.offline", { name: host.label })}
          disabled={disabled || host.status !== "online"}
          onPress={() => onPick(host.serverId)}
          theme={theme}
        />
      ))}
    </View>
  );
}

export function HostRow({ theme, host, label, onPress, disabled }: {
  theme: PluginTheme;
  host?: PluginHostSummary;
  label: string;
  onPress(): void;
  disabled?: boolean;
}) {
  const t = useT();
  const name = !host ? t("groupAdd.chooseHost") :
    host.status === "online" ? host.label : t("groupAdd.offline", { name: host.label });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label + " " + name}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, borderRadius: 9,
        marginHorizontal: 8, paddingHorizontal: 10, backgroundColor: theme.colors.surface2,
        opacity: pressed || disabled ? 0.62 : 1,
      })}
    >
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600", flex: 1 }}>
        {name}
      </Text>
      <Text style={{ color: theme.colors.foregroundMuted }}>⌄</Text>
    </Pressable>
  );
}

/** Only the sidebar uses a device default. The dashboard already has its own host selector. */
export function DefaultHost({ theme }: { theme: PluginTheme }) {
  const t = useT();
  const hosts = useHosts();
  const settings = useSettings(hostChoice);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = settings.status === "ready" ? settings.values.serverId : null;
  const current = hosts.find((host) => host.serverId === saved);
  if (hosts.length < 2 && (!saved || current)) return null;

  async function save(id: string) {
    if (settings.status !== "ready" || settings.saving) return;
    const ok = await settings.save({ serverId: id }, settings.revision);
    setFailed(!ok);
    if (ok) setOpen(false);
  }

  return (
    <View style={{ marginTop: 5 }}>
      <HostRow theme={theme} label={t("groupAdd.defaultHost")} host={current} onPress={() => {
        setFailed(false);
        setOpen(true);
      }} />
      <Modal title={t("groupAdd.defaultHost")} open={open} onOpenChange={setOpen}>
        <Modal.Content contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 19 }}>
            {t("groupAdd.defaultHint")}
          </Text>
          <HostOptions theme={theme} selected={saved} onPick={(id) => void save(id)}
            disabled={settings.status !== "ready" || settings.saving} />
          {(failed || settings.status === "invalid" || settings.status === "error") &&
            <Text style={{ color: theme.colors.statusDanger }}>{t("common.saveFailed")}</Text>}
        </Modal.Content>
      </Modal>
    </View>
  );
}
