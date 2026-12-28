import type { PluginTheme, RpcOutput } from "@getpaseo/plugin";
import { type ProjectRef, usePaseo, useProject, useRpc } from "@getpaseo/plugin/client";
import { Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { createFolderRpc, listFoldersRpc } from "../shared/folders";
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

/** The folder picker, starting in the folder that holds `reference`'s project. */
function FolderPickerBeside({ reference, ...rest }: { reference: ProjectRef } & Omit<Parameters<typeof FolderPicker>[0], "start">) {
  const rootPath = useProject(reference, (project) => project.rootPath);
  return <FolderPicker {...rest} start={folderAbove(rootPath)} />;
}

/** Folder browser: starts beside the group's projects, and creates a workspace in the folder shown. */
function FolderPicker({
  group,
  start,
  onCreated,
  theme,
}: {
  group: Group | null;
  /** Where browsing starts; null: the home folder. */
  start: string | null;
  onCreated(created: CreatedInGroup): void;
  theme: PluginTheme;
}) {
  const t = useT();
  const paseo = usePaseo();
  const listFolders = useRpc(listFoldersRpc);
  const createFolder = useRpc(createFolderRpc);
  const [current, setCurrent] = useState<Folders | null>(null);
  const [draft, setDraft] = useState("");
  /** Name of the folder being added; null: the name field is closed. While open, no workspace can be created in its parent by mistake. */
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
        const next = await listFolders({ path }).catch((failure: unknown) => {
          if (!fallback) throw failure;
          return listFolders({ path: null });
        });
        if (id !== request.current) return;
        setCurrent(next);
        setDraft(next.path);
        setNewFolder(null);
      } catch (failure) {
        if (id === request.current) setError(errorText(failure));
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [listFolders],
  );
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void open(start, true);
  }, [open, start]);

  const addFolder = async () => {
    const name = newFolder?.trim();
    if (busy || loading || pendingPath || !current?.path || !name) return;
    setBusy(true);
    setError(null);
    try {
      const result = await createFolder({ parent: current.path, name });
      if (result.status === "created") await open(result.path);
      else setError(t(result.status === "exists" ? "groupAdd.folderExists" : "groupAdd.folderNameInvalid", { name }));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const create = async () => {
    if (busy || loading || !current?.path) return;
    setBusy(true);
    setError(null);
    try {
      const workspace = await paseo.workspaces.create({ source: { kind: "directory", path: current.path } });
      onCreated({ groupId: group?.id ?? null, workspaceId: workspace.id, projectId: workspace.projectId });
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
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
      <ScrollView nestedScrollEnabled style={{ height: sizes.touch ? 288 : 220, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, marginHorizontal: 10 }}>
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
  projects,
  onNewWorkspace,
  onCreated,
  onClose,
  theme,
}: {
  group: Group | null;
  /** Pass it to open the dialog without a group, for any project. */
  open?: boolean;
  /** The group's projects, its subgroups' included. */
  projects: readonly GroupAddProject[];
  onNewWorkspace(reference: ProjectRef): void;
  onCreated(created: CreatedInGroup): void;
  onClose(): void;
  theme: PluginTheme;
}) {
  const t = useT();
  const [browsing, setBrowsing] = useState(false);
  useEffect(() => setBrowsing(false), [group?.id, open]);
  const showFolders = browsing || projects.length === 0;
  return (
    <Modal
      title={group || !open ? t("groupAdd.title", { name: group?.name ?? "" }) : t("common.newWorkspace")}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Modal.Content contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 2 }}>
        {open && !showFolders ? (
          <>
            <Caption text={t("groupAdd.pickProject")} theme={theme} />
            {projects.map((project) => (
              <MenuItem
                key={project.key}
                label={project.title}
                icon="Plus"
                onPress={() => {
                  onClose();
                  onNewWorkspace(project.ref);
                }}
                theme={theme}
              />
            ))}
            <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 6 }} />
            <MenuItem label={t("groupAdd.newProject")} icon="FolderPlus" onPress={() => setBrowsing(true)} theme={theme} />
          </>
        ) : null}
        {open && showFolders ? (
          projects.length > 0 ? (
            <FolderPickerBeside key={group?.id ?? ""} reference={projects[0].ref} group={group} onCreated={onCreated} theme={theme} />
          ) : (
            <FolderPicker key={group?.id ?? ""} start={null} group={group} onCreated={onCreated} theme={theme} />
          )
        ) : null}
      </Modal.Content>
    </Modal>
  );
}
