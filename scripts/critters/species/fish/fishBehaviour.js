// scripts/critters/species/fish/fishBehaviour.js
// Purpose: update fish behaviour and supply water-bound overrides to shared movement preparation.
import {NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../../spatial/nearbySourceCandidates.js";
import {selectNearbyCritters} from "../../../spatial/liveCritterQueries.js";
import {areCrittersOnCompatibleFloors} from "../../../critterState/critterPerception.js";
import {resolveMovementProfiler,beginMovementProfilerDetail,completeMovementProfilerDetail} from "../../../simulation/movement/movementProfiler.js";
import {selectNearbyTokenMovements} from "../../../simulation/perception/tokenNearbyQueries.js";
import {segmentProjectionFraction} from "../../../simulation/perception/tokenMovementGeometry.js";
import {getPopulationPreparationCache} from "../../../simulation/movement/populationMovementContext.js";
import {
  collectSmallPredationTypeRoster
} from "../../predation/predationBehaviour.js";

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

import {
  createStandardMovementContextForUpdate
} from "../../../simulation/movement/MovementResolver.js";

const FULL_ROTATION =
  Math.PI * 2;

const WATER_REGION_TAG =
  "_water";

const FISH_MOVEMENT_BOUNDS = Symbol("fish-movement-bounds");

export const FISH_MOVEMENT_STATES =
  Object.freeze({
    SWIMMING:
      "swimming",

    SCATTERING:
      "scattering",

    BALLING:
      "balling",

    CHASING:
      "chasing"
  });

const FISH_ECOLOGY_ROLES =
  Object.freeze({
    PREY:
      "prey",

    PREDATOR:
      "predator"
  });

/**
 * Create or reset the lightweight fish movement state.
 *
 * @param {object} critter - Mutable fish runtime state.
 * @param {object} preset - Active preset.
 * @returns {object} The same critter.
 */
export function initialiseFishBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableFish(
      critter
    )
  ) {
    return critter;
  }

  critter.fishMovementState =
    FISH_MOVEMENT_STATES.SWIMMING;

  critter.fishCurvePhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.fishCurveFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.flutterFrequencyHzRange
    );

  critter.fishCurveRotationRadians =
    randomRangeFromTuple(
      critter.random,
      preset.flutterRotationRadiansRange
    );

  critter.fishAppliedCurveRotationRadians =
    0;

  critter.lastFishSchooling =
    null;

  critter.lastFishDisturbance =
    null;

  critter.lastFishPredation =
    null;

  critter.lastFishMovement =
    null;

  return critter;
}

