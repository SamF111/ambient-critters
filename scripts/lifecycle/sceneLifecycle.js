// scripts/lifecycle/sceneLifecycle.js
// Purpose: Register all-client scene lifecycle services and coordinate local population rendering.

import { registerVisionRefreshHooks } from "../foundry/visionRefreshState.js";
import {detectLevelsModuleSupport, detectNativeLevelSupport} from "../foundry/foundryVersionCompatibility.js";
import {reportDiagnostic} from "../diagnostics/diagnosticReporter.js";
import {registerLightTargetRefreshHooks} from "../simulation/perception/lightSourceDetection.js";

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  LEVEL_AWARENESS_PROVIDER_MODE_CHANGED_HOOK,
  MAXIMUM_CRITTERS_CHANGED_HOOK,
  TIME_SENSITIVITY_SOURCE_CHANGED_HOOK,
  TIME_SENSITIVITY_WARMUP_REQUESTED_HOOK
} from "../config/moduleSettings.js";

import {
  registerSquashingHooks
} from "../interactions/squashing/squashingController.js";

import {
  registerRespawnHooks
} from "../critterState/critterRespawn.js";

import {
  SQUASHING_RESET_RECEIVED_HOOK
} from "../networking/socketController.js";

import {
  handleUserCollectionChanged,
  handleUserConnectionChanged,
  handleUserUpdated,
  scheduleAuthorityReconciliation
} from "./sceneLifecycle/sceneLifecycleAuthority.js";

import {
  advanceRuntime,
  getRuntime,
  resetRuntime
} from "./sceneLifecycle/sceneLifecycleRuntimeBinding.js";

import {
  clearRenderedState
} from "./sceneLifecycle/sceneLifecycleRenderedState.js";

import {
  renderConfiguredSceneCrittersInternal, refreshViewedLevelPopulations
} from "./sceneLifecycle/sceneLifecyclePopulationRenderer.js";

import {
  destroyDebugOverlaySafely,
  refreshDebugOverlaySafely
} from "./sceneLifecycle/sceneLifecycleDebugOverlay.js";

import {
  requestLifecycleStateForScene
} from "./sceneLifecycle/sceneLifecycleStateRequests.js";

import {
  handleCanvasReady as handleCanvasReadyController,
  handleCanvasTearDown as handleCanvasTearDownController,
  handleDeleteScene as handleDeleteSceneController,
  handleFoundryReady as handleFoundryReadyController,
  handleLevelAwarenessProviderModeChanged as handleLevelAwarenessProviderModeChangedController,
  handleMaximumCrittersChanged as handleMaximumCrittersChangedController,
  handleSceneUpdated as handleSceneUpdatedController,
  handleSquashingResetReceived as handleSquashingResetReceivedController
} from "./sceneLifecycle/sceneLifecycleSceneController.js";

import {
  clearRuntimeWallSnapshot as clearRuntimeWallSnapshotController,
  installRuntimeWallGeometryRebuildHook as installRuntimeWallGeometryRebuildHookController,
  updateActiveSceneWallSnapshot,
  invalidateWallSnapshotBuild,
  rebuildActiveSceneWallSnapshotCooperatively
} from "./sceneLifecycle/sceneLifecycleWallSnapshotController.js";

import {
  handleRegionCreated as handleRegionCreatedController,
  handleRegionDeleted as handleRegionDeletedController,
  handleRegionUpdated as handleRegionUpdatedController
} from "./sceneLifecycle/sceneLifecycleRegionController.js";

import {
  clearRegionOcclusionShapeCache
} from "../rendering/renderer/critter/regionOcclusionMask.js";

import {
  handleWallCreated as handleWallCreatedController,
  handleWallDeleted as handleWallDeletedController,
  handleWallUpdated as handleWallUpdatedController
} from "./sceneLifecycle/sceneLifecycleWallNavigationController.js";

import {
  registerClientUnloadHandlers
} from "./sceneLifecycle/sceneLifecycleClientUnload.js";

/**
 * Prevent duplicate Foundry hook and browser-event registration.
 */
let lifecycleHooksRegistered =
  false;

/**
 * Prevent overlapping local population rebuilds.
 *
 * Scene updates, wall updates, canvas events, and API refreshes may cluster.
 * Only one renderer rebuild should run at a time. A single follow-up rebuild is
 * queued when another request arrives during the active rebuild.
 */
let renderConfiguredSceneCrittersInProgress =
  false;

/**
 * Pending rebuild mode. False runs a full rebuild, true refreshes viewed populations.
 */
let renderConfiguredSceneCrittersQueued =
  null;

let viewedLevelRefreshScheduled = false;

/** Suppress debug refreshes from builds cancelled by explicit destruction. */
let populationDestructionVersion = 0;

