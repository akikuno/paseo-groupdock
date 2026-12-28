import type { PluginAgentSnapshot, PluginProjectSnapshot, PluginTheme } from "@getpaseo/plugin";
import type { AgentRef, PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { useAgents, useProjects, useRpc, useWorkspaces } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import type { DensityMetrics } from "../shared/display-settings";
import { type Schedule, type ScheduleState, closestRoot, scheduleState, schedulesRpc, startedAfterLastRun } from "../shared/schedules";
import { type Translate, useT } from "./i18n";
import { useMinuteNow } from "./snapshot-fields";
import { StatusIndicator } from "./status-indicator";
import { useListSizes } from "./touch";

const POLL_MS = 30_000;
/** With no schedules, or while they cannot be read. */
const IDLE_POLL_MS = 2 * 60_000;
/** After an agent of a schedule starts or stops: past the time the host shares an answer (`SHARE_MS`). */
const SETTLE_MS = 4_000;
const PADDING = { touch: 4, pointer: 2 };
/** Label Paseo puts on the agents a schedule starts. */
const SCHEDULE_LABEL = "paseo.schedule-id";

export interface ScheduleItem {
  readonly schedule: Schedule;
  readonly state: ScheduleState;
  /** The agent at work for the schedule, or the one a heartbeat wakes. */
  readonly agent: AgentRef | null;
}

type Listed = { readonly hostId: string | null; readonly schedules: readonly Schedule[] };
const NOTHING: Listed = { hostId: null, schedules: [] };

/** The host's schedules, asked again every 30 seconds (2 minutes with none) while the app is in front. */
function useSchedules(enabled: boolean): { listed: Listed; reload(): void } {
  const list = useRpc(schedulesRpc);
  const [listed, setListed] = useState(NOTHING);
  const loader = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!enabled) {
      setListed(NOTHING);
      return;
    }
    let stopped = false;
    let failures = 0;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const again = (delay: number) => {
      busy = false;
      if (!stopped) timer = setTimeout(load, delay);
    };
    const load = () => {
      // In the background nothing is asked; coming back to the front loads again.
      if (stopped || busy || AppState.currentState === "background") return;
      clearTimeout(timer);
      busy = true;
      list({}).then(
        (result) => {
          failures = 0;
          again(result.schedules.length > 0 ? POLL_MS : IDLE_POLL_MS);
          if (!stopped) setListed((current) => (JSON.stringify(current) === JSON.stringify(result) ? current : result));
        },
        () => {
          failures += 1;
          again(failures > 1 ? IDLE_POLL_MS : POLL_MS);
          // One failure may be a hiccup; after that, no row is better than an outdated one.
          if (!stopped && failures > 1) setListed(NOTHING);
        },
      );
    };
    loader.current = load;
    load();
    const appState = AppState.addEventListener("change", load);
    return () => {
      stopped = true;
      loader.current = null;
      clearTimeout(timer);
      appState.remove();
    };
  }, [enabled, list]);
  const reload = useCallback(() => loader.current?.(), []);
  return { listed, reload };
}

const isRunning = (agent: PluginAgentSnapshot) => agent.status === "running" || agent.status === "initializing";

