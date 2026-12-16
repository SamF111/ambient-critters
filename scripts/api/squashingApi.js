// scripts/api/squashingApi.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  calculateDeathFadeAlpha,
  createCritterDeathRecord,
  getCritterLifecycleState
} from "../critterState/critterLifecycle.js";

import {
  processExpiredCritterDeaths
} from "../critterState/critterRespawn.js";

import {
  requestResetSquashing
} from "../config/moduleSettings.js";

import {
  getAuthoritativeSquashingStatistics
} from "../records/squashingStatistics.js";

import {
  deepFreezeClone,
  normaliseNonNegativeInteger,
  requireIdentifier,
  validateRuntime
} from "./publicData.js";

import {
  requireCurrentUserIsAuthoritativeGM,
  requireCurrentUserIsGM,
  requireRuntime,
  resolveSceneId
} from "./foundryAccess.js";

import {
  getRuntimeAuthoritativeCritterDeathRecord,
  getRuntimeAuthoritativeCritterLifecycle,
  getRuntimeCritterLifecycleNumber,
  getRuntimeLocalCritterSquishProgressRecord,
  getRuntimeLocalSquashingSceneState,
  setRuntimeAuthoritativeCritterDeathRecord
} from "./squashingRuntimeAccess.js";

/**
 * Return locally synchronised active death records for one Scene.
 *
 * A Scene ID may be omitted to inspect the active runtime or canvas Scene.
 * Stored records are copied and enriched with their current timestamp-derived
 * lifecycle state and fade multiplier.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|null} sceneId - Scene ID or null.
 * @returns {readonly Readonly<object>[]} Frozen death-record snapshots.
 */
export function getPublicCritterDeathRecords(
  runtime,
  sceneId
) {
  validateRuntime(
    runtime
  );

  const validSceneId =
    resolveSceneId(
      runtime,
      sceneId
    );

  const sceneState =
    getRuntimeLocalSquashingSceneState(
      runtime,
      validSceneId
    );

  if (
    !sceneState ||
    !(sceneState.critterDeaths instanceof
      Map)
  ) {
    return Object.freeze(
      []
    );
  }

  const currentTime =
    Date.now();

  const deathRecords =
    Array.from(
      sceneState
        .critterDeaths
        .values(),
      (
        deathRecord
      ) =>
        deepFreezeClone({
          ...deathRecord,

          lifecycleState:
            getCritterLifecycleState(
              deathRecord,
              currentTime
            ),

          fadeAlpha:
            calculateDeathFadeAlpha(
              deathRecord,
              currentTime
            )
        })
    )
      .sort(
        (
          firstRecord,
          secondRecord
        ) =>
          firstRecord
            .critterId
            .localeCompare(
              secondRecord.critterId
            )
      );

  return Object.freeze(
    deathRecords
  );
}

/**
 * Return the locally synchronised lifecycle number for one stable slot.
 *
 * Missing lifecycle entries represent lifecycle zero.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|null} sceneId - Scene ID or null.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {number} Local lifecycle number.
 */
