import type { PluginTheme, RpcOutput } from "@getpaseo/plugin";
import { type PluginClientContext, type ProjectRef, getPaseoClient, useHosts, useProject, useSettings } from "@getpaseo/plugin/client";
import { Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { type ComponentType, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ScrollView, Text, View } from "react-native";
import { createFolderRpc, folderHostRpc, listFoldersRpc } from "../shared/folders";
import { projectsOn, selectedHost } from "../shared/host-route";
import { hostChoice, HostOptions, HostRow } from "./host-picker";
import type { Group } from "../shared/groups";
import { Button } from "./group-editor";
import { useT } from "./i18n";
import { useSizes } from "./touch";
import { MenuItem } from "./workspace-actions";

/** A workspace just created from a group's + button, waiting to be listed so its project can join the group. */
export interface CreatedInGroup {
  /** Null when it was not created from a group. */
  groupId: string | null;
  workspaceId: string;
  hostId: string;
  projectId: string | null;
}

export interface GroupAddProject {
  key: string;
  title: string;
  ref: ProjectRef;
}

type Folders = RpcOutput<typeof listFoldersRpc>;

function errorText(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure);
}

function Caption({ text, theme }: { text: string; theme: PluginTheme }) {
  return (
    <Text
      style={{ color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 17, paddingHorizontal: 10, paddingVertical: 4 }}
    >
      {text}
    </Text>
  );
}

/** Folder above a project's root, on Windows or POSIX paths; null when there is none. */
function folderAbove(rootPath: string | null | undefined): string | null {
  if (!rootPath) return null;
  const above = rootPath.replace(/[\\/]+$/, "").replace(/[\\/][^\\/]*$/, "");
  if (!above) return rootPath.startsWith("/") ? "/" : null;
  return /^[a-z]:$/i.test(above) ? `${above}\\` : above;
}

// Paseo mounts a single sidebar across installations. Each installation contributes
// its own folder panel. Only components and cleanup listeners live in this app session.
type Catalog = {
  views: Map<string, ComponentType<FolderProps>>;
  listeners: Set<() => void>;
  retries: Set<() => void>;
};
const key = Symbol.for("paseo-groupdock.folder-panels.v1");
const app = globalThis as typeof globalThis & { [key]?: Catalog };
const catalog: Catalog = (app[key] ??= { views: new Map(), listeners: new Set(), retries: new Set() });
const changed = () => catalog.listeners.forEach((listener) => listener());
function subscribe(listener: () => void) {
  catalog.listeners.add(listener);
  return () => { catalog.listeners.delete(listener); };
}
function useFolderView(id: string) {
  // Retry failed handshakes on demand, without polling offline hosts.
  useEffect(() => {
    if (!catalog.views.has(id)) catalog.retries.forEach((retry) => retry());
  }, [id]);
  const get = () => catalog.views.get(id);
  return useSyncExternalStore(subscribe, get, get);
}

type FolderProps = {
  hostId: string;
  start: string | null;
  group: Group | null;
  theme: PluginTheme;
  onCreated(created: CreatedInGroup): void;
  busy: boolean;
  setBusy(value: boolean): void;
};

export function registerFolderView(client: PluginClientContext) {
  let active = true;
  let id = "";
  const connected = () => active && catalog.views.get(id) === HostFolderView;
  function HostFolderView(props: FolderProps) {
    if (!active || props.hostId !== id) return null;
    return <FolderPicker {...props} client={client} connected={connected} />;
  }
  function connect() {
    catalog.retries.delete(connect);
    void client.rpc(folderHostRpc, {}).then(({ hostId }) => {
      if (!active) return;
      id = hostId;
      catalog.views.set(id, HostFolderView);
      changed();
    }).catch(() => {
      if (active) catalog.retries.add(connect);
    });
  }
  connect();
  return () => {
    active = false;
    catalog.retries.delete(connect);
    if (catalog.views.get(id) !== HostFolderView) return;
    catalog.views.delete(id);
    changed();
  };
}

/** A group takes the parent of a project on the selected host only. */
function FolderPickerBeside({ reference, ...props }: Omit<FolderProps, "start"> & { reference: ProjectRef }) {
  const rootPath = useProject(reference, (project) => project.rootPath);
  return <BoundPicker {...props} start={folderAbove(rootPath)} />;
}

function BoundPicker(props: FolderProps) {
  const t = useT();
  const Component = useFolderView(props.hostId);
  return Component ? <Component {...props} /> :
    <Caption theme={props.theme} text={t("groupAdd.enableHost")} />;
}

