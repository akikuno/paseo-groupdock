import type { SettingsDefinition } from "@getpaseo/plugin";
import { usePaseo, type SettingsState } from "@getpaseo/plugin/client";
import { useEffect, useRef } from "react";
import type { ZodType, z } from "zod";

/** Paseo 0.17.3's revision for a settings document that was never saved, on the host and on a device. */
const NEVER_SAVED = "missing";
const copying = new WeakMap<object, Map<string, Promise<boolean>>>();

/**
 * Copies this device's saved value of a setting that moved from device to host scope, once: only while
 * the host document was never saved and this device has a saved value, so nothing resets after the move.
 * A device that loses the race to another device's copy gets a conflict and keeps the host value.
 */
export function useCopyDeviceToHost<Schema extends ZodType>(
  definition: SettingsDefinition<Schema>,
  host: SettingsState<Schema>,
  device: SettingsState<ZodType>,
): boolean {
  const api = usePaseo();
  const tried = useRef<object | null>(null);
  const missing = host.status === "ready" && host.revision === NEVER_SAVED;
  useEffect(() => {
    if (!missing || device.status !== "ready" || device.revision === NEVER_SAVED || tried.current === api) return;
    tried.current = api;
    const pending = copying.get(api) ?? new Map<string, Promise<boolean>>();
    copying.set(api, pending);
    if (pending.has(definition.id)) return;
    // Share concurrent copies within a client. The missing revision also
    // protects against other clients and late mounts with stale snapshots.
    const copy = async () => {
      const values = definition.migrate ? await definition.migrate(device.values, 1) : device.values;
      const parsed = definition.schema.safeParse(values);
      return parsed.success && host.save(parsed.data as z.output<Schema>, NEVER_SAVED);
    };
    const task = copy().catch(() => false).finally(() => pending.delete(definition.id));
    pending.set(definition.id, task);
    void task.then(ok => { if (!ok) void host.reload().catch(() => {}); });
  }, [api, definition, host, device, missing]);
  // Keep rendering while device settings load. Only writes need to wait
  // until a copy is visible with its new revision, or no copy is needed.
  return host.status === "ready" && (!missing || (device.status === "ready" && device.revision === NEVER_SAVED));
}
