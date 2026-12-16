// Purpose: Coordinate panic movement, Region recovery and wall-follow fallback.

import {
  getPositiveConfigurationNumber,
  normaliseRotation,
  resolveBaseMovementSpeed,
  normalisePositiveNumber,
  resolveBaseTurnRate
} from "./cockroachUtilities.js";

import {
  COCKROACH_CONFIG,
  COCKROACH_VISUAL_STATES
} from "./cockroachDefinition.js";

import {
  createCockroachMovementStart,
  setCockroachCyclingVisualState,
  applyCockroachMovementVisualState
} from "./cockroachMovementVisualState.js";

import {
  writeCockroachMovementDebugState
} from "./cockroachDebugDiagnostics.js";

import {
  createCockroachMovementConfiguration,
  createMovementContext,
  runMovementWithTemporaryValues
} from "./cockroachMovementContext.js";

import {
  isMovementBlockedByRegion,
  isMovementBlockedByWall
} from "./cockroachMovementValues.js";

import {
  handleCockroachSkitterRegionBlock
} from "./cockroachRegionRecovery.js";

import {
  writeCockroachWallFollowDebugState,
  recordCockroachPanicWallContact,
  shouldSuppressWallFollowForSourceHarbourage,
  isSkitterWallFollowEnabled,
  resolveWallFollowRotation,
  resolveSkitterWallFollowSpeedMultiplier,
  createWallFollowMovementContext
} from "./cockroachWallFollowMovement.js";

/**
 * Move a cockroach away from the current remembered threat.
 *
 * Panic skittering is deliberately not calm movement. It snaps to the flee
 * direction, moves in the same tick, and if a blocking wall is hit it records
 * the wall contact for harbourage hiding or immediately tries to slide along
 * the safest wall tangent. Ordinary loiter and harbourage-return movement keep
 * their slower steering behaviour elsewhere.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Movement result.
 */
