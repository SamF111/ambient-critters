// Purpose: Resolve panic wall contacts, tangents and remaining movement fractions.

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

import {
  getPositiveConfigurationNumber,
  normaliseRotation,
  shortestAngleDifference,
  clamp
} from "./cockroachUtilities.js";

import {
  DEFAULT_SKITTER_WALL_FOLLOW_SPEED_MULTIPLIER,
  DEFAULT_SKITTER_WALL_FOLLOW_FALLBACK_FRACTION,
  DEFAULT_SKITTER_WALL_FOLLOW_MINIMUM_REMAINING_FRACTION
} from "./cockroachMovementConstants.js";

import {
  isMovementBlockedByWall
} from "./cockroachMovementValues.js";

import {
  createMovementContext
} from "./cockroachMovementContext.js";

import {
  MOVEMENT_LOCAL_NAVIGATION_MODES
} from "../../../simulation/movement/movementConfiguration.js";

/**
 * Determine whether skitter wall-following is enabled.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {boolean} True when wall-following may run.
 */
export function isSkitterWallFollowEnabled(
  updateContext
) {
  const value =
    updateContext.preset?.skitterWallFollowEnabled ??
    COCKROACH_CONFIG.skitterWallFollowEnabled;

  return value !==
    false;
}

/**
 * Resolve the speed multiplier used by panic wall-following.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {number} Positive speed multiplier.
 */
export function resolveSkitterWallFollowSpeedMultiplier(
  updateContext
) {
  return getPositiveConfigurationNumber(
    updateContext.preset,
    "skitterWallFollowSpeedMultiplier",
    COCKROACH_CONFIG.skitterWallFollowSpeedMultiplier ??
      DEFAULT_SKITTER_WALL_FOLLOW_SPEED_MULTIPLIER
  );
}

/**
 * Determine whether a skitter block should be left for harbourage hiding.
 *
 * A cockroach that has just panicked into its own source wall should not slide
 * along that wall first. The hiding state machine gets the next tick to consume
 * the recorded wall-contact metadata and fade it out into harbourage.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} movementResult - First skitter movement result.
 * @returns {boolean} True when wall-following should be skipped.
 */
export function shouldSuppressWallFollowForSourceHarbourage(
  critter,
  movementResult
) {
  return isOwnHarbourageWallCollision(
    critter,
    movementResult
  );
}

/**
 * Record a panic wall contact for later hiding/debug behaviour.
 *
 * @param {object} options - Contact options.
 */
export function recordCockroachPanicWallContact({
  critter,
  updateContext,
  movementResult,
  reason
}) {
  const collisionPoint =
    resolveMovementCollisionPoint(
      movementResult,
      critter
    );

  const tangent =
    resolveWallTangentVector(
      movementResult
    );

  const blockedWallId =
    normaliseWallIdentifier(
      movementResult?.wallId ??
      movementResult?.wallSegment?.wallId ??
      movementResult?.wallSegment?.id
    );

  const sourceHarbourage =
    isOwnHarbourageWallCollision(
      critter,
      movementResult
    );

  critter.cockroachLastWallBlockAt =
    updateContext.currentTime;

  critter.cockroachLastBlockedWallId =
    blockedWallId;

  critter.cockroachLastBlockedWallX =
    collisionPoint.x;

  critter.cockroachLastBlockedWallY =
    collisionPoint.y;

  critter.cockroachLastBlockedWallTangentX =
    tangent?.x ??
    null;

  critter.cockroachLastBlockedWallTangentY =
    tangent?.y ??
    null;

  critter.cockroachLastBlockedWallWasHarbourage =
    sourceHarbourage;

  critter.cockroachLastBlockedWallReason =
    reason;

  critter.cockroachLastBlockedWallContactX =
    Number.isFinite(
      Number(
        movementResult?.contactX
      )
    )
      ? Number(
          movementResult.contactX
        )
      : collisionPoint.x;

  critter.cockroachLastBlockedWallContactY =
    Number.isFinite(
      Number(
        movementResult?.contactY
      )
    )
      ? Number(
          movementResult.contactY
        )
      : collisionPoint.y;
}

/**
 * Write local wall-follow diagnostics.
 *
 * @param {object} options - Debug options.
 */
