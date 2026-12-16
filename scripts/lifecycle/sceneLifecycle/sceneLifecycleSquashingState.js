// scripts/lifecycle/sceneLifecycle/sceneLifecycleSquashingState.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  SQUASHING_SCENE_STATE_HOOK
} from "../../networking/socketController.js";

import {
  requireRuntime
} from "./sceneLifecycleRuntimeBinding.js";

/**
 * Clear active critter contacts for one Scene through the runtime owner.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 */
export function clearRuntimeContactsForScene(
  runtime,
  sceneId
) {
  const squashingService =
    resolveRuntimeSquashingStateService(
      runtime
    );

  if (
    squashingService &&
    typeof squashingService.clearActiveCritterContactsForScene ===
      "function"
  ) {
    squashingService.clearActiveCritterContactsForScene(
      sceneId
    );
    return;
  }

  throw new TypeError(
    `${MODULE_TITLE} | Runtime squashing state service cannot clear active critter contacts for Scene ${sceneId}.`
  );
}

/**
 * Return or create local squashing Scene state through the runtime owner.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @returns {object} Local squashing Scene state.
 */
export function getOrCreateRuntimeLocalSquashingSceneState(
  runtime,
  sceneId
) {
  const squashingService =
    resolveRuntimeSquashingStateService(
      runtime
    );

  if (
    squashingService &&
    typeof squashingService.getOrCreateLocalSquashingSceneState ===
      "function"
  ) {
    return squashingService.getOrCreateLocalSquashingSceneState(
      sceneId
    );
  }

  throw new TypeError(
    `${MODULE_TITLE} | Runtime squashing state service cannot return local squashing Scene state for Scene ${sceneId}.`
  );
}

/**
 * Re-emit the complete known local squashing Scene state after population
 * creation.
 *
 * @param {string} sceneId - Active Scene identifier.
 */
export function reapplyLocalSceneLifecycleState(
  sceneId
) {
  const runtime =
    requireRuntime();

  const localSceneState =
    getOrCreateRuntimeLocalSquashingSceneState(
      runtime,
      sceneId
    );

  globalThis.Hooks?.callAll?.(
    SQUASHING_SCENE_STATE_HOOK,
    {
      sceneId:
        localSceneState.sceneId,

      revision:
        localSceneState.revision,

      critterDeaths:
        new Map(
          localSceneState.critterDeaths
        ),

      critterLifecycles:
        new Map(
          localSceneState.critterLifecycles
        ),

      critterRespawnSeeds:
        new Map(
          localSceneState.critterRespawnSeeds
        ),

      critterSquishProgress:
        new Map(
          localSceneState.critterSquishProgress
        ),

      synchronised:
        localSceneState.synchronised ===
          true,

      synchronisedAt:
        localSceneState.lastSynchronisedAt
    }
  );
}

/**
 * Resolve the runtime-owned squashing state service used by lifecycle code.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object|null} Runtime squashing state service or null.
 */
function resolveRuntimeSquashingStateService(
  runtime
) {
  if (
    runtime &&
    typeof runtime.getSquashingStateService ===
      "function"
  ) {
    const service =
      runtime.getSquashingStateService();

    if (isSquashingRuntimeStateServiceCandidate(
      service
    )) {
      return service;
    }
  }

  return null;
}

/**
 * Determine whether a value exposes the squashing service surface required by
 * lifecycle code.
 *
 * @param {unknown} value - Candidate service.
 * @returns {boolean} True when the candidate can satisfy lifecycle calls.
 */
function isSquashingRuntimeStateServiceCandidate(
  value
) {
  return Boolean(
    value &&
      typeof value ===
        "object" &&
      (
        typeof value.clearActiveCritterContactsForScene ===
          "function" ||
        typeof value.getOrCreateLocalSquashingSceneState ===
          "function"
      )
  );
}
