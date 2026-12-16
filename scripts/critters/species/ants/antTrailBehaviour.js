// scripts/critters/species/ants/antTrailBehaviour.js

import {
  advanceAlongTrail,
  findNearestTrailPoint,
  getTrailById,
  getTrailPosition
} from "../../../simulation/trails/proceduralTrailGeneration.js";

import {
  TRAIL_ENDPOINT_KINDS,
  chooseWeightedTrail,
  getUsableTrails,
  recordTrailUse
} from "../../../simulation/trails/trailEcology.js";

import {
  resolveTrailCollection,
  resolveTrailEcologyOptionsFromContext,
  resolveTrailEcologyStateFromContext,
  resolveTrailInfluencesFromContext
} from "../../../simulation/trails/TrailService.js";

import {
  DEFAULT_TRAIL_BLEND_DURATION_MS,
  DEFAULT_TRAIL_DURATION_RANGE_MS,
  DEFAULT_TRAIL_EXIT_ANGLE_RANGE,
  DEFAULT_TRAIL_EXIT_DURATION_RANGE_MS,
  DEFAULT_TRAIL_FOLLOW_SPEED_MULTIPLIER,
  DEFAULT_TRAIL_FOLLOW_TURN_RATE,
  DEFAULT_TRAIL_JOIN_DISTANCE_PX,
  DEFAULT_TRAIL_OFFSET_RANGE_PX,
  DEFAULT_TRAIL_SEARCH_DISTANCE_PX,
  DEFAULT_TRAIL_SEEK_DURATION_RANGE_MS,
  DEFAULT_WANDER_DURATION_RANGE_MS
} from "./antConstants.js";

import {
  clearTrailAssignment,
  enterWanderingState,
  setMovementState,
  ANT_MOVEMENT_STATES
} from "./antStateMachine.js";

import {
  clamp,
  interpolateAngle,
  interpolateNumber,
  normaliseAngle,
  randomBetween,
  randomRangeValue,
  resolveCritterSpeed,
  resolvePositiveNumber,
  resolveRange,
  rotateTowards,
  smoothstep
} from "./antUtilities.js";

import {
  extractWallCollisionResult,
  performWanderingMovement,
  steerCritterTowardsPoint
} from "./antMovement.js";

import {
  handleWallCollisionFromFreeState
} from "./antWallFollowing.js";

/**
 * Purpose
 *
 * This module owns ant-specific transitions for seeking, following, leaving,
 * and visually recovering from procedural trails. It consumes generic trail
 * data through explicit trail arrays or TrailService; it does not generate
 * shared trails, own trail ecology, or resolve wall movement.
 */

const DEFAULT_TRAIL_ENDPOINT_FADE_DISTANCE_PX =
  72;

const DEFAULT_TRAIL_ENDPOINT_REENTRY_DISTANCE_PX =
  96;

const DEFAULT_TRAIL_ENDPOINT_REENTRY_FADE_DURATION_MS =
  650;

/**
 * Cooldown used after a Region restriction rejects a trail step.
 *
 * This prevents an ant from immediately reselecting the same partially
 * invalid trail on the next wandering search and pushing back into the same
 * Region boundary.
 */
const DEFAULT_REGION_BLOCKED_TRAIL_COOLDOWN_RANGE_MS =
  Object.freeze([
    2500,
    6000
  ]);

/**
 * Minimum time spent wandering after a Region-rejected trail.
 */
const DEFAULT_REGION_BLOCKED_TRAIL_WANDER_RECOVERY_MS =
  900;

/**
 * Update an independently wandering ant.
 *
 * The shared wandering implementation remains responsible for ordinary
 * movement, steering, Scene-edge handling, and short local pauses. When the
 * wandering interval ends, the ant searches for a nearby trail.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object[]} trails - Shared procedural trails.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 */
export function updateWanderingState(
  critter,
  preset,
  trails,
  sceneRect,
  deltaMS,
  movementContext
) {
  updateTrailEndpointVisualRecovery(
    critter,
    preset,
    deltaMS
  );

  const movementResult =
    performWanderingMovement(
      critter,
      preset,
      sceneRect,
      deltaMS,
      movementContext
    );

  if (
    handleTrailMovementRegionBlock(
      critter,
      preset,
      movementResult,
      movementContext
    )
  ) {
    return;
  }

  const wallCollisionResult =
    extractWallCollisionResult(
      movementResult,
      critter
    );

  if (
    handleWallCollisionFromFreeState(
      critter,
      preset,
      wallCollisionResult
    )
  ) {
    return;
  }

  if (
    critter.movementStateElapsedMs <
    critter.movementStateDurationMs
  ) {
    return;
  }

  const activeTrails =
    resolveTrailCollection(
      trails,
      movementContext
    );

  if (
    !Array.isArray(
      activeTrails
    ) ||
    activeTrails.length === 0
  ) {
    restartWanderingTimer(
      critter,
      preset
    );

    return;
  }

  const maximumSearchDistancePx =
    resolvePositiveNumber(
      preset.trailSearchDistancePx,
      DEFAULT_TRAIL_SEARCH_DISTANCE_PX
    );

  const preferredTrailPoint =
    findPreferredTrailPoint({
      critter,
      preset,
      trails:
        activeTrails,
      maximumSearchDistancePx,
      movementContext
    });

  if (!preferredTrailPoint) {
    restartWanderingTimer(
      critter,
      preset
    );

    return;
  }

  enterSeekingTrailState(
    critter,
    preset,
    preferredTrailPoint
  );
}

