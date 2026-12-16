// scripts/critters/species/flies/flyOrbitState.js

import {selectNearbyTokenTargets, NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../../simulation/perception/tokenPerception.js";

import {
  FULL_ROTATION,
  clamp,
  distanceBetween,
  normaliseOptionalIdentifier,
  normaliseRotation,
  normaliseRotationPositive,
  randomRange,
  randomRangeFromTuple,
  resolveFiniteNumber,
  resolveFlyOrbitDirection,
  resolveNonNegativeNumber,
  resolvePositiveNumber,
  rotateVector,
  shouldBeginTimedEvent
} from "./flyValueUtils.js";

import {
  isFlyAttractorBlockedByWalls
} from "./flyTargetOcclusion.js";

import {
  resolveFlyAttractorSnapshot
} from "./flyAttractorTargets.js";

const DEFAULT_TARGET_SEARCH_DELAY_RANGE_MS =
  Object.freeze([
    250,
    750
  ]);

const DEFAULT_ACTOR_ORBIT_ESCAPE_CHANCE_PER_SECOND =
  0.02;

const DEFAULT_ACTOR_ORBIT_ESCAPE_DURATION_RANGE_MS =
  Object.freeze([
    1500,
    4000
  ]);

export const FLY_MOVEMENT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    HOVERING:
      "hovering",

    DARTING:
      "darting",

    ORBITING:
      "orbiting"
  });

export function initialiseFlyOrbitState(
  critter,
  preset
) {
  critter.flyAttractorTarget =
    null;

  critter.flyIgnoredAttractorTargetId =
    null;

  critter.flyAttractorIgnoreRemainingMs =
    0;

  critter.flyTargetSearchRemainingMs =
    randomRangeFromTuple(
      critter.random,
      preset.actorTargetSearchDelayRangeMs ??
        DEFAULT_TARGET_SEARCH_DELAY_RANGE_MS
    );

  critter.flyOrbitDirection =
    critter.random() <
      0.5
      ? -1
      : 1;

  critter.flyOrbitJitterRadians =
    0;

  critter.flyOrbitJitterRemainingMs =
    0;

  critter.flyChaosPhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.flyChaosFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.actorOrbitChaosFrequencyHzRange
    );

  critter.lastFlyAttractorOrbit =
    null;

  critter.lastFlyAttractorSource =
    null;
}

export function isFlyOrbitStateReady(
  critter
) {
  return Boolean(
    Object.values(
      FLY_MOVEMENT_STATES
    ).includes(
      critter.flyMovementState
    ) &&
    Number.isFinite(
      critter.flyOrbitDirection
    ) &&
    Number.isFinite(
      critter.flyChaosPhaseRadians
    ) &&
    Number.isFinite(
      critter.flyChaosFrequencyHz
    ) &&
    Number.isFinite(
      critter.flyFlutterPhaseRadians
    ) &&
    Number.isFinite(
      critter.flyFlutterFrequencyHz
    ) &&
    Number.isFinite(
      critter.flyFlutterRotationRadians
    )
  );
}

export function advanceFlyTargetSearchState(
  critter,
  deltaMS
) {
  critter.flyTargetSearchRemainingMs =
    Math.max(
      0,
      resolveNonNegativeNumber(
        critter.flyTargetSearchRemainingMs,
        0
      ) -
        deltaMS
    );
}

export function advanceFlyAttractorIgnoreState(
  critter,
  deltaMS
) {
  const ignoredId =
    normaliseOptionalIdentifier(
      critter.flyIgnoredAttractorTargetId
    );

  const remainingMs =
    resolveNonNegativeNumber(
      critter.flyAttractorIgnoreRemainingMs,
      0
    );

  if (
    !ignoredId ||
    remainingMs <=
      0
  ) {
    critter.flyIgnoredAttractorTargetId =
      null;

    critter.flyAttractorIgnoreRemainingMs =
      0;

    return;
  }

  const nextRemainingMs =
    Math.max(
      0,
      remainingMs -
        deltaMS
    );

  if (
    nextRemainingMs <=
      0
  ) {
    critter.flyIgnoredAttractorTargetId =
      null;

    critter.flyAttractorIgnoreRemainingMs =
      0;

    return;
  }

  critter.flyAttractorIgnoreRemainingMs =
    nextRemainingMs;
}