/**
 * Update one fish through smooth, generic movement.
 *
 * Fish deliberately use the shared movement resolver for Scene bounds,
 * Region confinement, and soft boundary turning. This species hook only adds
 * smooth swim curvature and optional loose schooling steering.
 *
 * @param {object} critter - Mutable fish runtime state.
 * @param {object} context - Generic CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateFishBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableFish(
      critter
    )
  ) {
    return null;
  }

  const preset =
    context.preset ??
    critter.preset;

  if (
    !preset ||
    typeof preset !==
      "object"
  ) {
    return null;
  }

  const deltaMS =
    normalisePositiveDeltaMS(
      context.deltaMS ??
      context.frame?.deltaMS
    );

  if (
    deltaMS <=
      0
  ) {
    return null;
  }

  const sceneRect =
    context.sceneRect ??
    context.frame?.sceneRect;

  if (!sceneRect) {
    return null;
  }

  const profiler=resolveMovementProfiler(context);
  let detail=beginMovementProfilerDetail(profiler);
  ensureFishBehaviourState(
    critter,
    preset
  );

  applyFishMovementTuning(
    critter,
    preset
  );

  const schoolingIntensity =
    resolveFishSchoolingIntensity({
      critter,
      context,
      preset
    });
  completeMovementProfilerDetail(profiler,"statePreparation",detail);
  detail=beginMovementProfilerDetail(profiler);

  const disturbance =
    resolveFishDisturbance({
      critter,
      context,
      preset
    });
  completeMovementProfilerDetail(profiler,"disturbance",detail);
  detail=beginMovementProfilerDetail(profiler);

  applyFishSwimCurve(
    critter,
    deltaMS,
    schoolingIntensity
  );

  applyFishSchoolingSteering(
    critter,
    context,
    preset,
    deltaMS,
    schoolingIntensity
  );

  applyFishPredatorChase(
    critter,
    context,
    preset,
    deltaMS
  );

  applyFishDisturbanceResponse(
    critter,
    context,
    preset,
    deltaMS,
    schoolingIntensity,
    disturbance
  );

  completeMovementProfilerDetail(profiler,"steering",detail);
  detail=beginMovementProfilerDetail(profiler);
  const movementContext =
    createFishMovementContext(context, preset);
  completeMovementProfilerDetail(profiler,"movementPreparation",detail);
  detail=beginMovementProfilerDetail(profiler);

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      movementContext
    );
  completeMovementProfilerDetail(profiler,"movementResolution",detail);

  critter.lastFishMovement =
    Object.freeze({
      moved:
        movementResult?.moved ===
        true,
      blockedByRegion:
        movementResult?.blockedByRegion ===
        true,
      regionRestricted:
        movementResult?.regionRestricted ===
        true,
      boundaryAvoided:
        movementResult?.boundaryAvoided ===
        true,
      blockedByWall:
        movementResult?.blockedByWall ===
        true
    });

  return Object.freeze({
    ...movementResult,

    fishMovementState:
      critter.fishMovementState,

    fishSchooling:
      critter.lastFishSchooling,

    fishDisturbance:
      critter.lastFishDisturbance,

    fishPredation:
      critter.lastFishPredation
  });
}

function ensureFishBehaviourState(
  critter,
  preset
) {
  if (
    critter.fishMovementState ===
      FISH_MOVEMENT_STATES.SWIMMING &&
    Number.isFinite(
      critter.fishCurvePhaseRadians
    ) &&
    Number.isFinite(
      critter.fishCurveFrequencyHz
    ) &&
    Number.isFinite(
      critter.fishCurveRotationRadians
    )
  ) {
    return;
  }

  initialiseFishBehaviourState(
    critter,
    preset
  );
}

function applyFishMovementTuning(
  critter,
  preset
) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        34
      )
    );

  const baseTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        0.75
      )
    );

  critter.currentSpeed =
    baseSpeed;

  critter.currentTurnRate =
    baseTurnRate;

  critter.fishMovementState =
    FISH_MOVEMENT_STATES.SWIMMING;

  critter.lastFishDisturbance =
    null;

  critter.lastFishPredation =
    null;

}

function createFishMovementContext(context, preset) {
  const baseMovementContext =
    createStandardMovementContextForUpdate(context);
  if (!isWaterRegionRestrictedFish(preset, baseMovementContext)) return baseMovementContext;

  const {sceneRect, regionRestrictionIndex} = baseMovementContext;
  const cache = getPopulationPreparationCache(context);
  let bounds = cache?.get(FISH_MOVEMENT_BOUNDS);
  if (!bounds || bounds.sceneRect !== sceneRect || bounds.regionRestrictionIndex !== regionRestrictionIndex) {
    bounds = {
      sceneRect,
      regionRestrictionIndex,
      movementSceneRect: resolveFishMovementSceneRect(sceneRect, regionRestrictionIndex, Boolean(cache))
    };
    cache?.set(FISH_MOVEMENT_BOUNDS, bounds);
  }

  if (bounds.movementSceneRect === sceneRect) return baseMovementContext;

  return createStandardMovementContextForUpdate(context, {
    sceneRect: bounds.movementSceneRect
  });
}

function resolveFishMovementSceneRect(sceneRect, regionRestrictionIndex, ownsPreparation) {
  const regionBounds =
    resolveRegionRestrictionBounds(
      regionRestrictionIndex
    );

  if (!regionBounds) {
    return sceneRect;
  }

  const bounds =
    normaliseRectangleBounds(
      sceneRect
    );

  if (!bounds) {
    return sceneRect;
  }

  const left = Math.min(bounds.left, regionBounds.left);
  const top = Math.min(bounds.top, regionBounds.top);
  const right = Math.max(bounds.right, regionBounds.right);
  const bottom = Math.max(bounds.bottom, regionBounds.bottom);
  if (ownsPreparation && Object.isFrozen(sceneRect) &&
      Object.is(left, bounds.left) && Object.is(top, bounds.top) &&
      Object.is(right, bounds.right) && Object.is(bottom, bounds.bottom)) {
    return sceneRect;
  }

  return normaliseRectangleBounds({left, top, right, bottom}) ??
    sceneRect;
}

function resolveRegionRestrictionBounds(
  index
) {
  const records =
    Array.isArray(
      index?.allowedRegions
    ) &&
    index.allowedRegions.length >
      0
      ? index.allowedRegions
      : Array.isArray(
          index?.confineRegions
        )
        ? index.confineRegions
        : [];

  const boundsList =
    records.flatMap(
      (
        record
      ) =>
        Array.isArray(
          record?.containmentBounds
        )
          ? record.containmentBounds
          : []
    )
      .map(
        normaliseRectangleBounds
      )
      .filter(
        Boolean
      );

  if (
    boundsList.length ===
      0
  ) {
    return null;
  }

  return normaliseRectangleBounds({
    left:
      Math.min(
        ...boundsList.map(
          (
            bounds
          ) =>
            bounds.left
        )
      ),
    top:
      Math.min(
        ...boundsList.map(
          (
            bounds
          ) =>
            bounds.top
        )
      ),
    right:
      Math.max(
        ...boundsList.map(
          (
            bounds
          ) =>
            bounds.right
        )
      ),
    bottom:
      Math.max(
        ...boundsList.map(
          (
            bounds
          ) =>
            bounds.bottom
        )
      )
  });
}

function applyFishSwimCurve(
  critter,
  deltaMS,
  schoolingIntensity = 0
) {
  const frequencyHz =
    resolvePositiveNumber(
      critter.fishCurveFrequencyHz,
      0.1
    );

  critter.fishCurvePhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.fishCurvePhaseRadians,
        0
      ) +
        frequencyHz *
          FULL_ROTATION *
          deltaMS /
          1000
    );

  const curveRotation =
    Math.sin(
      critter.fishCurvePhaseRadians
    ) *
    resolveNonNegativeNumber(
      critter.fishCurveRotationRadians,
      0.03
    ) *
    resolveSchoolingIndividualityMultiplier(
      schoolingIntensity
    );

  critter.rotation =
    normaliseRotation(
      critter.rotation +
      curveRotation -
      resolveFiniteNumber(
        critter.fishAppliedCurveRotationRadians,
        0
      )
    );

  critter.fishAppliedCurveRotationRadians =
    curveRotation;
}

function applyFishSchoolingSteering(
  critter,
  context,
  preset,
  deltaMS,
  schoolingIntensity
) {
  if (
    schoolingIntensity <=
      0
  ) {
    critter.lastFishSchooling =
      null;

    return;
  }

  const neighbours =
    resolveNearbyFish(
      critter,
      context,
      preset
    );

  if (
    neighbours.length ===
      0
  ) {
    critter.lastFishSchooling =
      Object.freeze({
        neighbours:
          0,
        intensity:
          schoolingIntensity
      });

    return;
  }

  const steeringVector =
    resolveSchoolingVector({
      critter,
      neighbours,
      preset,
      schoolingIntensity
    });

  if (!steeringVector) {
    critter.lastFishSchooling =
      Object.freeze({
        neighbours:
          neighbours.length,
        intensity:
          schoolingIntensity
      });

    return;
  }

  const targetRotation =
    Math.atan2(
      steeringVector.y,
      steeringVector.x
    );

  steerTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    strength:
      steeringVector.strength
  });

  critter.lastFishSchooling =
    Object.freeze({
      neighbours:
        neighbours.length,
      intensity:
        schoolingIntensity,
      targetRotation,
      strength:
        steeringVector.strength,
      components:
        steeringVector.components
    });
}

function resolveFishSchoolingIntensity({
  critter,
  context,
  preset
}) {
  const candidates = [
    context?.population?.configuration?.schoolingIntensity,
    context?.population?.populationEntry?.schoolingIntensity,
    context?.population?.schoolingIntensity,
    context?.frame?.population?.configuration?.schoolingIntensity,
    context?.frame?.population?.populationEntry?.schoolingIntensity,
    context?.frame?.population?.schoolingIntensity,
    context?.schoolingIntensity,
    critter?.schoolingIntensity
  ];

  for (const candidate of candidates) {
    const value =
      normaliseUnitIntervalOrNull(
        candidate
      );

    if (
      value !==
        null
    ) {
      return value;
    }
  }

  return 0;
}

function resolveFishDisturbance({
  critter,
  context,
  preset
}) {
  const token = resolveNearestTokenFishDisturbance({critter, context, preset});
  const predator = resolveNearestPredatorFishDisturbance({critter, context, preset});
  return predator && (!token || predator.distance < token.distance) ? predator : token;
}

function resolveNearestTokenFishDisturbance({
  critter,
  context,
  preset
}) {
  const tokenMovementContext =
    context.tokenMovementContext ??
    context.frame?.tokenMovementContext;

  const segments =
    Array.isArray(
      tokenMovementContext?.segments
    )
      ? tokenMovementContext.segments
      : [];

  if (
    segments.length ===
      0
  ) {
    return null;
  }

  const disturbanceRadius =
    resolvePositiveNumber(
      preset.disturbanceRadiusPx,
      resolvePositiveNumber(
        preset.fleeRadiusPx,
        220
      )
    );

  const minimumMovementPx =
    resolveNonNegativeNumber(
      preset.fleeMinimumTokenMovementPx,
      0
    );

  const minimumSpeed =
    resolveNonNegativeNumber(
      preset.fleeMinimumTokenSpeedPxPerSecond,
      0
    );

  let bestDisturbance =
    null;

  for (const segment of (segments.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE
      ? selectNearbyTokenMovements(segments, Number(critter.x), Number(critter.y), disturbanceRadius) : segments)) {
    if (
      !segment ||
      typeof segment !==
        "object" ||
      segment.hidden ===
        true
    ) {
      continue;
    }

    const tokenMovementDistance =
      Number(
        segment.distancePx
      );

    const tokenMovementSpeed =
      Number(
        segment.speedPxPerSecond
      );

    if (
      !Number.isFinite(
        tokenMovementDistance
      ) ||
      tokenMovementDistance <
        minimumMovementPx ||
      !Number.isFinite(
        tokenMovementSpeed
      ) ||
      tokenMovementSpeed <
        minimumSpeed
    ) {
      continue;
    }

    const closestPoint =
      closestPointOnSegment({
        x:
          critter.x,
        y:
          critter.y,
        startX:
          segment.previousCenterX,
        startY:
          segment.previousCenterY,
        endX:
          segment.centerX,
        endY:
          segment.centerY
      });

    if (!closestPoint) {
      continue;
    }

    const effectiveRadius =
      disturbanceRadius +
      resolveNonNegativeNumber(
        segment.radiusPx,
        0
      );

    const distance =
      Math.hypot(
        critter.x -
          closestPoint.x,
        critter.y -
          closestPoint.y
      );

    if (
      distance >
      effectiveRadius
    ) {
      continue;
    }

    const disturbance =
      createFishDisturbance({
        sourceKind:
          "token",
        sourceId:
          segment.tokenId ??
          null,
        x:
          segment.centerX,
        y:
          segment.centerY,
        distance,
        radiusPx:
          effectiveRadius
      });

    if (
      !bestDisturbance ||
      disturbance.distance <
        bestDisturbance.distance
    ) {
      bestDisturbance =
        disturbance;
    }
  }

  return bestDisturbance;
}

function resolveNearestPredatorFishDisturbance({
  critter,
  context,
  preset
}) {
  if (
    resolveFishEcologyRole(critter, preset) !==
      FISH_ECOLOGY_ROLES.PREY
  ) {
    return null;
  }

  const disturbanceRadius =
    resolvePositiveNumber(
      preset.disturbanceRadiusPx,
      220
    );

  const radiusSquared =
    disturbanceRadius *
    disturbanceRadius;

  let bestDisturbance =
    null;

  for (
    const candidate of
    selectNearbyCritters(collectSmallPredationTypeRoster(context, critter.typeId), critter.x, critter.y, disturbanceRadius)
  ) {
    if (
      candidate ===
        critter ||
      candidate?.typeId !==
        critter.typeId ||
      resolveFishEcologyRole(candidate, candidate?.preset) !==
        FISH_ECOLOGY_ROLES.PREDATOR ||
      !isVisibleLivingFish(candidate) ||
      !areCrittersOnCompatibleFloors(critter, candidate)
    ) {
      continue;
    }

    const distanceSquared =
      calculateDistanceSquared(
        critter,
        candidate
      );

    if (
      distanceSquared >
      radiusSquared
    ) {
      continue;
    }

    const distance =
      Math.sqrt(
        distanceSquared
      );

    if (bestDisturbance && !(distance < bestDisturbance.distance)) continue;

    bestDisturbance =
      createFishDisturbance({
        sourceKind:
          "predator",
        sourceId:
          candidate.id ??
          null,
        x:
          candidate.x,
        y:
          candidate.y,
        distance,
        radiusPx:
          disturbanceRadius
      });
  }

  return bestDisturbance;
}

function createFishDisturbance({
  sourceKind,
  sourceId,
  x,
  y,
  distance,
  radiusPx
}) {
  return Object.freeze({
    sourceKind,
    sourceId,
    x:
      Number(
        x
      ),
    y:
      Number(
        y
      ),
    distance:
      resolveNonNegativeNumber(
        distance,
        0
      ),
    radiusPx:
      resolvePositiveNumber(
        radiusPx,
        1
      ),
    strength:
      clamp(
        1 -
          resolveNonNegativeNumber(
            distance,
            0
          ) /
            Math.max(
              resolvePositiveNumber(
                radiusPx,
                1
              ),
              1
            ),
        0,
        1
      )
  });
}

function applyFishPredatorChase(
  critter,
  context,
  preset,
  deltaMS
) {
  if (
    resolveFishEcologyRole(critter, preset) !==
      FISH_ECOLOGY_ROLES.PREDATOR
  ) {
    return;
  }

  const prey =
    resolveNearestFishPrey({
      predator:
        critter,
      context,
      preset
    });

  if (!prey) {
    return;
  }

  const targetRotation =
    Math.atan2(
      prey.y -
        critter.y,
      prey.x -
        critter.x
    );

  critter.currentSpeed =
    resolvePositiveNumber(
      critter.currentSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        34
      )
    ) *
    resolvePositiveNumber(
      preset.predatorChaseSpeedMultiplier,
      1.35
    );

  critter.currentTurnRate =
    resolvePositiveNumber(
      critter.currentTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        0.75
      )
    ) *
    resolvePositiveNumber(
      preset.predatorChaseTurnRateMultiplier,
      1.25
    );

  steerTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    strength:
      1
  });

  critter.fishMovementState =
    FISH_MOVEMENT_STATES.CHASING;

  critter.lastFishPredation =
    Object.freeze({
      mode:
        "chase",
      preyId:
        prey.id ??
        null,
      preyPopulationId:
        prey.populationId ??
        null,
      distance:
        Math.sqrt(
          calculateDistanceSquared(
            critter,
            prey
          )
        ),
      targetRotation
    });
}

function resolveNearestFishPrey({
  predator,
  context,
  preset
}) {
  const chaseRadius =
    resolvePositiveNumber(
      preset.predatorChaseRadiusPx,
      420
    );

  const radiusSquared =
    chaseRadius *
    chaseRadius;

  let bestPrey =
    null;

  let bestDistanceSquared =
    Infinity;

  for (
    const candidate of
    selectNearbyCritters(collectSmallPredationTypeRoster(context, predator.typeId), predator.x, predator.y, chaseRadius)
  ) {
    if (
      candidate ===
        predator ||
      candidate?.typeId !==
        predator.typeId ||
      resolveFishEcologyRole(candidate, candidate?.preset) !==
        FISH_ECOLOGY_ROLES.PREY ||
      !isVisibleLivingFish(candidate) ||
      !areCrittersOnCompatibleFloors(predator, candidate)
    ) {
      continue;
    }

    const distanceSquared =
      calculateDistanceSquared(
        predator,
        candidate
      );

    if (
      distanceSquared >
        radiusSquared ||
      distanceSquared >=
        bestDistanceSquared
    ) {
      continue;
    }

    bestPrey =
      candidate;

    bestDistanceSquared =
      distanceSquared;
  }

  return bestPrey;
}

function applyFishDisturbanceResponse(
  critter,
  context,
  preset,
  deltaMS,
  schoolingIntensity,
  disturbance
) {
  if (!disturbance) {
    return;
  }

  const ballThreshold =
    resolveUnitIntervalNumber(
      preset.disturbanceBallThreshold,
      0.75
    );

  const shouldBall =
    schoolingIntensity >=
      ballThreshold;

  if (shouldBall) {
    applyFishBallResponse({
      critter,
      context,
      preset,
      deltaMS,
      schoolingIntensity,
      disturbance
    });

    return;
  }

  applyFishScatterResponse({
    critter,
    preset,
    deltaMS,
    schoolingIntensity,
    disturbance
  });
}

function applyFishScatterResponse({
  critter,
  preset,
  deltaMS,
  schoolingIntensity,
  disturbance
}) {
  const awayRotation =
    resolveRotationAwayFromPoint({
      critter,
      point:
        disturbance
    });

  const randomness =
    resolveNonNegativeNumber(
      preset.disturbanceScatterRandomnessRadians,
      0.45
    ) *
    (
      1 -
      clamp(
        schoolingIntensity,
        0,
        1
      )
    );

  const targetRotation =
    normaliseRotation(
      awayRotation +
      randomRange(
        critter.random,
        -randomness,
        randomness
      )
    );

  critter.currentSpeed =
    resolvePositiveNumber(
      critter.currentSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        34
      )
    ) *
    resolvePositiveNumber(
      preset.disturbanceScatterSpeedMultiplier,
      1.45
    );

  critter.currentTurnRate =
    resolvePositiveNumber(
      critter.currentTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        0.75
      )
    ) *
    resolvePositiveNumber(
      preset.disturbanceTurnRateMultiplier,
      1.45
    );

  steerTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    strength:
      1
  });

  critter.fishMovementState =
    FISH_MOVEMENT_STATES.SCATTERING;

  critter.lastFishDisturbance =
    Object.freeze({
      mode:
        "scatter",
      sourceKind:
        disturbance.sourceKind,
      sourceId:
        disturbance.sourceId,
      intensity:
        schoolingIntensity,
      strength:
        disturbance.strength,
      targetRotation
    });
}

function applyFishBallResponse({
  critter,
  context,
  preset,
  deltaMS,
  schoolingIntensity,
  disturbance
}) {
  const neighbours =
    resolveNearbyFish(
      critter,
      context,
      preset
    );

  if (
    neighbours.length ===
      0
  ) {
    applyFishScatterResponse({
      critter,
      preset,
      deltaMS,
      schoolingIntensity,
      disturbance
    });

    return;
  }

  const centre =
    resolveFishNeighbourCentre({
      critter,
      neighbours
    });

  const cohesionVector =
    normaliseVector({
      x:
        centre.x -
        critter.x,
      y:
        centre.y -
        critter.y
    });

  const awayVector =
    normaliseVector({
      x:
        critter.x -
        disturbance.x,
      y:
        critter.y -
        disturbance.y
    });

  const cohesionStrength =
    resolveNonNegativeNumber(
      preset.disturbanceBallCohesionStrength,
      0.7
    );

  const avoidanceStrength =
    resolveNonNegativeNumber(
      preset.disturbanceBallThreatAvoidanceStrength,
      0.35
    ) *
    disturbance.strength;

  const vectorX =
    cohesionVector.x *
      cohesionStrength +
    awayVector.x *
      avoidanceStrength;

  const vectorY =
    cohesionVector.y *
      cohesionStrength +
    awayVector.y *
      avoidanceStrength;

  const vector =
    normaliseVector({
      x:
        vectorX,
      y:
        vectorY
    });

  if (
    vector.magnitude <=
      0
  ) {
    return;
  }

  const targetRotation =
    Math.atan2(
      vector.y,
      vector.x
    );

  critter.currentSpeed =
    resolvePositiveNumber(
      critter.currentSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        34
      )
    ) *
    resolvePositiveNumber(
      preset.disturbanceBallSpeedMultiplier,
      1.1
    );

  critter.currentTurnRate =
    resolvePositiveNumber(
      critter.currentTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        0.75
      )
    ) *
    resolvePositiveNumber(
      preset.disturbanceTurnRateMultiplier,
      1.45
    );

  steerTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    strength:
      1
  });

  critter.fishMovementState =
    FISH_MOVEMENT_STATES.BALLING;

  critter.lastFishDisturbance =
    Object.freeze({
      mode:
        "ball",
      sourceKind:
        disturbance.sourceKind,
      sourceId:
        disturbance.sourceId,
      intensity:
        schoolingIntensity,
      strength:
        disturbance.strength,
      neighbours:
        neighbours.length,
      targetRotation,
      centre:
        Object.freeze({
          x:
            centre.x,
          y:
            centre.y
        }),
      components:
        Object.freeze({
          cohesionStrength,
          avoidanceStrength
        })
    });
}

function resolveNearbyFish(
  critter,
  context,
  preset
) {
  const candidates =
    Array.isArray(
      context.population?.critters
    )
      ? context.population.critters
      : Array.isArray(
          context.runtime?.critters
        )
        ? context.runtime.critters
        : [];

  if (
    candidates.length ===
      0
  ) {
    return [];
  }

  const radius =
    resolvePositiveNumber(
      preset.schoolingRadiusPx,
      260
    );

  const radiusSquared =
    radius *
    radius;

  const neighbours =
    [];

  for (const candidate of selectNearbyCritters(candidates, critter.x, critter.y, radius)) {
    if (
      candidate ===
        critter ||
      candidate?.typeId !==
        critter.typeId ||
      candidate?.populationId !==
        critter.populationId ||
      !Number.isFinite(
        candidate.x
      ) ||
      !Number.isFinite(
        candidate.y
      ) ||
      !Number.isFinite(
        candidate.rotation
      )
    ) {
      continue;
    }

    const offsetX =
      candidate.x -
      critter.x;

    const offsetY =
      candidate.y -
      critter.y;

    const distanceSquared =
      offsetX *
        offsetX +
      offsetY *
        offsetY;

    if (
      distanceSquared >
      radiusSquared
    ) {
      continue;
    }

    neighbours.push(
      candidate
    );
  }

  return neighbours;
}

function resolveSchoolingVector({
  critter,
  neighbours,
  preset,
  schoolingIntensity
}) {
  let alignmentX =
    0;

  let alignmentY =
    0;

  let cohesionX =
    0;

  let cohesionY =
    0;

  let separationX =
    0;

  let separationY =
    0;

  const separationRadius =
    resolvePositiveNumber(
      preset.schoolingSeparationRadiusPx,
      38
    );

  for (const neighbour of neighbours) {
    alignmentX +=
      Math.cos(
        neighbour.rotation
      );

    alignmentY +=
      Math.sin(
        neighbour.rotation
      );

    cohesionX +=
      neighbour.x -
      critter.x;

    cohesionY +=
      neighbour.y -
      critter.y;

    const awayX =
      critter.x -
      neighbour.x;

    const awayY =
      critter.y -
      neighbour.y;

    const distance =
      Math.hypot(
        awayX,
        awayY
      );

    if (
      distance > 0 &&
      distance < separationRadius
    ) {
      const influence =
        1 -
        distance /
          separationRadius;

      separationX +=
        awayX /
        distance *
        influence;

      separationY +=
        awayY /
        distance *
        influence;
    }
  }

  const neighbourCount =
    neighbours.length;

  alignmentX /=
    neighbourCount;

  alignmentY /=
    neighbourCount;

  cohesionX /=
    neighbourCount;

  cohesionY /=
    neighbourCount;

  const alignmentStrength =
    resolveNonNegativeNumber(
      preset.schoolingAlignmentStrength,
      0.18
    ) *
    resolveSchoolingAlignmentMultiplier(
      schoolingIntensity
    );

  const cohesionStrength =
    resolveNonNegativeNumber(
      preset.schoolingCohesionStrength,
      0.12
    ) *
    resolveSchoolingCohesionMultiplier(
      schoolingIntensity
    );

  const separationStrength =
    resolveNonNegativeNumber(
      preset.schoolingSeparationStrength,
      0.32
    ) *
    resolveSchoolingSeparationMultiplier(
      schoolingIntensity
    );

  const vectorX =
    alignmentX *
      alignmentStrength +
    cohesionX *
      cohesionStrength /
      Math.max(
        resolvePositiveNumber(
          preset.schoolingRadiusPx,
          260
        ),
        1
      ) +
    separationX *
      separationStrength;

  const vectorY =
    alignmentY *
      alignmentStrength +
    cohesionY *
      cohesionStrength /
      Math.max(
        resolvePositiveNumber(
          preset.schoolingRadiusPx,
          260
        ),
        1
      ) +
    separationY *
      separationStrength;

  const magnitude =
    Math.hypot(
      vectorX,
      vectorY
    );

  if (
    magnitude <=
      0
  ) {
    return null;
  }

  return {
    x:
      vectorX /
      magnitude,
    y:
      vectorY /
      magnitude,
    strength:
      clamp(
        alignmentStrength +
          cohesionStrength +
          separationStrength,
        0,
        1
      ),
    components:
      Object.freeze({
        alignmentStrength,
        cohesionStrength,
        separationStrength
      })
  };
}

function resolveSchoolingAlignmentMultiplier(
  schoolingIntensity
) {
  const intensity =
    clamp(
      schoolingIntensity,
      0,
      1
    );

  return intensity *
    (
      0.35 +
      1.65 *
        intensity
    );
}

function resolveSchoolingCohesionMultiplier(
  schoolingIntensity
) {
  const intensity =
    clamp(
      schoolingIntensity,
      0,
      1
    );

  return intensity *
    (
      1 -
      0.75 *
        intensity
    );
}

function resolveSchoolingSeparationMultiplier(
  schoolingIntensity
) {
  const intensity =
    clamp(
      schoolingIntensity,
      0,
      1
    );

  return intensity *
    (
      0.6 +
      0.4 *
        intensity
    );
}

function resolveSchoolingIndividualityMultiplier(
  schoolingIntensity
) {
  return 1 -
    0.75 *
      clamp(
        schoolingIntensity,
        0,
        1
      );
}

function resolveFishEcologyRole(critter, preset) {
  const role = critter?.fishEcologyRole;
  const statePresetRole = critter?.preset?.fishEcologyRole;
  const fallbackRole = preset?.fishEcologyRole;
  if (role === FISH_ECOLOGY_ROLES.PREDATOR || role === FISH_ECOLOGY_ROLES.PREY) {
    return role;
  }
  if (statePresetRole === FISH_ECOLOGY_ROLES.PREDATOR || statePresetRole === FISH_ECOLOGY_ROLES.PREY) {
    return statePresetRole;
  }
  return fallbackRole === FISH_ECOLOGY_ROLES.PREDATOR ? FISH_ECOLOGY_ROLES.PREDATOR : FISH_ECOLOGY_ROLES.PREY;
}

function isWaterRegionRestrictedFish(
  preset,
  movementContext
) {
  if (
    preset?.waterRegionRequired ===
      true
  ) {
    return true;
  }

  return hasWaterRegionTag(
    movementContext?.regionRestrictionIndex?.confineTags
  ) ||
    hasWaterRegionTag(
      movementContext?.regionRestrictionDiagnostics?.confineTags
    );
}

function hasWaterRegionTag(
  tags
) {
  return Array.isArray(
    tags
  ) &&
    tags.includes(
      WATER_REGION_TAG
    );
}



function isVisibleLivingFish(
  critter
) {
  return Boolean(
    critter &&
    critter.clientDensitySuppressed !== true &&
    typeof critter ===
      "object" &&
    critter.hidden !==
      true &&
    critter.visible !==
      false &&
    critter.renderable !==
      false &&
    !critter.deathRecord &&
    critter.squashPending !==
      true &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    )
  );
}

function resolveFishNeighbourCentre({
  critter,
  neighbours
}) {
  let totalX =
    critter.x;

  let totalY =
    critter.y;

  let count =
    1;

  for (const neighbour of neighbours) {
    if (
      !Number.isFinite(
        neighbour?.x
      ) ||
      !Number.isFinite(
        neighbour?.y
      )
    ) {
      continue;
    }

    totalX +=
      neighbour.x;

    totalY +=
      neighbour.y;

    count +=
      1;
  }

  return Object.freeze({
    x:
      totalX /
      count,
    y:
      totalY /
      count
  });
}

function resolveRotationAwayFromPoint({
  critter,
  point
}) {
  const awayX =
    critter.x -
    point.x;

  const awayY =
    critter.y -
    point.y;

  return Math.hypot(
    awayX,
    awayY
  ) >
    0
    ? Math.atan2(
        awayY,
        awayX
      )
    : resolveFiniteNumber(
        critter.rotation,
        0
      );
}

function normaliseVector({
  x,
  y
}) {
  const vectorX =
    Number(
      x
    );

  const vectorY =
    Number(
      y
    );

  const magnitude =
    Number.isFinite(
      vectorX
    ) &&
    Number.isFinite(
      vectorY
    )
      ? Math.hypot(
          vectorX,
          vectorY
        )
      : 0;

  if (
    magnitude <=
      0
  ) {
    return Object.freeze({
      x:
        0,
      y:
        0,
      magnitude:
        0
    });
  }

  return Object.freeze({
    x:
      vectorX /
      magnitude,
    y:
      vectorY /
      magnitude,
    magnitude
  });
}

function calculateDistanceSquared(
  first,
  second
) {
  if (
    !Number.isFinite(
      first?.x
    ) ||
    !Number.isFinite(
      first?.y
    ) ||
    !Number.isFinite(
      second?.x
    ) ||
    !Number.isFinite(
      second?.y
    )
  ) {
    return Infinity;
  }

  const offsetX =
    second.x -
    first.x;

  const offsetY =
    second.y -
    first.y;

  return offsetX *
    offsetX +
    offsetY *
      offsetY;
}

function closestPointOnSegment({
  x,
  y,
  startX,
  startY,
  endX,
  endY
}) {
  const pointX =
    Number(
      x
    );

  const pointY =
    Number(
      y
    );

  const segmentStartX =
    Number(
      startX
    );

  const segmentStartY =
    Number(
      startY
    );

  const segmentEndX =
    Number(
      endX
    );

  const segmentEndY =
    Number(
      endY
    );

  if (
    !Number.isFinite(
      pointX
    ) ||
    !Number.isFinite(
      pointY
    ) ||
    !Number.isFinite(
      segmentStartX
    ) ||
    !Number.isFinite(
      segmentStartY
    ) ||
    !Number.isFinite(
      segmentEndX
    ) ||
    !Number.isFinite(
      segmentEndY
    )
  ) {
    return null;
  }

  const deltaX =
    segmentEndX -
    segmentStartX;

  const deltaY =
    segmentEndY -
    segmentStartY;

  const lengthSquared =
    deltaX *
      deltaX +
    deltaY *
      deltaY;

  if (
    lengthSquared <=
      0
  ) {
    return Object.freeze({
      x:
        segmentEndX,
      y:
        segmentEndY
    });
  }

  const t =
    clamp(segmentProjectionFraction(pointX, pointY, segmentStartX, segmentStartY, deltaX, deltaY, lengthSquared),
      0,
      1
    );

  return Object.freeze({
    x:
      segmentStartX +
      deltaX *
        t,
    y:
      segmentStartY +
      deltaY *
        t
  });
}

function steerTowardRotation({
  critter,
  targetRotation,
  deltaMS,
  strength,
  maximumStrength = 1
}) {
  const deltaSeconds =
    deltaMS /
    1000;

  if (
    !Number.isFinite(
      targetRotation
    ) ||
    !Number.isFinite(
      deltaSeconds
    ) ||
    deltaSeconds <=
      0
  ) {
    return;
  }

  const turnRate =
    resolveNonNegativeNumber(
      critter.currentTurnRate,
      0
    );

  const rotationDelta =
    normaliseRotation(
      targetRotation -
      critter.rotation
    );

  const maximumStep =
    turnRate *
    clamp(
      strength,
      0,
      resolvePositiveNumber(
        maximumStrength,
        1
      )
    ) *
    deltaSeconds;

  const steeringStep =
    turnRate <=
      0 ||
    maximumStep <=
      0
      ? 0
      : Math.abs(
          rotationDelta
        ) <=
        maximumStep
        ? rotationDelta
        : Math.sign(
            rotationDelta
          ) *
          maximumStep;

  critter.steeringRate =
    steeringStep /
    deltaSeconds;

  critter.steeringRemainingMs =
    deltaMS +
    1;

  return steeringStep !==
    0;
}

function isUsableFish(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    ) &&
    Number.isFinite(
      critter.rotation
    ) &&
    typeof critter.random ===
      "function"
  );
}

function randomRangeFromTuple(
  random,
  range
) {
  if (
    !Array.isArray(
      range
    ) ||
    range.length !==
      2
  ) {
    return 0;
  }

  return randomRange(
    random,
    Number(
      range[0]
    ),
    Number(
      range[1]
    )
  );
}

function randomRange(
  random,
  minimum,
  maximum
) {
  const safeMinimum =
    Number.isFinite(
      minimum
    )
      ? minimum
      : 0;

  const safeMaximum =
    Number.isFinite(
      maximum
    )
      ? maximum
      : safeMinimum;

  const unit =
    typeof random ===
      "function"
      ? random()
      : Math.random();

  return safeMinimum +
    (
      safeMaximum -
      safeMinimum
    ) *
      clamp(
        unit,
        0,
        0.999999999
      );
}

function normalisePositiveDeltaMS(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : 0;
}

function resolvePositiveNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : fallback;
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

function resolveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function resolveUnitIntervalNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? clamp(
        numericValue,
        0,
        1
      )
    : fallback;
}

function normaliseUnitIntervalOrNull(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? clamp(
        numericValue,
        0,
        1
      )
    : null;
}

function normaliseRectangleBounds(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  const left =
    Number(
      value.left ??
      value.x
    );

  const top =
    Number(
      value.top ??
      value.y
    );

  const right =
    Number(
      value.right ??
      (
        left +
        Number(
          value.width
        )
      )
    );

  const bottom =
    Number(
      value.bottom ??
      (
        top +
        Number(
          value.height
        )
      )
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    x:
      left,
    y:
      top,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

function normaliseRotation(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      (
        rotation +
        Math.PI
      ) %
        FULL_ROTATION +
      FULL_ROTATION
    ) %
      FULL_ROTATION
  ) -
    Math.PI;
}

function normaliseRotationPositive(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      rotation %
        FULL_ROTATION
    ) +
    FULL_ROTATION
  ) %
    FULL_ROTATION;
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
