// Purpose: Recover blocked panic motion toward allowed Region positions and suppress repeated threats.

import {
  normaliseNonNegativeNumber,
  normaliseRotation,
  sampleRange,
  getRandomFunction
} from "./cockroachUtilities.js";

import {
  writeCockroachWallFollowDebugState
} from "./cockroachWallFollowMovement.js";

import {
  writeCockroachMovementDebugState
} from "./cockroachDebugDiagnostics.js";

import {
  runMovementWithTemporaryValues
} from "./cockroachMovementContext.js";

import {
  DEFAULT_REGION_SKITTER_RECOVERY_SPEED_MULTIPLIER,
  DEFAULT_REGION_SKITTER_SUPPRESSION_RANGE_MS
} from "./cockroachMovementConstants.js";

import {
  applyCockroachMovementVisualState
} from "./cockroachMovementVisualState.js";

import {
  COCKROACH_VISUAL_STATES
} from "./cockroachDefinition.js";

import {
  resolveCockroachCurrentTimeMs
} from "./cockroachMovementValues.js";

/**
 * Recover a panic skitter that attempted to leave the active Region.
 *
 * The original flee vector can be correct for token avoidance but impossible
 * under a small habitat Region. This converts the blocked tick into one inward
 * recovery step and briefly suppresses threat reacquisition so the cockroach
 * does not immediately choose the same invalid flee vector again.
 *
 * @param {object} options - Recovery options.
 * @returns {Readonly<object>} Movement result.
 */
export function handleCockroachSkitterRegionBlock({
  critter,
  updateContext,
  movementResult,
  movementStart,
  skitterSpeed,
  skitterTurnRate,
  movementConfiguration,
  movementContext,
  reason
}) {
  const escapeRotation =
    resolveCockroachRegionEscapeRotation({
      critter,
      updateContext,
      movementContext,
      movementResult
    });

  suppressCockroachRegionBoundaryThreat({
    critter,
    updateContext
  });

  critter.cockroachAvoidanceRemainingMs =
    0;

  critter.cockroachAvoidanceIntensity =
    0;

  critter.cockroachSkitterSpeedMultiplier =
    1;

  critter.cockroachAvoidanceDirection =
    escapeRotation;

  critter.rotation =
    escapeRotation;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  critter.cockroachLoiterMode =
    "burst";

  critter.cockroachLoiterRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachLoiterRemainingMs,
        0
      ),
      updateContext.deltaMS *
        4
    );

  writeCockroachWallFollowDebugState({
    critter,
    updateContext,
    active:
      false,
    reason,
    movementResult
  });

  writeCockroachMovementDebugState(
    critter,
    updateContext,
    "skitter-region-recovery"
  );

  const recoveryMovementResult =
    runMovementWithTemporaryValues({
      critter,
      currentSpeed:
        skitterSpeed *
        DEFAULT_REGION_SKITTER_RECOVERY_SPEED_MULTIPLIER,
      currentTurnRate:
        skitterTurnRate,
      movementConfiguration,
      movementContext
    });

  return applyCockroachMovementVisualState({
    critter,
    updateContext,
    movementResult:
      recoveryMovementResult ??
      movementResult,
    movementStart,
    visualState:
      COCKROACH_VISUAL_STATES.MOVING
  });
}

/**
 * Resolve an inward heading after a Region boundary skitter block.
 *
 * @param {object} options - Rotation options.
 * @returns {number} Escape rotation.
 */
function resolveCockroachRegionEscapeRotation({
  critter,
  updateContext,
  movementContext,
  movementResult
}) {
  const sampledPoint =
    sampleCockroachAllowedRegionPoint({
      critter,
      updateContext,
      movementContext
    });

  if (
    sampledPoint &&
    Number.isFinite(
      sampledPoint.x
    ) &&
    Number.isFinite(
      sampledPoint.y
    ) &&
    Math.hypot(
      sampledPoint.x -
        critter.x,
      sampledPoint.y -
        critter.y
    ) >
      1
  ) {
    return normaliseRotation(
      Math.atan2(
        sampledPoint.y -
          critter.y,
        sampledPoint.x -
          critter.x
      )
    );
  }

  const candidates = [
    movementResult?.rotation,
    movementResult?.regionAvoidanceRotation,
    movementResult?.incomingRotation,
    movementResult?.approachRotation,
    critter.rotation +
      Math.PI
  ];

  for (
    const candidate of
    candidates
  ) {
    const numericCandidate =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericCandidate
      )
    ) {
      return normaliseRotation(
        numericCandidate
      );
    }
  }

  return normaliseRotation(
    critter.rotation +
      Math.PI
  );
}

/**
 * Sample a point inside the active Region restriction, when available.
 *
 * @param {object} options - Sampling options.
 * @returns {{x:number,y:number}|null} Allowed point or null.
 */
function sampleCockroachAllowedRegionPoint({
  critter,
  updateContext,
  movementContext
}) {
  const options = {
    random:
      typeof critter?.random ===
        "function"
        ? critter.random
        : Math.random,
    sceneRect:
      updateContext.sceneRect,
    maximumAttempts:
      32
  };

  if (
    typeof movementContext?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return movementContext.sampleAllowedRegionPoint(
      options
    );
  }

  if (
    typeof movementContext?.environment?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return movementContext.environment.sampleAllowedRegionPoint(
      options
    );
  }

  if (
    typeof updateContext?.environment?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return updateContext.environment.sampleAllowedRegionPoint(
      options
    );
  }

  return null;
}

/**
 * Briefly suppress token-threat reacquisition after a Region boundary block.
 *
 * @param {object} options - Suppression options.
 */
function suppressCockroachRegionBoundaryThreat({
  critter,
  updateContext
}) {
  const durationMs =
    sampleRange(
      DEFAULT_REGION_SKITTER_SUPPRESSION_RANGE_MS,
      getRandomFunction(
        critter.random
      )
    );

  const currentTimeMs =
    resolveCockroachCurrentTimeMs(
      updateContext
    );

  critter.cockroachRegionBoundaryThreatSuppressedUntilMs =
    currentTimeMs +
    durationMs;

  critter.cockroachRegionBoundaryThreatSuppressionDurationMs =
    durationMs;
}
