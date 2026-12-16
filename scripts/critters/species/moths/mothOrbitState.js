// scripts/critters/species/moths/mothOrbitState.js

import {NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../../spatial/nearbySourceCandidates.js";
import {selectNearbyLightTargets} from "../../../simulation/perception/lightNearbyQueries.js";
import {
  FULL_ROTATION,
  clamp,
  distanceBetween,
  normaliseOptionalIdentifier,
  normaliseRotationPositive,
  resolveFiniteNumber,
  resolveNonNegativeNumber,
  resolveOrbitDirection,
  resolvePositiveNumber,
  rotateVector
} from "./mothValueUtils.js";


import {
  shouldBeginTimedEvent
} from "../../../simulation/behaviour/timedEvent.js";

import {
  randomRange,
  randomRangeFromTuple,
  steerCritterTowardRotation
} from "../../../simulation/movement/movementSteering.js";

import {
  isMothLightTargetBlockedByWalls
} from "./mothLightOcclusion.js";

import {
  resolveLightTargetSnapshot
} from "./mothLightTargets.js";

const DEFAULT_LIGHT_ORBIT_ESCAPE_CHANCE_PER_SECOND =
  0.035;

const DEFAULT_LIGHT_ORBIT_ESCAPE_DURATION_RANGE_MS =
  Object.freeze([
    2500,
    6500
  ]);

export const MOTH_MOVEMENT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    ORBITING:
      "orbiting"
  });

const MOTH_MOVEMENT_STATE_VALUES =
  Object.freeze(
    Object.values(
      MOTH_MOVEMENT_STATES
    )
  );

export function initialiseMothOrbitState(
  critter,
  preset
) {
  critter.mothMovementState =
    MOTH_MOVEMENT_STATES.WANDERING;

  critter.mothLightTarget =
    null;

  critter.mothIgnoredLightTargetId =
    null;

  critter.mothLightIgnoreRemainingMs =
    0;

  critter.mothOrbitDirection =
    critter.random() <
      0.5
      ? -1
      : 1;

  critter.mothOrbitJitterRadians =
    0;

  critter.mothOrbitJitterRemainingMs =
    0;

  critter.mothChaosPhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.mothChaosFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.lightOrbitChaosFrequencyHzRange
    );

  critter.lastMothLightOrbit =
    null;

  critter.lastMothLightSource =
    null;

}

export function isMothOrbitStateReady(
  critter
) {
  return Boolean(
    MOTH_MOVEMENT_STATE_VALUES.includes(
      critter.mothMovementState
    ) &&
    Number.isFinite(
      critter.mothOrbitDirection
    ) &&
    Number.isFinite(
      critter.mothChaosPhaseRadians
    ) &&
    Number.isFinite(
      critter.mothChaosFrequencyHz
    )
  );
}

