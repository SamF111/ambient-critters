// scripts/critters/species/ants/antWallFollowing.js

/**
 * Purpose
 *
 * This module owns ant-specific reactions to generic wall collisions:
 * entering wall-following, escaping acute junctions, keeping the sprite on a
 * small wall offset, and deciding when wall states expire. It does not build
 * Scene wall geometry or choose source walls. New population environment and
 * service objects are accepted through a narrow local bridge, then translated
 * back into the movement context shape used by the existing ant movement path.
 */

import {
  firstPresentCandidate,
  isPlainObjectCandidate,
  resolveOwnedObjectValue
} from "../../../runtime/runtimeReferences.js";

import {
  resolveMovementEnvironment,
  resolveMovementService,
  resolveStandardMovementWallPolicy,
  resolveStandardWallSegmentCandidates
} from "../../../simulation/movement/MovementResolver.js";

import {
  MOVEMENT_LOCAL_NAVIGATION_MODES
} from "../../../simulation/movement/movementConfiguration.js";

import {
  DEFAULT_WALL_FOLLOW_DIRECTION_LOCK_MS,
  DEFAULT_WALL_FOLLOW_DURATION_RANGE_MS,
  DEFAULT_WALL_FOLLOW_LOST_WALL_GRACE_MS,
  DEFAULT_WALL_FOLLOW_OFFSET_PX,
  DEFAULT_WALL_FOLLOW_TURN_RATE,
  DEFAULT_WALL_JUNCTION_COLLISION_WINDOW_MS,
  DEFAULT_WALL_JUNCTION_CONTACT_DISTANCE_PX,
  DEFAULT_WALL_JUNCTION_DISTANCE_PX,
  DEFAULT_WALL_JUNCTION_ESCAPE_ANGLE_RANGE,
  DEFAULT_WALL_JUNCTION_ESCAPE_DURATION_RANGE_MS,
  DEFAULT_WALL_JUNCTION_RECONTACT_COOLDOWN_MS
} from "./antConstants.js";

import {
  ANT_MOVEMENT_STATES,
  clearTrailAssignment,
  clearWallFollowAssignment,
  enterWanderingState,
  setMovementState
} from "./antStateMachine.js";

import {
  clamp,
  distanceBetweenPoints,
  normaliseAngle,
  normaliseOptionalVector,
  normaliseVector,
  randomBetween,
  randomRangeValue,
  resolvePositiveNumber,
  resolveRange,
  resolveScaledWallFollowOffsetPx,
  rotateTowards
} from "./antUtilities.js";

import {
  extractWallCollisionResult,
  normaliseWallFollowCollisionResult,
  performForwardMovement
} from "./antMovement.js";

/**
 * Handle a wall collision while the ant is not already wall-following.
 *
 * This centralises generic wall-follow cooldown handling so wandering,
 * trail-seeking, and trail-leaving states do not immediately re-enter a known
 * acute junction trap. This function treats the collision as an ordinary
 * blocking wall only.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object|null} wallCollisionResult - Raw movement.js collision data.
 * @returns {boolean} True when the collision was consumed.
 */
export function handleWallCollisionFromFreeState(
  critter,
  preset,
  wallCollisionResult
) {
  if (!wallCollisionResult) {
    return false;
  }

  const wallFollowData =
    normaliseWallFollowCollisionResult(
      wallCollisionResult
    );

  if (!wallFollowData) {
    enterWanderingState(
      critter,
      preset
    );

    return true;
  }

  if (
    shouldSuppressWallFollowForJunctionCooldown(
      critter,
      preset,
      wallFollowData
    )
  ) {
    enterWallJunctionEscapeState(
      critter,
      preset,
      wallFollowData
    );

    return true;
  }

  enterWallFollowingStateFromData(
    critter,
    preset,
    wallFollowData
  );

  return true;
}

/**
 * Begin temporary wall-following after movement.js reports a wall collision.
 *
 * The collision result must provide the wall tangent or tangent rotation. This
 * module does not inspect Scene walls or calculate intersections.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} wallCollisionResult - Collision result from movement.js.
 * @returns {object} The same mutable ant state.
 */
export function enterWallFollowingState(
  critter,
  preset,
  wallCollisionResult
) {
  const wallFollowData =
    normaliseWallFollowCollisionResult(
      wallCollisionResult
    );

  if (!wallFollowData) {
    enterWanderingState(
      critter,
      preset
    );

    return critter;
  }

  return enterWallFollowingStateFromData(
    critter,
    preset,
    wallFollowData
  );
}

/**
 * Begin temporary wall-following from already-normalised collision data.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} wallFollowData - Normalised wall-follow collision data.
 * @returns {object} The same mutable ant state.
 */
