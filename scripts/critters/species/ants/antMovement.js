// scripts/critters/species/ants/antMovement.js

/**
 * Purpose
 *
 * This module owns ant-specific movement requests: recording wall-approach
 * positions, steering ants toward targets, applying temporary speed changes,
 * and adapting those requests to the generic movement capability. It does not
 * build wall geometry, choose source walls, manage trails, or decide ant state
 * transitions. When a population MovementResolver is present it is used as the
 * movement capability; direct movement.js calls remain the compatibility
 * fallback.
 */

import * as movement from "../../../simulation/movement/genericMovement.js";

import {
  resolveAmbientCrittersFrame
} from "../../../runtime/frame/AmbientCrittersFrame.js";

import {
  firstPresentCandidate,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  isPreparedStandardMovementContext,
  resolveMovementEnvironment,
  resolveMovementService,
  resolveStandardMovementWallPolicy,
  resolveStandardWallSegmentCandidates
} from "../../../simulation/movement/MovementResolver.js";

import {
  DEFAULT_FOOD_NODE_FEEDING_RADIUS_PX,
  DEFAULT_FOOD_NODE_FEEDING_SPEED_MULTIPLIER,
  DEFAULT_FOOD_NODE_FEEDING_TURN_JITTER_RADIANS,
  DEFAULT_FOOD_NODE_FEEDING_TURN_RATE,
  DEFAULT_FOOD_NODE_WANDER_MINIMUM_SCORE,
  DEFAULT_FOOD_NODE_WANDER_RADIUS_PX,
  DEFAULT_FOOD_NODE_WANDER_TURN_RATE,
  DEFAULT_TRAIL_SEEK_TURN_RATE
} from "./antConstants.js";


import {
  clamp,
  normaliseAngle,
  normaliseVector,
  resolveCritterSpeed,
  resolvePositiveNumber,
  rotateTowards
} from "./antUtilities.js";

const FOOD_ECOLOGY_NODE_KIND = "food";
const ATTRACT_ECOLOGY_NODE_POLARITY = "attract";

/**
 * Record the ant's position immediately before asking movement.js to advance.
 *
 * movement.js is now authoritative for wall side, but this stored approach
 * position remains useful for diagnostics and future behaviour extensions.
 *
 * @param {object} critter - Mutable living ant state.
 */
export function recordWallFollowApproachPosition(
  critter
) {
  if (
    Number.isFinite(
      critter?.x
    ) &&
    Number.isFinite(
      critter?.y
    )
  ) {
    critter.wallFollowApproachX =
      critter.x;

    critter.wallFollowApproachY =
      critter.y;
  }
}

/**
 * Perform ordinary wandering movement through movement.js.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 * @returns {object|null} Movement result, when movement.js returns one.
 */
export function performWanderingMovement(
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext
) {
  const foodInteraction =
    applyFoodEcologyWanderBias(
      critter,
      preset,
      deltaMS,
      movementContext
    );

  recordWallFollowApproachPosition(
    critter
  );

  const movementCallContext =
    createMovementCallContext({
      sceneRect,
      deltaMS,
      movementContext,
      preset,
      mode:
        "wandering"
    });

  return runWanderingMovementWithFoodInteraction({
    critter,
    preset,
    sceneRect,
    deltaMS,
    movementContext,
    movementCallContext,
    foodInteraction
  });
}

/**
 * Move along the ant's current rotation through movement.js.
 *
 * This is used by seeking and wall-following. It keeps wall blocking owned by
 * movement.js while allowing ant behaviour to decide the desired heading.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 * @returns {object|null} Movement result, when movement.js returns one.
 */
export function performForwardMovement(
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext
) {
  recordWallFollowApproachPosition(
    critter
  );

  const movementCallContext =
    createMovementCallContext({
      sceneRect,
      deltaMS,
      movementContext,
      preset,
      mode:
        "directed",
      speedPxPerSecond:
        resolveCritterSpeed(
          critter
        ),
      rotation:
        critter.rotation
    });

  const movementProfileStartedAt =
    beginAntMovementResolutionProfile(
      movementContext
    );

  const movementService =
    resolveMovementService(
      movementContext
    );

  if (
    typeof movementService?.resolve ===
      "function"
  ) {
    const result =
      movementService.resolve(
        critter,
        movementCallContext,
        resolveMovementEnvironment(
          movementContext
        )
      );

    completeAntMovementResolutionProfile(
      movementContext,
      movementProfileStartedAt
    );

    return result ??
      null;
  }

  if (
    typeof movement.updateCritterMovement ===
      "function"
  ) {
    const result =
      movement.updateCritterMovement(
        critter,
        movementCallContext
      );

    completeAntMovementResolutionProfile(
      movementContext,
      movementProfileStartedAt
    );

    return result ??
      null;
  }

  if (
    typeof movement.updateWanderingMovement ===
      "function"
  ) {
    const result =
      movement.updateWanderingMovement(
        critter,
        preset,
        movementCallContext
      );

    completeAntMovementResolutionProfile(
      movementContext,
      movementProfileStartedAt
    );

    return result ??
      null;
  }

  const fallbackResult =
    performFallbackForwardMovement(
      critter,
      sceneRect,
      deltaMS
    );

  completeAntMovementResolutionProfile(
    movementContext,
    movementProfileStartedAt
  );

  return fallbackResult;
}

/**
 * Move forward through movement.js with a temporary speed multiplier.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 * @param {number} speedMultiplier - Temporary movement speed multiplier.
 * @returns {object|null} Movement result, when movement.js returns one.
 */
