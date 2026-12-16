// scripts/simulation/movement/genericMovement.js

import {
  resolveWallBlockedMovement
} from "./movementWallCollision.js";
import {createMovementRegionQueryContext} from "./regionMovementQueries.js";

import {
  MOVEMENT_BOUNDARY_MODES,
  normaliseMovementConfiguration,
  resolveCritterSpeed,
  resolveScaleSpeedMultiplier
} from "./movementConfiguration.js";

import {
  applyBoundaryBehaviourToMovement,
  clampCritterToScene,
  normaliseRotation,
  wrapCritterToScene
} from "./movementBoundary.js";


import {
  applyLocalNavigationRotation,
  commitLocalNavigationAfterWallCollision,
  resolveLocalNavigationBeforeMovement
} from "./movementLocalNavigation.js";

import {
  randomRangeFromTuple,
  shouldBeginPause,
  updateSteering
} from "./movementSteering.js";

import {
  resolveCurrentRegionRecovery,
  resolveRegionRestrictedMovement
} from "./movementRegionRestriction.js";

import {
  isMovementUpdateContext,
  normaliseMovementUpdateContext,
  resolveMovementConfigurationFromContext
} from "./movementUpdateContext.js";

import {
  clearLastWallCollision,
  createMovementResult,
  validateCritterMovementState
} from "./movementResult.js";

import {
  beginMovementProfilerDetail,
  completeMovementProfilerDetail,
  recordMovementProfilerCounter,
  resolveMovementProfiler
} from "./movementProfiler.js";

export {
  clampCritterToScene,
  MOVEMENT_BOUNDARY_MODES,
  resolveScaleSpeedMultiplier,
  wrapCritterToScene
};

/**
 * Update one living critter using independent wandering movement.
 *
 * This is a generic low-level movement helper. It does not know whether the
 * critter is an ant, mouse, cockroach, maggot, or another registered type.
 *
 * The caller is responsible for deciding whether the critter should currently
 * receive movement updates. In particular, lifecycle eligibility belongs to
 * animation.js and the CritterType implementation. This function does not
 * inspect death records or lifecycle states.
 *
 * The critter runtime state supplies:
 *
 * - x and y world coordinates.
 * - rotation.
 * - speed, currentSpeed, or baseSpeed.
 * - turnRate, currentTurnRate, or baseTurnRate.
 * - a deterministic random function.
 * - pause and steering state.
 *
 * The movement configuration supplies:
 *
 * - pauseChancePerSecond.
 * - pauseRangeMs.
 * - boundaryMode.
 * - optional steeringDurationRangeMs.
 * - optional steeringStrengthRange.
 *
 * Wall context is optional and must be supplied as cached plain segment data.
 * This function never queries Foundry wall collections. When a proposed
 * movement segment crosses a blocking wall segment, the critter is placed just
 * before the collision point. Collision results expose the attempted movement,
 * final position, blocking wall, collision point, wall tangent, and wall normal
 * so species-specific behaviour can react without re-querying wall geometry.
 * Ordinary blocking-wall collisions rotate onto the wall tangent closest to the
 * incoming direction.
 *
 * Callers supply update inputs as a context object:
 *
 *     updateWanderingMovement(critter, config, {
 *       sceneRect,
 *       deltaMS,
 *       wallSegments
 *     })
 *
 * All updates affect local render state only. No Foundry documents are read or
 * written by this function.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} movementConfiguration - Preset or type movement values.
 * @param {object} context - Movement update context.
 * @returns {Readonly<object>} Movement result for diagnostics and behaviour.
 */