export function resolveMothOrbitTarget(
  critter,
  context,
  preset,
  wallSegments = [],
  speciesProfiler =
    context?.speciesProfiler ??
    null
) {
  let phaseStartedAt =
    readMothProfilerTime(
      speciesProfiler
    );

  const lightTargetSnapshot =
    resolveLightTargetSnapshot(
      context,
      critter,
      speciesProfiler
    );

  const lightTargets =
    lightTargetSnapshot.targets;

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "lightCollection",
      phaseStartedAt
    );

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
    lightTargets.length ===
      0
  ) {
    completeMothTargetSelectionProfile(
      speciesProfiler,
      phaseStartedAt,
      occlusionProfile
    );

    return null;
  }

  const currentTargetId =
    normaliseOptionalIdentifier(
      critter.mothLightTarget?.id
    );

  if (
    critter.mothMovementState ===
      MOTH_MOVEMENT_STATES.ORBITING &&
    currentTargetId
  ) {
    const matchedTarget =
      lightTargetSnapshot.targetsById.get(
        currentTargetId
      ) ??
      null;

    if (
      matchedTarget &&
      !isMothIgnoringLightTarget(
        critter,
        matchedTarget.id
      ) &&
      isMothWithinLightRadius({
        critter,
        lightTarget:
          matchedTarget,
        radiusPx:
          resolvePositiveNumber(
            preset.lightOrbitReleaseRadiusPx,
            820
          )
      }) &&
      !isMothLightTargetBlockedByWallsProfiled(
        critter,
        matchedTarget,
        wallSegments,
        speciesProfiler,
        occlusionProfile,
        occlusionService
      )
    ) {
      completeMothTargetSelectionProfile(
        speciesProfiler,
        phaseStartedAt,
        occlusionProfile
      );

      return matchedTarget;
    }
  }

  let bestTarget =
    null;

  let bestDistanceSquared =
    Infinity;

  const attractionRadius =
    resolvePositiveNumber(
      preset.lightAttractionRadiusPx,
      700
    );

  for (
    const lightTarget of
    (lightTargets.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE
      ? selectNearbyLightTargets(lightTargets, Number(critter.x), Number(critter.y), attractionRadius) : lightTargets)
  ) {
    if (
      isMothIgnoringLightTarget(
        critter,
        lightTarget.id
      )
    ) {
      continue;
    }

    const offsetX =
      Number(
        critter.x
      ) -
      Number(
        lightTarget.x
      );

    const offsetY =
      Number(
        critter.y
      ) -
      Number(
        lightTarget.y
      );

    const distanceSquared =
      offsetX *
        offsetX +
      offsetY *
        offsetY;

    const effectiveRadius =
      attractionRadius +
      resolveNonNegativeNumber(
        lightTarget.radiusPx,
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
      isMothLightTargetBlockedByWallsProfiled(
        critter,
        lightTarget,
        wallSegments,
        speciesProfiler,
        occlusionProfile,
        occlusionService
      )
    ) {
      continue;
    }

    bestTarget =
      lightTarget;

    bestDistanceSquared =
      distanceSquared;
  }

  const resolvedTarget =
    bestTarget;

  completeMothTargetSelectionProfile(
    speciesProfiler,
    phaseStartedAt,
    occlusionProfile
  );

  return resolvedTarget;
}

function isMothLightTargetBlockedByWallsProfiled(
  critter,
  lightTarget,
  wallSegments,
  speciesProfiler,
  occlusionProfile,
  occlusionService = null
) {
  const startedAt =
    readMothProfilerTime(
      speciesProfiler
    );

  const blocked =
    isMothLightTargetBlockedByWalls({
      critter,
      lightTarget,
      wallSegments,
      occlusionService
    });

  if (
    Number.isFinite(
      startedAt
    ) &&
    occlusionProfile
  ) {
    const completedAt =
      readMothProfilerTime(
        speciesProfiler
      );

    if (
      Number.isFinite(
        completedAt
      )
    ) {
      occlusionProfile.totalMs +=
        Math.max(
          0,
          completedAt -
            startedAt
        );
    }
  }

  return blocked;
}

function completeMothTargetSelectionProfile(
  speciesProfiler,
  startedAt,
  occlusionProfile
) {
  if (
    !Number.isFinite(
      startedAt
    ) ||
    typeof speciesProfiler?.record !==
      "function"
  ) {
    return;
  }

  const completedAt =
    readMothProfilerTime(
      speciesProfiler
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return;
  }

  const totalMs =
    Math.max(
      0,
      completedAt -
        startedAt
    );

  const occlusionMs =
    Math.max(
      0,
      Number(
        occlusionProfile?.totalMs ??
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
      totalMs -
        occlusionMs
    )
  );
}

