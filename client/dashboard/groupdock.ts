import {useLayoutEffect,useMemo,useRef} from "react";
import {usePaseo,useSettings} from "@getpaseo/plugin/client";
import {useGroups} from "../groups";
import {useMarks} from "../marks";
import {useCopyDeviceToHost} from "../copy-to-host";
import {deviceDisplaySettings,displaySettings} from "../../shared/display-settings";
import {deviceWorkspaceOrderSettings,workspaceOrderSettings} from "../../shared/workspace-order";
import {devicePinnedOrderSettings,pinnedOrderSettings} from "../../shared/pinned-order";
import type {Order} from "../../shared/dashboard/order";
import type {Move} from "./order";

const defaults=displaySettings.schema.parse({});
const emptyWorkspaces=workspaceOrderSettings.schema.parse({});
const emptyPins=pinnedOrderSettings.schema.parse({});

// Use the same host documents and revision-checked mutations as the sidebar.
export function useGroupDock(){
  const api=usePaseo();
  const groups=useGroups();
  const marks=useMarks();
  const display=useSettings(displaySettings);
  const rows=useSettings(workspaceOrderSettings);
  const pins=useSettings(pinnedOrderSettings);
  const canDisplay=useCopyDeviceToHost(displaySettings,display,useSettings(deviceDisplaySettings));
  const canRows=useCopyDeviceToHost(workspaceOrderSettings,rows,useSettings(deviceWorkspaceOrderSettings));
  const canPin=useCopyDeviceToHost(pinnedOrderSettings,pins,useSettings(devicePinnedOrderSettings));
  const latest=useRef({api,display,canDisplay});
  useLayoutEffect(()=>{latest.current={api,display,canDisplay}},[api,display,canDisplay]);
  const settings=display.status==="ready"?display.values:defaults;
  const workspaces=rows.status==="ready"?rows.values:emptyWorkspaces;
  const pinned=pins.status==="ready"?pins.values:emptyPins;
  const data=useMemo<Order>(()=>({
    groups:groups.groups,marks:marks.values,display:settings,workspaces,pinned
  }),[groups.groups,marks.values,settings,workspaces,pinned]);
  // Save the order first: a failed row write must not activate dormant orders.
  async function applyMove({kind,order}:Move):Promise<boolean>{
    if(kind==="project")return groups.update(doc=>({...doc,membership:order.groups.membership,projectOrder:order.groups.projectOrder}));
    if(kind==="pinned")return canPin&&pins.status==="ready"&&pins.save({...pins.values,order:[...order.pinned.order]},pins.revision);
    if(!canRows||!canDisplay||rows.status!=="ready"||display.status!=="ready")return false;
    const saved=await rows.save({...rows.values,projects:order.workspaces.projects},rows.revision);
    // Workspaces follow a dragged order only with the sidebar's Order set to Manual.
    if(!saved||display.values.manualOrder)return saved;
    if(await display.save({...display.values,manualOrder:true},display.revision))return true;
    // save returns only a boolean. Retry once on a newer committed snapshot,
    // never overwrite a concurrent sort choice or roll back another device's rows.
    const observed=latest.current.display;
    if(latest.current.api!==api)return false;
    if(observed.status==="ready"&&observed.revision===display.revision)await display.reload().catch(()=>{});
    const {api:currentApi,display:fresh,canDisplay:ready}=latest.current;
    if(api!==currentApi||!ready||fresh.status!=="ready"||fresh.revision===display.revision||fresh.revision==="missing")return false;
    return fresh.values.manualOrder||(fresh.values.sort===display.values.sort&&
      fresh.save({...fresh.values,manualOrder:true},fresh.revision));
  }
  const states=[groups.state.status,marks.status,display.status,rows.status,pins.status];
  return {data,marks,moveProject:groups.moveProject,applyMove,
    isPending:states.includes("loading"),isError:states.some(s=>s==="invalid"||s==="error")};
}