export function performForwardMovementWithSpeedMultiplier(
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext,
  speedMultiplier
) {
  const hadCurrentSpeed =
    Object.prototype.hasOwnProperty.call(
      critter,
      "currentSpeed"
    );

  const previousCurrentSpeed =
    critter.currentSpeed;

  critter.currentSpeed =
    resolveCritterSpeed(
      critter
    ) *
    resolvePositiveNumber(
      speedMultiplier,
      1
    );

  try {
    return performForwardMovement(
      critter,
      preset,
      sceneRect,
      deltaMS,
      movementContext
    );
  } finally {
    if (hadCurrentSpeed) {
      critter.currentSpeed =
        previousCurrentSpeed;
    } else {
      delete critter.currentSpeed;
    }
  }
}

/**
 * Fallback movement used only when movement.js does not expose a movement
 * function. This fallback cannot report wall collisions.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @returns {object} Fallback movement result.
 */
export function performFallbackForwardMovement(
  critter,
  sceneRect,
  deltaMS
) {
  const deltaSeconds =
    deltaMS / 1000;

  const speedPxPerSecond =
    resolveCritterSpeed(
      critter
    );

  critter.x +=
    Math.cos(
      critter.rotation
    ) *
    speedPxPerSecond *
    deltaSeconds;

  critter.y +=
    Math.sin(
      critter.rotation
    ) *
    speedPxPerSecond *
    deltaSeconds;

  constrainCritterToScene(
    critter,
    sceneRect
  );

  return {
    moved:
      true,

    wallCollision:
      null
  };
}

/**
 * Steer an ant towards a world-space target with capped angular movement.
 *
 * The resulting forward movement is delegated to movement.js so wall blocking
 * and collision reporting remain centralised outside ant behaviour.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {number} targetX - Target world-space x coordinate.
 * @param {number} targetY - Target world-space y coordinate.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 * @returns {object|null} Movement result from movement.js, when available.
 */
export function steerCritterTowardsPoint(
  critter,
  targetX,
  targetY,
  preset,
  sceneRect,
  deltaMS,
  movementContext
) {
  return steerCritterTowardsPointWithTurnRate(
    critter,
    targetX,
    targetY,
    preset,
    sceneRect,
    deltaMS,
    movementContext,
    resolvePositiveNumber(
      preset.trailSeekTurnRate,
      DEFAULT_TRAIL_SEEK_TURN_RATE
    )
  );
}

/**
 * Steer an ant towards a world-space target with an explicit turn rate.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {number} targetX - Target world-space x coordinate.
 * @param {number} targetY - Target world-space y coordinate.
 * @param {object} preset - Active ant preset.
 * @param {object} sceneRect - Active Scene rectangle.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object} movementContext - Wall-aware movement context.
 * @param {number} turnRate - Steering turn rate in radians per second.
 * @returns {object|null} Movement result from movement.js, when available.
 */
export function steerCritterTowardsPointWithTurnRate(
  critter,
  targetX,
  targetY,
  preset,
  sceneRect,
  deltaMS,
  movementContext,
  turnRate
) {
  const differenceX =
    targetX -
    critter.x;

  const differenceY =
    targetY -
    critter.y;

  const desiredRotation =
    Math.atan2(
      differenceY,
      differenceX
    );

  const deltaSeconds =
    deltaMS / 1000;

  critter.rotation =
    rotateTowards(
      critter.rotation,
      desiredRotation,
      resolvePositiveNumber(
        turnRate,
        DEFAULT_TRAIL_SEEK_TURN_RATE
      ) *
        deltaSeconds
    );

  return performForwardMovement(
    critter,
    preset,
    sceneRect,
    deltaMS,
    movementContext
  );
}

/**
 * Keep a trail-seeking ant inside the active Scene rectangle.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} sceneRect - Active Scene rectangle.
 */