/** Schedules by the key of the project they work in. One whose project is not in the sidebar is left out. */
export function useProjectSchedules(enabled: boolean): ReadonlyMap<string, readonly ScheduleItem[]> {
  const { listed, reload } = useSchedules(enabled);
  const { hostId, schedules } = listed;
  const relevant = useMemo(() => {
    const ids = new Set(schedules.map((schedule) => schedule.id));
    const woken = schedules.flatMap((schedule) => (schedule.agentId ? [schedule.agentId] : []));
    return (agent: PluginAgentSnapshot) =>
      ids.size > 0 &&
      (hostId === null || agent.hostId === hostId) &&
      ((isRunning(agent) && ids.has(agent.labels[SCHEDULE_LABEL] ?? "")) || woken.some((id) => agent.id.startsWith(id)));
  }, [hostId, schedules]);
  // The fields needed here travel in the group key, so the list renders again only when one changes.
  const agents = useAgents({
    where: relevant,
    groupBy: (agent) => JSON.stringify([agent.id, agent.workspace.key, isRunning(agent), agent.labels[SCHEDULE_LABEL] ?? null, agent.createdAt]),
  });
  // A run has just started or ended: read its times now rather than at the next poll.
  const activity = agents
    .map((group) => String(group.key))
    .sort()
    .join("\n");
  useEffect(() => {
    if (!activity) return;
    const timer = setTimeout(reload, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [activity, reload]);
  const roots = useProjects({
    where: (project: PluginProjectSnapshot) => schedules.length > 0 && (hostId === null || project.hostId === hostId),
    groupBy: (project) => project.rootPath,
  });
  const workspaces = useWorkspaces({ where: () => schedules.length > 0, groupBy: (workspace) => workspace.project?.key ?? [] });
  return useMemo(() => {
    const byProject = new Map<string, ScheduleItem[]>();
    if (schedules.length === 0) return byProject;
    // Without the host's ID, the same folder on two hosts cannot be told apart.
    if (hostId === null && new Set(roots.flatMap((group) => group.items.map((ref) => ref.hostId))).size > 1) return byProject;
    const known = agents.flatMap((group) => {
      const [id, workspace, running, schedule, createdAt] = JSON.parse(String(group.key)) as [string, string, boolean, string | null, string];
      const ref = group.items[0];
      return ref ? [{ id, workspace, running, schedule, createdAt, ref }] : [];
    });
    const projects = roots.flatMap((group) => group.items.map((ref) => ({ root: String(group.key), key: ref.key })));
    for (const schedule of schedules) {
      const { agentId, cwd } = schedule;
      const agent =
        agentId === null
          ? known.find((entry) => entry.running && entry.schedule === schedule.id && startedAfterLastRun(schedule, entry.createdAt))
          : known.find((entry) => entry.id.startsWith(agentId));
      const project =
        agentId === null
          ? cwd && closestRoot(cwd, projects)?.key
          : agent && workspaces.find((group) => group.items.some((ref) => ref.key === agent.workspace))?.key;
      if (!project) continue;
      const state = scheduleState(schedule, agent?.running ?? false);
      // Nothing to tell: no next run and no outcome.
      if (state === "waiting" && !schedule.nextRunAt && !schedule.lastRun) continue;
      const item = { schedule, state, agent: agent?.ref ?? null };
      const key = String(project);
      byProject.set(key, [...(byProject.get(key) ?? []), item]);
    }
    return byProject;
  }, [hostId, schedules, agents, roots, workspaces]);
}

/** The time alone today, else with its date. */
function clock(iso: string, now: number): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (date.toDateString() === new Date(now).toDateString()) return time;
  return `${date.toLocaleDateString(undefined, { month: "numeric", day: "numeric" })} ${time}`;
}

function scheduleText({ schedule, state }: ScheduleItem, now: number, t: Translate): string {
  const next = schedule.nextRunAt ? clock(schedule.nextRunAt, now) : null;
  // No last time for heartbeats: Paseo also moves it when the agent was busy and the turn was skipped.
  // A run cut off by a restart of Paseo has its own end but leaves `lastRunAt` behind.
  const ended = schedule.agentId === null ? (schedule.lastRun?.endedAt ?? schedule.lastRun?.startedAt ?? schedule.lastRunAt) : null;
  const last = ended ? clock(ended, now) : null;
  if (state === "running") {
    const started = schedule.lastRun?.status === "running" ? schedule.lastRun.startedAt : null;
    return started ? t("schedule.runningSince", { time: clock(started, now) }) : t("schedule.running");
  }
  if (state === "paused") return t("schedule.paused");
  if (state === "overdue") return t("schedule.overdue", { time: next ?? "" });
  const parts = [
    next ? t("schedule.next", { time: next }) : null,
    last
      ? t(state === "failed" ? "schedule.lastFailed" : schedule.lastRun?.status === "succeeded" ? "schedule.lastSucceeded" : "schedule.last", {
          time: last,
        })
      : null,
  ];
  // A failure goes first, where a narrow sidebar does not cut it off.
  return (state === "failed" ? parts.reverse() : parts).filter(Boolean).join(" · ");
}

const ICONS = { failed: "CircleAlert", overdue: "TriangleAlert", paused: "Pause", waiting: "Clock" } as const;

function stateColor(state: ScheduleState, theme: PluginTheme): string {
  if (state === "failed") return theme.colors.statusDanger;
  if (state === "overdue" || state === "paused") return theme.colors.statusWarning;
  return state === "running" ? theme.colors.accent : theme.colors.foregroundMuted;
}

/** Schedules of a project, one line each, under its heading. */
export function ScheduleRows({
  items,
  navigation,
  theme,
  metrics,
}: {
  items: readonly ScheduleItem[];
  navigation: PluginSidebarViewProps["navigation"];
  theme: PluginTheme;
  metrics: DensityMetrics;
}) {
  const t = useT();
  const now = useMinuteNow();
  const { touch, zoom, z } = useListSizes();
  const padding = z(touch ? PADDING.touch : PADDING.pointer);
  const height = touch ? z(44) : metrics.secondaryLineHeight + z(6);
  return (
    <>
      {items.map((item) => {
        const { schedule, state, agent } = item;
        const text = scheduleText(item, now, t);
        const color = stateColor(state, theme);
        const label = t("schedule.a11y", { name: schedule.name, state: text });
        const layout = {
          flexDirection: "row" as const,
          alignItems: "center" as const,
          gap: z(8),
          minHeight: height,
          paddingVertical: padding,
          paddingLeft: metrics.rowIndent,
          paddingRight: z(12),
        };
        const textStyle = { fontSize: metrics.secondaryFontSize, lineHeight: metrics.secondaryLineHeight };
        const content = (
          <>
            {state === "running" ? (
              <StatusIndicator indicator="running" kind="local_checkout" theme={theme} height={height - 2 * padding} zoom={zoom} />
            ) : (
              <View style={{ width: z(16), alignItems: "center" }}>
                <Icon name={ICONS[state]} color={color} size={metrics.secondaryFontSize} />
              </View>
            )}
            {/* Wraps instead of cutting text off: the state moves under the name where the sidebar is narrow. */}
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", columnGap: z(8) }}>
              {/* Several schedules in one project need their names to tell them apart. */}
              {items.length > 1 ? (
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle, flexGrow: 1, flexShrink: 1, flexBasis: metrics.secondaryFontSize * 7, minWidth: 0, color: theme.colors.foregroundMuted }}
                >
                  {schedule.name}
                </Text>
              ) : null}
              <Text numberOfLines={2} style={{ ...textStyle, flexShrink: 1, maxWidth: "100%", color }}>
                {text}
              </Text>
            </View>
          </>
        );
        if (!agent)
          return (
            <View key={schedule.id} accessible accessibilityLabel={label} style={layout}>
              {content}
            </View>
          );
        return (
          <Pressable
            key={schedule.id}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => navigation.openAgent(agent)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
              ...layout,
              backgroundColor: pressed || hovered ? theme.colors.surface1 : "transparent",
            })}
          >
            {content}
          </Pressable>
        );
      })}
    </>
  );
}