export function resolveFlyOrbitTarget(
  critter,
  context,
  preset,
  wallSegments = [],
  speciesProfiler = null
) {
  const currentTargetId =
    normaliseOptionalIdentifier(
      critter.flyAttractorTarget?.id
    );

  if (
    !currentTargetId &&
    resolveNonNegativeNumber(
      critter.flyTargetSearchRemainingMs,
      0
    ) >
      0
  ) {
    return null;
  }

  let phaseStartedAt =
    speciesProfiler
      ? readFlyProfilerTime(
          speciesProfiler
        )
      : null;

  const attractorSnapshot =
    resolveFlyAttractorSnapshot(
      context,
      critter
    );

  const attractorTargets =
    attractorSnapshot.targets;

  if (speciesProfiler) {
    phaseStartedAt =
      recordFlyProfilerPhase(
        speciesProfiler,
        "attractorCollection",
        phaseStartedAt
      );
  }

  const occlusionProfile =
    speciesProfiler
      ? {
          totalMs:
            0
        }
      : null;

  const occlusionService =
    context?.services?.occlusion ??
    context?.population?.services?.occlusion ??
    null;

  if (
    attractorTargets.length ===
      0
  ) {
    scheduleNextFlyTargetSearch(
      critter,
      preset
    );

    if (speciesProfiler) {
      completeFlyTargetSelectionProfile(
        speciesProfiler,
        phaseStartedAt,
        occlusionProfile
      );
    }

    return null;
  }

  if (
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.ORBITING &&
    currentTargetId
  ) {
    const matchedTarget =
      attractorSnapshot.targetsById.get(
        currentTargetId
      ) ??
      null;

    if (
      matchedTarget &&
      !isFlyIgnoringAttractorTarget(
        critter,
        matchedTarget.id
      ) &&
      isFlyWithinAttractorRadius({
        critter,
        attractorTarget:
          matchedTarget,
        radiusPx:
          resolvePositiveNumber(
            preset.actorOrbitReleaseRadiusPx,
            900
          )
      }) &&
      !isFlyAttractorBlockedByWallsProfiled(
        critter,
        matchedTarget,
        wallSegments,
        speciesProfiler,
        occlusionProfile,
        occlusionService
      )
    ) {
      if (speciesProfiler) {
        completeFlyTargetSelectionProfile(
          speciesProfiler,
          phaseStartedAt,
          occlusionProfile
        );
      }

      return matchedTarget;
    }
  }

  let bestTarget =
    null;

  let bestDistanceSquared =
    Infinity;

  const attractionRadius =
    resolvePositiveNumber(
      preset.actorAttractionRadiusPx,
      700
    );

  const nearbyTargets = attractorTargets.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE
    ? selectNearbyTokenTargets(attractorTargets, Number(critter.x), Number(critter.y), attractionRadius) : attractorTargets;
  for (const attractorTarget of nearbyTargets) {
    if (
      isFlyIgnoringAttractorTarget(
        critter,
        attractorTarget.id
      )
    ) {
      continue;
    }

    const offsetX =
      Number(
        critter.x
      ) -
      Number(
        attractorTarget.x
      );

    const offsetY =
      Number(
        critter.y
      ) -
      Number(
        attractorTarget.y
      );

    const distanceSquared =
      offsetX *
        offsetX +
      offsetY *
        offsetY;

    const effectiveRadius =
      attractionRadius +
      resolveNonNegativeNumber(
        attractorTarget.radiusPx,
        0
      );

    if (
      !Number.isFinite(
        distanceSquared
      ) ||
      distanceSquared >
        effectiveRadius *
          effectiveRadius ||
      distanceSquared >=
        bestDistanceSquared
    ) {
      continue;
    }

    if (
      isFlyAttractorBlockedByWallsProfiled(
        critter,
        attractorTarget,
        wallSegments,
        speciesProfiler,
        occlusionProfile,
        occlusionService
      )
    ) {
      continue;
    }

    bestTarget =
      attractorTarget;

    bestDistanceSquared =
      distanceSquared;
  }

  scheduleNextFlyTargetSearch(
    critter,
    preset
  );

  const resolvedTarget =
    bestTarget;

  if (speciesProfiler) {
    completeFlyTargetSelectionProfile(
      speciesProfiler,
      phaseStartedAt,
      occlusionProfile
    );
  }

  return resolvedTarget;
}