/**
 * Begin approaching a selected procedural trail.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} nearestTrailPoint - Initial nearest-trail result.
 */
export function enterSeekingTrailState(
  critter,
  preset,
  nearestTrailPoint
) {
  setMovementState(
    critter,
    ANT_MOVEMENT_STATES.SEEKING_TRAIL,
    randomRangeValue(
      resolveRange(
        preset.trailSeekDurationRangeMs,
        DEFAULT_TRAIL_SEEK_DURATION_RANGE_MS
      ),
      critter
    )
  );

  critter.trailId =
    nearestTrailPoint.trailId;

  critter.trailJoinDistancePx =
    nearestTrailPoint.distanceAlongTrailPx;

  critter.trailJoinX =
    nearestTrailPoint.x;

  critter.trailJoinY =
    nearestTrailPoint.y;

  critter.pauseRemainingMs =
    0;
}

/**
 * Update an ant that is approaching a procedural trail.
 *
 * The nearest point on the selected trail is recalculated each update. Once
 * the ant is sufficiently close, it begins an eased transition onto the route.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object[]} trails - Shared procedural trails.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 */
export function updateSeekingTrailState(
  critter,
  preset,
  trails,
  sceneRect,
  deltaMS,
  movementContext
) {
  updateTrailEndpointVisualRecovery(
    critter,
    preset,
    deltaMS
  );

  const activeTrails =
    resolveTrailCollection(
      trails,
      movementContext
    );

  const trail =
    getTrailById(
      activeTrails,
      critter.trailId
    );

  if (!trail) {
    enterWanderingState(
      critter,
      preset
    );

    return;
  }

  const nearestTrailPoint =
    findNearestTrailPoint(
      [trail],
      critter.x,
      critter.y
    );

  if (!nearestTrailPoint) {
    enterWanderingState(
      critter,
      preset
    );

    return;
  }

  if (
    !isTrailPointAllowedByRegion(
      movementContext,
      nearestTrailPoint.x,
      nearestTrailPoint.y
    )
  ) {
    handleTrailRegionRestrictionBlock(
      critter,
      preset,
      movementContext
    );

    return;
  }

  critter.trailJoinDistancePx =
    nearestTrailPoint.distanceAlongTrailPx;

  critter.trailJoinX =
    nearestTrailPoint.x;

  critter.trailJoinY =
    nearestTrailPoint.y;

  const joinDistancePx =
    resolvePositiveNumber(
      preset.trailJoinDistancePx,
      DEFAULT_TRAIL_JOIN_DISTANCE_PX
    );

  if (
    nearestTrailPoint.distancePx <=
    joinDistancePx
  ) {
    enterFollowingTrailState(
      critter,
      preset,
      nearestTrailPoint,
      movementContext
    );

    return;
  }

  const movementResult =
    steerCritterTowardsPoint(
      critter,
      nearestTrailPoint.x,
      nearestTrailPoint.y,
      preset,
      sceneRect,
      deltaMS,
      movementContext
    );

  if (
    handleTrailMovementRegionBlock(
      critter,
      preset,
      movementResult,
      movementContext
    )
  ) {
    return;
  }

  const wallCollisionResult =
    extractWallCollisionResult(
      movementResult,
      critter
    );

  if (
    handleWallCollisionFromFreeState(
      critter,
      preset,
      wallCollisionResult
    )
  ) {
    return;
  }

  constrainCritterToScene(
    critter,
    sceneRect
  );

  if (
    critter.movementStateElapsedMs >=
    critter.movementStateDurationMs
  ) {
    enterWanderingState(
      critter,
      preset
    );
  }
}

/**
 * Begin following a selected procedural trail.
 *
 * Travel direction is selected from the ant's current heading. A small
 * lateral offset prevents ants sharing one route from occupying one exact
 * line. Position and heading are blended onto the moving route target.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} trailPoint - Trail position at which the ant joins.
 */
