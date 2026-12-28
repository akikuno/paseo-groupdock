import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createFolder, listFolders } from "./server/folders";
import { projectIcon } from "./server/project-icon";
import { listSchedules } from "./server/schedules";
import { appearanceSettings } from "./shared/appearance";
import { displaySettings } from "./shared/display-settings";
import { createFolderRpc, listFoldersRpc } from "./shared/folders";
import { groupsSettings } from "./shared/groups";
import { marksSettings } from "./shared/marks";
import { pinnedOrderSettings } from "./shared/pinned-order";
import { projectIconRpc } from "./shared/project-icon";
import { schedulesRpc } from "./shared/schedules";
import { workspaceOrderSettings } from "./shared/workspace-order";
import registerDashboard from "./server/dashboard/index";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(groupsSettings);
  server.registerSettings(appearanceSettings);
  server.registerSettings(displaySettings);
  server.registerSettings(workspaceOrderSettings);
  server.registerSettings(pinnedOrderSettings);
  server.registerSettings(marksSettings);
  server.handle(projectIconRpc, projectIcon);
  server.handle(listFoldersRpc, listFolders);
  server.handle(createFolderRpc, createFolder);
  // Only newer Paseo versions have `server.host`.
  const { host } = server as { host?: { id: string } };
  server.handle(schedulesRpc, listSchedules(host?.id));
  return registerDashboard(server);
}
