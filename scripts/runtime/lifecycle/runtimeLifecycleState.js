// scripts/runtime/lifecycle/runtimeLifecycleState.js

/**
 * Purpose
 *
 * This module defines the plain mutation helpers used by
 * RuntimeLifecycleService. The service owns access to runtime generation
 * guards, asset-cache handles, and Scene lifecycle references, while this file
 * remains the low-level state update layer below that boundary.
 */

/**
 * Advance and return the runtime generation identifier.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {number} New generation identifier.
 */
export function advanceRuntimeGenerationForRuntime(
  currentRuntime
) {
  currentRuntime.generationId +=
    1;

  return currentRuntime.generationId;
}

/**
 * Determine whether captured async work still belongs to the active runtime.
 *
 * @param {object|null} currentRuntime - Runtime to inspect.
 * @param {number} generationId - Captured runtime generation.
 * @param {string|null} sceneId - Captured Scene identifier.
 * @returns {boolean} True when the operation is still current.
 */
export function isRuntimeGenerationCurrentForRuntime(
  currentRuntime,
  generationId,
  sceneId
) {
  if (!currentRuntime) {
    return false;
  }

  return (
    currentRuntime.generationId ===
      generationId &&
    currentRuntime.sceneId ===
      sceneId
  );
}

/**
 * Clear all cached asset references.
 *
 * @param {object} currentRuntime - Runtime to update.
 */
export function clearRuntimeAssetCacheState(
  currentRuntime
) {
  currentRuntime.textures.clear();
  currentRuntime.frames.clear();
}

/**
 * Clear plain Scene-specific renderer and population references.
 *
 * Texture and frame caches are deliberately preserved. Squashing, trail
 * ecology, wall geometry, active Scene configuration, and debug overlay state
 * have their own services, coordinated by AmbientCrittersRuntime.resetState().
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {string|null} Previous Scene identifier, if one was active.
 */
export function clearSceneRuntimeLifecycleState(
  currentRuntime
) {
  const previousSceneId =
    typeof currentRuntime.sceneId ===
      "string" &&
    currentRuntime.sceneId.length >
      0
      ? currentRuntime.sceneId
      : null;

  currentRuntime.running =
    false;

  currentRuntime.sceneId =
    null;

  delete currentRuntime.container;

  currentRuntime.renderLayerContainers =
    Object.create(
      null
    );

  currentRuntime.tickerCallback =
    null;

  currentRuntime.textureRefreshRequested =
    false;

  currentRuntime.critters =
    [];

  currentRuntime.trails =
    [];

  delete currentRuntime.population;

  if (
    currentRuntime.populations instanceof
      Map
  ) {
    currentRuntime.populations.clear();
  } else {
    currentRuntime.populations =
      new Map();
  }

  return previousSceneId;
}