export function enterWallFollowingStateFromData(
  critter,
  preset,
  wallFollowData
) {
  const durationMs =
    randomRangeValue(
      resolveRange(
        preset.wallFollowDurationRangeMs,
        DEFAULT_WALL_FOLLOW_DURATION_RANGE_MS
      ),
      critter
    );

  const now =
    Date.now();

  const minimumFollowDurationMs =
    resolveWallFollowMinimumDurationMs(
      preset,
      durationMs
    );

  setMovementState(
    critter,
    ANT_MOVEMENT_STATES.WALL_FOLLOWING,
    durationMs
  );

  const direction =
    resolveWallFollowDirection(
      critter,
      wallFollowData
    );

  const wallFollowRotation =
    normaliseAngle(
      Math.atan2(
        wallFollowData.tangentY *
          direction,
        wallFollowData.tangentX *
          direction
      )
    );

  critter.wallFollowUntil =
    now +
    durationMs;

  /**
   * The first part of wall-following is a visual commitment window.
   * During this time ordinary contact must not immediately become a junction
   * escape or a lost-wall release. Without this lock, ants can look like they
   * bounce off a wall instead of sliding along it.
   */
  critter.wallFollowMinimumUntil =
    now +
    minimumFollowDurationMs;

  critter.wallFollowRotation =
    wallFollowRotation;

  /**
   * Initial wall contact must not reuse stale normal or side data from an
   * earlier wall-following state. The side now comes from movement.js via the
   * authoritative collision normal.
   */
  critter.wallFollowWallId =
    null;

  critter.wallFollowNormalX =
    null;

  critter.wallFollowNormalY =
    null;

  critter.wallFollowSide =
    null;

  critter.wallFollowDirection =
    direction;

  critter.wallFollowTangentX =
    wallFollowData.tangentX;

  critter.wallFollowTangentY =
    wallFollowData.tangentY;

  applyWallFollowGeometryToCritter(
    critter,
    wallFollowData
  );

  critter.wallFollowWallId =
    wallFollowData.wallId;

  critter.wallFollowOffsetPx =
    resolvePositiveNumber(
      preset.wallFollowOffsetPx,
      DEFAULT_WALL_FOLLOW_OFFSET_PX
    );

  critter.wallFollowLostElapsedMs =
    0;

  critter.wallFollowApproachX =
    null;

  critter.wallFollowApproachY =
    null;

  critter.wallFollowDirectionLockedUntil =
    now +
    resolvePositiveNumber(
      preset.wallFollowDirectionLockMs,
      DEFAULT_WALL_FOLLOW_DIRECTION_LOCK_MS
    );

  recordWallFollowCollision(
    critter,
    wallFollowData
  );

  critter.targetRotation =
    wallFollowRotation;

  critter.pauseRemainingMs =
    0;

  clearTrailAssignment(
    critter,
    false
  );

  /**
   * Do not apply an immediate perpendicular wall-offset correction on the
   * same frame as first contact. movement.js has already blocked the wall
   * crossing. Immediate offset correction can read as a small sideways bounce,
   * especially for tiny ant sprites. The update loop applies it on subsequent
   * collision frames once the ant is sliding parallel to the wall.
   */

  return critter;
}

/**
 * Determine whether a free-state collision is still inside the junction
 * recontact cooldown.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} wallFollowData - Normalised wall-follow collision data.
 * @returns {boolean} True when wall-following should be suppressed.
 */
export function shouldSuppressWallFollowForJunctionCooldown(
  critter,
  preset,
  wallFollowData
) {
  const now =
    Date.now();

  if (
    !Number.isFinite(
      critter.wallJunctionRecontactCooldownUntil
    ) ||
    now >=
      critter.wallJunctionRecontactCooldownUntil
  ) {
    return false;
  }

  const distancePx =
    distanceBetweenPoints(
      wallFollowData.contactX,
      wallFollowData.contactY,
      critter.wallJunctionEscapeContactX,
      critter.wallJunctionEscapeContactY
    );

  if (
    !Number.isFinite(
      distancePx
    )
  ) {
    return true;
  }

  const maximumDistancePx =
    resolvePositiveNumber(
      preset.wallJunctionDistancePx,
      DEFAULT_WALL_JUNCTION_DISTANCE_PX
    );

  return distancePx <=
    maximumDistancePx;
}