export function constrainCritterToScene(
  critter,
  sceneRect
) {
  const left =
    Number(
      sceneRect.x ??
      sceneRect.left
    );

  const top =
    Number(
      sceneRect.y ??
      sceneRect.top
    );

  const width =
    Number(
      sceneRect.width
    );

  const height =
    Number(
      sceneRect.height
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
 * Build the context object passed into movement.js.
 *
 * @param {object} options - Movement context values.
 * @returns {object} Movement call context.
 */
export function createMovementCallContext({
  sceneRect,
  deltaMS,
  movementContext,
  preset = null,
  mode = "wandering",
  speedPxPerSecond = null,
  rotation = null
}) {
  const safeMovementContext =
    movementContext &&
    typeof movementContext ===
      "object" &&
    !Array.isArray(
      movementContext
    )
      ? movementContext
      : {};

  if (
    isPreparedStandardMovementContext(
      safeMovementContext
    )
  ) {
    const frame =
      safeMovementContext.frame ??
      null;

    const candidateDeltaMS =
      frame?.deltaMS ??
      deltaMS ??
      safeMovementContext.deltaMS;

    const safeDeltaMS =
      Number.isFinite(
        candidateDeltaMS
      ) &&
      candidateDeltaMS >
        0
        ? candidateDeltaMS
        : 0;

    const safeSceneRect =
      frame?.sceneRect ??
      sceneRect ??
      safeMovementContext.sceneRect;

    return {
      ...safeMovementContext,

      preset,

      movementConfiguration:
        preset,

      mode,

      bounds:
        safeMovementContext.bounds ??
        safeSceneRect,

      sceneRect:
        safeSceneRect,

      deltaMS:
        safeDeltaMS,

      deltaSeconds:
        safeDeltaMS /
        1000,

      speedPxPerSecond,

      rotation
    };
  }

  const frame =
    resolveAmbientCrittersFrame(
      safeMovementContext
    );

  const environment =
    resolvePopulationEnvironmentReference(
      frame,
      safeMovementContext
    );

  const wallContext =
    {
      ...safeMovementContext,
      frame,
      environment
    };

  const movementWalls =
    resolveStandardWallSegmentCandidates(
      wallContext,
      {
        environment,
        frame,
        requireNonEmpty:
          false
      }
    );

  const candidateDeltaMS =
    frame?.deltaMS ??
    deltaMS;

  const safeDeltaMS =
    Number.isFinite(
      candidateDeltaMS
    ) &&
    candidateDeltaMS > 0
      ? candidateDeltaMS
      : 0;

  const safeSceneRect =
    frame?.sceneRect ??
    sceneRect;

  const services =
    resolvePopulationServicesReference(
      frame,
      safeMovementContext
    );

  return {
    runtime:
      frame?.runtime ??
      safeMovementContext.runtime ??
      null,

    population:
      frame?.population ??
      safeMovementContext.population ??
      null,

    environment:
      environment ??
      null,

    services,

    preset,
    movementConfiguration:
      preset,
    mode,
    localNavigationMode:
      safeMovementContext.localNavigationMode ??
      null,
    bounds:
      safeMovementContext.bounds ??
      safeSceneRect,
    sceneRect:
      safeSceneRect,
    deltaMS:
      safeDeltaMS,
    deltaSeconds:
      safeDeltaMS / 1000,
    speedPxPerSecond,
    rotation,
    frame,

    speciesProfiler:
      resolveAntMovementSpeciesProfiler(
        safeMovementContext
      ),

    currentTime:
      frame?.currentTime ??
      safeMovementContext.currentTime ??
      null,
    tokenMovementContext:
      frame?.tokenMovementContext ??
      safeMovementContext.tokenMovementContext ??
      null,

    ecology:
      safeMovementContext.ecology ??
      services?.ecology ??
      null,

    ecologyNodes:
      resolveMovementEcologyNodeSnapshots(
        safeMovementContext.ecologyNodes,
        frame?.ecologyNodes
      ),

    wallSegments:
      movementWalls,

    wallPolicy:
      resolveStandardMovementWallPolicy(
        wallContext,
        {
          environment,
          frame
        }
      ),

    wallGeometryRevision:
      firstPresentCandidate([
        safeMovementContext.wallGeometryRevision,
        environment?.wallGeometryRevision
      ]),

    regionRestrictionIndex:
      safeMovementContext.regionRestrictionIndex ??
      environment?.getRegionRestrictionIndex?.() ??
      environment?.regionRestrictionIndex ??
      null,

    regionRestrictionDiagnostics:
      safeMovementContext.regionRestrictionDiagnostics ??
      environment?.getRegionRestrictionDiagnostics?.() ??
      environment?.regionRestrictionDiagnostics ??
      null,

    regionRestrictionActive:
      safeMovementContext.regionRestrictionActive ??
      environment?.isRegionRestrictionActive?.() ??
      environment?.regionRestrictionDiagnostics?.active ??
      false,

    isMovementPointAllowed:
      typeof safeMovementContext.isMovementPointAllowed ===
        "function"
        ? safeMovementContext.isMovementPointAllowed
        : typeof environment?.isMovementPointAllowed ===
          "function"
          ? environment.isMovementPointAllowed.bind(
              environment
            )
          : null,

    sampleAllowedRegionPoint:
      typeof safeMovementContext.sampleAllowedRegionPoint ===
        "function"
        ? safeMovementContext.sampleAllowedRegionPoint
        : typeof environment?.sampleAllowedRegionPoint ===
          "function"
          ? environment.sampleAllowedRegionPoint.bind(
              environment
            )
          : null
  };
}

/**
 * Normalise the wall-aware movement context consumed by ant behaviour.
 *
 * @param {object|null} movementContext - Candidate movement context.
 * @param {object} critter - Mutable living ant state.
 * @returns {Readonly<object>} Normalised context.
 */
export function normaliseBehaviourMovementContext(
  movementContext,
  critter
) {
  if (
    isPreparedStandardMovementContext(
      movementContext
    )
  ) {
    return movementContext;
  }

  const frame =
    resolveAmbientCrittersFrame(
      movementContext
    );

  const environment =
    resolvePopulationEnvironmentReference(
      frame,
      movementContext
    );

  const wallContext =
    {
      ...(movementContext ?? {}),
      frame,
      environment
    };

  const movementWalls =
    resolveStandardWallSegmentCandidates(
      wallContext,
      {
        environment,
        frame,
        requireNonEmpty:
          false
      }
    );

  return Object.freeze({
    runtime:
      frame?.runtime ??
      movementContext?.runtime ??
      null,

    population:
      frame?.population ??
      movementContext?.population ??
      null,

    environment:
      environment ??
      null,

    services:
      resolvePopulationServicesReference(
        frame,
        movementContext
      ),

    bounds:
      movementContext?.bounds ??
      null,

    sceneRect:
      frame?.sceneRect ??
      movementContext?.sceneRect ??
      null,

    deltaMS:
      frame?.deltaMS ??
      movementContext?.deltaMS ??
      null,
    deltaSeconds:
      frame?.deltaSeconds ??
      movementContext?.deltaSeconds ??
      null,
    frame,

    speciesProfiler:
      resolveAntMovementSpeciesProfiler(
        movementContext
      ),

    currentTime:
      frame?.currentTime ??
      movementContext?.currentTime ??
      null,
    tokenMovementContext:
      frame?.tokenMovementContext ??
      movementContext?.tokenMovementContext ??
      null,

    ecology:
      movementContext?.ecology ??
      resolvePopulationServicesReference(
        frame,
        movementContext
      )?.ecology ??
      null,

    ecologyNodes:
      resolveMovementEcologyNodeSnapshots(
        movementContext?.ecologyNodes,
        frame?.ecologyNodes
      ),

    wallSegments:
      movementWalls,

    wallPolicy:
      resolveStandardMovementWallPolicy(
        wallContext,
        {
          environment,
          frame
        }
      ),

    wallGeometryRevision:
      firstPresentCandidate([
        movementContext?.wallGeometryRevision,
        environment?.wallGeometryRevision
      ]) ??
      0,

    regionRestrictionIndex:
      movementContext?.regionRestrictionIndex ??
      environment?.getRegionRestrictionIndex?.() ??
      environment?.regionRestrictionIndex ??
      null,

    regionRestrictionDiagnostics:
      movementContext?.regionRestrictionDiagnostics ??
      environment?.getRegionRestrictionDiagnostics?.() ??
      environment?.regionRestrictionDiagnostics ??
      null,

    regionRestrictionActive:
      movementContext?.regionRestrictionActive ??
      environment?.isRegionRestrictionActive?.() ??
      environment?.regionRestrictionDiagnostics?.active ??
      false,

    isMovementPointAllowed:
      typeof movementContext?.isMovementPointAllowed ===
        "function"
        ? movementContext.isMovementPointAllowed
        : typeof environment?.isMovementPointAllowed ===
          "function"
          ? environment.isMovementPointAllowed.bind(
              environment
            )
          : null,

    sampleAllowedRegionPoint:
      typeof movementContext?.sampleAllowedRegionPoint ===
        "function"
        ? movementContext.sampleAllowedRegionPoint
        : typeof environment?.sampleAllowedRegionPoint ===
          "function"
          ? environment.sampleAllowedRegionPoint.bind(
              environment
            )
          : null
  });
}

/**
 * Run wandering movement with an optional temporary food-feeding speed cap.
 *
 * The generic movement resolver already understands critter.currentSpeed. This
 * helper uses that existing capability briefly while an ant is inside a food
 * node's feeding radius, then restores the previous field exactly.
 *
 * @param {object} options - Wandering movement values.
 * @returns {object|null} Movement result, when movement.js returns one.
 */
function runWanderingMovementWithFoodInteraction({
  critter,
  preset,
  sceneRect,
  deltaMS,
  movementContext,
  movementCallContext,
  foodInteraction
}) {
  const speedMultiplier =
    resolveFoodEcologyFeedingSpeedMultiplier(
      foodInteraction,
      preset
    );

  const useTemporarySpeed =
    Number.isFinite(
      speedMultiplier
    ) &&
    speedMultiplier >
      0 &&
    speedMultiplier <
      1;

  const hadCurrentSpeed =
    Object.prototype.hasOwnProperty.call(
      critter,
      "currentSpeed"
    );

  const previousCurrentSpeed =
    critter.currentSpeed;

  if (useTemporarySpeed) {
    critter.currentSpeed =
      resolveCritterSpeed(
        critter
      ) *
      speedMultiplier;
  }

  const movementProfileStartedAt =
    beginAntMovementResolutionProfile(
      movementContext
    );

  try {
    const movementService =
      resolveMovementService(
        movementContext
      );

    if (
      typeof movementService?.updateWandering ===
        "function"
    ) {
      const result =
        movementService.updateWandering(
          critter,
          movementCallContext,
          resolveMovementEnvironment(
            movementContext
          )
        );

      return result ??
        null;
    }

    if (
      typeof movement.updateWanderingMovement ===
        "function"
    ) {
      const result =
        movement.updateWanderingMovement(
          critter,
          preset,
          movementCallContext
        );

      return result ??
        null;
    }

    return performFallbackForwardMovement(
      critter,
      sceneRect,
      deltaMS
    );
  } finally {
    completeAntMovementResolutionProfile(
      movementContext,
      movementProfileStartedAt
    );

    if (useTemporarySpeed) {
      if (hadCurrentSpeed) {
        critter.currentSpeed =
          previousCurrentSpeed;
      } else {
        delete critter.currentSpeed;
      }
    }
  }
}

/**
 * Gently bias free-wandering ants toward nearby attractive food nodes.
 *
 * This is deliberately applied only to wandering movement. Trail following and
 * wall following retain their existing behaviour. When an ant reaches the
 * food's feeding radius it slows down and jitters locally, creating a visible
 * feeding/loiter moment without adding a new movement state.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {number} deltaMS - Safe elapsed time.
 * @param {object|null} movementContext - Generic movement context.
 * @returns {Readonly<object>|null} Food interaction diagnostics or null.
 */
function applyFoodEcologyWanderBias(
  critter,
  preset,
  deltaMS,
  movementContext
) {
  const target =
    resolveFoodEcologyWanderTarget(
      critter,
      movementContext
    );

  if (!target) {
    clearFoodEcologyDiagnostics(
      critter
    );

    return null;
  }

  const deltaSeconds =
    Number(
      movementContext?.deltaSeconds ??
      deltaMS / 1000
    );

  if (
    !Number.isFinite(
      deltaSeconds
    ) ||
    deltaSeconds <=
      0
  ) {
    return target;
  }

  const desiredRotation =
    target.isFeeding
      ? resolveFoodEcologyFeedingRotation({
          critter,
          target,
          movementContext,
          preset
        })
      : Math.atan2(
          target.y -
            critter.y,
          target.x -
            critter.x
        );

  const configuredTurnRate =
    Number(
      target.isFeeding
        ? preset?.foodNodeFeedingTurnRate ??
          preset?.ecologyFoodFeedingTurnRate ??
          DEFAULT_FOOD_NODE_FEEDING_TURN_RATE
        : preset?.foodNodeWanderTurnRate ??
          preset?.ecologyFoodWanderTurnRate ??
          DEFAULT_FOOD_NODE_WANDER_TURN_RATE
    );

  const turnRate =
    resolvePositiveNumber(
      configuredTurnRate,
      target.isFeeding
        ? DEFAULT_FOOD_NODE_FEEDING_TURN_RATE
        : DEFAULT_FOOD_NODE_WANDER_TURN_RATE
    );

  critter.rotation =
    rotateTowards(
      critter.rotation,
      desiredRotation,
      turnRate *
        target.score *
        deltaSeconds
    );

  critter.lastFoodEcologyNodeId =
    target.nodeId;

  critter.lastFoodEcologyScore =
    target.score;

  critter.lastFoodEcologyDistancePx =
    target.distancePx;

  critter.lastFoodEcologyFeedingRadiusPx =
    target.feedingRadiusPx;

  critter.lastFoodEcologyFeeding =
    target.isFeeding;

  critter.foodEcologyState =
    target.isFeeding
      ? "feeding"
      : "seeking";

  return target;
}

/**
 * Resolve the weighted attraction target from active food nodes.
 *
 * Multiple overlapping food nodes blend into one steering vector. Node radius
 * and strength are honoured, while the generic context is expected to have
 * already filtered by population, critter type, preset, expiry, and level. The
 * strongest node is also retained so close ants can loiter around the food
 * patch instead of walking straight through it.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object|null} movementContext - Generic movement context.
 * @returns {{x:number,y:number,score:number,nodeId:string|null,distancePx:number,feedingRadiusPx:number,isFeeding:boolean,nodeX:number,nodeY:number}|null} Target.
 */
function resolveFoodEcologyWanderTarget(
  critter,
  movementContext
) {
  const nodes =
    resolveMovementEcologyNodeSnapshots(
      movementContext?.ecologyNodes
    );

  if (
    nodes.length ===
      0
  ) {
    return null;
  }

  let weightedDirectionX =
    0;

  let weightedDirectionY =
    0;

  let totalScore =
    0;

  let strongestNode =
    null;

  let strongestNodeId =
    null;

  let strongestScore =
    0;

  let strongestDistancePx =
    0;

  for (const node of nodes) {
    const score =
      scoreFoodEcologyNodeForCritter(
        node,
        critter
      );

    if (
      score <=
        0
    ) {
      continue;
    }

    const deltaX =
      Number(
        node.x
      ) -
      critter.x;

    const deltaY =
      Number(
        node.y
      ) -
      critter.y;

    const distance =
      Math.hypot(
        deltaX,
        deltaY
      );

    if (
      !Number.isFinite(
        distance
      ) ||
      distance <=
        0
    ) {
      continue;
    }

    weightedDirectionX +=
      deltaX /
      distance *
      score;

    weightedDirectionY +=
      deltaY /
      distance *
      score;

    totalScore +=
      score;

    if (
      score >
        strongestScore
    ) {
      strongestScore =
        score;

      strongestNode =
        node;

      strongestNodeId =
        normaliseOptionalMovementIdentifier(
          node.id
        );

      strongestDistancePx =
        distance;
    }
  }

  const minimumScore =
    resolvePositiveNumber(
      movementContext?.preset?.foodNodeWanderMinimumScore ??
      DEFAULT_FOOD_NODE_WANDER_MINIMUM_SCORE,
      DEFAULT_FOOD_NODE_WANDER_MINIMUM_SCORE
    );

  if (
    totalScore <
      minimumScore
  ) {
    return null;
  }

  const directionLength =
    Math.hypot(
      weightedDirectionX,
      weightedDirectionY
    );

  if (
    !Number.isFinite(
      directionLength
    ) ||
    directionLength <=
      0 ||
    !strongestNode
  ) {
    return null;
  }

  const feedingRadiusPx =
    resolveFoodEcologyFeedingRadiusPx(
      strongestNode,
      movementContext?.preset
    );

  return Object.freeze({
    x:
      critter.x +
      weightedDirectionX /
        directionLength,

    y:
      critter.y +
      weightedDirectionY /
        directionLength,

    nodeX:
      Number(
        strongestNode.x
      ),

    nodeY:
      Number(
        strongestNode.y
      ),

    score:
      clamp(
        totalScore,
        0,
        1
      ),

    nodeId:
      strongestNodeId,

    distancePx:
      strongestDistancePx,

    feedingRadiusPx,

    isFeeding:
      feedingRadiusPx >
        0 &&
      strongestDistancePx <=
        feedingRadiusPx
  });
}

/**
 * Score one food node's attraction for one ant.
 *
 * @param {object} node - Ecology node snapshot.
 * @param {object} critter - Mutable ant state.
 * @returns {number} Normalised attraction score.
 */
function scoreFoodEcologyNodeForCritter(
  node,
  critter
) {
  if (
    !isAttractiveFoodEcologyNode(
      node
    ) ||
    !doesEcologyNodeTargetMovementCritter(
      node,
      critter
    )
  ) {
    return 0;
  }

  const radiusPx =
    resolvePositiveNumber(
      node.radiusPx,
      DEFAULT_FOOD_NODE_WANDER_RADIUS_PX
    );

  const deltaX =
    Number(
      node.x
    ) -
    critter.x;

  const deltaY =
    Number(
      node.y
    ) -
    critter.y;

  const distance =
    Math.hypot(
      deltaX,
      deltaY
    );

  if (
    !Number.isFinite(
      distance
    ) ||
    distance >
      radiusPx
  ) {
    return 0;
  }

  const strength =
    Math.max(
      0,
      Number.isFinite(
        Number(
          node.strength
        )
      )
        ? Math.abs(
            Number(
              node.strength
            )
          )
        : 1
    );

  return clamp(
    strength *
      (
        1 -
        distance /
          radiusPx
      ),
    0,
    1
  );
}

/**
 * Resolve a food node's local feeding/depletion radius for ant loitering.
 *
 * @param {object} node - Ecology node snapshot.
 * @param {object|null} preset - Active ant preset.
 * @returns {number} Feeding radius in pixels.
 */
function resolveFoodEcologyFeedingRadiusPx(
  node,
  preset
) {
  return resolvePositiveNumber(
    node?.depletionRadiusPx ??
    node?.feedingRadiusPx ??
    node?.consumeRadiusPx ??
    node?.metadata?.depletionRadiusPx ??
    preset?.foodNodeFeedingRadiusPx ??
    preset?.ecologyFoodFeedingRadiusPx,
    DEFAULT_FOOD_NODE_FEEDING_RADIUS_PX
  );
}

/**
 * Resolve the local speed multiplier while an ant is feeding.
 *
 * @param {object|null} foodInteraction - Food interaction target.
 * @param {object|null} preset - Active ant preset.
 * @returns {number|null} Speed multiplier or null.
 */
function resolveFoodEcologyFeedingSpeedMultiplier(
  foodInteraction,
  preset
) {
  if (
    foodInteraction?.isFeeding !==
      true
  ) {
    return null;
  }

  return clamp(
    resolvePositiveNumber(
      preset?.foodNodeFeedingSpeedMultiplier ??
      preset?.ecologyFoodFeedingSpeedMultiplier,
      DEFAULT_FOOD_NODE_FEEDING_SPEED_MULTIPLIER
    ),
    0.02,
    1
  );
}

/**
 * Resolve a small local feeding heading that keeps ants milling near food.
 *
 * @param {object} options - Feeding rotation values.
 * @returns {number} Desired rotation.
 */
function resolveFoodEcologyFeedingRotation({
  critter,
  target,
  movementContext,
  preset
}) {
  const centreRotation =
    Math.atan2(
      critter.y -
        target.nodeY,
      critter.x -
        target.nodeX
    );

  const tangentSign =
    resolveStableFoodEcologyTangentSign(
      critter,
      target
    );

  const candidateCurrentTime =
    Number(
      movementContext?.currentTime ??
      Date.now()
    );

  const currentTime =
    Number.isFinite(
      candidateCurrentTime
    )
      ? candidateCurrentTime
      : Date.now();

  const phaseSeed =
    resolveFoodEcologyCritterPhaseSeed(
      critter
    );

  const jitterRange =
    resolvePositiveNumber(
      preset?.foodNodeFeedingTurnJitterRadians ??
      preset?.ecologyFoodFeedingTurnJitterRadians,
      DEFAULT_FOOD_NODE_FEEDING_TURN_JITTER_RADIANS
    );

  const jitter =
    Math.sin(
      currentTime *
        0.006 +
      phaseSeed
    ) *
    jitterRange;

  return normaliseAngle(
    centreRotation +
      tangentSign *
        Math.PI /
        2 +
      jitter
  );
}

/**
 * Resolve a stable clockwise/counter-clockwise feeding side for one ant.
 *
 * @param {object} critter - Mutable ant state.
 * @param {object} target - Food target.
 * @returns {number} -1 or +1.
 */
function resolveStableFoodEcologyTangentSign(
  critter,
  target
) {
  const text =
    String(
      critter.id ??
      critter.index ??
      target.nodeId ??
      "ant"
    );

  let hash =
    0;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash =
      (
        hash *
          31 +
        text.charCodeAt(
          index
        )
      ) %
      9973;
  }

  return hash %
    2 ===
    0
    ? 1
    : -1;
}

/**
 * Resolve a deterministic per-ant phase seed for feeding jitter.
 *
 * @param {object} critter - Mutable ant state.
 * @returns {number} Phase in radians.
 */
function resolveFoodEcologyCritterPhaseSeed(
  critter
) {
  const numericSeed =
    Number(
      critter.index ??
      critter.populationIndex ??
      critter.seed
    );

  if (
    Number.isFinite(
      numericSeed
    )
  ) {
    return numericSeed *
      1.618;
  }

  const text =
    String(
      critter.id ??
      "ant"
    );

  let hash =
    0;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash +=
      text.charCodeAt(
        index
      );
  }

  return hash *
    0.137;
}

