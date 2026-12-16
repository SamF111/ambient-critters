// scripts/rendering/renderer/critter/respawnRollback.js

/**
 * Purpose
 *
 * This renderer helper snapshots and restores the generic parts of one
 * rendered critter before a respawn reset mutates it. It keeps rollback logic
 * beside renderer state helpers instead of forcing respawn application to pass
 * previous lifecycle, movement, scale, durability, and death values around.
 */

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  applyDeathRecordToCritter,
  CRITTER_LIFECYCLE_STATES,
  validateLifecycleNumber
} from "../../../critterState/critterLifecycle.js";

import {
  initialiseRenderedDeathState
} from "./deathState.js";

import {
  normaliseSquishProgress
} from "./squishProgress.js";

import {
  restoreCritterScaleState,
  snapshotCritterScaleState
} from "./scaleStateSnapshot.js";

import {
  restoreCritterMovementVariationState,
  snapshotCritterMovementVariationState
} from "./movementVariationSnapshot.js";

/**
 * Snapshot mutable generic state before applying a respawn reset.
 *
 * @param {object} options - Snapshot values.
 * @returns {Readonly<object>} Previous generic critter state.
 */
export function snapshotRenderedCritterRespawnState({
  critter,
  critterType,
  preset
}) {
  return Object.freeze({
    scaleState:
      snapshotCritterScaleState(
        critter
      ),

    movementVariationState:
      snapshotCritterMovementVariationState(
        critter
      ),

    lifecycle:
      validateLifecycleNumber(
        critter.lifecycle ??
        0,
        "critter.lifecycle"
      ),

    respawnSeed:
      critter.respawnSeed ??
      null,

    squishProgress:
      normaliseSquishProgress({
        value:
          critter.squishProgress ??
          0,

        threshold:
          critterType.getSquishThreshold(
            preset
          ),

        contextLabel:
          `Critter "${critter.id}" previous squish progress`
      }),

    deathRecord:
      critter.deathRecord ??
      null
  });
}

/**
 * Restore generic state after a respawn reset fails.
 *
 * @param {object} options - Rollback values.
 */
export function restoreRenderedCritterRespawnState({
  critter,
  previousState
}) {
  restoreCritterScaleState(
    critter,
    previousState.scaleState
  );

  restoreCritterMovementVariationState(
    critter,
    previousState.movementVariationState
  );

  critter.lifecycle =
    previousState.lifecycle;

  critter.respawnSeed =
    previousState.respawnSeed;

  critter.squishProgress =
    previousState.squishProgress;

  critter.deathRecord =
    previousState.deathRecord;

  if (previousState.deathRecord) {
    restoreRenderedCritterDeathState(
      critter,
      previousState.deathRecord
    );
  }
}

/**
 * Restore the visible death state for a previously dead critter.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} deathRecord - Previous death record.
 */
function restoreRenderedCritterDeathState(
  critter,
  deathRecord
) {
  try {
    const currentTime =
      Date.now();

    applyDeathRecordToCritter(
      critter,
      deathRecord,
      currentTime
    );

    initialiseRenderedDeathState(
      critter,
      currentTime
    );
  } catch (error) {
    critter.lifecycleState =
      CRITTER_LIFECYCLE_STATES.FADING;

    critter.deathFadeAlpha =
      0;

    critter.motionSuppressed =
      true;

    critter.behaviourSuppressed =
      true;

    critter.squashable =
      false;

    reportDiagnostic({
      code:
        "rendering.respawn.previous-death-state-restore-failed",
      severity:
        "warn",
      message:
        "The previous death state could not be restored after a failed respawn.",
      context: {
        critterId:
          critter?.id ?? null,
        sceneId:
          deathRecord?.sceneId ?? null,
        lifecycle:
          deathRecord?.lifecycle ?? null
      },
      nextAction:
        "Reload the Scene if the failed respawn rollback leaves the local critter in an inconsistent death state.",
      error
    });
  }
}