/**
 * Register the Foundry and browser lifecycle hooks used by Ambient Critters.
 *
 * Hook registration is idempotent. Rendering is still driven by canvas and
 * Scene lifecycle events; this function only registers listeners.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerLifecycleHooks() {
  if (lifecycleHooksRegistered) {
    return false;
  }

  const hooks =
    globalThis.Hooks;

  if (
    !hooks ||
    typeof hooks.on !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry Hooks are unavailable during lifecycle registration.`
    );
  }

  lifecycleHooksRegistered =
    true;

  registerSquashingHooks();
  registerRespawnHooks();
  registerVisionRefreshHooks(hooks);
  registerLightTargetRefreshHooks(hooks);

  hooks.on(
    "ready",
    handleFoundryReady
  );

  hooks.on(
    "canvasReady",
    handleCanvasReady
  );

  hooks.on(
    "updateScene",
    handleSceneUpdated
  );

  hooks.on("controlToken", scheduleViewedLevelRefresh);
  hooks.on("levelsUiChangeLevel", scheduleViewedLevelRefresh);
  hooks.on("levelsPerspectiveChanged", scheduleViewedLevelRefresh);
  hooks.on("updateToken", (document, changes) => {
    if (changes?.elevation !== undefined && document?.object?.controlled) scheduleViewedLevelRefresh();
  });

  hooks.on(
    LEVEL_AWARENESS_PROVIDER_MODE_CHANGED_HOOK,
    handleLevelAwarenessProviderModeChanged
  );

  hooks.on(
    TIME_SENSITIVITY_SOURCE_CHANGED_HOOK,
    handleTimeSensitivitySourceChanged
  );

  hooks.on(
    TIME_SENSITIVITY_WARMUP_REQUESTED_HOOK,
    handleTimeSensitivityWarmupRequested
  );

  hooks.on(
    "canvasTearDown",
    handleCanvasTearDown
  );

  hooks.on(
    "deleteScene",
    handleDeleteScene
  );

  hooks.on(
    "createWall",
    handleWallCreated
  );

  hooks.on(
    "updateWall",
    handleWallUpdated
  );

  hooks.on(
    "deleteWall",
    handleWallDeleted
  );

  hooks.on(
    "createRegion",
    handleRegionCreated
  );

  hooks.on(
    "updateRegion",
    handleRegionUpdated
  );

  hooks.on(
    "deleteRegion",
    handleRegionDeleted
  );

  hooks.on(
    "userConnected",
    handleUserConnectionChanged
  );

  hooks.on(
    "createUser",
    handleUserCollectionChanged
  );

  hooks.on(
    "updateUser",
    handleUserUpdated
  );

  hooks.on(
    "deleteUser",
    handleUserCollectionChanged
  );

  hooks.on(
    MAXIMUM_CRITTERS_CHANGED_HOOK,
    handleMaximumCrittersChanged
  );

  hooks.on(
    SQUASHING_RESET_RECEIVED_HOOK,
    handleSquashingResetReceived
  );

  registerClientUnloadHandlers();

  installRuntimeWallGeometryRebuildHook();

  scheduleAuthorityReconciliation(
    "lifecycle-registration"
  );

  console.log(
    `${MODULE_ID} | Lifecycle hooks registered.`
  );

  return true;
}

/**
 * Build and start the current Scene-configured critter population.
 *
 * @param {object} [options={}] - Rebuild options.
 * @param {boolean} [options.invalidateCurrent=false] - Cancel an active build
 *   when a lifecycle event changes its configuration or environment.
 * @param {boolean} [options.viewedLevelOnly=false] - Refresh populations following the Levels view.
 * @returns {Promise<boolean>} True when an enabled population starts.
 */
export async function renderConfiguredSceneCritters({invalidateCurrent = false, viewedLevelOnly = false} = {}) {
  if (renderConfiguredSceneCrittersInProgress) {
    renderConfiguredSceneCrittersQueued =
      renderConfiguredSceneCrittersQueued !== false && viewedLevelOnly;

    if (invalidateCurrent) {
      const runtime = getRuntime();
      if (runtime?.sceneId) advanceRuntime(runtime);
    }

    return false;
  }

  renderConfiguredSceneCrittersInProgress =
    true;

  const runtime = getRuntime();
  const destructionVersion = populationDestructionVersion;

  try {
    if (viewedLevelOnly) return await refreshViewedLevelPopulations();

    return await renderConfiguredSceneCrittersInternal({
      installRuntimeWallGeometryRebuildHook,
      rebuildActiveSceneWallSnapshot,
      refreshDebugOverlaySafely
    });
  } catch (error) {
    if (!viewedLevelOnly) throw error;
    reportDiagnostic({code: "population.viewed-level-refresh-failed", severity: "warn",
      message: "Could not refresh Ambient Critters populations after the viewed level changed.",
      context: {sceneId: runtime?.sceneId ?? null}, error});
    return false;
  } finally {
    renderConfiguredSceneCrittersInProgress =
      false;

    if (
      getRuntime() === runtime &&
      populationDestructionVersion === destructionVersion
    ) {
      refreshDebugOverlaySafely(
        runtime,
        "render-configured-scene-critters"
      );
    }

    if (renderConfiguredSceneCrittersQueued !== null) {
      const nextViewedLevelOnly = renderConfiguredSceneCrittersQueued;
      renderConfiguredSceneCrittersQueued = null;
      void renderConfiguredSceneCritters({viewedLevelOnly: nextViewedLevelOnly});
    }
  }
}