export function updateWanderingMovement(
  critter,
  movementConfiguration,
  context
) {
  validateCritterMovementState(
    critter
  );

  const configuration =
    normaliseMovementConfiguration(
      movementConfiguration
    );

  const updateContext =
    createMovementRegionQueryContext(normaliseMovementUpdateContext(context), true);

  const movementProfiler =
    resolveMovementProfiler(
      updateContext,
      context
    );

  recordMovementProfilerCounter(
    movementProfiler,
    "movementCalls"
  );

  recordMovementProfilerCounter(
    movementProfiler,
    updateContext.regionRestrictionActive ===
      true
      ? "regionRestrictionActiveCalls"
      : "regionRestrictionInactiveFastPaths"
  );

  const rectangle =
    updateContext.sceneRect;

  if (
    !Number.isFinite(updateContext.deltaMS) ||
    updateContext.deltaMS <= 0
  ) {
    clearLastWallCollision(
      critter
    );

    return createMovementResult({
      moved:
        false
    });
  }

  let movementDeltaMS =
    updateContext.deltaMS;

  /**
   * Resolve an existing short movement pause.
   *
   * When a pause ends part-way through the current update, only the remaining
   * elapsed time is applied to movement.
   */
  if (critter.paused === true) {
    if (
      critter.pauseRemainingMs >=
      movementDeltaMS
    ) {
      critter.pauseRemainingMs -=
        movementDeltaMS;

      clearLastWallCollision(
        critter
      );

      return createMovementResult({
        moved:
          false,

        paused:
          true
      });
    }

    movementDeltaMS -=
      critter.pauseRemainingMs;

    critter.paused =
      false;

    critter.pauseRemainingMs =
      0;
  }

  /**
   * Test whether the critter begins a new short pause.
   *
   * A Poisson-style probability keeps the configured average chance stable
   * across different update rates.
   */
  if (
    shouldBeginPause(
      critter.random,
      configuration.pauseChancePerSecond,
      movementDeltaMS
    )
  ) {
    critter.paused =
      true;

    critter.pauseRemainingMs =
      randomRangeFromTuple(
        critter.random,
        configuration.pauseRangeMs
      );

    clearLastWallCollision(
      critter
    );

    return createMovementResult({
      moved:
        false,

      paused:
        true
    });
  }

  updateSteering(
    critter,
    configuration,
    movementDeltaMS
  );

  const deltaSeconds =
    movementDeltaMS / 1000;

  const startX =
    critter.x;

  const startY =
    critter.y;

  let movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  const currentRegionRecovery =
    resolveCurrentRegionRecovery({
      critter,
      context:
        updateContext,
      rectangle
    });

  completeMovementProfilerDetail(
    movementProfiler,
    "regionRestriction",
    movementPhaseStartedAt
  );

  if (currentRegionRecovery) {
    clearLastWallCollision(
      critter
    );

    return createMovementResult({
      moved:
        currentRegionRecovery.moved,

      blocked:
        true,

      blockedByWall:
        false,

      blockedByRegion:
        true,

      regionRestricted:
        true,

      regionRecovered:
        currentRegionRecovery.recovered,

      regionRecoveryFailed:
        currentRegionRecovery.recovered !==
          true,

      x:
        critter.x,

      y:
        critter.y,

      rotation:
        critter.rotation,

      attemptedStartX:
        startX,

      attemptedStartY:
        startY,

      attemptedEndX:
        startX,

      attemptedEndY:
        startY,

      finalX:
        critter.x,

      finalY:
        critter.y
    });
  }

  const desiredRotation =
    normaliseRotation(
      critter.rotation +
      critter.steeringRate *
        deltaSeconds
    );

  const speed =
    resolveCritterSpeed(
      critter,
      configuration
    );

  const movementDistance =
    speed *
    deltaSeconds;

  movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  const localNavigation =
    resolveLocalNavigationBeforeMovement({
      critter,
      configuration,
      context:
        updateContext,
      desiredRotation,
      movementDistance
    });

  const nextRotation =
    applyLocalNavigationRotation({
      critter,
      configuration,
      desiredRotation,
      decision:
        localNavigation,
      deltaMS:
        movementDeltaMS
    });

  completeMovementProfilerDetail(
    movementProfiler,
    "localNavigation",
    movementPhaseStartedAt
  );

  const proposedX =
    startX +
    Math.cos(
      nextRotation
    ) *
    movementDistance;

  const proposedY =
    startY +
    Math.sin(
      nextRotation
    ) *
    movementDistance;

  movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  const wallMovement =
    resolveWallBlockedMovement({
      startX,
      startY,
      proposedX,
      proposedY,
      rotation:
        nextRotation,

      wallSegments:
        updateContext.wallSegments,

      profiler:
        movementProfiler
    });

  completeMovementProfilerDetail(
    movementProfiler,
    "finalWallCollision",
    movementPhaseStartedAt
  );

  movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  const boundedMovement =
    applyBoundaryBehaviourToMovement({
      movement:
        {
          ...wallMovement,
          boundaryAvoided:
            localNavigation.boundaryLimited ===
            true
        },

      boundaryMode:
        configuration.boundaryMode,

      rectangle
    });

  completeMovementProfilerDetail(
    movementProfiler,
    "boundaryResolution",
    movementPhaseStartedAt
  );

  movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  const regionMovement =
    resolveRegionRestrictedMovement({
      context:
        updateContext,
      critter,
      startX,
      startY,
      attemptedEndX:
        proposedX,
      attemptedEndY:
        proposedY,
      movement:
        boundedMovement
    });

  completeMovementProfilerDetail(
    movementProfiler,
    "regionRestriction",
    movementPhaseStartedAt
  );

  critter.x =
    regionMovement.x;

  critter.y =
    regionMovement.y;

  critter.rotation =
    regionMovement.rotation;

  movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  const collisionNavigation =
    wallMovement.blockedByWall ===
      true &&
    regionMovement.blockedByRegion !==
      true
      ? commitLocalNavigationAfterWallCollision({
          critter,
          configuration,
          context:
            updateContext,
          desiredRotation:
            nextRotation,
          movementDistance,
          collisionResult:
            wallMovement
        })
      : null;

  completeMovementProfilerDetail(
    movementProfiler,
    "localNavigation",
    movementPhaseStartedAt
  );

  movementPhaseStartedAt =
    beginMovementProfilerDetail(
      movementProfiler
    );

  if (
    collisionNavigation?.active ===
      true
  ) {
    critter.rotation =
      collisionNavigation.rotation;
  }

  const effectiveLocalNavigation =
    collisionNavigation?.active ===
      true
      ? critter.lastLocalNavigation ??
        collisionNavigation
      : localNavigation;

  if (
    regionMovement.blockedByRegion ===
      true
  ) {
    clearLastWallCollision(
      critter
    );
  } else if (
    wallMovement.blocked
  ) {
    critter.lastWallCollision =
      Object.freeze({
        blocked:
          true,

        blockedByWall:
          true,

        wallId:
          wallMovement.wallId,

        wallSegment:
          wallMovement.wallSegment,

        secondaryWallId:
          wallMovement.secondaryWallId,

        secondaryWallSegment:
          wallMovement.secondaryWallSegment,

        secondaryCollisionX:
          wallMovement.secondaryCollisionX,

        secondaryCollisionY:
          wallMovement.secondaryCollisionY,

        collisionX:
          wallMovement.collisionX,

        collisionY:
          wallMovement.collisionY,

        approachRotation:
          wallMovement.approachRotation,

        incomingRotation:
          wallMovement.incomingRotation,

        tangentRotation:
          wallMovement.tangentRotation,

        surfaceTangentRotation:
          wallMovement.surfaceTangentRotation,

        tangentX:
          wallMovement.tangentX,

        tangentY:
          wallMovement.tangentY,

        wallTangentX:
          wallMovement.wallTangentX ??
          wallMovement.tangentX,

        wallTangentY:
          wallMovement.wallTangentY ??
          wallMovement.tangentY,

        normalX:
          wallMovement.normalX,

        normalY:
          wallMovement.normalY,

        contactX:
          wallMovement.contactX,

        contactY:
          wallMovement.contactY,

        wallFollowingAllowed:
          wallMovement.wallFollowingAllowed ===
            true,

        attemptedStartX:
          wallMovement.attemptedStartX,

        attemptedStartY:
          wallMovement.attemptedStartY,

        attemptedEndX:
          wallMovement.attemptedEndX,

        attemptedEndY:
          wallMovement.attemptedEndY,

        finalX:
          wallMovement.finalX,

        finalY:
          wallMovement.finalY
      });
  } else {
    clearLastWallCollision(
      critter
    );
  }

  const movementResult =
    createMovementResult({
    moved:
      true,

    blocked:
      regionMovement.blocked,

    blockedByWall:
      regionMovement.blockedByWall,

    blockedByRegion:
      regionMovement.blockedByRegion,

    regionRestricted:
      regionMovement.regionRestricted,

    regionRecovered:
      regionMovement.regionRecovered,

    regionRecoveryFailed:
      regionMovement.regionRecoveryFailed,

    boundaryAvoided:
      effectiveLocalNavigation?.boundaryLimited ===
        true ||
      regionMovement.boundaryAvoided ===
        true,

    wallAvoided:
      effectiveLocalNavigation?.wallLimited ===
        true,

    regionAvoided:
      effectiveLocalNavigation?.regionLimited ===
        true,

    localNavigation:
      effectiveLocalNavigation,

    wallId:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.wallId,

    wallSegment:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.wallSegment,

    secondaryWallId:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.secondaryWallId,

    secondaryWallSegment:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.secondaryWallSegment,

    secondaryCollisionX:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.secondaryCollisionX,

    secondaryCollisionY:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.secondaryCollisionY,

    collisionX:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.collisionX,

    collisionY:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.collisionY,

    approachRotation:
      regionMovement.blockedByRegion ===
        true
        ? regionMovement.approachRotation
        : wallMovement.approachRotation,

    incomingRotation:
      regionMovement.blockedByRegion ===
        true
        ? regionMovement.incomingRotation
        : wallMovement.incomingRotation,

    tangentRotation:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.tangentRotation,

    surfaceTangentRotation:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.surfaceTangentRotation,

    tangentX:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.tangentX,

    tangentY:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.tangentY,

    wallTangentX:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.wallTangentX ??
          wallMovement.tangentX,

    wallTangentY:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.wallTangentY ??
          wallMovement.tangentY,

    normalX:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.normalX,

    normalY:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.normalY,

    contactX:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.contactX,

    contactY:
      regionMovement.blockedByRegion ===
        true
        ? null
        : wallMovement.contactY,

    wallFollowingAllowed:
      regionMovement.blockedByRegion ===
        true
        ? false
        : wallMovement.wallFollowingAllowed ===
          true,

    x:
      critter.x,

    y:
      critter.y,

    rotation:
      critter.rotation,

    attemptedStartX:
      regionMovement.attemptedStartX,

    attemptedStartY:
      regionMovement.attemptedStartY,

    attemptedEndX:
      regionMovement.attemptedEndX,

    attemptedEndY:
      regionMovement.attemptedEndY,

    finalX:
      regionMovement.finalX ??
      critter.x,

    finalY:
      regionMovement.finalY ??
      critter.y
  });

  completeMovementProfilerDetail(
    movementProfiler,
    "resultAndStateCommit",
    movementPhaseStartedAt
  );

  return movementResult;
}

/**
 * Generic context-object wrapper for future movement callers.
 *
 * This wrapper keeps the low-level wandering implementation available under a
 * neutral name that can be shared by behaviour modules as critter types become
 * more varied.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} movementConfiguration - Preset or type movement values.
 * @param {object} context - Movement update context.
 * @returns {Readonly<object>} Movement result for diagnostics and behaviour.
 */
export function updateCritterMovement(
  critter,
  movementConfigurationOrContext,
  context = undefined
) {
  if (
    context ===
      undefined &&
    movementConfigurationOrContext &&
    typeof movementConfigurationOrContext ===
      "object" &&
    isMovementUpdateContext(
      movementConfigurationOrContext
    )
  ) {
    const movementConfiguration =
      resolveMovementConfigurationFromContext(
        movementConfigurationOrContext
      );

    return updateWanderingMovement(
      critter,
      movementConfiguration,
      movementConfigurationOrContext
    );
  }

  return updateWanderingMovement(
    critter,
    movementConfigurationOrContext,
    context
  );
}