/**
 * Clear stale food diagnostics when the ant is no longer influenced by food.
 *
 * @param {object} critter - Mutable ant state.
 */
function clearFoodEcologyDiagnostics(
  critter
) {
  critter.lastFoodEcologyNodeId =
    null;

  critter.lastFoodEcologyScore =
    0;

  critter.lastFoodEcologyDistancePx =
    null;

  critter.lastFoodEcologyFeedingRadiusPx =
    null;

  critter.lastFoodEcologyFeeding =
    false;

  critter.foodEcologyState =
    null;
}

/**
 * Determine whether one ecology node should attract wandering ants as food.
 *
 * @param {object|null} node - Ecology node snapshot.
 * @returns {boolean} True when attractive food.
 */
function isAttractiveFoodEcologyNode(
  node
) {
  if (
    !node ||
    typeof node !==
      "object" ||
    node.enabled ===
      false
  ) {
    return false;
  }

  const kind =
    normaliseOptionalMovementIdentifier(
      node.kind
    );

  if (
    kind !==
      FOOD_ECOLOGY_NODE_KIND
  ) {
    return false;
  }

  const polarity =
    normaliseOptionalMovementIdentifier(
      node.polarity
    ) ??
    ATTRACT_ECOLOGY_NODE_POLARITY;

  return polarity ===
    ATTRACT_ECOLOGY_NODE_POLARITY;
}

