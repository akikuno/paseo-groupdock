<img src="./assets/icon.png" width="96" alt="GroupDock logo">

# GroupDock for Paseo

**English** · [日本語](./README.ja.md)

A sidebar for [Paseo](https://paseo.sh) that shows where each project group starts and ends, keeps important items on top, and hides the rest with one click.

<img src="./assets/hero-en.png" width="800" alt="GroupDock sidebar with project groups framed in orange, blue, and green">

## Install

Requires Paseo 0.22.4 or later. Tested in the web app on Windows.

1. Turn on **Enable plugins** in **Settings > Plugins**.
2. Install GroupDock:

   ```bash
   paseo plugin install github:akikuno/paseo-groupdock
   ```

3. Choose **GroupDock** in **Settings > Sidebar**. Pick the default view there to switch back.

Update with `paseo plugin update paseo-groupdock`.

## What it does

- **Framed groups.** A line and tint in the group's color run from its heading to its last row. Groups can hold one level of subgroups.
- **Pinning.** Click the pin on a workspace to move it to the pinned section. Click 📌 to unpin. A yellow ★ marks starred items.
- **Rename.** Double-click a workspace name on desktop, type a new title and press Enter.
- **Stars.** Point at a group, project, or workspace and press the star. It moves first at its own level: a starred project stays in its group, on top.
- **One-click hiding.** Point at an item and press the crossed-out eye to hide it. The eye button in the header shows hidden items, dimmed; press the eye on one to bring it back. Search finds hidden items too.
- **New workspaces inside a group.** Press **+** on a group heading, then pick one of its projects or another folder. You can create a new folder there too. If the folder's project is not in a group yet, it joins this one.
- **Cards.** Select **GroupDock** above the sidebar list to read and answer every workspace's conversation side by side, in any number of columns. Drag cards to reorder them; the sidebar follows, and the other way round. In English and Japanese.
- **Schedules at a glance.** Under a project's name, see when its schedules and heartbeats run next, whether one is paused or late, and whether a schedule is running or failed. Waiting for the next run no longer looks like being stuck.

On touch screens, starring and hiding are in the **⋯** menu. On phones and in narrow windows, text, rows, and buttons are larger; the text size and row height options apply there too. **Zoom on this device** in Display preferences scales the list from 50% to 200%, separately on each device.

| Hidden items shown | New workspace in a group |
| --- | --- |
| <img src="./assets/hidden-en.png" width="280" alt="Hidden items shown dimmed, each with an eye button"> | <img src="./assets/add-en.png" width="480" alt="Dialog listing the group's projects and an option to use another folder"> |

GroupDock also has drag and drop, status, pull requests and checks on each row, search, filters, label and status views, and bulk archive. See the [overview](./OVERVIEW.md).

## Moving from Sidebar+

GroupDock stores its settings separately, so it starts without your Sidebar+ groups. To bring them over, copy the folder on the Paseo host before you install GroupDock:

```bash
cp -r ~/.paseo/plugin-settings/sidebar-plus ~/.paseo/plugin-settings/paseo-groupdock
```

## Card controls

Select **Find** beside a card's chat tabs to search your messages in the active conversation with [Chat Finder](https://github.com/akikuno/paseo-chat-finder). Choose **Everyone's** to include replies or **All chats** to search across conversations. Open a result to read the surrounding messages. Enable Chat Finder v0.2.0 or later on the host and allow it on your device.

Drag an agent tab onto another tab within a card to reorder it. You can also right-click the tab to move it left or right. On a phone, select the tab and tap ⋯. The order stays on this device and leaves the regular workspace tabs unchanged.

On desktop and web, press a link to a ZIP or another file without a preview in a chat to download it at once. For files with previews, use the download icon above the preview. Enable Paseo Large Download (0.5.1 or later) on the same host to handle transfers. GroupDock follows the Paseo language setting.

## Data

Groups, stars, hidden items, order, and display preferences are saved on the Paseo host and shared by its devices. Filters and collapsed state stay on each device. Removing the plugin deletes its saved settings. The number of card columns, tab names, and hidden tabs stay on each device. GroupDock contacts no service outside Paseo; see [Data access](./OVERVIEW.md#data-access).

## Credits

GroupDock is based on [Sidebar+](https://github.com/finly/paseo-sidebar-plus) 0.5.2 by finly and its contributors. The groups, workspace rows, search, and most of the code come from that project.

## License

[MIT](./LICENSE). See also [NOTICE](./NOTICE).
