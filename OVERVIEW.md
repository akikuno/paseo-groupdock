GroupDock is a sidebar view where you create groups for your projects, or group workspaces by status or label. Workspace rows show agent status and can include branch, pull request, checks, and service details.

## Setup

- Requires Paseo 0.22.4 or later on the daemon and the app.
- After installing, choose **GroupDock** in **Settings > Sidebar**. Pick the default sidebar there to switch back.
- Select the sliders button at the top of the view to open **Display preferences**. Change row fields, text size, row height, or indentation there.
- **Zoom on this device**, also in Display preferences, scales the whole list from 50% to 200%. Each device keeps its own level.
- Available in English, Chinese (Simplified), Japanese, Korean, Spanish, French, Portuguese (Brazil), Russian, and Arabic.

## Organize

- **Stars:** put a group, project, or workspace first at its own level. Point at it and press the star, or use its menu.
- **Hide:** remove a group, project, or workspace from the list with one click. The eye button in the header shows hidden items, dimmed, to bring them back. Search also finds them.
- **Pin:** press the pin on a workspace row to move it to the Pinned section, and press it again to unpin.
- **Frames:** a line and tint in the group's color run from its heading to its last row.
- **New workspace in a group:** the + on a group heading starts a workspace in one of its projects, or in a folder you pick. A project that is new to the sidebar joins the group.
- **Groups and subgroups:** put projects in groups, one subgroup level deep, each with a color and an icon or emoji.
- **Drag to arrange:** reorder groups, subgroups, projects, and Pinned workspaces, or drag a project into another group. On touch, long-press first.
- **Collapse:** collapsed groups and projects show a count, plus a status dot when work needs attention or is running. Collapse all in the header folds or opens every section at once. Sections can also start collapsed.
- **Open top workspace:** optional. A click on a project name opens its top workspace, and the chevron folds the project.
- **Project icons:** optional. Project names show Paseo's own project icon, uploaded in Paseo's project settings or found in the repository, in place of the GroupDock icon. Projects without one keep their GroupDock icon.
- **Schedules:** under its project's name, each schedule shows when it runs next and how the last run went, or that it is running, failed, paused, or did not start on time. Heartbeats show their next time, or that they are paused or late. Press a running schedule or a heartbeat to open its agent. Shown with Group by set to project, for the host the view runs on, while the project is unfolded and not searched. Schedules that have ended, or whose project is not in the sidebar, are left out.
- **Group by:** project, status, or label.
- **Order:** by name, last activity, or creation date, or Manual to drag workspaces into a saved order. In Manual, New workspaces picks where undragged ones sit.
- **Caps:** show the newest few workspaces per project or label section, and hide ones untouched for a set number of days. The rest sit behind a Show more row, the header count stays the full one, the open workspace always shows, and searching or filtering ignores the caps.

## Workspace rows

- **Status:** running, needs input, attention, done, or failed.
- **Line 1:** the title, how many agents are running (sub-agents included), and last activity, each when its option is on.
- **Running agents:** press the count to list the agents running in the workspace, with sub-agents under their parent, and open one.
- **Row title:** the workspace title, name, or branch.
- **Fields:** branch, project, pull request, checks, diff stats, running services, and labels. Put each on line 2 or line 3, or hide it. Pinned rows keep their project visible.
- **Pull requests:** number and state, when the host has them. Press a pull request with a link to open it in your browser.
- **Checks:** shown with text, as an icon only, or hidden.
- **Services:** running services, with ports when available.
- **Short rows:** empty lines collapse, so simple workspaces stay one line tall.
- **Background workspaces:** hidden unless you turn on Show background workspaces.

## Find

- **Search:** matches title, branch, project, label, and host. The search field can be turned off in Display preferences.
- **Filters:** by host, project, or label.
- **Jump to current:** brings the open workspace back into view and expands its group if needed.
- **Jump to latest:** brings the most recently active workspace into view.
- **Sticky headings:** keep the current group and project in view on web and desktop.

## Act