/**
 * Respect optional ecology targeting lists when raw node snapshots are used.
 *
 * @param {object} node - Ecology node snapshot.
 * @param {object} critter - Mutable ant state.
 * @returns {boolean} True when this ant is a valid target.
 */
function doesEcologyNodeTargetMovementCritter(
  node,
  critter
) {
  return doesIdentifierListAllowValue(
    node.populationIds,
    critter.populationId
  ) &&
    doesIdentifierListAllowValue(
      node.typeIds,
      critter.typeId
    ) &&
    doesIdentifierListAllowValue(
      node.presetIds,
      critter.preset?.id ??
      critter.presetId
    );
}

/**
 * Determine whether an optional targeting list allows one identifier.
 *
 * @param {unknown} values - Candidate identifier array.
 * @param {unknown} value - Candidate identifier.
 * @returns {boolean} True when allowed.
 */
function doesIdentifierListAllowValue(
  values,
  value
) {
  if (
    !Array.isArray(
      values
    ) ||
    values.length ===
      0
  ) {
    return true;
  }

  const identifier =
    normaliseOptionalMovementIdentifier(
      value
    );

  if (!identifier) {
    return false;
  }

  return values.some(
    (candidate) =>
      normaliseOptionalMovementIdentifier(
        candidate
      ) ===
        identifier
  );
}