export function enterFollowingTrailState(
  critter,
  preset,
  trailPoint,
  movementContext = null
) {
  if (
    !isTrailPointAllowedByRegion(
      movementContext,
      trailPoint?.x,
      trailPoint?.y
    )
  ) {
    handleTrailRegionRestrictionBlock(
      critter,
      preset,
      movementContext
    );

    return;
  }

  setMovementState(
    critter,
    ANT_MOVEMENT_STATES.FOLLOWING_TRAIL,
    randomRangeValue(
      resolveRange(
        preset.trailDurationRangeMs,
        DEFAULT_TRAIL_DURATION_RANGE_MS
      ),
      critter
    )
  );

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
      trailPoint.tangentX +
    headingY *
      trailPoint.tangentY;

  critter.trailDirection =
    alignment >= 0
      ? 1
      : -1;

  critter.trailDistancePx =
    trailPoint.distanceAlongTrailPx;

  critter.trailOffsetPx =
    randomRangeValue(
      resolveRange(
        preset.trailOffsetRangePx,
        DEFAULT_TRAIL_OFFSET_RANGE_PX
      ),
      critter
    );

  critter.trailBlendStartX =
    critter.x;

  critter.trailBlendStartY =
    critter.y;

  critter.trailBlendStartRotation =
    critter.rotation;

  critter.trailBlendElapsedMs =
    0;

  critter.trailBlendDurationMs =
    resolvePositiveNumber(
      preset.trailBlendDurationMs,
      DEFAULT_TRAIL_BLEND_DURATION_MS
    );

  critter.pauseRemainingMs =
    0;

  recordTrailUseForAnt(
    critter,
    movementContext
  );
}

/**
 * Update an ant following a procedural trail.
 *
 * Movement remains time-based. Off-scene ecological endpoints are treated as
 * source/sink transitions so ants appear to leave and re-enter the visible
 * Scene. Ordinary on-scene endpoints still reverse direction. Exhausting the
 * selected follow duration causes the ant to leave the route.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object[]} trails - Shared procedural trails.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 */
export function updateFollowingTrailState(
  critter,
  preset,
  trails,
  deltaMS,
  movementContext
) {
  updateTrailEndpointVisualRecovery(
    critter,
    preset,
    deltaMS
  );

  const activeTrails =
    resolveTrailCollection(
      trails,
      movementContext
    );

  const trail =
    getTrailById(
      activeTrails,
      critter.trailId
    );

  if (!trail) {
    enterWanderingState(
      critter,
      preset
    );

    return;
  }

  const deltaSeconds =
    deltaMS / 1000;

  const speedPxPerSecond =
    resolveCritterSpeed(
      critter
    );

  const speedMultiplier =
    resolvePositiveNumber(
      preset.trailFollowSpeedMultiplier,
      DEFAULT_TRAIL_FOLLOW_SPEED_MULTIPLIER
    );

  const travelDistancePx =
    speedPxPerSecond *
    speedMultiplier *
    deltaSeconds;

  const advancement =
    advanceAlongTrail(
      trail,
      critter.trailDistancePx,
      travelDistancePx,
      critter.trailDirection
    );

  critter.trailDistancePx =
    advancement.distanceAlongTrailPx;

  const trailPosition =
    getTrailPosition(
      trail,
      critter.trailDistancePx,
      critter.trailOffsetPx
    );

  if (!trailPosition) {
    enterWanderingState(
      critter,
      preset
    );

    return;
  }

  if (
    !isTrailPointAllowedByRegion(
      movementContext,
      trailPosition.x,
      trailPosition.y
    )
  ) {
    handleTrailRegionRestrictionBlock(
      critter,
      preset,
      movementContext
    );

    return;
  }

  const targetRotation =
    normaliseAngle(
      trailPosition.rotation +
      (
        critter.trailDirection < 0
          ? Math.PI
          : 0
      )
    );

  if (
    critter.trailBlendElapsedMs <
    critter.trailBlendDurationMs
  ) {
    applyTrailJoinBlend(
      critter,
      trailPosition,
      targetRotation,
      deltaMS
    );
  } else {
    critter.x =
      trailPosition.x;

    critter.y =
      trailPosition.y;

    const followTurnRate =
      resolvePositiveNumber(
        preset.trailFollowTurnRate,
        DEFAULT_TRAIL_FOLLOW_TURN_RATE
      );

    critter.rotation =
      rotateTowards(
        critter.rotation,
        targetRotation,
        followTurnRate *
          deltaSeconds
      );
  }

  applyOffSceneEndpointProximityFade(
    critter,
    preset,
    trail,
    trailPosition
  );

  if (
    advancement.reachedEndpoint &&
    handleOffSceneTrailEndpointArrival(
      critter,
      preset,
      trail,
      advancement,
      movementContext
    )
  ) {
    return;
  }

  if (
    advancement.reachedEndpoint
  ) {
    critter.trailDirection *=
      -1;
  }

  if (
    critter.movementStateElapsedMs >=
    critter.movementStateDurationMs
  ) {
    enterLeavingTrailState(
      critter,
      preset
    );
  }
}

/**
 * Find the preferred nearby trail point using generic trail ecology scoring.
 *
 * The nearest geometric trail is no longer always the best trail. Stronger
 * trails, recently used trails, and future positive/negative influences can
 * now affect the chosen route without putting ant-specific logic into the
 * generic trail ecology module.
 *
 * @param {object} options - Trail search options.
 * @returns {object|null} Preferred trail point or null.
 */
