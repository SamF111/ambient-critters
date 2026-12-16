// scripts/rendering/renderer/critter/deathState.js

/**
 * Purpose
 *
 * This renderer helper applies local death lifecycle state to mutable critter
 * render state. It exists so generic state finalisation can create valid
 * living slots while this module owns death-record application, future-death
 * suppression, death alpha setup, and restoration of living render fields.
 */

import {
  applyDeathRecordToCritter,
  CRITTER_LIFECYCLE_STATES
} from "../../../critterState/critterLifecycle.js";

import {
  getAmbientCrittersRuntime
} from "../../../runtime/runtimeRegistry.js";

import {
  resolveBaseCritterAlpha
} from "./alphaState.js";

import {
  applyCritterSpriteState
} from "./spriteApplication.js";

/**
 * Apply the current locally synchronised lifecycle to one newly created slot.
 *
 * Durability progress has already been restored by population construction and
 * state finalisation. Active death records are applied afterwards, so a Scene
 * rebuild cannot briefly heal or reveal a partially damaged slot.
 *
 * @param {object} options - Lifecycle application values.
 */
export function applyLocalLifecycleToCreatedCritter({
  sceneId,
  critter,
  frames,
  currentTime
}) {
  const deathRecord =
    getLocalCritterDeathRecordForRenderer(
      sceneId,
      critter?.id
    );

  if (deathRecord) {
    const applied =
      applyDeathRecordToCritter(
        critter,
        deathRecord,
        currentTime
      );

    if (applied) {
      initialiseRenderedDeathState(
        critter,
        currentTime
      );
    } else if (
      Number(
        deathRecord.lifecycle
      ) >
      Number(
        critter.lifecycle
      )
    ) {
      applyFutureDeathRecordFallback(
        critter,
        deathRecord
      );
    }
  } else {
    clearRenderedDeathState(
      critter
    );
  }

  applyCritterSpriteState(
    critter,
    frames
  );
}

/**
 * Initialise generic local render fields for one active death record.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {number} currentTime - Current timestamp.
 */
export function initialiseRenderedDeathState(
  critter,
  currentTime
) {
  critter.deathStartAlpha =
    resolveBaseCritterAlpha(
      critter
    );

  critter.motionSuppressed =
    true;

  critter.behaviourSuppressed =
    true;

  critter.offscreenElapsedMs =
    0;

  critter.squashPending =
    false;

  critter.squashable =
    false;

  critter.deathExpired =
    Number.isFinite(
      Number(
        critter.deathRecord?.fadeUntil
      )
    ) &&
    currentTime >=
      Number(
        critter.deathRecord.fadeUntil
      );
}

/**
 * Restore generic living render fields.
 *
 * @param {object} critter - Mutable local critter state.
 */
export function clearRenderedDeathState(
  critter
) {
  critter.deathRecord =
    null;

  critter.lifecycleState =
    CRITTER_LIFECYCLE_STATES.ALIVE;

  critter.deathFadeAlpha =
    1;

  critter.deathExpired =
    false;

  critter.deathStartAlpha =
    null;

  critter.motionSuppressed =
    false;

  critter.behaviourSuppressed =
    false;

  critter.squashPending =
    false;

  critter.squashable =
    critter.critterType
      ?.configuration
      ?.squashable !==
    false;

  critter.offscreenElapsedMs =
    0;
}

/**
 * Read one local death record through the runtime-owned squashing state service.
 *
 * Renderer code is a visual consumer of local synchronised death state. It does
 * not own the low-level squashing Maps. The runtime's composed
 * SquashingRuntimeStateService supplies the local death records.
 *
 * @param {string|null} sceneId - Scene identifier.
 * @param {string|null} critterId - Critter identifier.
 * @returns {object|null} Local death record or null.
 */
function getLocalCritterDeathRecordForRenderer(
  sceneId,
  critterId
) {
  const normalisedSceneId =
    normaliseOptionalIdentifier(
      sceneId
    );

  const normalisedCritterId =
    normaliseOptionalIdentifier(
      critterId
    );

  if (
    !normalisedSceneId ||
    !normalisedCritterId
  ) {
    return null;
  }

  const squashingStateService =
    resolveSquashingStateServiceForRenderer();

  if (
    !squashingStateService ||
    typeof squashingStateService.getLocalCritterDeathRecord !==
      "function"
  ) {
    return null;
  }

  return squashingStateService.getLocalCritterDeathRecord(
    normalisedSceneId,
    normalisedCritterId
  ) ??
    null;
}

/**
 * Resolve the runtime-owned squashing state service for renderer reads.
 *
 * @returns {object|null} Squashing state service or null.
 */
function resolveSquashingStateServiceForRenderer() {
  const runtime =
    getAmbientCrittersRuntime();

  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  if (
    typeof runtime.getSquashingStateService ===
      "function"
  ) {
    const service =
      runtime.getSquashingStateService();

    if (
      service &&
      typeof service.getLocalCritterDeathRecord ===
        "function"
    ) {
      return service;
    }
  }

  return null;
}

/**
 * Hide a slot when a future death record outruns local lifecycle state.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} deathRecord - Future death record.
 */
function applyFutureDeathRecordFallback(
  critter,
  deathRecord
) {
  critter.lifecycleState =
    CRITTER_LIFECYCLE_STATES.DEAD_HOLD;

  critter.deathRecord =
    deathRecord;

  critter.motionSuppressed =
    true;

  critter.behaviourSuppressed =
    true;

  critter.deathFadeAlpha =
    0;

  critter.squashable =
    false;
}

/**
 * Normalise an optional persisted or runtime identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}