/**
 * Resolve explicit ecology node arrays carried in movement contexts.
 *
 * @param {...unknown} candidates - Candidate node arrays.
 * @returns {ReadonlyArray<object>} Ecology node snapshots.
 */
function resolveMovementEcologyNodeSnapshots(
  ...candidates
) {
  for (const candidate of candidates) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return Object.freeze(
        candidate.filter(
          (node) =>
            node &&
            typeof node ===
              "object" &&
            !Array.isArray(
              node
            )
        )
      );
    }
  }

  return Object.freeze(
    []
  );
}

/**
 * Normalise an optional movement/ecology identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalMovementIdentifier(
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

  const trimmedValue =
    String(
      value
    ).trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}

/**
 * Begin one coarse ant movement-resolution profile.
 *
 * @param {object|null} movementContext - Ant movement context.
 * @returns {number|null} Profile start time or null.
 */
function beginAntMovementResolutionProfile(
  movementContext
) {
  const speciesProfiler =
    resolveAntMovementSpeciesProfiler(
      movementContext
    );

  if (!speciesProfiler) {
    return null;
  }

  return readAntMovementProfilerTime(
    speciesProfiler
  );
}

/**
 * Complete one coarse movement-resolution profile.
 *
 * @param {object|null} movementContext - Ant movement context.
 * @param {number|null} startedAt - Profile start time.
 */