function findPreferredTrailPoint({
  critter,
  preset,
  trails,
  maximumSearchDistancePx,
  movementContext
}) {
  const usableTrails =
    getUsableTrails(
      trails
    );

  if (
    usableTrails.length ===
      0
  ) {
    return null;
  }

  const candidates = [];

  for (
    const trail of
    usableTrails
  ) {
    if (
      isTrailSuppressedByRecentRegionBlock(
        critter,
        trail,
        movementContext
      )
    ) {
      continue;
    }

    const nearestTrailPoint =
      findNearestTrailPoint(
        [
          trail
        ],
        critter.x,
        critter.y,
        maximumSearchDistancePx
      );

    if (
      nearestTrailPoint &&
      !isTrailIdentifierSuppressedByRecentRegionBlock(
        critter,
        nearestTrailPoint.trailId,
        movementContext
      ) &&
      isTrailPointAllowedByRegion(
        movementContext,
        nearestTrailPoint.x,
        nearestTrailPoint.y
      )
    ) {
      candidates.push(
        nearestTrailPoint
      );
    }
  }

  if (
    candidates.length ===
      0
  ) {
    return null;
  }

  const selectedTrail =
    chooseWeightedTrail(
      candidates.map(
        (
          candidate
        ) =>
          candidate.trail
      ),
      {
        point:
          {
            x:
              critter.x,

            y:
              critter.y
          },

        influences:
          resolveTrailInfluencesFromContext(
            movementContext
          ),

        options:
          resolveTrailEcologyOptionsFromContext(
            movementContext
          ),

        random:
          () =>
            randomBetween(
              0,
              1,
              critter
            )
      }
    );

  if (selectedTrail) {
    const selectedCandidate =
      candidates.find(
        (
          candidate
        ) =>
          candidate.trail ===
            selectedTrail
      );

    if (selectedCandidate) {
      return selectedCandidate;
    }
  }

  return candidates.sort(
    (
      firstCandidate,
      secondCandidate
    ) =>
      firstCandidate.distancePx -
        secondCandidate.distancePx
  )[0] ??
    null;
}

/**
 * Apply a visual fade as an ant approaches an off-scene trail endpoint.
 *
 * This produces the appearance of walking out of the visible Scene rather than
 * abruptly reaching an invisible mathematical endpoint and reversing.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} trail - Current ecological trail.
 * @param {object} trailPosition - Current sampled trail position.
 */
function applyOffSceneEndpointProximityFade(
  critter,
  preset,
  trail,
  trailPosition
) {
  if (
    critter.trailEndpointFadeInActive ===
      true
  ) {
    return;
  }

  const endpoint =
    resolveCurrentTravelEndpoint(
      trail,
      critter.trailDirection
    );

  if (
    !isOffSceneTrailEndpoint(
      endpoint
    )
  ) {
    clearTrailEndpointProximityFade(
      critter
    );

    return;
  }

  const fadeDistancePx =
    resolvePositiveNumber(
      preset.trailEndpointFadeDistancePx,
      DEFAULT_TRAIL_ENDPOINT_FADE_DISTANCE_PX
    );

  const remainingDistancePx =
    Math.max(
      0,
      critter.trailDirection < 0
        ? trailPosition.distanceAlongTrailPx
        : trail.totalLengthPx -
          trailPosition.distanceAlongTrailPx
    );

  if (
    remainingDistancePx >=
      fadeDistancePx
  ) {
    clearTrailEndpointProximityFade(
      critter
    );

    return;
  }

  const alpha =
    clamp(
      remainingDistancePx /
        fadeDistancePx,
      0,
      1
    );

  critter.trailEndpointProximityFadeActive =
    true;

  critter.alpha =
    Math.min(
      resolveCurrentAntAlpha(
        critter
      ),
      alpha
    );
}

/**
 * Handle arrival at an off-scene trail endpoint.
 *
 * The ant is moved to the opposite side of the ecological route while fully
 * transparent, then fades back in while continuing to follow the trail. This
 * gives the table-facing illusion of ants leaving the map and returning from a
 * source rather than bouncing off arbitrary endpoints.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} trail - Current ecological trail.
 * @param {object} advancement - Trail advancement result.
 * @param {object} movementContext - Movement context.
 * @returns {boolean} True when the endpoint was consumed.
 */
function handleOffSceneTrailEndpointArrival(
  critter,
  preset,
  trail,
  advancement,
  movementContext
) {
  const reachedEndpoint =
    resolveReachedTrailEndpoint(
      trail,
      advancement
    );

  if (
    !isOffSceneTrailEndpoint(
      reachedEndpoint
    )
  ) {
    return false;
  }

  const reentryFromSource =
    reachedEndpoint.kind ===
      TRAIL_ENDPOINT_KINDS.SINK;

  const reentryDistancePx =
    resolveTrailReentryDistance(
      trail,
      preset,
      reentryFromSource
    );

  const reentryPosition =
    getTrailPosition(
      trail,
      reentryDistancePx,
      critter.trailOffsetPx
    );

  if (!reentryPosition) {
    enterWanderingState(
      critter,
      preset
    );

    return true;
  }

  if (
    !isTrailPointAllowedByRegion(
      movementContext,
      reentryPosition.x,
      reentryPosition.y
    )
  ) {
    handleTrailRegionRestrictionBlock(
      critter,
      preset,
      movementContext
    );

    return true;
  }

  critter.trailDistancePx =
    reentryPosition.distanceAlongTrailPx;

  critter.trailDirection =
    reentryFromSource
      ? 1
      : -1;

  critter.x =
    reentryPosition.x;

  critter.y =
    reentryPosition.y;

  critter.rotation =
    normaliseAngle(
      reentryPosition.rotation +
      (
        critter.trailDirection < 0
          ? Math.PI
          : 0
      )
    );

  critter.trailBlendElapsedMs =
    critter.trailBlendDurationMs;

  activateTrailEndpointFadeIn(
    critter,
    preset
  );

  recordTrailUseForAnt(
    critter,
    movementContext
  );

  return true;
}