export function getPublicCritterLifecycle(
  runtime,
  sceneId,
  critterId
) {
  validateRuntime(
    runtime
  );

  const validSceneId =
    resolveSceneId(
      runtime,
      sceneId
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  return getRuntimeCritterLifecycleNumber(
    runtime,
    validSceneId,
    validCritterId
  );
}

/**
 * Return locally synchronised durability progress for one stable slot.
 *
 * Missing or stale progress records represent zero.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|null} sceneId - Scene ID or null.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {number} Non-negative durability progress.
 */
export function getPublicCritterSquishProgress(
  runtime,
  sceneId,
  critterId
) {
  validateRuntime(
    runtime
  );

  const validSceneId =
    resolveSceneId(
      runtime,
      sceneId
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const progressRecord =
    getRuntimeLocalCritterSquishProgressRecord(
      runtime,
      validSceneId,
      validCritterId
    );

  if (!progressRecord) {
    return 0;
  }

  return normaliseNonNegativeInteger(
    progressRecord.progress
  );
}

/**
 * Return a read-only authoritative cumulative fatal-squash statistics
 * snapshot.
 *
 * The statistics module returns null when this client is not the elected
 * authoritative active GM.
 *
 * @returns {Readonly<object>|null} Frozen statistics snapshot or null.
 */
export function getPublicSquashingStatistics() {
  const statistics =
    getAuthoritativeSquashingStatistics();

  if (!statistics) {
    return null;
  }

  return deepFreezeClone(
    statistics
  );
}

/**
 * Force one active authoritative death record to respawn immediately.
 *
 * This is a GM-only debugging and administrative operation. It reuses the
 * ordinary authoritative respawn commit path and does not create a separate
 * socket protocol.
 *
 * A Scene does not need to be displayed or have a local sprite. Authoritative
 * lifecycle state may advance without forcing the Scene to render.
 *
 * @param {string|null} sceneId - Scene ID or null for the active Scene.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {Promise<Readonly<object>>} Manual respawn result.
 */
export async function requestManualCritterRespawn(
  sceneId,
  critterId
) {
  requireCurrentUserIsGM();
  requireCurrentUserIsAuthoritativeGM();

  const runtime =
    requireRuntime();

  const validSceneId =
    resolveSceneId(
      runtime,
      sceneId
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const deathRecord =
    getRuntimeAuthoritativeCritterDeathRecord(
      runtime,
      validSceneId,
      validCritterId
    );

  if (!deathRecord) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${validCritterId}" has no active authoritative death record on Scene "${validSceneId}".`
    );
  }

  const authoritativeLifecycle =
    getRuntimeAuthoritativeCritterLifecycle(
      runtime,
      validSceneId,
      validCritterId
    );

  if (
    authoritativeLifecycle !==
    deathRecord.lifecycle
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${validCritterId}" death lifecycle ${deathRecord.lifecycle} does not match authoritative lifecycle ${authoritativeLifecycle}.`
    );
  }

  const forcedRespawnAt =
    Math.max(
      Date.now(),
      Number(
        deathRecord.squashedAt
      ) ||
      0
    );

  const expiredDeathRecord =
    createCritterDeathRecord({
      sceneId:
        deathRecord.sceneId,

      critterId:
        deathRecord.critterId,

      typeId:
        deathRecord.typeId,

      presetId:
        deathRecord.presetId,

      variantId:
        deathRecord.variantId,

      lifecycle:
        deathRecord.lifecycle,

      deathX:
        deathRecord.deathX,

      deathY:
        deathRecord.deathY,

      deathFrameIndex:
        deathRecord.deathFrameIndex,

      squashedAt:
        deathRecord.squashedAt,

      holdUntil:
        forcedRespawnAt,

      fadeUntil:
        forcedRespawnAt,

      tokenId:
        deathRecord.tokenId,

      requestingUserId:
        deathRecord.requestingUserId,

      requestId:
        deathRecord.requestId
    });

  setRuntimeAuthoritativeCritterDeathRecord(
    runtime,
    validSceneId,
    expiredDeathRecord
  );

  let respawnSucceeded = false;

  try {
    processExpiredCritterDeaths(
      forcedRespawnAt
    );

    const remainingDeathRecord =
      getRuntimeAuthoritativeCritterDeathRecord(
        runtime,
        validSceneId,
        validCritterId
      );

    const nextLifecycle =
      getRuntimeAuthoritativeCritterLifecycle(
        runtime,
        validSceneId,
        validCritterId
      );

    respawnSucceeded =
      !remainingDeathRecord &&
      nextLifecycle ===
        authoritativeLifecycle +
        1;

    if (!respawnSucceeded) {
      throw new Error(
        `${MODULE_TITLE} | Manual respawn processing did not complete for "${validCritterId}".`
      );
    }

    return deepFreezeClone({
      sceneId:
        validSceneId,

      critterId:
        validCritterId,

      previousLifecycle:
        authoritativeLifecycle,

      lifecycle:
        nextLifecycle,

      respawnedAt:
        forcedRespawnAt,

      statisticsChanged:
        false
    });
  } finally {
    if (!respawnSucceeded) {
      const pendingDeathRecord =
        getRuntimeAuthoritativeCritterDeathRecord(
          runtime,
          validSceneId,
          validCritterId
        );

      // The service copies flat, immutable death records. Restore only
      // unchanged staged values and lifecycle; preserve later state changes.
      if (
        pendingDeathRecord &&
        Object.entries(expiredDeathRecord).every(
          ([key, value]) => pendingDeathRecord[key] === value
        ) &&
        getRuntimeAuthoritativeCritterLifecycle(
          runtime,
          validSceneId,
          validCritterId
        ) === authoritativeLifecycle
      ) {
        setRuntimeAuthoritativeCritterDeathRecord(
          runtime,
          validSceneId,
          deathRecord
        );
      }
    }
  }
}

/**
 * Request the protected destructive World squashing reset.
 *
 * @returns {Promise<boolean>} True after the reset request is submitted.
 */
export async function requestPublicSquashingReset() {
  requireCurrentUserIsGM();

  await requestResetSquashing();

  return true;
}