/** Reads and writes use the same host-bound instance. */
function FolderPicker({
  group, hostId, start, onCreated, theme, client, connected, busy, setBusy,
}: FolderProps & { client: PluginClientContext; connected(): boolean }) {
  const t = useT();
  const writing = useRef(false);
  function beginWrite() {
    if (writing.current || !connected()) return false;
    writing.current = true;
    setBusy(true);
    return true;
  }
  function endWrite() {
    writing.current = false;
    setBusy(false);
  }
  const [current, setCurrent] = useState<Folders | null>(null);
  const [draft, setDraft] = useState("");
  /** Name of the folder being added; null: the name field is closed. While open, no workspace can be created in its parent by mistake. */
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** A folder is being opened: until it shows, nothing may be created in the one still on screen. */
  const [loading, setLoading] = useState(false);
  /** Only the latest request may change what is shown. */
  const request = useRef(0);

  const open = useCallback(
    async (path: string | null, fallback = false) => {
      const id = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const next = await client.rpc(listFoldersRpc, { hostId, path }).catch((failure: unknown) => {
          if (!connected() || !fallback || !path) throw failure;
          return client.rpc(listFoldersRpc, { hostId, path: null });
        });
        if (id !== request.current || !connected()) return;
        setCurrent(next);
        setDraft(next.path);
        setNewFolder(null);
      } catch (failure) {
        if (id === request.current) {
          setCurrent(null);
          setError(errorText(failure));
        }
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [client, hostId, connected],
  );
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void open(start, true);
  }, [open, start]);

  const addFolder = async () => {
    const name = newFolder?.trim();
    if (busy || loading || pendingPath || !current?.path || !name || !beginWrite()) return;
    setError(null);
    try {
      const result = await client.rpc(createFolderRpc, { hostId, parent: current.path, name });
      if (result.status === "created") {
        if (connected()) await open(result.path);
      } else setError(t(result.status === "exists" ? "groupAdd.folderExists" : "groupAdd.folderNameInvalid", { name }));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      endWrite();
    }
  };
  const create = async () => {
    if (busy || loading || pendingPath || newFolder !== null || !current?.path || !beginWrite()) return;
    setError(null);
    try {
      const workspace = await getPaseoClient(hostId).workspaces.create({ source: { kind: "directory", path: current.path } });
      onCreated({ hostId, groupId: group?.id ?? null, workspaceId: workspace.id, projectId: workspace.projectId });
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      endWrite();
    }
  };
  /** Typed but not opened yet: the button must not create in a folder other than the one in the field. */
  const pendingPath = draft !== (current?.path ?? "") && draft.trim() !== (current?.path ?? "");
  /** Spaces around a typed path are dropped, but the path of the folder on screen is used as it is. */
  const openDraft = () => void open(draft === current?.path ? draft : draft.trim());
  const folderName = current?.path.split(/[\\/]/).filter(Boolean).pop() ?? "";
  const sizes = useSizes();
  const inputStyle = {
    flex: 1,
    minWidth: 0,
    height: sizes.field,
    paddingVertical: 0,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
    color: theme.colors.foreground,
    fontSize: sizes.text,
  };

  return (
    <View style={{ gap: 6 }}>
      {group ? <Caption text={t("groupAdd.folderHint", { name: group.name })} theme={theme} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10 }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={openDraft}
          accessibilityLabel={t("groupAdd.path")}
          placeholder={t("groupAdd.path")}
          placeholderTextColor={theme.colors.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
          style={inputStyle}
        />
        <Button label={t("groupAdd.open")} disabled={busy || !pendingPath} onPress={openDraft} theme={theme} />
      </View>
      {newFolder !== null ? (
        <View
          style={{
            // On touch the name takes a line of its own, above its buttons.
            flexDirection: sizes.touch ? "column" : "row",
            alignItems: sizes.touch ? "stretch" : "center",
            gap: 8,
            paddingHorizontal: 10,
          }}
        >
          <TextInput
            value={newFolder}
            onChangeText={setNewFolder}
            onSubmitEditing={() => void addFolder()}
            accessibilityLabel={t("groupAdd.newFolderName")}
            placeholder={t("groupAdd.newFolderName")}
            placeholderTextColor={theme.colors.foregroundMuted}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            style={sizes.touch ? { ...inputStyle, flex: undefined } : inputStyle}
          />
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
            <Button
              label={t("groupAdd.addFolder")}
              disabled={busy || loading || pendingPath || !newFolder.trim()}
              onPress={() => void addFolder()}
              theme={theme}
            />
            <Button
              label={t("common.cancel")}
              disabled={busy}
              onPress={() => {
                setError(null);
                setNewFolder(null);
              }}
              theme={theme}
            />
          </View>
        </View>
      ) : null}
      <ScrollView nestedScrollEnabled style={{ maxHeight: sizes.touch ? 252 : 220, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, marginHorizontal: 10 }}>
        {current && current.parent !== null ? (
          <MenuItem
            label={t("groupAdd.parent")}
            icon="CornerLeftUp"
            disabled={busy}
            onPress={() => void open(current.parent)}
            theme={theme}
          />
        ) : null}
        {current?.path && newFolder === null ? (
          <MenuItem
            label={t("groupAdd.newFolder")}
            icon="FolderPlus"
            disabled={busy || loading || pendingPath}
            onPress={() => {
              setError(null);
              setNewFolder("");
            }}
            theme={theme}
          />
        ) : null}
        {current?.folders.map((folder) => (
          <MenuItem
            key={folder.path}
            label={folder.name}
            icon="Folder"
            disabled={busy}
            onPress={() => void open(folder.path)}
            theme={theme}
          />
        ))}
        {current && current.folders.length === 0 ? <Caption text={t("groupAdd.noFolders")} theme={theme} /> : null}
      </ScrollView>
      {error ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: 12, paddingHorizontal: 10 }}>{error}</Text>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 10, paddingTop: 4 }}>
        <Button
          label={folderName ? t("groupAdd.createIn", { name: folderName }) : t("common.create")}
          tone="primary"
          disabled={busy || loading || pendingPath || newFolder !== null || !current?.path}
          onPress={() => void create()}
          theme={theme}
        />
      </View>
    </View>
  );
}