/**
 * Update an ant temporarily moving parallel to a blocking wall.
 *
 * Changes from the previous version:
 *
 * 1. The old movement hold has been removed. The ant now rotates and
 *    translates simultaneously on every frame. The original
 *    freeze-before-movement guard produced a visible stop-then-slide artifact
 *    at first contact.
 *
 * 2. Between collision frames the code no longer advances an estimated contact
 *    point along the stored wall tangent or applies a stored perpendicular
 *    offset from it. That estimate drifted every frame and snapped back when
 *    the next real collision reported a fresh contact point. The perpendicular
 *    offset is now applied only when movement.js reports an active collision
 *    with authoritative contact and normal data.
 *
 * 3. The old secondary facing update from actual displacement has been removed.
 *    It competed with the stored wall-tangent target and caused heading jitter
 *    near corners where the actual displacement direction diverged from the
 *    stored tangent.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 */
export function updateWallFollowingState(
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext
) {
  if (
    shouldExitWallFollowing(
      critter
    )
  ) {
    enterWanderingState(
      critter,
      preset
    );

    return;
  }

  const deltaSeconds =
    deltaMS / 1000;

  const turnRate =
    resolvePositiveNumber(
      preset.wallFollowTurnRate,
      DEFAULT_WALL_FOLLOW_TURN_RATE
    );

  // Rotate toward the wall tangent while continuing forward movement.
  // No hold: rotation and translation happen simultaneously every frame.
  critter.rotation =
    rotateTowards(
      critter.rotation,
      critter.wallFollowRotation,
      turnRate *
        deltaSeconds
    );

  critter.targetRotation =
    critter.wallFollowRotation;

  const wallMovementContext =
    Object.freeze({
      ...resolveAntWallMovementContext({
        critter,
        preset,
        sceneRect,
        deltaMS,
        movementContext
      }),
      localNavigationMode:
        MOVEMENT_LOCAL_NAVIGATION_MODES.WALL_FOLLOW
    });

  const movementResult =
    performForwardMovement(
      critter,
      preset,
      sceneRect,
      deltaMS,
      wallMovementContext
    );

  const wallCollisionResult =
    extractWallCollisionResult(
      movementResult,
      critter
    );

  if (wallCollisionResult) {
    const wallFollowData =
      normaliseWallFollowCollisionResult(
        wallCollisionResult
      );

    if (wallFollowData) {
      if (
        shouldEscapeWallJunction(
          critter,
          preset,
          wallFollowData
        )
      ) {
        enterWallJunctionEscapeState(
          critter,
          preset,
          wallFollowData
        );

        return;
      }

      refreshWallFollowingFromCollision(
        critter,
        preset,
        wallFollowData
      );

      // Perpendicular offset is applied here, using the authoritative contact
      // point and normal from the live collision report. It is not applied on
      // frames where movement.js reports no collision, avoiding the estimated-
      // contact drift that previously caused position snapping.
      applyWallFollowOffset(
        critter,
        wallFollowData
      );

      return;
    }
  }

  // No wall contact this frame. The minimum lock prevents lost-wall time from
  // accumulating during the initial commitment window.
  if (
    isWallFollowMinimumLockActive(
      critter
    )
  ) {
    critter.wallFollowLostElapsedMs =
      0;

    return;
  }

  critter.wallFollowLostElapsedMs =
    (
      Number(
        critter.wallFollowLostElapsedMs
      ) || 0
    ) +
    deltaMS;

  const lostWallGraceMs =
    resolvePositiveNumber(
      preset.wallFollowLostWallGraceMs,
      DEFAULT_WALL_FOLLOW_LOST_WALL_GRACE_MS
    );

  if (
    critter.wallFollowLostElapsedMs >=
    lostWallGraceMs
  ) {
    enterWanderingState(
      critter,
      preset
    );
  }
}

/**
 * Determine whether a new different-wall collision is an acute junction trap.
 *
 * X-shaped wall crossings and sharp V-shaped joins can cause an ant to
 * alternate between two nearby wall tangents. When that happens, the natural
 * result is not to keep switching wall targets. The ant should briefly turn
 * away from the local junction and resume normal behaviour. Newly entered
 * wall-following is protected by a short commitment window so ordinary first
 * contact cannot be misread as a junction trap.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} wallFollowData - New normalised collision data.
 * @returns {boolean} True when the ant should escape the junction.
 */
