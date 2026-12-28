import type {GroupsDocument} from "../../shared/groups";
import type {MarksState} from "../../shared/marks";
import type {DisplaySettings} from "../../shared/display-settings";
import type {WorkspaceOrderState} from "../../shared/workspace-order";

export type Order={
  groups:GroupsDocument;
  marks:MarksState;
  pinned:{order:readonly string[]};
  workspaces:WorkspaceOrderState;
  display:DisplaySettings;
};