export function writeCockroachWallFollowDebugState({
  critter,
  updateContext,
  active,
  reason,
  movementResult = null,
  wallFollowRotation = null
}) {
  critter.cockroachDebugLastWallBlockAt =
    isMovementBlockedByWall(
      movementResult
    )
      ? updateContext.currentTime
      : critter.cockroachDebugLastWallBlockAt ??
        null;

  critter.cockroachDebugLastBlockedWallId =
    normaliseWallIdentifier(
      movementResult?.wallId ??
      movementResult?.wallSegment?.wallId ??
      movementResult?.wallSegment?.id
    );

  critter.cockroachDebugLastBlockedWallWasHarbourage =
    movementResult
      ? isOwnHarbourageWallCollision(
          critter,
          movementResult
        )
      : false;

  critter.cockroachDebugWallFollowActive =
    active ===
      true;

  critter.cockroachDebugWallFollowReason =
    reason ??
    "none";

  critter.cockroachDebugWallFollowDirection =
    Number.isFinite(
      Number(
        wallFollowRotation
      )
    )
      ? normaliseRotation(
          wallFollowRotation
        )
      : null;
}

/**
 * Resolve the tangent-follow direction closest to the panic flee direction.
 *
 * @param {object} movementResult - First blocked movement result.
 * @param {number} fleeDirection - Preferred panic flee direction.
 * @returns {number|null} Tangent rotation or null.
 */
export function resolveWallFollowRotation(
  movementResult,
  fleeDirection
) {
  const tangentRotation =
    resolveWallTangentRotation(
      movementResult
    );

  if (
    tangentRotation ===
      null
  ) {
    return null;
  }

  const candidates = [
    normaliseRotation(
      tangentRotation
    ),
    normaliseRotation(
      tangentRotation +
        Math.PI
    )
  ];

  let bestCandidate =
    candidates[0];

  let bestDifference =
    Math.abs(
      shortestAngleDifference(
        fleeDirection,
        bestCandidate
      )
    );

  for (
    const candidate of
    candidates.slice(
      1
    )
  ) {
    const difference =
      Math.abs(
        shortestAngleDifference(
          fleeDirection,
          candidate
        )
      );

    if (
      difference <
        bestDifference
    ) {
      bestCandidate =
        candidate;

      bestDifference =
        difference;
    }
  }

  return bestCandidate;
}

/**
 * Resolve a wall tangent vector from a movement result.
 *
 * @param {object} movementResult - Movement result.
 * @returns {{x:number,y:number}|null} Tangent vector or null.
 */
function resolveWallTangentVector(
  movementResult
) {
  const x =
    Number(
      movementResult?.wallTangentX ??
      movementResult?.tangentX
    );

  const y =
    Number(
      movementResult?.wallTangentY ??
      movementResult?.tangentY
    );

  if (
    Number.isFinite(
      x
    ) &&
    Number.isFinite(
      y
    ) &&
    Math.hypot(
      x,
      y
    ) >
      0
  ) {
    return normaliseVector(
      x,
      y
    );
  }

  const rotation =
    resolveWallTangentRotation(
      movementResult
    );

  if (
    rotation ===
      null
  ) {
    return null;
  }

  return {
    x:
      Math.cos(
        rotation
      ),

    y:
      Math.sin(
        rotation
      )
  };
}

/**
 * Resolve a wall tangent rotation from a movement result.
 *
 * @param {object} movementResult - Movement result.
 * @returns {number|null} Tangent rotation or null.
 */
function resolveWallTangentRotation(
  movementResult
) {
  const vectorX =
    Number(
      movementResult?.wallTangentX ??
      movementResult?.tangentX
    );

  const vectorY =
    Number(
      movementResult?.wallTangentY ??
      movementResult?.tangentY
    );

  if (
    Number.isFinite(
      vectorX
    ) &&
    Number.isFinite(
      vectorY
    ) &&
    Math.hypot(
      vectorX,
      vectorY
    ) >
      0
  ) {
    return Math.atan2(
      vectorY,
      vectorX
    );
  }

  const candidates = [
    movementResult?.surfaceTangentRotation,
    movementResult?.tangentRotation
  ];

  for (
    const candidate of
    candidates
  ) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return normaliseRotation(
        numericValue
      );
    }
  }

  return null;
}

/**
 * Create a shorter second movement context for tangent wall-following.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} firstMovementResult - First blocked movement result.
 * @returns {Readonly<object>} Movement context.
 */