- **Workspace menu:** copy path or branch, rename, pin, labels, and archive with a confirm step.
- **Rename:** double-click a workspace name on desktop, type a new title, and press Enter.
- **Project menu:** new workspace, copy path, color and icon, move to group, and archive workspaces.
- **Group menu:** edit, new subgroup, move a subgroup to another group or make it a top-level group, collapse or expand all projects, and delete.
- **Bulk archive:** archive many workspaces from a project at once, with quick picks for done, merged, and idle workspaces. Running, needs input, pinned, and currently open workspaces, and those with an open or draft PR, are unselected by default.

## Cards

Select **GroupDock** above the list in the sidebar to see every workspace as a card with its live conversation.

- **Conversations:** read and answer agents in the cards, with Paseo's own message box and one tab per open conversation.
- **Same order as the sidebar:** groups, stars, pins, and hidden items match, and changes go both ways. Drag a card by its title row, or by its grip on touch, to reorder workspaces and projects or move a project to another group.
- **Find your place:** filter by state and group, search, choose any number of columns, or sort by last finished. That order changes only when you refresh it.
- **Change groups.** Select the folder on a card and choose a group. All workspaces in the project move together.
- **Restore hidden items.** Open **Hidden items** and select **Show** beside a card or chat tab. Card visibility is shared with the sidebar. Tab visibility is saved on each device.
- **Paseo settings.** On desktop and web, use the gear in the dashboard header.
- **Files:** in the web and desktop apps, a file link in a card opens beside the cards: HTML, PDF, Word (.docx, .docm), images, Markdown, and text up to 30 MB. An arrow opens it in its workspace instead. A link to a folder lists its files. The file is read on the host only when you press its link. PDFs open in PDF Glide when that plugin (0.21.0 or later) runs on the host, otherwise in the browser's viewer. Drag the edge of that pane to change its width, which is kept on the device; press the edge twice for half the screen again. Markdown files can be read in light, sepia, green or dark, with the font, text size, line spacing and margins of your choice, kept on the device. An HTML file can also be opened in the browser of the computer that has it: the host then serves that page and the scripts, styles, images, fonts and media in its folder at a temporary local address, which needs a browser that supports .localhost addresses, such as Chrome, Edge or Firefox. If a page shows nothing in the pane, GroupDock lists the reasons it could find. In the browser the page runs like any other web page, with network access, so open only pages you trust. A link to a file without a preview, such as a ZIP or Excel file, starts the download at once when Paseo Large Download 0.5.1 or later runs on the host.
- **New conversations:** start one in a card with the provider you choose: in an empty card, or with + beside the tabs. Paseo's own composer appears, where the model and mode can be changed before the first message. Pressing the address below a conversation lists the workspace's conversations to switch between.
- **Search:** with Chat Finder 0.2.0 or later on the same host, a magnifier in each card searches its conversation, or all conversations, beside the cards.
- **On a phone:** one card fills the screen. Swipe sideways for the next one, up and down to scroll its conversation, or press the position (3/12) for a list of the cards. Cards are reordered in the sidebar there.
- **At a glance:** state, next scheduled run, context use, and weekly usage limits.
- The cards are in English and Japanese. Other languages see them in English.

## Data access

- Reads workspaces, projects, agents, and hosts from your connected Paseo hosts. This includes pull request, checks, and service details.
- With Paseo project icons on, reads the project's icon image on the host: the one uploaded in Paseo's project settings, or an icon file in the project folder.
- Reads schedules with the host's `paseo schedule` command, every 30 seconds while Show schedules is on, less often when there are none. It never changes them.
- While the cards are open, reads weekly usage with the host's `paseo usage` command, next runs from Paseo's schedule files, and the time of each last reply from Paseo's database, read-only. Usage account names are not sent to the app.
- Changes a workspace (rename, pin, labels, archive) only when you choose that action.
- Groups, project order, heading colors and icons, display preferences, and manual workspace and Pinned order are saved in plugin settings on the Paseo host and shared by its devices.
- Filters and collapsed state are saved on each device.
- Contacts no service outside Paseo. Pull request links open in your browser.
- When you pick a folder for a new workspace, lists the folder names on the host. Creates a new folder there only when you name one and press Create folder. It creates the workspace only when you confirm.