function readMothProfilerTime(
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

function recordMothProfilerPhase(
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
    readMothProfilerTime(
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

export function enterOrRefreshMothLightOrbitState(
  critter,
  preset,
  lightTarget
) {
  const previousTargetId =
    normaliseOptionalIdentifier(
      critter.mothLightTarget?.id
    );

  if (
    previousTargetId !==
      lightTarget.id ||
    critter.mothMovementState !==
      MOTH_MOVEMENT_STATES.ORBITING
  ) {
    critter.mothOrbitDirection =
      critter.random() <
        0.5
        ? -1
        : 1;

    critter.mothOrbitJitterRadians =
      randomRangeFromTuple(
        critter.random,
        preset.lightOrbitJitterRadiansRange
      );

    critter.mothOrbitJitterRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.lightOrbitJitterDurationRangeMs
      );
  }

  critter.mothMovementState =
    MOTH_MOVEMENT_STATES.ORBITING;

  const existingTarget =
    critter.mothLightTarget;

  if (
    !existingTarget ||
    existingTarget.id !==
      lightTarget.id ||
    existingTarget.x !==
      lightTarget.x ||
    existingTarget.y !==
      lightTarget.y ||
    existingTarget.radiusPx !==
      lightTarget.radiusPx
  ) {
    critter.mothLightTarget =
      Object.freeze({
        id:
          lightTarget.id,
        x:
          lightTarget.x,
        y:
          lightTarget.y,
        radiusPx:
          lightTarget.radiusPx
      });
  }

  critter.lastMothLightSource =
    critter.mothLightTarget;
}

export function exitMothLightOrbitState(
  critter
) {
  critter.mothMovementState =
    MOTH_MOVEMENT_STATES.WANDERING;

  critter.mothLightTarget =
    null;

  critter.lastMothLightOrbit =
    null;
}

export function advanceMothLightIgnoreState(
  critter,
  deltaMS
) {
  const ignoredId =
    normaliseOptionalIdentifier(
      critter.mothIgnoredLightTargetId
    );

  const remainingMs =
    resolveNonNegativeNumber(
      critter.mothLightIgnoreRemainingMs,
      0
    );

  if (
    !ignoredId ||
    remainingMs <=
      0
  ) {
    critter.mothIgnoredLightTargetId =
      null;

    critter.mothLightIgnoreRemainingMs =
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
    critter.mothIgnoredLightTargetId =
      null;

    critter.mothLightIgnoreRemainingMs =
      0;

    return;
  }

  critter.mothIgnoredLightTargetId =
    ignoredId;

  critter.mothLightIgnoreRemainingMs =
    nextRemainingMs;
}

export function shouldMothEscapeLightOrbit(
  critter,
  preset,
  deltaMS
) {
  return shouldBeginTimedEvent(
    critter.random,
    resolveNonNegativeNumber(
      preset.lightOrbitEscapeChancePerSecond,
      DEFAULT_LIGHT_ORBIT_ESCAPE_CHANCE_PER_SECOND
    ),
    deltaMS
  );
}

export function ignoreMothLightTarget(
  critter,
  preset,
  lightTarget
) {
  const targetId =
    normaliseOptionalIdentifier(
      lightTarget?.id
    );

  exitMothLightOrbitState(
    critter
  );

  if (!targetId) {
    return;
  }

  critter.mothIgnoredLightTargetId =
    targetId;

  critter.mothLightIgnoreRemainingMs =
    Math.max(
      0,
      randomRangeFromTuple(
        critter.random,
        Array.isArray(
          preset.lightOrbitEscapeDurationRangeMs
        )
          ? preset.lightOrbitEscapeDurationRangeMs
          : DEFAULT_LIGHT_ORBIT_ESCAPE_DURATION_RANGE_MS
      )
    );
}

export function advanceMothLightOrbitState(
  critter,
  preset,
  deltaMS
) {
  const deltaSeconds =
    deltaMS / 1000;

  critter.mothChaosPhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.mothChaosPhaseRadians,
        0
      ) +
        resolvePositiveNumber(
          critter.mothChaosFrequencyHz,
          1
        ) *
          FULL_ROTATION *
          deltaSeconds
    );

  critter.mothOrbitJitterRemainingMs =
    Math.max(
      0,
      resolveNonNegativeNumber(
        critter.mothOrbitJitterRemainingMs,
        0
      ) -
        deltaMS
    );

  if (
    critter.mothOrbitJitterRemainingMs <=
      0 ||
    shouldBeginTimedEvent(
      critter.random,
      preset.lightOrbitJitterChancePerSecond,
      deltaMS
    )
  ) {
    critter.mothOrbitJitterRadians =
      randomRangeFromTuple(
        critter.random,
        preset.lightOrbitJitterRadiansRange
      );

    critter.mothOrbitJitterRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.lightOrbitJitterDurationRangeMs
      );
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.lightOrbitDirectionFlipChancePerSecond,
      deltaMS
    )
  ) {
    critter.mothOrbitDirection =
      resolveOrbitDirection(
        critter
      ) *
      -1;
  }
}

