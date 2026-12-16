// scripts/api/squashingRuntimeAccess.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Resolve the runtime-owned squashing state service.
 *
 * API code formats public snapshots, but squashing/lifecycle/death/progress
 * storage belongs to SquashingRuntimeStateService. The public API uses that
 * service to access local and authoritative state without owning the raw Maps.
 *
 * @param {object} runtime - Ambient Critters runtime owner.
 * @returns {object} Squashing runtime state service.
 */
export function requireRuntimeSquashingStateService(
  runtime
) {
  if (
    runtime &&
    typeof runtime.getSquashingStateService ===
      "function"
  ) {
    const service =
      runtime.getSquashingStateService();

    if (service) {
      return service;
    }
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime squashing state service is unavailable.`
  );
}

/**
 * Read local Scene squashing state through the runtime service.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @returns {object|null} Local Scene squashing state or null.
 */
export function getRuntimeLocalSquashingSceneState(
  runtime,
  sceneId
) {
  const squashing =
    requireRuntimeSquashingStateService(
      runtime
    );

  if (
    typeof squashing.getLocalSquashingSceneState ===
      "function"
  ) {
    return squashing.getLocalSquashingSceneState(
      sceneId
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime local squashing Scene state reader is unavailable.`
  );
}

/**
 * Read a local critter lifecycle through the runtime service.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {number} Lifecycle number.
 */
export function getRuntimeCritterLifecycleNumber(
  runtime,
  sceneId,
  critterId
) {
  const squashing =
    requireRuntimeSquashingStateService(
      runtime
    );

  if (
    typeof squashing.getLocalCritterLifecycle ===
      "function"
  ) {
    return squashing.getLocalCritterLifecycle(
      sceneId,
      critterId
    );
  }

  if (
    typeof squashing.getCritterLifecycle ===
      "function"
  ) {
    return squashing.getCritterLifecycle(
      sceneId,
      critterId,
      "local"
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime local critter lifecycle reader is unavailable.`
  );
}

/**
 * Read local squish progress through the runtime service.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {object|null} Squish-progress record or null.
 */
export function getRuntimeLocalCritterSquishProgressRecord(
  runtime,
  sceneId,
  critterId
) {
  const squashing =
    requireRuntimeSquashingStateService(
      runtime
    );

  if (
    typeof squashing.getLocalCritterSquishProgressRecord ===
      "function"
  ) {
    return squashing.getLocalCritterSquishProgressRecord(
      sceneId,
      critterId
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime local critter squish-progress reader is unavailable.`
  );
}

/**
 * Read an authoritative death record through the runtime service.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {object|null} Death record or null.
 */
export function getRuntimeAuthoritativeCritterDeathRecord(
  runtime,
  sceneId,
  critterId
) {
  const squashing =
    requireRuntimeSquashingStateService(
      runtime
    );

  if (
    typeof squashing.getAuthoritativeCritterDeathRecord ===
      "function"
  ) {
    return squashing.getAuthoritativeCritterDeathRecord(
      sceneId,
      critterId
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime authoritative death-record reader is unavailable.`
  );
}

/**
 * Read an authoritative lifecycle through the runtime service.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {number} Lifecycle number.
 */
export function getRuntimeAuthoritativeCritterLifecycle(
  runtime,
  sceneId,
  critterId
) {
  const squashing =
    requireRuntimeSquashingStateService(
      runtime
    );

  if (
    typeof squashing.getAuthoritativeCritterLifecycle ===
      "function"
  ) {
    return squashing.getAuthoritativeCritterLifecycle(
      sceneId,
      critterId
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime authoritative lifecycle reader is unavailable.`
  );
}

/**
 * Write an authoritative death record through the runtime service.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} sceneId - Scene identifier.
 * @param {object} deathRecord - Death record.
 * @returns {object|null} Stored record or null.
 */
export function setRuntimeAuthoritativeCritterDeathRecord(
  runtime,
  sceneId,
  deathRecord
) {
  const squashing =
    requireRuntimeSquashingStateService(
      runtime
    );

  if (
    typeof squashing.setAuthoritativeCritterDeathRecord ===
      "function"
  ) {
    return squashing.setAuthoritativeCritterDeathRecord(
      sceneId,
      deathRecord
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime authoritative death-record writer is unavailable.`
  );
}
