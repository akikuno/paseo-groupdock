import type { PluginClientContext } from "@getpaseo/plugin/client";
import { registerFolderView } from "./client/group-add";
import { messages } from "./client/i18n";
import { SidebarPlusView } from "./client/sidebar-view";
import registerDashboard from "./client/dashboard/index";

export default function contribute(client: PluginClientContext) {
  const removeSidebar = client.addSidebarView({
    id: "groupdock",
    title: messages.message("view.title"),
    description: messages.message("view.description"),
    Component: SidebarPlusView,
  });
  const removeDashboard = registerDashboard(client);
  const removeFolderView = registerFolderView(client);
  return () => {
    removeFolderView();
    removeDashboard();
    removeSidebar();
  };
}