export function applyMothLightOrbitMovementTuning(
  critter,
  preset
) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        48
      )
    );

  const baseTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        2.1
      )
    );

  const speedVariation =
    1 +
    Math.sin(
      resolveNonNegativeNumber(
        critter.mothChaosPhaseRadians,
        0
      ) *
        1.7
    ) *
      0.12;

  critter.currentSpeed =
    baseSpeed *
    resolvePositiveNumber(
      preset.lightOrbitSpeedMultiplier,
      1.2
    ) *
    speedVariation;

  critter.currentTurnRate =
    baseTurnRate *
    resolvePositiveNumber(
      preset.lightOrbitTurnRateMultiplier,
      2.7
    );
}

export function applyMothLightOrbitSteering(
  critter,
  preset,
  lightTarget,
  deltaMS
) {
  const deltaSeconds =
    deltaMS / 1000;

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
    lightTarget.x;

  const offsetY =
    critter.y -
    lightTarget.y;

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
    resolveOrbitDirection(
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
      preset.lightOrbitRadiusPx,
      95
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
          preset.lightOrbitRadialCorrectionStrength,
          1.7
        ),
      0,
      1.6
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
        critter.mothChaosPhaseRadians,
        0
      )
    ) *
      resolveNonNegativeNumber(
        preset.lightOrbitChaosRotationRadians,
        0.75
      ) +
    resolveFiniteNumber(
      critter.mothOrbitJitterRadians,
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

  const desiredLength =
    Math.hypot(
      desiredX,
      desiredY
    );

  if (
    desiredLength <=
      0
  ) {
    return;
  }

  const targetRotation =
    Math.atan2(
      desiredY,
      desiredX
    );

  steerCritterTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    turnRate:
      resolveNonNegativeNumber(
        critter.currentTurnRate,
        0
      )
  });

  const orbitDiagnostic =
    critter.lastMothLightOrbit &&
    typeof critter.lastMothLightOrbit ===
      "object"
      ? critter.lastMothLightOrbit
      : {};

  Object.assign(
    orbitDiagnostic,
    {
      targetId:
        lightTarget.id,

      targetX:
        lightTarget.x,

      targetY:
        lightTarget.y,

      distance,

      orbitRadius,

      releaseRadius:
        resolvePositiveNumber(
          preset.lightOrbitReleaseRadiusPx,
          820
        ),

      orbitDirection,

      targetRotation,

      radialInfluence,

      chaosRotation
    }
  );

  critter.lastMothLightOrbit =
    orbitDiagnostic;
}

export function releaseMothIfOutsideLightRadius(
  critter,
  preset,
  lightTarget
) {
  if (
    !isMothWithinLightRadius({
      critter,
      lightTarget,
      radiusPx:
        resolvePositiveNumber(
          preset.lightOrbitReleaseRadiusPx,
          820
        )
    })
  ) {
    exitMothLightOrbitState(
      critter
    );
  }
}

export function createMothMovementResult(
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

    mothMovementState:
      critter.mothMovementState,

    mothLightTarget:
      critter.mothLightTarget
  });
}

function isMothIgnoringLightTarget(
  critter,
  targetId
) {
  const ignoredId =
    normaliseOptionalIdentifier(
      critter.mothIgnoredLightTargetId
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
      critter.mothLightIgnoreRemainingMs,
      0
    ) >
      0
  );
}

function isMothWithinLightRadius({
  critter,
  lightTarget,
  radiusPx
}) {
  return distanceBetween(
    critter,
    lightTarget
  ) <=
    radiusPx +
      resolveNonNegativeNumber(
        lightTarget.radiusPx,
        0
      );
}