export function updateCockroachSkitterMovement(
  critter,
  updateContext
) {
  const turnRateMultiplier =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceTurnRateMultiplier",
      COCKROACH_CONFIG.avoidanceTurnRateMultiplier
    );

  const fleeDirection =
    normaliseRotation(
      critter.cockroachAvoidanceDirection
    );

  critter.rotation =
    fleeDirection;

  critter.cockroachAvoidanceDirection =
    fleeDirection;

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;

  const movementStart =
    createCockroachMovementStart(
      critter
    );

  setCockroachCyclingVisualState(
    critter,
    COCKROACH_VISUAL_STATES.MOVING
  );

  writeCockroachMovementDebugState(
    critter,
    updateContext,
    "skitter"
  );

  const skitterSpeed =
    resolveBaseMovementSpeed(
      critter,
      updateContext.preset
    ) *
    normalisePositiveNumber(
      critter.cockroachSkitterSpeedMultiplier,
      1
    );

  const skitterTurnRate =
    resolveBaseTurnRate(
      critter,
      updateContext.preset
    ) *
    turnRateMultiplier;

  const movementConfiguration =
    createCockroachMovementConfiguration({
      updateContext,
      movingMode:
        "skitter"
    });

  const movementContext =
    createMovementContext(
      updateContext
    );

  const firstMovementResult =
    runMovementWithTemporaryValues({
      critter,
      currentSpeed:
        skitterSpeed,
      currentTurnRate:
        skitterTurnRate,
      movementConfiguration,
      movementContext
    });

  if (
    isMovementBlockedByRegion(
      firstMovementResult
    )
  ) {
    return handleCockroachSkitterRegionBlock({
      critter,
      updateContext,
      movementResult:
        firstMovementResult,
      movementStart,
      skitterSpeed,
      skitterTurnRate,
      movementConfiguration,
      movementContext,
      reason:
        "skitter-region-blocked"
    });
  }

  if (
    isMovementBlockedByWall(
      firstMovementResult
    ) !==
      true
  ) {
    writeCockroachWallFollowDebugState({
      critter,
      updateContext,
      active:
        false,
      reason:
        "clear",
      movementResult:
        firstMovementResult
    });

    return applyCockroachMovementVisualState({
      critter,
      updateContext,
      movementResult:
        firstMovementResult,
      movementStart,
      visualState:
        COCKROACH_VISUAL_STATES.MOVING
    });
  }

  recordCockroachPanicWallContact({
    critter,
    updateContext,
    movementResult:
      firstMovementResult,
    reason:
      "skitter-blocked"
  });

  if (
    shouldSuppressWallFollowForSourceHarbourage(
      critter,
      firstMovementResult
    )
  ) {
    writeCockroachWallFollowDebugState({
      critter,
      updateContext,
      active:
        false,
      reason:
        "source-harbourage-contact",
      movementResult:
        firstMovementResult
    });

    return applyCockroachMovementVisualState({
      critter,
      updateContext,
      movementResult:
        firstMovementResult,
      movementStart,
      visualState:
        COCKROACH_VISUAL_STATES.MOVING
    });
  }

  if (
    isSkitterWallFollowEnabled(
      updateContext
    ) !==
      true
  ) {
    writeCockroachWallFollowDebugState({
      critter,
      updateContext,
      active:
        false,
      reason:
        "disabled",
      movementResult:
        firstMovementResult
    });

    return applyCockroachMovementVisualState({
      critter,
      updateContext,
      movementResult:
        firstMovementResult,
      movementStart,
      visualState:
        COCKROACH_VISUAL_STATES.MOVING
    });
  }

  const wallFollowRotation =
    resolveWallFollowRotation(
      firstMovementResult,
      fleeDirection
    );

  if (
    wallFollowRotation ===
      null
  ) {
    writeCockroachWallFollowDebugState({
      critter,
      updateContext,
      active:
        false,
      reason:
        "missing-wall-tangent",
      movementResult:
        firstMovementResult
    });

    return applyCockroachMovementVisualState({
      critter,
      updateContext,
      movementResult:
        firstMovementResult,
      movementStart,
      visualState:
        COCKROACH_VISUAL_STATES.MOVING
    });
  }

  critter.rotation =
    wallFollowRotation;

  critter.cockroachAvoidanceDirection =
    wallFollowRotation;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;

  writeCockroachWallFollowDebugState({
    critter,
    updateContext,
    active:
      true,
    reason:
      "follow-tangent",
    movementResult:
      firstMovementResult,
    wallFollowRotation
  });

  writeCockroachMovementDebugState(
    critter,
    updateContext,
    "skitter-wall-follow"
  );

  const wallFollowMovementResult =
    runMovementWithTemporaryValues({
      critter,
      currentSpeed:
        skitterSpeed *
        resolveSkitterWallFollowSpeedMultiplier(
          updateContext
        ),
      currentTurnRate:
        skitterTurnRate,
      movementConfiguration,
      movementContext:
        createWallFollowMovementContext(
          updateContext,
          firstMovementResult
        )
    });

  if (
    isMovementBlockedByRegion(
      wallFollowMovementResult
    )
  ) {
    return handleCockroachSkitterRegionBlock({
      critter,
      updateContext,
      movementResult:
        wallFollowMovementResult,
      movementStart,
      skitterSpeed,
      skitterTurnRate,
      movementConfiguration,
      movementContext,
      reason:
        "skitter-wall-follow-region-blocked"
    });
  }

  if (
    isMovementBlockedByWall(
      wallFollowMovementResult
    )
  ) {
    recordCockroachPanicWallContact({
      critter,
      updateContext,
      movementResult:
        wallFollowMovementResult,
      reason:
        "skitter-wall-follow-blocked"
    });
  }

  return applyCockroachMovementVisualState({
    critter,
    updateContext,
    movementResult:
      wallFollowMovementResult,
    movementStart,
    visualState:
      COCKROACH_VISUAL_STATES.MOVING
  });
}