/**
 * Resolve the endpoint currently being travelled towards.
 *
 * @param {object} trail - Current trail.
 * @param {number} direction - Trail direction.
 * @returns {object|null} Endpoint or null.
 */
function resolveCurrentTravelEndpoint(
  trail,
  direction
) {
  return direction < 0
    ? trail?.sourceEndpoint ??
      null
    : trail?.sinkEndpoint ??
      null;
}

/**
 * Resolve the endpoint reached by an advancement result.
 *
 * @param {object} trail - Current trail.
 * @param {object} advancement - Trail advancement result.
 * @returns {object|null} Endpoint or null.
 */
function resolveReachedTrailEndpoint(
  trail,
  advancement
) {
  if (
    advancement?.reachedStart ===
      true
  ) {
    return trail?.sourceEndpoint ??
      null;
  }

  if (
    advancement?.reachedEnd ===
      true
  ) {
    return trail?.sinkEndpoint ??
      null;
  }

  return null;
}

/**
 * Determine whether an endpoint represents an off-scene route exit.
 *
 * @param {object|null} endpoint - Candidate endpoint.
 * @returns {boolean} True when off-scene.
 */
function isOffSceneTrailEndpoint(
  endpoint
) {
  return endpoint?.offScene ===
    true ||
    endpoint?.placement ===
      "off-scene";
}

/**
 * Resolve the distance along the trail used after re-entry.
 *
 * @param {object} trail - Current trail.
 * @param {object} preset - Active ant preset.
 * @param {boolean} reentryFromSource - Whether to re-enter from source.
 * @returns {number} Distance along trail.
 */
function resolveTrailReentryDistance(
  trail,
  preset,
  reentryFromSource
) {
  const reentryDistancePx =
    resolvePositiveNumber(
      preset.trailEndpointReentryDistancePx,
      DEFAULT_TRAIL_ENDPOINT_REENTRY_DISTANCE_PX
    );

  if (
    reentryFromSource
  ) {
    return clamp(
      reentryDistancePx,
      0,
      trail.totalLengthPx
    );
  }

  return clamp(
    trail.totalLengthPx -
      reentryDistancePx,
    0,
    trail.totalLengthPx
  );
}

/**
 * Activate a short alpha fade-in after an off-scene trail re-entry.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 */
function activateTrailEndpointFadeIn(
  critter,
  preset
) {
  critter.trailEndpointProximityFadeActive =
    false;

  critter.trailEndpointFadeInActive =
    true;

  critter.trailEndpointFadeInElapsedMs =
    0;

  critter.trailEndpointFadeInDurationMs =
    resolvePositiveNumber(
      preset.trailEndpointReentryFadeDurationMs,
      DEFAULT_TRAIL_ENDPOINT_REENTRY_FADE_DURATION_MS
    );

  critter.alpha =
    0;
}

/**
 * Update any active trail endpoint visual recovery.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {number} deltaMS - Safe elapsed time.
 */
function updateTrailEndpointVisualRecovery(
  critter,
  preset,
  deltaMS
) {
  if (
    critter.trailEndpointFadeInActive !==
      true
  ) {
    return;
  }

  const durationMs =
    resolvePositiveNumber(
      critter.trailEndpointFadeInDurationMs,
      resolvePositiveNumber(
        preset.trailEndpointReentryFadeDurationMs,
        DEFAULT_TRAIL_ENDPOINT_REENTRY_FADE_DURATION_MS
      )
    );

  critter.trailEndpointFadeInElapsedMs =
    Math.min(
      durationMs,
      (
        Number(
          critter.trailEndpointFadeInElapsedMs
        ) || 0
      ) +
        Math.max(
          0,
          Number(
            deltaMS
          ) || 0
        )
    );

  const progress =
    durationMs > 0
      ? critter.trailEndpointFadeInElapsedMs /
        durationMs
      : 1;

  critter.alpha =
    smoothstep(
      clamp(
        progress,
        0,
        1
      )
    );

  if (
    progress >=
      1
  ) {
    critter.trailEndpointFadeInActive =
      false;

    critter.trailEndpointFadeInElapsedMs =
      0;

    critter.alpha =
      1;
  }
}

/**
 * Clear a proximity fade when the ant is no longer approaching an off-scene
 * endpoint.
 *
 * @param {object} critter - Mutable living ant state.
 */
function clearTrailEndpointProximityFade(
  critter
) {
  if (
    critter.trailEndpointProximityFadeActive !==
      true
  ) {
    return;
  }

  critter.trailEndpointProximityFadeActive =
    false;

  if (
    critter.trailEndpointFadeInActive !==
      true
  ) {
    critter.alpha =
      1;
  }
}