function scheduleViewedLevelRefresh() {
  if (viewedLevelRefreshScheduled || detectNativeLevelSupport() || !detectLevelsModuleSupport()) return;

  viewedLevelRefreshScheduled = true;
  queueMicrotask(() => {
    viewedLevelRefreshScheduled = false;
    void renderConfiguredSceneCritters({viewedLevelOnly: true});
  });
}

/**
 * Stop and remove the current local critter population.
 *
 * @param {object} [options={}] - Destruction options.
 */
export function destroyCritterPopulation({
  refreshDebugOverlayAfterDestroy = true
} = {}) {
  populationDestructionVersion += 1;

  // A stop also cancels rebuild requests made before it. Keep the active
  // rebuild locked until its generation check settles; later requests may queue.
  renderConfiguredSceneCrittersQueued = null;

  const runtime =
    getRuntime();

  if (!runtime) {
    return;
  }

  advanceRuntime(
    runtime
  );

  destroyDebugOverlaySafely(
    runtime,
    "destroy-critter-population",
    {
      preserveEnabled:
        true
    }
  );

  clearRenderedState(
    runtime,
    null
  );

  resetRuntime(
    runtime
  );

  if (
    refreshDebugOverlayAfterDestroy ===
      true
  ) {
    refreshDebugOverlaySafely(
      runtime,
      "destroy-critter-population"
    );
  }
}

/**
 * Coordinate module readiness independently of canvas readiness.
 */
function handleFoundryReady() {
  handleFoundryReadyController(
    createSceneControllerServices()
  );
}

/**
 * Handle Foundry's canvasReady hook.
 */
function handleCanvasReady() {
  handleCanvasReadyController(
    createSceneControllerServices()
  );
}

/**
 * Rebuild only when Ambient Critters flags change on the active Scene.
 *
 * @param {object} scene - Updated Scene document.
 * @param {object} changed - Differential Scene update data.
 */
function handleSceneUpdated(
  scene,
  changed
) {
  handleSceneUpdatedController(
    scene,
    changed,
    createSceneControllerServices()
  );
}

/**
 * Rebuild the current population when the World level-provider mode changes.
 *
 * The provider setting is World-scoped rather than Scene-owned, so Foundry will
 * not emit an updateScene event when it changes. Rebuilding here keeps critter
 * elevation, visibility, token interactions, and wall filtering aligned with
 * the new provider choice.
 *
 * @param {string} providerMode - New provider mode.
 */
function handleLevelAwarenessProviderModeChanged(
  providerMode
) {
  handleLevelAwarenessProviderModeChangedController(
    providerMode,
    createSceneControllerServices()
  );
}

/**
 * Rebuild the current population when the World time source mode changes.
 */
function handleTimeSensitivitySourceChanged() {
  void renderConfiguredSceneCritters({invalidateCurrent: true});
}

/**
 * Rebuild and warm the current population after a substantial time jump.
 */
function handleTimeSensitivityWarmupRequested() {
  void renderConfiguredSceneCritters({invalidateCurrent: true});
}

/**
 * Handle Foundry's canvasTearDown hook.
 */
function handleCanvasTearDown() {
  handleCanvasTearDownController(
    createSceneControllerServices()
  );
}

/**
 * Handle deletion of the currently displayed Scene.
 *
 * @param {object} scene - Deleted Foundry Scene document.
 */
function handleDeleteScene(
  scene
) {
  handleDeleteSceneController(
    scene,
    createSceneControllerServices()
  );
}

/**
 * Rebuild an enabled population after this client changes its local population
 * cap.
 *
 * @param {number} maximumCritters - New normalised client limit.
 */
function handleMaximumCrittersChanged(
  maximumCritters
) {
  handleMaximumCrittersChangedController(
    maximumCritters,
    createSceneControllerServices()
  );
}

/**
 * Rebuild the active population after an authoritative destructive reset.
 *
 * @param {object} reset - Authoritative reset metadata.
 */
function handleSquashingResetReceived(
  reset
) {
  handleSquashingResetReceivedController(
    reset,
    createSceneControllerServices()
  );
}