export function enterOrRefreshFlyOrbitState(
  critter,
  preset,
  attractorTarget
) {
  const previousTargetId =
    normaliseOptionalIdentifier(
      critter.flyAttractorTarget?.id
    );

  if (
    previousTargetId !==
      attractorTarget.id ||
    critter.flyMovementState !==
      FLY_MOVEMENT_STATES.ORBITING
  ) {
    critter.flyOrbitDirection =
      critter.random() <
        0.5
        ? -1
        : 1;

    critter.flyOrbitJitterRadians =
      randomRangeFromTuple(
        critter.random,
        preset.actorOrbitJitterRadiansRange
      );

    critter.flyOrbitJitterRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.actorOrbitJitterDurationRangeMs
      );
  }

  critter.flyMovementState =
    FLY_MOVEMENT_STATES.ORBITING;

  critter.flyMovementStateRemainingMs =
    0;

  const existingTarget =
    critter.flyAttractorTarget;

  if (
    !existingTarget ||
    existingTarget.id !==
      attractorTarget.id ||
    existingTarget.tokenId !==
      attractorTarget.tokenId ||
    existingTarget.actorId !==
      attractorTarget.actorId ||
    existingTarget.x !==
      attractorTarget.x ||
    existingTarget.y !==
      attractorTarget.y ||
    existingTarget.radiusPx !==
      attractorTarget.radiusPx ||
    existingTarget.source !==
      attractorTarget.source
  ) {
    critter.flyAttractorTarget =
      Object.freeze({
        id:
          attractorTarget.id,

        tokenId:
          attractorTarget.tokenId,

        actorId:
          attractorTarget.actorId,

        x:
          attractorTarget.x,

        y:
          attractorTarget.y,

        radiusPx:
          attractorTarget.radiusPx,

        source:
          attractorTarget.source
      });
  }

  critter.lastFlyAttractorSource =
    critter.flyAttractorTarget;
}

export function exitFlyOrbitState(
  critter
) {
  if (
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.ORBITING
  ) {
    critter.flyMovementState =
      FLY_MOVEMENT_STATES.WANDERING;
  }

  critter.flyAttractorTarget =
    null;

  critter.lastFlyAttractorOrbit =
    null;
}

export function shouldFlyEscapeAttractorOrbit(
  critter,
  preset,
  deltaMS
) {
  return shouldBeginTimedEvent(
    critter.random,
    resolveNonNegativeNumber(
      preset.actorOrbitEscapeChancePerSecond,
      DEFAULT_ACTOR_ORBIT_ESCAPE_CHANCE_PER_SECOND
    ),
    deltaMS
  );
}

export function ignoreFlyAttractorTarget(
  critter,
  preset,
  attractorTarget
) {
  const targetId =
    normaliseOptionalIdentifier(
      attractorTarget?.id
    );

  exitFlyOrbitState(
    critter
  );

  if (!targetId) {
    return;
  }

  critter.flyIgnoredAttractorTargetId =
    targetId;

  critter.flyAttractorIgnoreRemainingMs =
    Math.max(
      0,
      randomRangeFromTuple(
        critter.random,
        Array.isArray(
          preset.actorOrbitEscapeDurationRangeMs
        )
          ? preset.actorOrbitEscapeDurationRangeMs
          : DEFAULT_ACTOR_ORBIT_ESCAPE_DURATION_RANGE_MS
      )
    );

  scheduleNextFlyTargetSearch(
    critter,
    preset
  );
}

export function advanceFlyOrbitState(
  critter,
  preset,
  deltaMS
) {
  const deltaSeconds =
    deltaMS /
    1000;

  critter.flyChaosPhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.flyChaosPhaseRadians,
        0
      ) +
        resolvePositiveNumber(
          critter.flyChaosFrequencyHz,
          1
        ) *
          FULL_ROTATION *
          deltaSeconds
    );

  critter.flyOrbitJitterRemainingMs =
    Math.max(
      0,
      resolveNonNegativeNumber(
        critter.flyOrbitJitterRemainingMs,
        0
      ) -
        deltaMS
    );

  if (
    critter.flyOrbitJitterRemainingMs <=
      0 ||
    shouldBeginTimedEvent(
      critter.random,
      preset.actorOrbitJitterChancePerSecond,
      deltaMS
    )
  ) {
    critter.flyOrbitJitterRadians =
      randomRangeFromTuple(
        critter.random,
        preset.actorOrbitJitterRadiansRange
      );

    critter.flyOrbitJitterRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.actorOrbitJitterDurationRangeMs
      );
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.actorOrbitDirectionFlipChancePerSecond,
      deltaMS
    )
  ) {
    critter.flyOrbitDirection =
      resolveFlyOrbitDirection(
        critter
      ) *
      -1;
  }
}

