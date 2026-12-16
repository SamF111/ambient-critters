// scripts/lifecycle/sceneLifecycle/sceneLifecycleWallNavigationController.js
// Purpose: Publish live wall changes immediately and schedule cancellable derived
// data maintenance without recreating populations or resetting critter positions.
import {scheduleRuntimeWork,cancelRuntimeWork} from "../../runtime/CooperativeWorkScheduler.js";
import {isCanvasUsable} from "../../foundry/foundryCompatibility.js";
import {reportDiagnostic} from "../../diagnostics/diagnosticReporter.js";
import {getRuntime} from "./sceneLifecycleRuntimeBinding.js";
import {doesWallBelongToActiveScene} from "./sceneLifecycleWallSnapshots.js";
import {createWallNavigationRebuildPlan} from "./sceneLifecycleWallUpdates.js";
import {refreshPopulationWallEnvironments, maintainPopulationWalls} from "../../rendering/renderer/population/wallMaintenance.js";

let maintenanceHandle = null;
let maintenanceRuntime = null;
let maintenanceSerial = 0;
const pendingChanges = new Map();
let pendingScene = null;

export function handleWallCreated(wallDocument, services) {
  handleWallChange(wallDocument, "create-wall", services);
}

export function handleWallUpdated(wallDocument, changed, services) {
  const plan = createWallNavigationRebuildPlan(changed);
  if (plan.affectsNavigation) handleWallChange(wallDocument, plan.reason, services);
}

export function handleWallDeleted(wallDocument, services) {
  handleWallChange(wallDocument, "delete-wall", services);
}

export function clearPendingWallNavigationRebuild(clearChanges=true) {
  if (maintenanceHandle !== null) globalThis.clearTimeout(maintenanceHandle);
  maintenanceHandle = null;
  cancelRuntimeWork(maintenanceRuntime,"wall-trails");
  maintenanceRuntime = null;
  maintenanceSerial += 1;
  if(clearChanges) {pendingChanges.clear();pendingScene=null;}
}

function handleWallChange(wallDocument, reason, services) {
  if (!doesWallBelongToActiveScene(wallDocument)) return;
  services.invalidateWallSnapshotBuild?.();
  clearPendingWallNavigationRebuild(false);
  if(pendingScene!==globalThis.canvas?.scene)pendingChanges.clear();
  pendingScene=globalThis.canvas?.scene;
  const document=wallDocument?.document ?? wallDocument;
  pendingChanges.set(document.id ?? document._id ?? document,{document,deleted:reason==='delete-wall'});
  const runtime = getRuntime();
  if (!runtime || !runtime.ready || !runtime.sceneId || !isCanvasUsable()) {
    pendingChanges.clear();
    services.clearRuntimeWallSnapshot();
    services.refreshDebugOverlaySafely(runtime, "wall-navigation-clear");
    return;
  }
  const serial = maintenanceSerial;
  const sceneId = runtime.sceneId;
  // Coalesce a synchronous batch of WallDocument hooks before the next frame,
  // without the former 100 ms collision/sight delay or repeated full scans.
  Promise.resolve().then(() => {
    if (serial !== maintenanceSerial || getRuntime() !== runtime ||
        runtime.sceneId !== sceneId || globalThis.canvas?.scene?.id !== sceneId || !runtime.ready) return;
    publishWallChange(runtime, reason, services, serial, sceneId);
  }).catch(error => reportDiagnostic({
    code: "lifecycle.wall-update-failed", severity: "error",
    message: "Unable to publish updated wall data.", context: {sceneId, reason}, error,
    nextAction: "Reload the scene and report this diagnostic if wall collisions remain stale."
  }));
}

function publishWallChange(runtime, reason, services, serial, sceneId) {
  // No debounce for movement/sight: a closed door must block the next tick.
  const changes=[...pendingChanges.values()];
  pendingChanges.clear();
  if(services.updateActiveSceneWallSnapshot)services.updateActiveSceneWallSnapshot(changes,reason);
  else services.rebuildActiveSceneWallSnapshot(reason);
  refreshPopulationWallEnvironments(runtime);
  if (runtime.activeSceneConfiguration?.enabled !== true) return;

  maintenanceRuntime=runtime;
  const publishedGeneration=runtime.generationId;
  const current=()=>serial===maintenanceSerial && getRuntime()===runtime &&
    runtime.sceneId===sceneId && globalThis.canvas?.scene?.id===sceneId && runtime.ready;
  maintenanceHandle=globalThis.setTimeout(()=>{
    maintenanceHandle=null;
    if(!current())return;
    scheduleRuntimeWork(runtime,'wall-trails',(function*(){
      let waitedForRender=false;
      while(current() && services.isRenderInProgress()) {waitedForRender=true;yield;}
      if(!current())return;
      // Only a population created while we waited needs a second environment refresh.
      if(waitedForRender || runtime.generationId!==publishedGeneration) refreshPopulationWallEnvironments(runtime);
      const generationId=runtime.generationId,revision=runtime.wallGeometry?.revision;
      const iterator=maintainPopulationWalls(runtime);
      while(current() && runtime.generationId===generationId && runtime.wallGeometry?.revision===revision) {
        if(iterator.next().done) {services.refreshDebugOverlaySafely(runtime,"wall-maintenance");return;}
        yield;
      }
    })(),{onError:error=>reportDiagnostic({code:"lifecycle.wall-maintenance-failed",severity:"error",
      message:"Wall data updated, but derived population maintenance failed.",context:{sceneId,reason},error,
      nextAction:"Reload the scene and report this diagnostic if trail behaviour remains stale."})});
  },100);
}