export function shouldEscapeWallJunction(
  critter,
  preset,
  wallFollowData
) {
  if (
    !wallFollowData ||
    wallFollowData.wallId ===
      critter.wallFollowWallId
  ) {
    return false;
  }

  if (
    isWallFollowMinimumLockActive(
      critter
    )
  ) {
    return false;
  }

  const previousContactDistancePx =
    distanceBetweenPoints(
      wallFollowData.contactX,
      wallFollowData.contactY,
      critter.wallFollowContactX,
      critter.wallFollowContactY
    );

  if (
    !Number.isFinite(
      previousContactDistancePx
    )
  ) {
    return false;
  }

  const maximumContactDistancePx =
    resolvePositiveNumber(
      preset.wallJunctionContactDistancePx,
      DEFAULT_WALL_JUNCTION_CONTACT_DISTANCE_PX
    );

  if (
    previousContactDistancePx >
      maximumContactDistancePx
  ) {
    return false;
  }

  const now =
    Date.now();

  const lastCollisionAt =
    Number(
      critter.wallFollowLastCollisionAt
    );

  const collisionWindowMs =
    resolvePositiveNumber(
      preset.wallJunctionCollisionWindowMs,
      DEFAULT_WALL_JUNCTION_COLLISION_WINDOW_MS
    );

  return (
    !Number.isFinite(
      lastCollisionAt
    ) ||
    now -
      lastCollisionAt <=
      collisionWindowMs ||
    critter.movementStateElapsedMs <=
      collisionWindowMs
  );
}

/**
 * Begin a short turn-away response from an acute wall junction.
 *
 * The ant keeps its current position, chooses a safe away-from-wall heading,
 * and rotates toward that heading while moving forward. It then resumes
 * ordinary wandering once the short turn-away duration expires.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} wallFollowData - New collision data that triggered turn-away.
 * @returns {object} The same mutable ant state.
 */
export function enterWallJunctionEscapeState(
  critter,
  preset,
  wallFollowData
) {
  const durationMs =
    randomRangeValue(
      resolveRange(
        preset.wallJunctionEscapeDurationRangeMs,
        DEFAULT_WALL_JUNCTION_ESCAPE_DURATION_RANGE_MS
      ),
      critter
    );

  const escapeVector =
    resolveWallJunctionEscapeVector(
      critter,
      wallFollowData
    );

  const angleRange =
    resolvePositiveNumber(
      preset.wallJunctionEscapeAngleRange,
      DEFAULT_WALL_JUNCTION_ESCAPE_ANGLE_RANGE
    );

  const escapeRotation =
    normaliseAngle(
      Math.atan2(
        escapeVector.y,
        escapeVector.x
      ) +
      randomBetween(
        -angleRange,
        angleRange,
        critter
      )
    );

  const now =
    Date.now();

  setMovementState(
    critter,
    ANT_MOVEMENT_STATES.WALL_JUNCTION_ESCAPE,
    durationMs
  );

  /**
   * Do not snap the ant to the away-facing rotation. Snapping reads as a
   * rebound. The update step rotates gradually toward the escape heading while
   * performing forward movement.
   */
  critter.wallJunctionEscapeRotation =
    escapeRotation;

  critter.targetRotation =
    escapeRotation;

  critter.wallJunctionEscapeUntil =
    now +
    durationMs;

  critter.wallJunctionEscapeContactX =
    wallFollowData.contactX;

  critter.wallJunctionEscapeContactY =
    wallFollowData.contactY;

  critter.wallJunctionEscapeWallId =
    wallFollowData.wallId;

  critter.wallJunctionRecontactCooldownUntil =
    now +
    resolvePositiveNumber(
      preset.wallJunctionRecontactCooldownMs,
      DEFAULT_WALL_JUNCTION_RECONTACT_COOLDOWN_MS
    );

  critter.pauseRemainingMs =
    0;

  clearTrailAssignment(
    critter,
    false
  );

  clearWallFollowAssignment(
    critter
  );

  return critter;
}

/**
 * Update an ant while it turns away from a local wall junction.
 *
 * Change from the previous version: the ant now performs forward movement
 * while rotating toward the escape heading. The previous implementation held
 * the ant stationary for the entire escape duration and then resumed movement
 * when wandering was entered. That produced a freeze-then-snap artifact at
 * corners. Allowing movement.js to handle wall constraints during rotation
 * means the ant visibly glides away from the junction rather than teleporting
 * to a new position when the state expires.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 */
