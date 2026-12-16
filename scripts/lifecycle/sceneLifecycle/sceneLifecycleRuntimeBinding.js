// scripts/lifecycle/sceneLifecycle/sceneLifecycleRuntimeBinding.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  getAmbientCrittersRuntime
} from "../../runtime/runtimeRegistry.js";

import {
  advanceRuntimeGeneration,
  isRuntimeGenerationCurrent
} from "../../runtime/lifecycle/runtimeLifecycleApi.js";

/**
 * Return the current runtime through runtimeRegistry.js.
 *
 * Lifecycle boundary helpers use the registry and composed runtime services
 * to coordinate Scene configuration, generations, and wall snapshots.
 *
 * @returns {object|null} Ambient Critters runtime or null.
 */
export function getRuntime() {
  return getAmbientCrittersRuntime();
}

/**
 * Return the initialised runtime or throw a clear development error.
 *
 * @returns {object} Ambient Critters runtime.
 */
export function requireRuntime() {
  const runtime =
    getRuntime();

  if (runtime) {
    return runtime;
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime has not been initialised.`
  );
}

/**
 * Advance the runtime generation through the runtime owner.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {number|string|null} New generation identifier.
 */
export function advanceRuntime(
  runtime
) {
  if (!runtime) {
    throw new Error(
      `${MODULE_TITLE} | Runtime has not been initialised.`
    );
  }

  if (
    typeof runtime.advanceGeneration ===
      "function"
  ) {
    return runtime.advanceGeneration();
  }

  return advanceRuntimeGeneration();
}

/**
 * Test whether an asynchronous lifecycle generation is still current.
 *
 * @param {object} runtime - Runtime owner.
 * @param {number|string|null} generationId - Generation identifier.
 * @param {string|null} sceneId - Scene identifier.
 * @returns {boolean} True when the generation is still current.
 */
export function isRuntimeGenerationStillCurrent(
  runtime,
  generationId,
  sceneId
) {
  if (!runtime || runtime !== getRuntime()) {
    return false;
  }

  if (
    runtime &&
    typeof runtime.isGenerationCurrent ===
      "function"
  ) {
    return runtime.isGenerationCurrent(
      generationId,
      sceneId
    ) ===
      true;
  }

  return isRuntimeGenerationCurrent(
    generationId,
    sceneId
  ) ===
    true;
}

/**
 * Reset runtime-owned mutable render state through the runtime owner.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object} [options={}] - Runtime reset options.
 */
export function resetRuntime(
  runtime,
  options = {}
) {
  if (
    runtime &&
    typeof runtime.resetState ===
      "function"
  ) {
    runtime.resetState(
      options
    );
  }
}

/**
 * Store the active Scene configuration through the runtime owner.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object} configurationState - Active Scene configuration state.
 */
export function setActiveRuntimeSceneConfiguration(
  runtime,
  configurationState
) {
  const service =
    resolveActiveSceneRuntimeService(
      runtime
    );

  if (
    typeof service?.storeConfiguration ===
      "function"
  ) {
    service.storeConfiguration(
      configurationState
    );
  }

  synchroniseRuntimeEcologySceneConfiguration(
    runtime,
    configurationState
  );
}

/**
 * Synchronise Scene-owned ecology configuration at the lifecycle boundary.
 *
 * The animation ticker updates ecology state, but it no longer rereads and
 * normalises Scene flags every render frame. Scene startup and configuration
 * rebuilds pass the already-resolved configuration into the ecology service.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object|null} configurationState - Active Scene configuration state.
 */
export function synchroniseRuntimeEcologySceneConfiguration(
  runtime,
  configurationState
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  const service =
    typeof runtime.getEcologyRuntimeService ===
      "function"
      ? runtime.getEcologyRuntimeService()
      : null;

  if (
    typeof service?.syncNaturalFoodSourcesFromSceneConfiguration !==
      "function"
  ) {
    return;
  }

  try {
    service.syncNaturalFoodSourcesFromSceneConfiguration({
      currentTime:
        Date.now(),

      sceneConfiguration:
        configurationState
    });
  } catch (error) {
    reportDiagnostic({
      code:
        "lifecycle.ecology-configuration-sync-failed",
      severity:
        "warn",
      message:
        "Scene ecology configuration could not be synchronised.",
      context: {
        sceneId:
          runtime?.sceneId ??
          configurationState?.configuration?.sceneId ??
          null,
        hasConfigurationState:
          Boolean(
            configurationState
          )
      },
      nextAction:
        "Check Scene natural-food configuration and ecology service state; critter rendering can continue without ecology sync.",
      error
    });
  }
}

/**
 * Clear active Scene configuration through the runtime owner.
 *
 * @param {object|null} runtime - Runtime owner.
 */
export function clearActiveRuntimeSceneConfiguration(
  runtime
) {
  const service =
    resolveActiveSceneRuntimeService(
      runtime
    );

  if (
    typeof service?.clear ===
      "function"
  ) {
    service.clear();
  }
}

/**
 * Resolve the runtime-owned active Scene service.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object|null} Active Scene runtime service or null.
 */
function resolveActiveSceneRuntimeService(
  runtime
) {
  if (
    runtime &&
    typeof runtime.getActiveSceneRuntimeService ===
      "function"
  ) {
    return runtime.getActiveSceneRuntimeService() ??
      null;
  }

  return null;
}

/**
 * Store blocking wall segments through the runtime owner.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @param {readonly object[]} wallSegments - Blocking wall segments.
 */
export function setRuntimeBlockingWallSegments(
  runtime,
  sceneId,
  wallSegments
) {
  const wallGeometryService =
    resolveRuntimeWallGeometryService(
      runtime
    );

  if (
    typeof wallGeometryService?.setSegments ===
      "function"
  ) {
    wallGeometryService.setSegments(
      sceneId,
      wallSegments
    );
  }
}

/**
 * Clear blocking wall segments through the runtime owner.
 *
 * @param {object|null} runtime - Runtime owner.
 */
export function clearRuntimeBlockingWallSegments(
  runtime
) {
  const wallGeometryService =
    resolveRuntimeWallGeometryService(
      runtime
    );

  if (
    typeof wallGeometryService?.clear ===
      "function"
  ) {
    wallGeometryService.clear();
  }

  const levelAwarenessService =
    resolveRuntimeLevelAwarenessService(
      runtime
    );

  if (
    typeof levelAwarenessService?.clearSceneState ===
      "function"
  ) {
    levelAwarenessService.clearSceneState();
  }
}

function resolveRuntimeWallGeometryService(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  return (
    typeof runtime.getWallGeometryService ===
      "function"
      ? runtime.getWallGeometryService()
      : runtime.wallGeometryService
  ) ?? null;
}

function resolveRuntimeLevelAwarenessService(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  return (
    typeof runtime.getLevelAwarenessService ===
      "function"
      ? runtime.getLevelAwarenessService()
      : runtime.levelAwarenessService
  ) ?? null;
}