function completeAntMovementResolutionProfile(
  movementContext,
  startedAt
) {
  if (
    !Number.isFinite(
      startedAt
    )
  ) {
    return;
  }

  const speciesProfiler =
    resolveAntMovementSpeciesProfiler(
      movementContext
    );

  if (!speciesProfiler) {
    return;
  }

  const completedAt =
    readAntMovementProfilerTime(
      speciesProfiler
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return;
  }

  const costMs =
    Math.max(
      0,
      completedAt -
        startedAt
    );

  speciesProfiler.record(
    "movementResolution",
    costMs
  );

  const profileState =
    movementContext
      ?.antSpeciesProfileState;

  if (
    !profileState ||
    typeof profileState !==
      "object"
  ) {
    return;
  }

  profileState.movementResolutionMs =
    Math.max(
      0,
      Number(
        profileState
          .movementResolutionMs
      ) ||
        0
    ) +
    costMs;
}

function resolveAntMovementSpeciesProfiler(
  movementContext
) {
  const candidate =
    movementContext?.speciesProfiler;

  return (
    candidate &&
    typeof candidate.now ===
      "function" &&
    typeof candidate.record ===
      "function"
  )
    ? candidate
    : null;
}

function readAntMovementProfilerTime(
  speciesProfiler
) {
  const timestamp =
    Number(
      speciesProfiler?.now?.()
    );

  return Number.isFinite(
    timestamp
  )
    ? timestamp
    : null;
}


/**
 * Extract a wall collision result from shared movement output or critter fields.
 *
 * Accept supported result shapes and stored collision fields so wall-following
 * can use the collision metadata produced by the movement resolver.
 *
 * @param {object|null} movementResult - Shared movement result.
 * @param {object} critter - Mutable living ant state.
 * @returns {object|null} Raw wall collision result or null.
 */