export function updateWallJunctionEscapeState(
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext
) {
  if (
    shouldExitWallJunctionEscape(
      critter
    )
  ) {
    enterWanderingState(
      critter,
      preset
    );

    return;
  }

  const targetRotation =
    Number.isFinite(
      critter.wallJunctionEscapeRotation
    )
      ? critter.wallJunctionEscapeRotation
      : (
          Number.isFinite(
            critter.targetRotation
          )
            ? critter.targetRotation
            : critter.rotation
        );

  critter.targetRotation =
    targetRotation;

  if (
    !Number.isFinite(
      critter.rotation
    )
  ) {
    critter.rotation =
      targetRotation;

    return;
  }

  const deltaSeconds =
    Math.max(
      0,
      Number(
        deltaMS
      ) || 0
    ) / 1000;

  const turnRate =
    resolvePositiveNumber(
      preset.wallJunctionEscapeTurnRate ??
        preset.wallFollowTurnRate,
      DEFAULT_WALL_FOLLOW_TURN_RATE
    );

  critter.rotation =
    rotateTowards(
      critter.rotation,
      targetRotation,
      turnRate *
        deltaSeconds
    );

  critter.pauseRemainingMs =
    0;

  const wallMovementContext =
    resolveAntWallMovementContext({
      critter,
      preset,
      sceneRect,
      deltaMS,
      movementContext
    });

  // Move in the current (rotating) heading. movement.js prevents new wall
  // crossings, so no position errors occur. The ant glides smoothly away
  // from the junction rather than snapping to a new position on state exit.
  performForwardMovement(
    critter,
    preset,
    sceneRect,
    deltaMS,
    wallMovementContext
  );
}

/**
 * Resolve the wall-aware movement context consumed by antMovement.js.
 *
 * Existing callers already pass the flat wall fields movement.js expects. New
 * population callers may instead pass services, an environment, or a
 * population that owns them. This bridge only fills fields that are absent
 * from the incoming context so the existing positional call path keeps the
 * same behaviour.
 *
 * @param {object} options - Movement-context resolution values.
 * @param {object} options.critter - Mutable living ant state.
 * @param {object} options.preset - Active ant preset.
 * @param {object} options.sceneRect - Active Scene rectangle.
 * @param {number} options.deltaMS - Safe elapsed time.
 * @param {object|null} options.movementContext - Incoming context.
 * @returns {Readonly<object>} Movement context for ant movement helpers.
 */
export function resolveAntWallMovementContext({
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext
}) {
  const currentContext =
    isPlainObjectCandidate(
      movementContext
    )
      ? movementContext
      : {};

  const environment =
    resolveMovementEnvironment(
      currentContext,
      critter
    );

  const serviceContext =
    resolveAntWallServiceMovementContext({
      currentContext,
      critter,
      preset,
      sceneRect,
      deltaMS,
      environment
    }) ??
    createAntWallEnvironmentMovementContext({
      currentContext,
      preset,
      sceneRect,
      deltaMS,
      environment
    });

  return Object.freeze({
    ...serviceContext,
    ...currentContext,

    environment:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "environment"
      ),

    sceneRect:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "sceneRect"
      ),

    bounds:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "bounds"
      ),

    deltaMS:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "deltaMS"
      ),

    wallSegments:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "wallSegments"
      ),

    wallPolicy:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "wallPolicy"
      ),

    wallGeometryRevision:
      resolveOwnedObjectValue(
        currentContext,
        serviceContext,
        "wallGeometryRevision"
      )
  });
}

/**
 * Resolve movement context from PopulationServices.movement when available.
 *
 * @param {object} options - Service resolution values.
 * @returns {Readonly<object>|null} Service-created movement context or null.
 */
function resolveAntWallServiceMovementContext({
  currentContext,
  critter,
  preset,
  sceneRect,
  deltaMS,
  environment
}) {
  const movementService =
    resolveMovementService(
      currentContext
    );

  if (
    typeof movementService?.createMovementContext !==
      "function"
  ) {
    return null;
  }

  return movementService.createMovementContext({
    ...currentContext,
    critter,
    preset,
    sceneRect,
    deltaMS,
    environment:
      environment ??
      currentContext.environment ??
      null
  });
}

/**
 * Create a flat movement context from PopulationEnvironment when available.
 *
 * @param {object} options - Environment context values.
 * @returns {Readonly<object>} Flat movement context.
 */
function createAntWallEnvironmentMovementContext({
  currentContext,
  preset,
  sceneRect,
  deltaMS,
  environment
}) {
  const wallContext =
    {
      ...currentContext,
      environment:
        environment ??
        currentContext.environment ??
        null
    };

  const movementWalls =
    resolveStandardWallSegmentCandidates(
      wallContext,
      {
        environment,
        requireNonEmpty:
          false
      }
    );

  return Object.freeze({
    preset:
      currentContext.preset ??
      preset,

    movementConfiguration:
      currentContext.movementConfiguration ??
      currentContext.configuration ??
      preset,

    environment:
      environment ??
      null,

    sceneRect:
      firstPresentCandidate([
        currentContext.sceneRect,
        sceneRect,
        environment?.sceneRect,
        environment?.bounds
      ]),

    bounds:
      firstPresentCandidate([
        currentContext.bounds,
        environment?.bounds,
        environment?.sceneRect,
        sceneRect
      ]),

    deltaMS:
      currentContext.deltaMS ??
      deltaMS,

    wallSegments:
      movementWalls,

    wallPolicy:
      resolveStandardMovementWallPolicy(
        wallContext,
        {
          environment
        }
      ),

    wallGeometryRevision:
      firstPresentCandidate([
        environment?.wallGeometryRevision
      ]) ??
      0
  });
}

