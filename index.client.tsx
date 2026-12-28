import type { PluginClientContext } from "@getpaseo/plugin/client";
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
  return () => {
    removeDashboard();
    removeSidebar();
  };
}