/**
 * A group's + button: a new workspace in one of the group's projects, or in a folder, whose project
 * then joins the group.
 */
export function GroupAddModal({
  group,
  open = group !== null,
  fixedHostId,
  projects,
  onNewWorkspace,
  onCreated,
  onClose,
  theme,
}: {
  group: Group | null;
  /** Pass it to open the dialog without a group, for any project. */
  open?: boolean;
  /** The dashboard already picks a host. Only the sidebar needs a host switcher. */
  fixedHostId?: string;
  /** The group's projects, its subgroups' included. */
  projects: readonly GroupAddProject[];
  onNewWorkspace(reference: ProjectRef): void;
  onCreated(created: CreatedInGroup): void;
  onClose(): void;
  theme: PluginTheme;
}) {
  const t = useT();
  const hosts = useHosts();
  const defaults = useSettings(hostChoice);
  const [choice, setChoice] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    setChoice(null);
    setBrowsing(false);
    setChoosing(false);
    setWarning("");
  }, [group?.id, open]);
  const saved = defaults.status === "ready" ? defaults.values.serverId : null;
  const id = fixedHostId ?? selectedHost(hosts, saved, choice);
  const host = hosts.find((h) => h.serverId === id);
  const ready = !!host && host.status === "online";
  const switchable = !fixedHostId && (hosts.length > 1 || !host);
  const visible = id ? projectsOn(projects, id) : [];
  const showFolders = browsing || visible.length === 0;
  const pick = (next: string) => {
    if (busy) return;
    setChoice(next);
    setChoosing(false);
    setBrowsing(false);
    setWarning("");
  };
  // Remount on a host change, discarding stale listings and edits.
  const folderProps = id && ready ? { hostId: id, group, theme, busy, setBusy, onCreated } : null;
  return (
    <Modal
      title={group || !open ? t("groupAdd.title", { name: group?.name ?? "" }) : t("common.newWorkspace")}
      open={open}
      onOpenChange={(next) => { if (!next && !busy) onClose(); }}
    >
      <Modal.Content contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 6 }}>
        {switchable ? (
          <HostRow theme={theme} host={host} label={t("groupAdd.thisHost")} disabled={busy}
            onPress={() => setChoosing(!choosing)} />
        ) : null}
        {warning ? <Text style={{ color: theme.colors.statusDanger }}>{warning}</Text> : null}
        {open && ((choosing && switchable) || !ready) ? (
          <>
            <Caption text={t(!hosts.length || (id && !ready) ? "groupAdd.unavailable" : "groupAdd.onceHint")} theme={theme} />
            {switchable ? <HostOptions theme={theme} selected={id} onPick={pick} disabled={busy} /> : null}
          </>
        ) : open && ready && !showFolders ? (
          <>
            <Caption text={t("groupAdd.pickProject")} theme={theme} />
            {visible.map((project) => (
              <MenuItem key={project.key} label={project.title} icon="Plus"
                onPress={() => {
                  try {
                    getPaseoClient(project.ref.hostId);
                    onNewWorkspace(project.ref);
                    onClose();
                  } catch {
                    setWarning(t("groupAdd.unavailable"));
                  }
                }} theme={theme} />
            ))}
            <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 6 }} />
            <MenuItem label={t("groupAdd.newProject")} icon="FolderPlus" onPress={() => setBrowsing(true)} theme={theme} />
          </>
        ) : open && folderProps ? (
          visible.length > 0 ? (
            <FolderPickerBeside key={id} reference={visible[0].ref} {...folderProps} />
          ) : (
            <BoundPicker key={id} start={switchable ? "" : null} {...folderProps} />
          )
        ) : null}
      </Modal.Content>
    </Modal>
  );
}