/**
 * Create services used by the Scene hook controller.
 *
 * @returns {object} Scene controller services.
 */
function createSceneControllerServices() {
  return {
    destroyCritterPopulation,
    destroyDebugOverlaySafely,
    installRuntimeWallGeometryRebuildHook,
    renderConfiguredSceneCritters: () => renderConfiguredSceneCritters({invalidateCurrent: true}),
    requestLifecycleStateForScene,
    scheduleAuthorityReconciliation
  };
}

/**
 * Handle creation of an active Scene RegionDocument.
 *
 * Region restrictions are Scene-owned spatial rules. Creating a Region can add
 * new allowed or forbidden habitat, so an active Region-restricted population
 * must be rebuilt even when the Region has no Ambient Critters tags yet.
 *
 * @param {object} regionDocument - Created RegionDocument.
 */
function handleRegionCreated(
  regionDocument
) {
  handleRegionCreatedController(
    regionDocument,
    createRegionControllerServices()
  );
}

/**
 * Handle RegionDocument updates that may affect Region restrictions.
 *
 * Tag changes, shape changes, and level/elevation changes can all alter the
 * current Region restriction index. The rebuild is intentionally conservative
 * while restrictions are active so moving or resizing a forbidden Region takes
 * effect without requiring a manual refresh.
 *
 * @param {object} regionDocument - Updated RegionDocument.
 * @param {object} changed - Differential Region update data.
 */
function handleRegionUpdated(
  regionDocument,
  changed
) {
  handleRegionUpdatedController(
    regionDocument,
    changed,
    createRegionControllerServices()
  );
}

/**
 * Handle deletion of an active Scene RegionDocument.
 *
 * @param {object} regionDocument - Deleted RegionDocument.
 */
function handleRegionDeleted(
  regionDocument
) {
  handleRegionDeletedController(
    regionDocument,
    createRegionControllerServices()
  );
}

/**
 * Create services used by the Region hook controller.
 *
 * @returns {object} Region controller services.
 */
function createRegionControllerServices() {
  return {
    clearRegionOcclusionShapeCache,
    renderConfiguredSceneCritters: () => renderConfiguredSceneCritters({invalidateCurrent: true})
  };
}

/**
 * Handle creation of an active Scene WallDocument.
 *
 * @param {object} wallDocument - Created WallDocument.
 */
function handleWallCreated(
  wallDocument
) {
  handleWallCreatedController(
    wallDocument,
    createWallNavigationServices()
  );
}

/**
 * Handle WallDocument changes that may alter the active wall snapshot.
 *
 * @param {object} wallDocument - Updated WallDocument.
 * @param {object} changed - Differential Wall update data.
 */
function handleWallUpdated(
  wallDocument,
  changed
) {
  handleWallUpdatedController(
    wallDocument,
    changed,
    createWallNavigationServices()
  );
}

/**
 * Handle deletion of an active Scene WallDocument.
 *
 * @param {object} wallDocument - Deleted WallDocument.
 */
function handleWallDeleted(
  wallDocument
) {
  handleWallDeletedController(
    wallDocument,
    createWallNavigationServices()
  );
}

/**
 * Create services used by the wall navigation controller.
 *
 * @returns {object} Wall navigation services.
 */
function createWallNavigationServices() {
  return {
    invalidateWallSnapshotBuild,
    updateActiveSceneWallSnapshot:(changes,reason)=>updateActiveSceneWallSnapshot(changes,reason,{refreshDebugOverlaySafely}),
    clearRuntimeWallSnapshot,

    isRenderInProgress:
      () => renderConfiguredSceneCrittersInProgress,

    rebuildActiveSceneWallSnapshot,

    refreshDebugOverlaySafely
  };
}

/**
 * Rebuild the active Scene wall snapshot in runtime.
 *
 * @param {string} reason - Diagnostic rebuild reason.
 * @returns {ReadonlyArray<Readonly<object>>} Stored movement wall segments.
 */
function rebuildActiveSceneWallSnapshot(
  reason
) {
  return rebuildActiveSceneWallSnapshotCooperatively(
    reason,
    {
      refreshDebugOverlaySafely
    }
  );
}

/**
 * Clear blocking and vision-wall runtime snapshots.
 */
function clearRuntimeWallSnapshot() {
  clearRuntimeWallSnapshotController({
    refreshDebugOverlaySafely
  });
}

/**
 * Install a runtime-owned diagnostic wall geometry rebuild hook.
 *
 * @param {object|null} [runtime=null] - Runtime or null to resolve it.
 * @returns {boolean} True when the hook is available.
 */
function installRuntimeWallGeometryRebuildHook(
  runtime = null
) {
  return installRuntimeWallGeometryRebuildHookController(
    runtime,
    {
      refreshDebugOverlaySafely
    }
  );
}