/**
 * Determine whether the junction escape state has expired.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {boolean} True when escape should stop.
 */
export function shouldExitWallJunctionEscape(
  critter
) {
  if (
    Number.isFinite(
      critter.wallJunctionEscapeUntil
    ) &&
    Date.now() >=
      critter.wallJunctionEscapeUntil
  ) {
    return true;
  }

  return (
    critter.movementStateElapsedMs >=
    critter.movementStateDurationMs
  );
}

/**
 * Resolve the away-facing direction for an acute wall junction.
 *
 * The preferred direction is the sum of the current wall normal and the new
 * collision normal. If the two normals cancel, the new collision normal is
 * used. This keeps the ant turning out of the local corner rather than back
 * into either wall tangent.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} wallFollowData - Normalised wall-follow collision data.
 * @returns {{x:number, y:number}} Normalised escape vector.
 */
export function resolveWallJunctionEscapeVector(
  critter,
  wallFollowData
) {
  const currentNormal =
    normaliseOptionalVector(
      critter.wallFollowNormalX,
      critter.wallFollowNormalY
    );

  const newNormal =
    normaliseOptionalVector(
      wallFollowData.normalX,
      wallFollowData.normalY
    );

  if (
    currentNormal &&
    newNormal
  ) {
    const combined =
      normaliseOptionalVector(
        currentNormal.x +
          newNormal.x,
        currentNormal.y +
          newNormal.y
      );

    if (combined) {
      return combined;
    }
  }

  if (newNormal) {
    return newNormal;
  }

  if (currentNormal) {
    return currentNormal;
  }

  return {
    x:
      Math.cos(
        critter.rotation
      ),

    y:
      Math.sin(
        critter.rotation
      )
  };
}

/**
 * Record the latest wall-follow collision used for junction detection.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} wallFollowData - Normalised collision data.
 */
export function recordWallFollowCollision(
  critter,
  wallFollowData
) {
  critter.wallFollowLastCollisionAt =
    Date.now();

  critter.wallFollowLastWallId =
    wallFollowData.wallId;

  critter.wallFollowLastContactX =
    wallFollowData.contactX;

  critter.wallFollowLastContactY =
    wallFollowData.contactY;
}

/**
 * Refresh wall-following state from a new movement.js collision report.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} wallFollowData - Normalised collision data.
 */
export function refreshWallFollowingFromCollision(
  critter,
  preset,
  wallFollowData
) {
  const previousWallId =
    critter.wallFollowWallId;

  const direction =
    resolveWallFollowDirection(
      critter,
      wallFollowData
    );

  critter.wallFollowDirection =
    direction;

  applyWallFollowGeometryToCritter(
    critter,
    wallFollowData
  );

  critter.wallFollowWallId =
    wallFollowData.wallId;

  critter.wallFollowRotation =
    normaliseAngle(
      Math.atan2(
        wallFollowData.tangentY *
          direction,
        wallFollowData.tangentX *
          direction
      )
    );

  critter.targetRotation =
    critter.wallFollowRotation;

  critter.wallFollowLostElapsedMs =
    0;

  recordWallFollowCollision(
    critter,
    wallFollowData
  );

  if (
    wallFollowData.wallId !==
    previousWallId
  ) {
    critter.wallFollowDirectionLockedUntil =
      Date.now() +
      resolvePositiveNumber(
        preset.wallFollowDirectionLockMs,
        DEFAULT_WALL_FOLLOW_DIRECTION_LOCK_MS
      );
  }
}

/**
 * Normalise one angular difference to the signed interval -π to +π.
 *
 * @param {number} angleRadians - Candidate angle difference.
 * @returns {number} Signed shortest angular difference.
 */
export function normaliseSignedAngleDifference(
  angleRadians
) {
  return Math.atan2(
    Math.sin(
      angleRadians
    ),
    Math.cos(
      angleRadians
    )
  );
}

/**
 * Determine whether the wall-following state has expired.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {boolean} True when wall following should stop.
 */
export function shouldExitWallFollowing(
  critter
) {
  if (
    !Number.isFinite(
      critter.wallFollowRotation
    )
  ) {
    return true;
  }

  if (
    isWallFollowMinimumLockActive(
      critter
    )
  ) {
    return false;
  }

  if (
    Number.isFinite(
      critter.wallFollowUntil
    ) &&
    Date.now() >=
      critter.wallFollowUntil
  ) {
    return true;
  }

  return (
    critter.movementStateElapsedMs >=
    critter.movementStateDurationMs
  );
}