/**
 * Resolve the ant's current alpha without allowing missing values to become
 * zero.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number} Current alpha.
 */
function resolveCurrentAntAlpha(
  critter
) {
  const alpha =
    Number(
      critter.alpha
    );

  return Number.isFinite(
    alpha
  )
    ? clamp(
        alpha,
        0,
        1
      )
    : 1;
}

/**
 * Record generic trail use when a trail ecology state is available.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object|null} movementContext - Movement context.
 */
function recordTrailUseForAnt(
  critter,
  movementContext
) {
  const trailEcologyState =
    resolveTrailEcologyStateFromContext(
      movementContext
    );

  if (
    !trailEcologyState ||
    typeof critter.trailId !==
      "string"
  ) {
    return;
  }

  try {
    recordTrailUse(
      trailEcologyState,
      critter.trailId
    );
  } catch {
    // Trail use is diagnostic/ecological state, not core movement safety.
  }
}

/**
 * Ease an ant from free movement onto a moving trail target.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} trailPosition - Current position on the trail.
 * @param {number} targetRotation - Current target trail heading.
 * @param {number} deltaMS - Safe elapsed time.
 */
export function applyTrailJoinBlend(
  critter,
  trailPosition,
  targetRotation,
  deltaMS
) {
  critter.trailBlendElapsedMs =
    Math.min(
      critter.trailBlendDurationMs,
      critter.trailBlendElapsedMs +
        deltaMS
    );

  const rawProgress =
    critter.trailBlendDurationMs > 0
      ? (
          critter.trailBlendElapsedMs /
          critter.trailBlendDurationMs
        )
      : 1;

  const blendProgress =
    smoothstep(
      clamp(
        rawProgress,
        0,
        1
      )
    );

  const startX =
    Number.isFinite(
      critter.trailBlendStartX
    )
      ? critter.trailBlendStartX
      : critter.x;

  const startY =
    Number.isFinite(
      critter.trailBlendStartY
    )
      ? critter.trailBlendStartY
      : critter.y;

  const startRotation =
    Number.isFinite(
      critter.trailBlendStartRotation
    )
      ? critter.trailBlendStartRotation
      : critter.rotation;

  critter.x =
    interpolateNumber(
      startX,
      trailPosition.x,
      blendProgress
    );

  critter.y =
    interpolateNumber(
      startY,
      trailPosition.y,
      blendProgress
    );

  critter.rotation =
    interpolateAngle(
      startRotation,
      targetRotation,
      blendProgress
    );
}

/**
 * Begin leaving a procedural trail.
 *
 * The ant retains approximately the same heading with a small random
 * deviation, then ordinary wandering movement carries it away from the route.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 */
export function enterLeavingTrailState(
  critter,
  preset
) {
  setMovementState(
    critter,
    ANT_MOVEMENT_STATES.LEAVING_TRAIL,
    randomRangeValue(
      resolveRange(
        preset.trailExitDurationRangeMs,
        DEFAULT_TRAIL_EXIT_DURATION_RANGE_MS
      ),
      critter
    )
  );

  const exitVariation =
    resolvePositiveNumber(
      preset.trailExitAngleRange,
      DEFAULT_TRAIL_EXIT_ANGLE_RANGE
    );

  const exitAngle =
    randomBetween(
      -exitVariation,
      exitVariation,
      critter
    );

  critter.rotation =
    normaliseAngle(
      critter.rotation +
      exitAngle
    );

  critter.targetRotation =
    critter.rotation;

  critter.pauseRemainingMs =
    0;

  clearTrailAssignment(
    critter,
    false
  );

  clearTrailEndpointProximityFade(
    critter
  );
}

/**
 * Update an ant while it moves away from a trail.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 */
export function updateLeavingTrailState(
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext
) {
  updateTrailEndpointVisualRecovery(
    critter,
    preset,
    deltaMS
  );

  const movementResult =
    performWanderingMovement(
      critter,
      preset,
      sceneRect,
      deltaMS,
      movementContext
    );

  if (
    handleTrailMovementRegionBlock(
      critter,
      preset,
      movementResult,
      movementContext
    )
  ) {
    return;
  }

  const wallCollisionResult =
    extractWallCollisionResult(
      movementResult,
      critter
    );

  if (
    handleWallCollisionFromFreeState(
      critter,
      preset,
      wallCollisionResult
    )
  ) {
    return;
  }

  if (
    critter.movementStateElapsedMs >=
    critter.movementStateDurationMs
  ) {
    enterWanderingState(
      critter,
      preset
    );
  }
}

/**
 * Keep a trail-seeking ant inside the active Scene rectangle.
 *
 * This helper used to live in the monolithic antBehaviour.js file. The split
 * refactor left updateSeekingTrailState(...) calling it from antTrails.js
 * without carrying the helper across, which caused a ReferenceError when ants
 * approached trails.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} sceneRect - Active Scene rectangle.
 */