export function applyFlyOrbitMovementTuning(
  critter,
  preset
) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        72
      )
    );

  const baseTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        4.8
      )
    );

  const speedVariation =
    1 +
    Math.sin(
      resolveNonNegativeNumber(
        critter.flyChaosPhaseRadians,
        0
      ) *
        1.9
    ) *
      0.18;

  critter.currentSpeed =
    baseSpeed *
    resolvePositiveNumber(
      preset.actorOrbitSpeedMultiplier,
      1.15
    ) *
    speedVariation;

  critter.currentTurnRate =
    baseTurnRate *
    resolvePositiveNumber(
      preset.actorOrbitTurnRateMultiplier,
      2.2
    );
}

export function applyFlyOrbitSteering(
  critter,
  preset,
  attractorTarget,
  deltaMS
) {
  const deltaSeconds =
    deltaMS /
    1000;

  if (
    !Number.isFinite(
      deltaSeconds
    ) ||
    deltaSeconds <=
      0
  ) {
    return;
  }

  const offsetX =
    critter.x -
    attractorTarget.x;

  const offsetY =
    critter.y -
    attractorTarget.y;

  const distance =
    Math.hypot(
      offsetX,
      offsetY
    );

  const safeDistance =
    Math.max(
      distance,
      1
    );

  const radialX =
    distance >
      0
      ? offsetX /
        safeDistance
      : Math.cos(
          critter.rotation
        );

  const radialY =
    distance >
      0
      ? offsetY /
        safeDistance
      : Math.sin(
          critter.rotation
        );

  const orbitDirection =
    resolveFlyOrbitDirection(
      critter
    );

  const tangentX =
    -radialY *
    orbitDirection;

  const tangentY =
    radialX *
    orbitDirection;

  const orbitRadius =
    resolvePositiveNumber(
      preset.actorOrbitRadiusPx,
      34
    ) +
    resolveNonNegativeNumber(
      attractorTarget.radiusPx,
      0
    );

  const radiusError =
    distance -
    orbitRadius;

  const radialInfluence =
    clamp(
      Math.abs(
        radiusError
      ) /
        Math.max(
          orbitRadius,
          1
        ) *
        resolvePositiveNumber(
          preset.actorOrbitRadialCorrectionStrength,
          2.4
        ),
      0,
      2
    );

  const radialDirection =
    radiusError >
      1
      ? -1
      : radiusError <
        -1
        ? 1
        : 0;

  let desiredX =
    tangentX +
    radialX *
      radialDirection *
      radialInfluence;

  let desiredY =
    tangentY +
    radialY *
      radialDirection *
      radialInfluence;

  const chaosRotation =
    Math.sin(
      resolveNonNegativeNumber(
        critter.flyChaosPhaseRadians,
        0
      )
    ) *
      resolveNonNegativeNumber(
        preset.actorOrbitChaosRotationRadians,
        0.9
      ) +
    resolveFiniteNumber(
      critter.flyOrbitJitterRadians,
      0
    );

  ({
    x:
      desiredX,
    y:
      desiredY
  } =
    rotateVector(
      desiredX,
      desiredY,
      chaosRotation
    ));

  if (
    Math.hypot(
      desiredX,
      desiredY
    ) <=
      0
  ) {
    return;
  }

  const targetRotation =
    Math.atan2(
      desiredY,
      desiredX
    );

  steerTowardRotation({
    critter,
    targetRotation,
    deltaSeconds
  });

  const orbitDiagnostic =
    critter.lastFlyAttractorOrbit &&
    typeof critter.lastFlyAttractorOrbit ===
      "object"
      ? critter.lastFlyAttractorOrbit
      : {};

  Object.assign(
    orbitDiagnostic,
    {
      targetId:
        attractorTarget.id,

      targetX:
        attractorTarget.x,

      targetY:
        attractorTarget.y,

      source:
        attractorTarget.source,

      distance,

      orbitRadius,

      releaseRadius:
        resolvePositiveNumber(
          preset.actorOrbitReleaseRadiusPx,
          900
        ) +
        resolveNonNegativeNumber(
          attractorTarget.radiusPx,
          0
        ),

      orbitDirection,

      targetRotation,

      radialInfluence,

      chaosRotation
    }
  );

  critter.lastFlyAttractorOrbit =
    orbitDiagnostic;
}

export function releaseFlyIfOutsideAttractorRadius(
  critter,
  preset,
  attractorTarget
) {
  if (
    !isFlyWithinAttractorRadius({
      critter,
      attractorTarget,
      radiusPx:
        resolvePositiveNumber(
          preset.actorOrbitReleaseRadiusPx,
          900
        )
    })
  ) {
    exitFlyOrbitState(
      critter
    );

    scheduleNextFlyTargetSearch(
      critter,
      preset
    );
  }
}