/**
 * Determine whether the wall-following commitment window is still active.
 *
 * This prevents ordinary wall contact from immediately being converted into a
 * junction escape or lost-wall release. The ant should first slide along the
 * wall for a short visible interval, otherwise first contact reads as a bounce.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {boolean} True while early wall-following should be protected.
 */
export function isWallFollowMinimumLockActive(
  critter
) {
  return Boolean(
    Number.isFinite(
      critter.wallFollowMinimumUntil
    ) &&
    Date.now() <
      critter.wallFollowMinimumUntil
  );
}

/**
 * Resolve the initial wall-following commitment duration.
 *
 * A preset may provide wallFollowMinimumDurationMs later, but this file does
 * not require a new configuration field. When absent, the commitment duration
 * is derived from the lower bound of wallFollowDurationRangeMs and clamped to
 * the actual randomly selected wall-follow duration.
 *
 * @param {object} preset - Active ant preset.
 * @param {number} durationMs - Selected wall-follow duration.
 * @returns {number} Non-negative lock duration in milliseconds.
 */
export function resolveWallFollowMinimumDurationMs(
  preset,
  durationMs
) {
  const durationRange =
    resolveRange(
      preset.wallFollowDurationRangeMs,
      DEFAULT_WALL_FOLLOW_DURATION_RANGE_MS
    );

  const rangeMinimumMs =
    Number(
      durationRange[0]
    );

  const fallbackDurationMs =
    Math.max(
      750,
      Number.isFinite(
        rangeMinimumMs
      )
        ? rangeMinimumMs *
          0.4
        : 900
    );

  const requestedDurationMs =
    resolvePositiveNumber(
      preset.wallFollowMinimumDurationMs,
      fallbackDurationMs
    );

  return clamp(
    requestedDurationMs,
    0,
    Math.max(
      0,
      Number(
        durationMs
      ) || 0
    )
  );
}

/**
 * Choose the wall tangent direction closest to the ant's incoming heading.
 *
 * A short direction lock prevents rapid frame-to-frame alternation when the
 * ant is repeatedly blocked by the same wall.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} wallFollowData - Normalised collision data.
 * @returns {number} Direction multiplier, either 1 or -1.
 */
export function resolveWallFollowDirection(
  critter,
  wallFollowData
) {
  if (
    critter.wallFollowWallId ===
      wallFollowData.wallId &&
    Number.isFinite(
      critter.wallFollowDirectionLockedUntil
    ) &&
    Date.now() <
      critter.wallFollowDirectionLockedUntil &&
    (
      critter.wallFollowDirection === 1 ||
      critter.wallFollowDirection === -1
    )
  ) {
    return critter.wallFollowDirection;
  }

  const headingX =
    Math.cos(
      critter.rotation
    );

  const headingY =
    Math.sin(
      critter.rotation
    );

  const alignment =
    headingX *
      wallFollowData.tangentX +
    headingY *
      wallFollowData.tangentY;

  return alignment >= 0
    ? 1
    : -1;
}

/**
 * Apply a small separation from the wall using contact data reported by
 * movement.js. If contact or normal data is unavailable, no positional nudge
 * is applied.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} wallFollowData - Normalised collision data.
 */
export function applyWallFollowOffset(
  critter,
  wallFollowData
) {
  applyWallFollowGeometryToCritter(
    critter,
    wallFollowData
  );

  applyStoredWallFollowOffset(
    critter
  );
}

/**
 * Copy authoritative wall-follow geometry onto the critter.
 *
 * The movement collision line represents the wall edge. movement.js supplies
 * the normal pointing back towards the approach side, and ant behaviour uses
 * that normal to keep the sprite centre on a nearby parallel line.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} wallFollowData - Normalised collision data.
 */
export function applyWallFollowGeometryToCritter(
  critter,
  wallFollowData
) {
  critter.wallFollowTangentX =
    wallFollowData.tangentX;

  critter.wallFollowTangentY =
    wallFollowData.tangentY;

  critter.wallFollowContactX =
    Number.isFinite(
      wallFollowData.contactX
    )
      ? wallFollowData.contactX
      : critter.wallFollowContactX;

  critter.wallFollowContactY =
    Number.isFinite(
      wallFollowData.contactY
    )
      ? wallFollowData.contactY
      : critter.wallFollowContactY;

  const normal =
    resolveWallFollowNormalForCritter(
      critter,
      wallFollowData
    );

  if (!normal) {
    return;
  }

  critter.wallFollowNormalX =
    normal.x;

  critter.wallFollowNormalY =
    normal.y;

  critter.wallFollowSide =
    normal.side;
}

