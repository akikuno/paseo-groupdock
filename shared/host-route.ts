/** Never redirect a stale or offline choice to the first remaining host. */
export function selectedHost(
  hosts: readonly { serverId: string }[],
  saved: string | null,
  once: string | null,
) {
  return once ?? saved ?? (hosts.length === 1 ? hosts[0].serverId : null);
}

export function projectsOn<T extends { ref: { hostId: string } }>(projects: readonly T[], id: string) {
  return projects.filter(({ ref }) => ref.hostId === id);
}

export function checkHost(requested: string, actual: string) {
  if (!requested || requested !== actual) throw new Error("GroupDock folder request reached a different host.");
}

export function sameWorkspace(ref: { id: string; hostId: string }, created: { workspaceId: string; hostId: string }) {
  return ref.id === created.workspaceId && ref.hostId === created.hostId;
}