export function extractWallCollisionResult(
  movementResult,
  critter
) {
  const candidates = [
    movementResult?.wallCollision,
    movementResult?.wallCollisionResult,
    movementResult?.collision,
    movementResult?.movementCollision,
    movementResult?.blockedByWall,
    movementResult?.blockedWall,
    movementResult,
    critter.lastWallCollision,
    critter.wallCollision,
    critter.movementCollision
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      isWallCollisionCandidate(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determine whether one movement result represents a wall collision.
 *
 * @param {unknown} candidate - Candidate collision object.
 * @returns {boolean} True when candidate is a wall collision result.
 */
export function isWallCollisionCandidate(
  candidate
) {
  if (
    !candidate ||
    typeof candidate !==
      "object" ||
    Array.isArray(
      candidate
    )
  ) {
    return false;
  }

  if (
    candidate.blockedByRegion === true &&
    candidate.blockedByWall !== true
  ) {
    return false;
  }

  if (
    candidate.blockedByWall === true ||
    candidate.hit === true ||
    candidate.collided === true ||
    candidate.crossedWall === true ||
    candidate.wallBlocked === true
  ) {
    return true;
  }

  if (
    candidate.type ===
      "wall" ||
    candidate.kind ===
      "wall"
  ) {
    return true;
  }

  return Boolean(
    candidate.wallId ||
    candidate.wall?.id ||
    candidate.wallSegment?.id ||
    candidate.tangent ||
    candidate.wallTangent ||
    Number.isFinite(
      candidate.tangentRotation
    )
  );
}

/**
 * Convert a movement.js wall collision result into wall-follow data.
 *
 * @param {object} collisionResult - Raw collision result from movement.js.
 * @returns {object|null} Normalised wall-follow data.
 */
export function normaliseWallFollowCollisionResult(
  collisionResult
) {
  if (
    !collisionResult ||
    typeof collisionResult !==
      "object"
  ) {
    return null;
  }

  const tangent =
    resolveCollisionTangent(
      collisionResult
    );

  if (!tangent) {
    return null;
  }

  const normal =
    resolveCollisionNormal(
      collisionResult
    );

  const contact =
    resolveCollisionContactPoint(
      collisionResult
    );

  /**
   * Wall-following must not infer the wall side locally.
   *
   * movement.js is now authoritative because it sees the pre-collision start
   * point, attempted movement, collision point, and wall segment together. If
   * a collision result lacks a normal or contact point, the safest behaviour
   * is to block for this tick and return to ordinary behaviour later rather
   * than risk offsetting the ant onto the wrong side of the wall.
   */
  if (
    !normal ||
    !contact
  ) {
    return null;
  }

  return {
    wallId:
      String(
        collisionResult.wallId ??
        collisionResult.id ??
        collisionResult.wall?.id ??
        collisionResult.wallSegment?.id ??
        "unknown-wall"
      ),

    tangentX:
      tangent.x,

    tangentY:
      tangent.y,

    normalX:
      normal.x,

    normalY:
      normal.y,

    contactX:
      contact.x,

    contactY:
      contact.y
  };
}

/**
 * Resolve tangent data supplied by movement.js.
 *
 * @param {object} collisionResult - Raw collision result.
 * @returns {object|null} Normalised tangent vector.
 */
export function resolveCollisionTangent(
  collisionResult
) {
  const tangentX =
    Number(
      collisionResult.tangentX ??
      collisionResult.wallTangentX ??
      collisionResult.tangent?.x ??
      collisionResult.wallTangent?.x
    );

  const tangentY =
    Number(
      collisionResult.tangentY ??
      collisionResult.wallTangentY ??
      collisionResult.tangent?.y ??
      collisionResult.wallTangent?.y
    );

  if (
    Number.isFinite(
      tangentX
    ) &&
    Number.isFinite(
      tangentY
    )
  ) {
    return normaliseVector(
      tangentX,
      tangentY
    );
  }

  const tangentRotation =
    Number(
      collisionResult.tangentRotation ??
      collisionResult.wallTangentRotation
    );

  if (
    Number.isFinite(
      tangentRotation
    )
  ) {
    return {
      x:
        Math.cos(
          tangentRotation
        ),

      y:
        Math.sin(
          tangentRotation
        )
    };
  }

  return null;
}

/**
 * Resolve normal data supplied by movement.js.
 *
 * @param {object} collisionResult - Raw collision result.
 * @returns {object|null} Normalised normal vector.
 */
export function resolveCollisionNormal(
  collisionResult
) {
  const normalX =
    Number(
      collisionResult.normalX ??
      collisionResult.wallNormalX ??
      collisionResult.normal?.x ??
      collisionResult.wallNormal?.x
    );

  const normalY =
    Number(
      collisionResult.normalY ??
      collisionResult.wallNormalY ??
      collisionResult.normal?.y ??
      collisionResult.wallNormal?.y
    );

  if (
    !Number.isFinite(
      normalX
    ) ||
    !Number.isFinite(
      normalY
    )
  ) {
    return null;
  }

  return normaliseVector(
    normalX,
    normalY
  );
}

/**
 * Resolve contact point data supplied by movement.js.
 *
 * @param {object} collisionResult - Raw collision result.
 * @returns {object|null} Contact point or null.
 */
export function resolveCollisionContactPoint(
  collisionResult
) {
  if (
    !collisionResult ||
    typeof collisionResult !==
      "object"
  ) {
    return null;
  }

  const contactX =
    Number(
      collisionResult.contactX ??
      collisionResult.pointX ??
      collisionResult.collisionX ??
      collisionResult.position?.x ??
      collisionResult.point?.x ??
      collisionResult.contact?.x
    );

  const contactY =
    Number(
      collisionResult.contactY ??
      collisionResult.pointY ??
      collisionResult.collisionY ??
      collisionResult.position?.y ??
      collisionResult.point?.y ??
      collisionResult.contact?.y
    );

  if (
    !Number.isFinite(
      contactX
    ) ||
    !Number.isFinite(
      contactY
    )
  ) {
    return null;
  }

  return {
    x:
      contactX,

    y:
      contactY
  };
}