/**
 * Resolve a stable normal for the side of the wall occupied by the ant.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} wallFollowData - Wall-follow geometry.
 * @returns {{x:number, y:number, side:number}} Normal vector and side.
 */
export function resolveWallFollowNormalForCritter(
  critter,
  wallFollowData
) {
  const tangent =
    normaliseVector(
      wallFollowData.tangentX,
      wallFollowData.tangentY
    );

  const suppliedNormal =
    normaliseOptionalVector(
      wallFollowData.normalX,
      wallFollowData.normalY
    );

  if (!suppliedNormal) {
    return null;
  }

  return {
    x:
      suppliedNormal.x,

    y:
      suppliedNormal.y,

    side:
      resolveWallFollowSideFromNormal(
        tangent,
        suppliedNormal
      )
  };
}

/**
 * Resolve the side of the wall a normal points towards.
 *
 * @param {object} tangent - Normalised tangent vector.
 * @param {object} normal - Normalised normal vector.
 * @returns {number} Side multiplier.
 */
export function resolveWallFollowSideFromNormal(
  tangent,
  normal
) {
  const positiveNormalX =
    -tangent.y;

  const positiveNormalY =
    tangent.x;

  const dot =
    normal.x *
      positiveNormalX +
    normal.y *
      positiveNormalY;

  return dot >= 0
    ? 1
    : -1;
}

/**
 * Determine the ant's side of the wall from its position relative to contact.
 *
 * This helper is retained for diagnostics and future experiments, but the
 * active wall-following path uses movement.js normals instead of local
 * side inference.
 *
 * @param {object} options - Position and wall geometry.
 * @returns {number|null} Side multiplier or null.
 */
export function resolveWallFollowSideFromPosition({
  tangent,
  contactX,
  contactY,
  x,
  y
}) {
  if (
    !Number.isFinite(
      contactX
    ) ||
    !Number.isFinite(
      contactY
    ) ||
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  const offsetX =
    x -
    contactX;

  const offsetY =
    y -
    contactY;

  const positiveNormalX =
    -tangent.y;

  const positiveNormalY =
    tangent.x;

  const sideValue =
    offsetX *
      positiveNormalX +
    offsetY *
      positiveNormalY;

  if (
    Math.abs(
      sideValue
    ) <=
    0.01
  ) {
    return null;
  }

  return sideValue >= 0
    ? 1
    : -1;
}

/**
 * Apply only the perpendicular part of the wall-offset correction.
 *
 * This is called only from applyWallFollowOffset, which is itself called only
 * when movement.js reports an active collision with a fresh contact point and
 * normal. The estimated-contact path that previously also invoked this function
 * has been removed.
 *
 * This must never add along-wall movement. Adding tangential correction here
 * makes ants appear to accelerate as soon as they enter wall-following.
 *
 * @param {object} critter - Mutable living ant state.
 */
export function applyStoredWallFollowOffset(
  critter
) {
  if (
    !Number.isFinite(
      critter.wallFollowContactX
    ) ||
    !Number.isFinite(
      critter.wallFollowContactY
    ) ||
    !Number.isFinite(
      critter.wallFollowNormalX
    ) ||
    !Number.isFinite(
      critter.wallFollowNormalY
    )
  ) {
    return;
  }

  const normal =
    normaliseVector(
      critter.wallFollowNormalX,
      critter.wallFollowNormalY
    );

  const offsetPx =
    resolveScaledWallFollowOffsetPx(
      critter
    );

  const contactToCritterX =
    critter.x -
    critter.wallFollowContactX;

  const contactToCritterY =
    critter.y -
    critter.wallFollowContactY;

  const currentPerpendicularDistance =
    contactToCritterX *
      normal.x +
    contactToCritterY *
      normal.y;

  const requiredCorrection =
    offsetPx -
    currentPerpendicularDistance;

  if (
    !Number.isFinite(
      requiredCorrection
    ) ||
    Math.abs(
      requiredCorrection
    ) <=
      0.000001
  ) {
    return;
  }

  /**
   * Keep the perpendicular wall-offset correction deliberately small. The
   * generic movement layer has already prevented wall crossing, so this nudge
   * is only visual settling onto the parallel wall-follow path. A larger
   * correction makes tiny ants appear to snap sideways on the first contact
   * frame.
   */
  const maximumCorrectionPx =
    Math.max(
      0.25,
      offsetPx *
        0.15
    );

  const appliedCorrection =
    clamp(
      requiredCorrection,
      -maximumCorrectionPx,
      maximumCorrectionPx
    );

  critter.x +=
    normal.x *
    appliedCorrection;

  critter.y +=
    normal.y *
    appliedCorrection;
}
