import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginSidebarViewProps, WorkspaceRef } from "@getpaseo/plugin/client";
import { usePaseo, useWorkspace } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { Fragment, memo, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { type DensityMetrics, type DisplaySettings, LIST_INSET, ROW_FIELDS, type RowField, densityMetrics, fieldsOnLine } from "../shared/display-settings";
import { CountChip } from "./count-chip";
import { useT } from "./i18n";
import { useListSizes } from "./touch";
import { useLabelFieldValues } from "./label-fields";
import { MarkButtons } from "./mark-buttons";
import { MarksContext } from "./marks";
import { usePullRequestFieldValues } from "./pull-request-fields";
import { useRunningAgentCount } from "./running-agents";
import { useServiceFieldValues } from "./service-fields";
import { STATUS_SLOT_SIZE, StatusIndicator } from "./status-indicator";
import { lastActivityText, selectSnapshotFields, snapshotFieldText, useMinuteNow } from "./snapshot-fields";
import { WorkspaceAgentList, setAgentListOpen, useAgentListOpen } from "./workspace-agents";

type Navigation = PluginSidebarViewProps["navigation"];

/**
 * Rendered content per field. A missing or null entry means the field has nothing to show.
 * Strings render as muted line text; components render as-is and must style their own text.
 */
export type RowFieldValues = Partial<Record<RowField, ReactNode | null>>;

const EMPTY_VALUES: RowFieldValues = {};
const DOT_GAP = 8;
const PADDING = 12;
/** The row ⋯ button always shows, on every platform. */
const SHOW_MENU_ALWAYS = true;

function formatCount(value: number): string {
  if (value < 1000) return String(value);
  const thousands = value / 1000;
  return `${thousands < 10 ? thousands.toFixed(1).replace(/\.0$/, "") : Math.round(thousands)}k`;
}

/** Diff stats field content; the caller skips it when there are no changes, so its line can collapse. */
function DiffStats({
  additions,
  deletions,
  theme,
  metrics,
}: {
  additions: number;
  deletions: number;
  theme: PluginTheme;
  metrics: DensityMetrics;
}) {
  const text = { fontSize: metrics.secondaryFontSize, lineHeight: metrics.secondaryLineHeight };
  return (
    <View style={{ flexDirection: "row", gap: 4, flexShrink: 0 }}>
      {additions > 0 ? (
        <Text style={{ color: theme.colors.statusSuccess, ...text }}>+{formatCount(additions)}</Text>
      ) : null}
      {deletions > 0 ? (
        <Text style={{ color: theme.colors.statusDanger, ...text }}>−{formatCount(deletions)}</Text>
      ) : null}
    </View>
  );
}

/**
 * A secondary line. Renders nothing when none of its fields has a value, so the row collapses.
 * A flex row with centered items (not one Text), so icon fields line up with text fields on every platform.
 * Only the last field shrinks (with an ellipsis when it is text); anything still too wide is clipped,
 * so the line is cut from the end like a single truncated Text. Weighted shrinking would ellipsize
 * earlier fields by fractions of a pixel.
 */
function FieldLine({
  fields,
  values,
  theme,
  metrics,
}: {
  fields: RowField[];
  values: RowFieldValues;
  theme: PluginTheme;
  metrics: DensityMetrics;
}) {
  const { z } = useListSizes();
  const present = fields.filter((field) => values[field] != null && values[field] !== false && values[field] !== "");
  if (present.length === 0) return null;
  const text = {
    color: theme.colors.foregroundMuted,
    fontSize: metrics.secondaryFontSize,
    lineHeight: metrics.secondaryLineHeight,
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", overflow: "hidden", paddingLeft: z(STATUS_SLOT_SIZE) + z(DOT_GAP) }}>
      {present.map((field, index) => {
        const value = values[field];
        const shrink = index === present.length - 1 ? 1 : 0;
        return (
          <Fragment key={field}>
            {index > 0 ? <Text style={[text, { flexShrink: 0 }]}>{" · "}</Text> : null}
            {typeof value === "string" || typeof value === "number" ? (
              <Text numberOfLines={1} style={[text, { flexShrink: shrink, minWidth: 0 }]}>
                {value}
              </Text>
            ) : (
              <View style={{ flexShrink: shrink, minWidth: 0 }}>{value}</View>
            )}
          </Fragment>
        );
      })}
    </View>
  );
}

/** Line 2 of a pinned row: the project joins it when the project field is hidden. */
function pinnedLine2(settings: DisplaySettings): RowField[] {
  if (settings.fields.project !== "hidden") return fieldsOnLine(settings, "line2");
  return ROW_FIELDS.filter((field) => field === "project" || settings.fields[field] === "line2");
}

/** Touch: time a finger rests on a row before it shows as pressed. */
const PRESS_DELAY = 80;

export const WorkspaceRow = memo(function WorkspaceRow({
  reference,
  active,
  activeAgentKey = null,
  navigation,
  theme,
  settings,
  fieldValues = EMPTY_VALUES,
  pinned = false,
  indent,
  pressProps,
  firstClick,
  onMenu,
}: {
  reference: WorkspaceRef;
  active: boolean;
  /** The open agent, highlighted in this row's agent list. */
  activeAgentKey?: string | null;
  navigation: Navigation;
  theme: PluginTheme;
  settings: DisplaySettings;
  /** Extra field content (for example from richer data feeds); overrides snapshot fields. */
  fieldValues?: RowFieldValues;
  /** In the Pinned section: no project heading above, so the row sits flush and names its project. */
  pinned?: boolean;
  /** Left padding; defaults to the indentation setting, or the row padding when pinned. */
  indent?: number;
  /** Long-press handling for the row (drag arming on touch). */
  pressProps?: { onLongPress?(): void; onPressOut?(): void; delayLongPress?: number };
  /** Shared by rows so a reorder between clicks cannot rename a different workspace. */
  firstClick: { current: string | null };
  /** Opens the workspace ⋯ actions menu. */
  onMenu(reference: WorkspaceRef, rename?: boolean): void;
}) {
  const t = useT();
  const [hovered, setHovered] = useState(false);
  // On web, hovering the nested button fires the row's hover-out, so the button tracks its own hover too.
  const [buttonHovered, setButtonHovered] = useState(false);
  const [marksHovered, setMarksHovered] = useState(false);
  const rowHovered = hovered || buttonHovered || marksHovered;
  /** Hidden rows render only while hidden items are shown: dimmed. */
  const markedHidden = useContext(MarksContext).has("hidden", "workspaces", reference.key);
  const showMenu = SHOW_MENU_ALWAYS || hovered || buttonHovered;
  const titleSource = settings.title;
  const workspace = useWorkspace(reference, (item) => ({
    label:
      titleSource === "name"
        ? item.name
        : titleSource === "branch"
          ? (item.branch ?? item.title ?? item.name)
          : (item.title ?? item.name),
    ...selectSnapshotFields(item),
    pinned: item.pinnedAt != null,
    indicator: item.indicator,
    kind: item.kind,
    additions: item.diffStat?.additions ?? 0,
    deletions: item.diffStat?.deletions ?? 0,
    archiving: item.archivingAt !== null,
  }));
  const snapshot = workspace;
  const sizes = useListSizes();
  const metrics = useMemo(() => densityMetrics(settings, sizes.touch, sizes.zoom), [settings, sizes.touch, sizes.zoom]);
  const fieldFont = useMemo(
    () => ({ fontSize: metrics.secondaryFontSize, lineHeight: metrics.secondaryLineHeight }),
    [metrics],
  );
  const pullRequest = usePullRequestFieldValues(reference, theme, fieldFont, settings.checksDisplay);
  const services = useServiceFieldValues(reference, theme, fieldFont);
  const labels = useLabelFieldValues(snapshot?.labels ?? null, theme, fieldFont);
  const now = useMinuteNow();
  const additions = workspace?.additions ?? 0;
  const deletions = workspace?.deletions ?? 0;
  const values = useMemo<RowFieldValues>(() => {
    const text: RowFieldValues = snapshot ? snapshotFieldText(snapshot, now) : {};
    const diffStats =
      additions > 0 || deletions > 0 ? (
        <DiffStats additions={additions} deletions={deletions} theme={theme} metrics={metrics} />
      ) : null;
    return { ...text, diffStats, ...labels, ...pullRequest, ...services, ...fieldValues };
  }, [snapshot, now, additions, deletions, theme, metrics, labels, pullRequest, services, fieldValues]);
  const lastActivity = settings.showLastActivity && snapshot ? lastActivityText(snapshot, now, t) : null;
  const runningAgents = useRunningAgentCount(reference, settings.showRunningAgents);
  const listOpen = useAgentListOpen(reference.key);
  const listAllowed = settings.showRunningAgents && workspace !== null && !workspace.archiving;
  // Turning the count off or archiving the workspace closes its agent list.
  useEffect(() => {
    if (listOpen && !listAllowed) setAgentListOpen(reference.key, false);
  }, [listOpen, listAllowed, reference.key]);
  const paseo = usePaseo();
  const toast = useToast();
  const pinBusy = useRef(false);
  if (!workspace) return null;
  const togglePin = async () => {
    if (pinBusy.current) return;
    pinBusy.current = true;
    try {
      await paseo.workspaces.ref(reference).setPinned(!workspace.pinned);
    } catch (error) {
      toast.show(error instanceof Error ? error.message : String(error), { variant: "error" });
    } finally {
      pinBusy.current = false;
    }
  };
  // While the host archives the workspace: spinner for the dot, "Archiving…" for the last activity (no running agents chip), dimmed and inert.
  const archiving = workspace.archiving;
  const paddingLeft = indent ?? (pinned ? sizes.z(LIST_INSET + 4) : metrics.rowIndent);
  const menuButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("a11y.workspaceActions", { name: workspace.label })}
      onHoverIn={() => setButtonHovered(true)}
      onHoverOut={() => setButtonHovered(false)}
      onPress={() => onMenu(reference)}
      disabled={archiving}
      hitSlop={sizes.touch ? 0 : 6}
      style={({ pressed }) => ({
        // Same size and right edge as the heading and view header buttons, so every ⋯ lines up.
        width: sizes.buttonWidth,
        ...(sizes.touch
          ? // Over the space line 1 keeps for it: as high as a one-line row, and never past the row's edges.
            { position: "absolute" as const, top: 0, right: sizes.z(PADDING) - sizes.z(4), height: metrics.rowMinHeight }
          : // Reaches over the row's padding instead of making the row taller.
            { height: sizes.buttonHeight, marginRight: -sizes.z(4), marginVertical: sizes.z(-5) }),
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        opacity: showMenu && !archiving ? 1 : 0,
        backgroundColor: pressed || buttonHovered ? theme.colors.border : "transparent",
      })}
    >
      <Icon name="Ellipsis" color={theme.colors.foregroundMuted} size={sizes.icon} />
    </Pressable>
  );
  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(archiving ? "a11y.archivingWorkspace" : "a11y.openWorkspace", { name: workspace.label })}
      accessibilityState={{ disabled: archiving, busy: archiving }}
      disabled={archiving}
      onPress={(event) => {
        // Browser click count follows the system double-click interval.
        const click = event.nativeEvent as { detail?: number };
        const rename = Platform.OS === "web" && click.detail === 2 && firstClick.current === reference.key;
        firstClick.current = click.detail === 1 ? reference.key : null;
        if (rename) onMenu(reference, true);
        else navigation.openWorkspace(reference);
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      // A finger that starts scrolling on a row must not flash it.
      unstable_pressDelay={sizes.touch ? PRESS_DELAY : undefined}
      {...pressProps}
      // The press delay above adds to the hold time, which stays what the drag asks for.
      delayLongPress={pressProps?.delayLongPress && sizes.touch ? pressProps.delayLongPress - PRESS_DELAY : pressProps?.delayLongPress}
      style={({ pressed }) => ({
        minHeight: metrics.rowMinHeight,
        paddingVertical: metrics.rowPaddingVertical,
        paddingRight: sizes.z(PADDING),
        paddingLeft,
        justifyContent: "center",
        gap: metrics.lineGap,
        backgroundColor: active || (pressed && sizes.touch) ? theme.colors.surface2 : "transparent",
        opacity: archiving ? 0.6 : markedHidden ? 0.5 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: sizes.z(DOT_GAP) }}>
        {archiving ? (
          <View style={{ width: sizes.z(STATUS_SLOT_SIZE), height: metrics.primaryLineHeight, alignItems: "center", justifyContent: "center" }}>
            {/* The smallest native spinner is 20pt; scale it to the status slot. */}
            <ActivityIndicator size="small" color={theme.colors.foregroundMuted} style={{ transform: [{ scale: 0.6 }] }} />
          </View>
        ) : (
          <StatusIndicator indicator={workspace.indicator} kind={workspace.kind} theme={theme} height={metrics.primaryLineHeight} zoom={sizes.zoom} />
        )}
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            minWidth: 0,
            color: theme.colors.foreground,
            fontSize: metrics.primaryFontSize,
            lineHeight: metrics.primaryLineHeight,
          }}
        >
          {workspace.label}
        </Text>
        {listAllowed && runningAgents > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("a11y.showAgents", { count: runningAgents, name: workspace.label })}
            accessibilityState={{ expanded: listOpen }}
            onPress={() => setAgentListOpen(reference.key, !listOpen)}
            hitSlop={8}
          >
            <CountChip count={runningAgents} theme={theme} color={theme.colors.accent} />
          </Pressable>
        ) : null}
        {archiving ? (
          <Text
            style={{
              flexShrink: 0,
              color: theme.colors.foregroundMuted,
              fontSize: metrics.secondaryFontSize,
              lineHeight: metrics.primaryLineHeight,
            }}
          >
            {t("row.archiving")}
          </Text>
        ) : lastActivity && !rowHovered ? (
          <Text
            style={{
              flexShrink: 0,
              color: theme.colors.foregroundMuted,
              fontSize: metrics.secondaryFontSize,
              lineHeight: metrics.primaryLineHeight,
            }}
          >
            {lastActivity}
          </Text>
        ) : null}
        {archiving ? null : (
          // The last activity makes room for these while the row is hovered. It sits on their left, so a set star stays put.
          <MarkButtons
            kind="workspaces"
            id={reference.key}
            name={workspace.label}
            pin={{ pinned: workspace.pinned, toggle: togglePin }}
            visible={rowHovered}
            onHoverChange={setMarksHovered}
            theme={theme}
          />
        )}
        {sizes.touch ? <View style={{ width: sizes.buttonWidth, marginRight: -sizes.z(4) }} /> : menuButton}
      </View>
      <FieldLine fields={pinned ? pinnedLine2(settings) : fieldsOnLine(settings, "line2")} values={values} theme={theme} metrics={metrics} />
      <FieldLine fields={fieldsOnLine(settings, "line3")} values={values} theme={theme} metrics={metrics} />
      {sizes.touch ? menuButton : null}
    </Pressable>
  );
  // The list sits inside the row's block, so it moves with the row when dragged. The wrapper always
  // renders, so opening the list does not remount the row and drop keyboard focus from the chip.
  // With nothing running the list hides but stays open, so it shows again when the next agent starts.
  return (
    <View>
      {row}
      {listOpen && runningAgents > 0 ? (
        <WorkspaceAgentList
          reference={reference}
          navigation={navigation}
          activeAgentKey={activeAgentKey}
          theme={theme}
          metrics={metrics}
          inset={paddingLeft + sizes.z(STATUS_SLOT_SIZE) + sizes.z(DOT_GAP)}
        />
      ) : null}
    </View>
  );
});