function constrainCritterToScene(
  critter,
  sceneRect
) {
  const left =
    Number(
      sceneRect?.x ??
      sceneRect?.left
    );

  const top =
    Number(
      sceneRect?.y ??
      sceneRect?.top
    );

  const width =
    Number(
      sceneRect?.width
    );

  const height =
    Number(
      sceneRect?.height
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      width
    ) ||
    !Number.isFinite(
      height
    ) ||
    width <= 0 ||
    height <= 0
  ) {
    return;
  }

  critter.x =
    clamp(
      critter.x,
      left,
      left + width
    );

  critter.y =
    clamp(
      critter.y,
      top,
      top + height
    );
}

/**
 * Handle generic movement reporting a Region restriction block while the ant is
 * interacting with trail behaviour.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object|null} movementResult - Generic movement result.
 * @param {object|null} movementContext - Movement context.
 * @returns {boolean} True when trail state was cancelled.
 */
function handleTrailMovementRegionBlock(
  critter,
  preset,
  movementResult,
  movementContext
) {
  if (
    movementResult?.blockedByRegion !==
      true
  ) {
    return false;
  }

  handleTrailRegionRestrictionBlock(
    critter,
    preset,
    movementContext
  );

  return true;
}

/**
 * Cancel trail-specific state when the active Region restriction rejects the
 * current trail target or movement step.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object|null} movementContext - Movement context.
 */
function handleTrailRegionRestrictionBlock(
  critter,
  preset,
  movementContext
) {
  rememberRegionBlockedTrail(
    critter,
    movementContext
  );

  clearTrailAssignment(
    critter,
    false
  );

  clearTrailEndpointProximityFade(
    critter
  );

  critter.trailEndpointFadeInActive =
    false;

  critter.trailEndpointFadeInElapsedMs =
    0;

  critter.alpha =
    1;

  critter.rotation =
    resolveTrailRegionEscapeRotation(
      critter,
      movementContext
    );

  critter.pauseRemainingMs =
    0;

  enterWanderingState(
    critter,
    preset
  );

  restartWanderingTimer(
    critter,
    preset
  );

  critter.movementStateDurationMs =
    Math.max(
      Number(
        critter.movementStateDurationMs
      ) ||
        0,
      DEFAULT_REGION_BLOCKED_TRAIL_WANDER_RECOVERY_MS
    );
}

/**
 * Remember the trail which just tried to leave the active Region.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object|null} movementContext - Movement context.
 */
function rememberRegionBlockedTrail(
  critter,
  movementContext
) {
  const trailId =
    normaliseTrailIdentifier(
      critter.trailId
    );

  if (!trailId) {
    return;
  }

  const currentTimeMs =
    resolveMovementContextTimeMs(
      movementContext
    );

  critter.regionBlockedTrailId =
    trailId;

  critter.regionBlockedTrailUntilMs =
    currentTimeMs +
    randomBetween(
      DEFAULT_REGION_BLOCKED_TRAIL_COOLDOWN_RANGE_MS[0],
      DEFAULT_REGION_BLOCKED_TRAIL_COOLDOWN_RANGE_MS[1],
      critter
    );
}

/**
 * Determine whether this trail is currently suppressed after a Region block.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} trail - Candidate trail.
 * @param {object|null} movementContext - Movement context.
 * @returns {boolean} True when the trail should be skipped.
 */
function isTrailSuppressedByRecentRegionBlock(
  critter,
  trail,
  movementContext
) {
  return isTrailIdentifierSuppressedByRecentRegionBlock(
    critter,
    trail?.trailId ??
      trail?.id ??
      trail?._id,
    movementContext
  );
}

/**
 * Determine whether a specific trail id is suppressed after a Region block.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {unknown} trailId - Candidate trail identifier.
 * @param {object|null} movementContext - Movement context.
 * @returns {boolean} True when the trail id should be skipped.
 */
function isTrailIdentifierSuppressedByRecentRegionBlock(
  critter,
  trailId,
  movementContext
) {
  const blockedTrailId =
    normaliseTrailIdentifier(
      critter.regionBlockedTrailId
    );

  if (!blockedTrailId) {
    return false;
  }

  const candidateTrailId =
    normaliseTrailIdentifier(
      trailId
    );

  if (
    !candidateTrailId ||
    candidateTrailId !==
      blockedTrailId
  ) {
    return false;
  }

  const blockedUntilMs =
    Number(
      critter.regionBlockedTrailUntilMs
    );

  if (
    !Number.isFinite(
      blockedUntilMs
    )
  ) {
    clearRememberedRegionBlockedTrail(
      critter
    );

    return false;
  }

  if (
    resolveMovementContextTimeMs(
      movementContext
    ) >=
      blockedUntilMs
  ) {
    clearRememberedRegionBlockedTrail(
      critter
    );

    return false;
  }

  return true;
}

/**
 * Clear remembered Region-blocked trail state.
 *
 * @param {object} critter - Mutable living ant state.
 */
function clearRememberedRegionBlockedTrail(
  critter
) {
  critter.regionBlockedTrailId =
    null;

  critter.regionBlockedTrailUntilMs =
    null;
}

/**
 * Resolve an inward escape rotation after a trail Region block.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object|null} movementContext - Movement context.
 * @returns {number} Escape rotation.
 */