export function createWallFollowMovementContext(
  updateContext,
  firstMovementResult
) {
  const baseContext =
    createMovementContext(
      updateContext
    );

  return Object.freeze({
    ...baseContext,

    localNavigationMode:
      MOVEMENT_LOCAL_NAVIGATION_MODES.WALL_FOLLOW,

    deltaMS:
      Math.max(
        1,
        updateContext.deltaMS *
          resolveRemainingWallFollowFraction(
            firstMovementResult
          )
      )
  });
}

/**
 * Estimate how much movement time remains after the initial wall hit.
 *
 * @param {object} movementResult - First blocked movement result.
 * @returns {number} Remaining movement fraction.
 */
function resolveRemainingWallFollowFraction(
  movementResult
) {
  const startX =
    Number(
      movementResult?.attemptedStartX
    );

  const startY =
    Number(
      movementResult?.attemptedStartY
    );

  const endX =
    Number(
      movementResult?.attemptedEndX
    );

  const endY =
    Number(
      movementResult?.attemptedEndY
    );

  const collisionX =
    Number(
      movementResult?.collisionX ??
      movementResult?.contactX
    );

  const collisionY =
    Number(
      movementResult?.collisionY ??
      movementResult?.contactY
    );

  if (
    !Number.isFinite(
      startX
    ) ||
    !Number.isFinite(
      startY
    ) ||
    !Number.isFinite(
      endX
    ) ||
    !Number.isFinite(
      endY
    ) ||
    !Number.isFinite(
      collisionX
    ) ||
    !Number.isFinite(
      collisionY
    )
  ) {
    return DEFAULT_SKITTER_WALL_FOLLOW_FALLBACK_FRACTION;
  }

  const attemptedDistance =
    Math.hypot(
      endX -
        startX,
      endY -
        startY
    );

  if (
    attemptedDistance <=
      0
  ) {
    return DEFAULT_SKITTER_WALL_FOLLOW_FALLBACK_FRACTION;
  }

  const usedDistance =
    Math.hypot(
      collisionX -
        startX,
      collisionY -
        startY
    );

  return clamp(
    1 -
      usedDistance /
        attemptedDistance,
    DEFAULT_SKITTER_WALL_FOLLOW_MINIMUM_REMAINING_FRACTION,
    1,
    DEFAULT_SKITTER_WALL_FOLLOW_FALLBACK_FRACTION
  );
}

/**
 * Resolve the most useful collision point from a movement result.
 *
 * @param {object} movementResult - Movement result.
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {{x:number,y:number}} Collision point.
 */
function resolveMovementCollisionPoint(
  movementResult,
  critter
) {
  const x =
    Number(
      movementResult?.collisionX ??
      movementResult?.contactX ??
      movementResult?.finalX ??
      movementResult?.x ??
      critter.x
    );

  const y =
    Number(
      movementResult?.collisionY ??
      movementResult?.contactY ??
      movementResult?.finalY ??
      movementResult?.y ??
      critter.y
    );

  return {
    x:
      Number.isFinite(
        x
      )
        ? x
        : critter.x,

    y:
      Number.isFinite(
        y
      )
        ? y
        : critter.y
  };
}

/**
 * Determine whether a blocked wall is this cockroach's own source harbourage.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} movementResult - Movement result.
 * @returns {boolean} True when blocked by own harbourage wall.
 */
function isOwnHarbourageWallCollision(
  critter,
  movementResult
) {
  const blockedWallId =
    normaliseWallIdentifier(
      movementResult?.wallId ??
      movementResult?.wallSegment?.wallId ??
      movementResult?.wallSegment?.id
    );

  const harbourageWallId =
    normaliseWallIdentifier(
      critter.cockroachHarbourageWallId
    );

  if (
    blockedWallId &&
    harbourageWallId
  ) {
    return blockedWallId ===
      harbourageWallId;
  }

  return false;
}

/**
 * Normalise a wall identifier to a stable string.
 *
 * @param {unknown} value - Candidate wall identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseWallIdentifier(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const normalisedValue =
    String(
      value
    ).trim();

  return normalisedValue.length >
    0
    ? normalisedValue
    : null;
}

/**
 * Normalise a two-dimensional vector.
 *
 * @param {number} x - X component.
 * @param {number} y - Y component.
 * @returns {{x:number,y:number}} Unit vector.
 */
function normaliseVector(
  x,
  y
) {
  const length =
    Math.hypot(
      x,
      y
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      0
  ) {
    return {
      x:
        1,

      y:
        0
    };
  }

  return {
    x:
      x /
      length,

    y:
      y /
      length
  };
}