export function createFlyMovementResult(
  movementResult,
  critter
) {
  if (
    !movementResult ||
    typeof movementResult !==
      "object"
  ) {
    return movementResult;
  }

  return Object.freeze({
    ...movementResult,

    rotation:
      critter.rotation,

    flyMovementState:
      critter.flyMovementState,

    flyAttractorTarget:
      critter.flyAttractorTarget
  });
}

function completeFlyTargetSelectionProfile(
  speciesProfiler,
  startedAt,
  occlusionProfile
) {
  if (
    !speciesProfiler ||
    typeof speciesProfiler.record !==
      "function" ||
    !Number.isFinite(
      startedAt
    )
  ) {
    return;
  }

  const completedAt =
    readFlyProfilerTime(
      speciesProfiler
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return;
  }

  const totalSelectionMs =
    Math.max(
      0,
      completedAt -
        startedAt
    );

  const occlusionMs =
    Math.min(
      totalSelectionMs,
      Math.max(
        0,
        Number(
          occlusionProfile?.totalMs
        ) ||
        0
      )
    );

  speciesProfiler.record(
    "targetOcclusion",
    occlusionMs
  );

  speciesProfiler.record(
    "targetSelection",
    Math.max(
      0,
      totalSelectionMs -
        occlusionMs
    )
  );
}

function isFlyAttractorBlockedByWallsProfiled(
  critter,
  attractorTarget,
  wallSegments,
  speciesProfiler,
  occlusionProfile,
  occlusionService = null
) {
  if (!speciesProfiler) {
    return isFlyAttractorBlockedByWalls({
      critter,
      attractorTarget,
      wallSegments,
      occlusionService
    });
  }

  const startedAt =
    readFlyProfilerTime(
      speciesProfiler
    );

  const blocked =
    isFlyAttractorBlockedByWalls({
      critter,
      attractorTarget,
      wallSegments,
      occlusionService
    });

  const completedAt =
    readFlyProfilerTime(
      speciesProfiler
    );

  if (
    Number.isFinite(
      startedAt
    ) &&
    Number.isFinite(
      completedAt
    ) &&
    occlusionProfile
  ) {
    occlusionProfile.totalMs +=
      Math.max(
        0,
        completedAt -
          startedAt
      );
  }

  return blocked;
}

function readFlyProfilerTime(
  speciesProfiler
) {
  const now =
    speciesProfiler?.now;

  if (
    typeof now !==
      "function"
  ) {
    return null;
  }

  const timestamp =
    Number(
      now()
    );

  return Number.isFinite(
    timestamp
  )
    ? timestamp
    : null;
}

function recordFlyProfilerPhase(
  speciesProfiler,
  phaseName,
  startedAt
) {
  if (
    !Number.isFinite(
      startedAt
    ) ||
    typeof speciesProfiler?.record !==
      "function"
  ) {
    return startedAt;
  }

  const completedAt =
    readFlyProfilerTime(
      speciesProfiler
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return startedAt;
  }

  speciesProfiler.record(
    phaseName,
    Math.max(
      0,
      completedAt -
        startedAt
    )
  );

  return completedAt;
}

function scheduleNextFlyTargetSearch(
  critter,
  preset
) {
  critter.flyTargetSearchRemainingMs =
    randomRangeFromTuple(
      critter.random,
      Array.isArray(
        preset.actorTargetSearchDelayRangeMs
      )
        ? preset.actorTargetSearchDelayRangeMs
        : DEFAULT_TARGET_SEARCH_DELAY_RANGE_MS
    );
}

function isFlyIgnoringAttractorTarget(
  critter,
  targetId
) {
  const ignoredId =
    normaliseOptionalIdentifier(
      critter.flyIgnoredAttractorTargetId
    );

  const normalisedTargetId =
    normaliseOptionalIdentifier(
      targetId
    );

  return Boolean(
    ignoredId &&
    normalisedTargetId &&
    ignoredId ===
      normalisedTargetId &&
    resolveNonNegativeNumber(
      critter.flyAttractorIgnoreRemainingMs,
      0
    ) >
      0
  );
}

function steerTowardRotation({
  critter,
  targetRotation,
  deltaSeconds
}) {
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
    deltaSeconds;

  const steeringStep =
    turnRate <=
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
    deltaSeconds *
      1000 +
    1;
}

function isFlyWithinAttractorRadius({
  critter,
  attractorTarget,
  radiusPx
}) {
  return distanceBetween(
    critter,
    attractorTarget
  ) <=
    radiusPx +
      resolveNonNegativeNumber(
        attractorTarget.radiusPx,
        0
      );
}