function resolveTrailRegionEscapeRotation(
  critter,
  movementContext
) {
  const sampledPoint =
    sampleAllowedTrailRegionPoint(
      critter,
      movementContext
    );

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
    return normaliseAngle(
      Math.atan2(
        sampledPoint.y -
          critter.y,
        sampledPoint.x -
          critter.x
      )
    );
  }

  return normaliseAngle(
    critter.rotation +
      Math.PI +
      randomBetween(
        -Math.PI / 5,
        Math.PI / 5,
        critter
      )
  );
}

/**
 * Sample an allowed Region point from the movement context, when available.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object|null} movementContext - Movement context.
 * @returns {{x:number,y:number}|null} Sampled point or null.
 */
function sampleAllowedTrailRegionPoint(
  critter,
  movementContext
) {
  const options = {
    random:
      typeof critter?.random ===
        "function"
        ? critter.random
        : Math.random,
    sceneRect:
      movementContext?.sceneRect ??
      movementContext?.bounds ??
      null,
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

  const regionRestrictions =
    movementContext?.services?.regionRestrictions;

  if (
    typeof regionRestrictions?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return regionRestrictions.sampleAllowedRegionPoint(
      options
    );
  }

  return null;
}

/**
 * Resolve current movement-context time.
 *
 * @param {object|null} movementContext - Movement context.
 * @returns {number} Time in milliseconds.
 */
function resolveMovementContextTimeMs(
  movementContext
) {
  const candidate =
    movementContext?.frame?.currentTime ??
    movementContext?.currentTime;

  const numericCandidate =
    Number(
      candidate
    );

  return Number.isFinite(
    numericCandidate
  )
    ? numericCandidate
    : Date.now();
}

/**
 * Normalise a trail identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseTrailIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

/**
 * Determine whether a trail target point is allowed under the active Region
 * restriction.
 *
 * @param {object|null} movementContext - Movement context.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {boolean} True when the point may be used.
 */
function isTrailPointAllowedByRegion(
  movementContext,
  x,
  y
) {
  if (
    !Number.isFinite(
      Number(
        x
      )
    ) ||
    !Number.isFinite(
      Number(
        y
      )
    )
  ) {
    return false;
  }

  if (
    isRegionRestrictionActiveForTrail(
      movementContext
    ) !==
      true
  ) {
    return true;
  }

  const pointX =
    Number(
      x
    );

  const pointY =
    Number(
      y
    );

  if (
    typeof movementContext?.isMovementPointAllowed ===
      "function"
  ) {
    return movementContext.isMovementPointAllowed(
      pointX,
      pointY
    ) !==
      false;
  }

  if (
    typeof movementContext?.environment?.isMovementPointAllowed ===
      "function"
  ) {
    return movementContext.environment.isMovementPointAllowed(
      pointX,
      pointY
    ) !==
      false;
  }

  if (
    typeof movementContext?.environment?.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return movementContext.environment.isPointAllowedByRegionRestriction(
      pointX,
      pointY
    ) !==
      false;
  }

  const regionRestrictions =
    movementContext?.services?.regionRestrictions;

  if (
    typeof regionRestrictions?.isMovementPointAllowed ===
      "function"
  ) {
    return regionRestrictions.isMovementPointAllowed(
      pointX,
      pointY
    ) !==
      false;
  }

  if (
    typeof regionRestrictions?.isPointAllowed ===
      "function"
  ) {
    return regionRestrictions.isPointAllowed(
      pointX,
      pointY
    ) !==
      false;
  }

  return true;
}

/**
 * Determine whether trail behaviour should apply Region target checks.
 *
 * @param {object|null} movementContext - Movement context.
 * @returns {boolean} True when Region restrictions are active.
 */
function isRegionRestrictionActiveForTrail(
  movementContext
) {
  if (
    movementContext?.regionRestrictionActive ===
      true ||
    movementContext?.regionRestrictionDiagnostics?.active ===
      true ||
    movementContext?.environment?.regionRestrictionDiagnostics?.active ===
      true
  ) {
    return true;
  }

  if (
    typeof movementContext?.environment?.isRegionRestrictionActive ===
      "function" &&
    movementContext.environment.isRegionRestrictionActive() ===
      true
  ) {
    return true;
  }

  const regionRestrictions =
    movementContext?.services?.regionRestrictions;

  if (
    typeof regionRestrictions?.isActive ===
      "function" &&
    regionRestrictions.isActive() ===
      true
  ) {
    return true;
  }

  if (
    typeof regionRestrictions?.getDiagnostics ===
      "function" &&
    regionRestrictions.getDiagnostics()?.active ===
      true
  ) {
    return true;
  }

  return false;
}

/**
 * Restart the wandering interval without changing movement state.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 */
export function restartWanderingTimer(
  critter,
  preset
) {
  critter.movementStateElapsedMs =
    0;

  critter.movementStateDurationMs =
    randomRangeValue(
      resolveRange(
        preset.wanderDurationRangeMs,
        DEFAULT_WANDER_DURATION_RANGE_MS
      ),
      critter
    );
}
