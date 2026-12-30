import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createFolderRpc, listFoldersRpc } from "../shared/folders.ts";
import { checkHost, projectsOn, sameWorkspace, selectedHost } from "../shared/host-route.ts";

const first = { serverId: "one" };
const second = { serverId: "two" };
const hosts = [first, second];

test("only a single configured host is selected implicitly", () => {
  assert.equal(selectedHost([], null, null), null);
  assert.equal(selectedHost([second], null, null), "two");
  assert.equal(selectedHost(hosts, null, null), null);
});

test("a one-off choice wins for this dialog without replacing the default", () => {
  assert.equal(selectedHost(hosts, "two", "one"), "one");
  assert.equal(selectedHost(hosts, "two", null), "two");
  assert.equal(selectedHost([second, first], "two", null), "two");
});

test("a missing choice cannot redirect a write to the remaining host", () => {
  assert.equal(selectedHost([first], "two", null), "two");
  assert.equal(selectedHost([first], "one", "two"), "two");
  assert.equal(listFoldersRpc.input.safeParse({ path: null }).success, false);
  assert.equal(createFolderRpc.input.safeParse({ hostId: "", parent: "/", name: "new" }).success, false);
  assert.throws(() => checkHost("two", "one"));
  assert.doesNotThrow(() => checkHost("two", "two"));
});

test("same project and workspace ids on different hosts do not collide", () => {
  const projects = hosts.map(({ serverId }) => ({ ref: { hostId: serverId, id: "shared" } }));
  assert.deepEqual(projectsOn(projects, "two"), [projects[1]]);
  assert.deepEqual(projectsOn(projects, "unknown"), []);
  const created = { hostId: "two", workspaceId: "shared" };
  assert.equal(sameWorkspace(projects[0].ref, created), false);
  assert.equal(sameWorkspace(projects[1].ref, created), true);
});

test("the host picker is translated in every locale", () => {
  const locales = new URL("../client/locales/", import.meta.url);
  for (const file of readdirSync(locales).filter((name) => name.endsWith(".json"))) {
    const { groupAdd } = JSON.parse(readFileSync(new URL(file, locales), "utf8"));
    for (const key of ["defaultHost", "chooseHost", "thisHost", "defaultHint", "onceHint", "offline", "unavailable", "enableHost"]) {
      assert.ok(groupAdd[key]?.trim(), file + ": " + key);
    }
    assert.match(groupAdd.offline, /\{\{name\}\}/);
  }
});
