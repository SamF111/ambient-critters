// scripts/critters/species/moths/mothBehaviour.js
// Purpose: own moth behaviour while delegating standard movement preparation to the shared resolver.

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

import {
  createStandardMovementContextForUpdate
} from "../../../simulation/movement/MovementResolver.js";

import {
  randomRange,
  randomRangeFromTuple,
  steerCritterTowardRotation
} from "../../../simulation/movement/movementSteering.js";

import {
  applyFlutterRotation,
  initialiseFlutterMotion,
  isFlutterMotionStateReady
} from "../../../simulation/movement/flutterMotion.js";

import {
  shouldBeginTimedEvent
} from "../../../simulation/behaviour/timedEvent.js";

import {
  findNearestTokenMovementDisturbance
} from "../../../simulation/perception/tokenMovementDisturbance.js";
import {getLightTargetRevision} from "../../../simulation/perception/lightSourceDetection.js";

import {
  isUsableMoth,
  normalisePositiveDeltaMS,
  normaliseRotation,
  resolveNonNegativeNumber,
  resolvePositiveNumber
} from "./mothValueUtils.js";

import {
  resolveLightOcclusionWallSegments
} from "./mothLightOcclusion.js";

import {
  MOTH_MOVEMENT_STATES,
  advanceMothLightIgnoreState,
  advanceMothLightOrbitState,
  applyMothLightOrbitMovementTuning,
  applyMothLightOrbitSteering,
  createMothMovementResult,
  enterOrRefreshMothLightOrbitState,
  exitMothLightOrbitState,
  ignoreMothLightTarget,
  initialiseMothOrbitState,
  isMothOrbitStateReady,
  releaseMothIfOutsideLightRadius,
  resolveMothOrbitTarget,
  shouldMothEscapeLightOrbit
} from "./mothOrbitState.js";

const MOTH_LIGHT_SEARCH_INTERVAL_MS =
  500;

const MOTH_LIGHT_VALIDATION_INTERVAL_MS =
  250;

export const MOTH_FLIGHT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    HOVERING:
      "hovering",

    FLEEING:
      "fleeing"
  });

const MOTH_FLIGHT_STATE_VALUES =
  Object.freeze(
    Object.values(
      MOTH_FLIGHT_STATES
    )
  );

export {
  MOTH_MOVEMENT_STATES
} from "./mothOrbitState.js";

/**
 * Create or reset moth-owned flight and light-orbit state.
 *
 * Moths deliberately do not initialise or consume butterfly state. The shared
 * pieces below are species-neutral motion and perception primitives only.
 *
 * @param {object} critter - Mutable moth runtime state.
 * @param {object} preset - Active preset.
 * @returns {object} The same critter.
 */
export function initialiseMothBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableMoth(
      critter
    )
  ) {
    return critter;
  }

  initialiseMothFlightState(
    critter,
    preset
  );

  initialiseMothOrbitState(
    critter,
    preset
  );

  return critter;
}

/**
 * Update one moth's flying behaviour.
 *
 * Moths own their wandering, hovering, fleeing, flutter, and light-orbit state.
 * Generic movement, token-segment perception, and flutter oscillator helpers
 * provide mechanics without importing another species behaviour module.
 *
 * @param {object} critter - Mutable moth runtime state.
 * @param {object} context - Generic CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateMothBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableMoth(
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

  const speciesProfiler =
    context.speciesProfiler ??
    null;

  let phaseStartedAt =
    readMothProfilerTime(
      speciesProfiler
    );

  ensureMothBehaviourState(
    critter,
    preset
  );

  advanceMothLightIgnoreState(
    critter,
    deltaMS
  );

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "stateAdvance",
      phaseStartedAt
    );

  const targetDecisionDue =
    shouldRunMothTargetDecision({
      critter,
      context,
      deltaMS
    });

  let lightTarget =
    critter.mothMovementState ===
      MOTH_MOVEMENT_STATES.ORBITING
      ? critter.mothLightTarget
      : null;

  if (targetDecisionDue) {
    const lightOcclusionWallSegments =
      resolveLightOcclusionWallSegments(
        context
      );

    recordMothProfilerPhase(
      speciesProfiler,
      "targetWallResolution",
      phaseStartedAt
    );

    lightTarget =
      resolveMothOrbitTarget(
        critter,
        context,
        preset,
        lightOcclusionWallSegments,
        speciesProfiler
      );
  }

  phaseStartedAt =
    readMothProfilerTime(
      speciesProfiler
    );

  if (!lightTarget) {
    exitMothLightOrbitState(
      critter
    );

    phaseStartedAt =
      recordMothProfilerPhase(
        speciesProfiler,
        "orbitState",
        phaseStartedAt
      );

    const movementResult =
      updateMothIndependentFlight({
        critter,
        preset,
        context,
        deltaMS,
      });

    recordMothProfilerPhase(
      speciesProfiler,
      "wanderingBehaviour",
      phaseStartedAt
    );

    return createMothMovementResult(
      movementResult,
      critter
    );
  }

  enterOrRefreshMothLightOrbitState(
    critter,
    preset,
    lightTarget
  );

  advanceMothLightOrbitState(
    critter,
    preset,
    deltaMS
  );

  if (
    shouldMothEscapeLightOrbit(
      critter,
      preset,
      deltaMS
    )
  ) {
    ignoreMothLightTarget(
      critter,
      preset,
      lightTarget
    );

    phaseStartedAt =
      recordMothProfilerPhase(
        speciesProfiler,
        "orbitState",
        phaseStartedAt
      );

    const movementResult =
      updateMothIndependentFlight({
        critter,
        preset,
        context,
        deltaMS,
      });

    recordMothProfilerPhase(
      speciesProfiler,
      "wanderingBehaviour",
      phaseStartedAt
    );

    return createMothMovementResult(
      movementResult,
      critter
    );
  }

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "orbitState",
      phaseStartedAt
    );

  applyMothLightOrbitMovementTuning(
    critter,
    preset
  );

  applyFlutterRotation(
    critter,
    deltaMS,
    {
      fallbackFrequencyHz:
        1,
      fallbackRotationRadians:
        0.05
    }
  );

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "orbitTuning",
      phaseStartedAt
    );

  applyMothLightOrbitSteering(
    critter,
    preset,
    lightTarget,
    deltaMS
  );

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "orbitSteering",
      phaseStartedAt
    );

  const movementContext =
    createStandardMovementContextForUpdate(context);

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "movementContext",
      phaseStartedAt
    );

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      movementContext
    );

  phaseStartedAt =
    recordMothProfilerPhase(
      speciesProfiler,
      "movementResolution",
      phaseStartedAt
    );

  releaseMothIfOutsideLightRadius(
    critter,
    preset,
    lightTarget
  );

  recordMothProfilerPhase(
    speciesProfiler,
    "releaseCheck",
    phaseStartedAt
  );

  return createMothMovementResult(
    movementResult,
    critter
  );
}

function initialiseMothFlightState(
  critter,
  preset
) {
  critter.mothFlightState =
    MOTH_FLIGHT_STATES.WANDERING;

  critter.mothFlightStateRemainingMs =
    0;

  initialiseFlutterMotion(
    critter,
    {
      frequencyRange:
        preset.flutterFrequencyHzRange,
      rotationRange:
        preset.flutterRotationRadiansRange
    }
  );

  critter.lastMothThreat =
    null;

  critter.mothFleeRotation =
    null;
}

function updateMothIndependentFlight({
  critter,
  preset,
  context,
  deltaMS,
}) {
  const threat =
    findNearestTokenMovementDisturbance({
      point:
        critter,
      context,
      radiusPx:
        resolvePositiveNumber(
          preset.fleeRadiusPx,
          240
        ),
      minimumMovementPx:
        resolveNonNegativeNumber(
          preset.fleeMinimumTokenMovementPx,
          0
        ),
      minimumSpeedPxPerSecond:
        resolveNonNegativeNumber(
          preset.fleeMinimumTokenSpeedPxPerSecond,
          0
        )
    });

  if (threat) {
    enterMothFleeingState(
      critter,
      preset,
      threat
    );
  }

  advanceMothFlightState(
    critter,
    preset,
    deltaMS
  );

  applyMothFlightMovementTuning(
    critter,
    preset
  );

  applyFlutterRotation(
    critter,
    deltaMS,
    {
      fallbackFrequencyHz:
        1,
      fallbackRotationRadians:
        0.025
    }
  );

  applyMothFleeSteering(
    critter,
    deltaMS
  );

  return updateCritterMovement(
    critter,
    preset,
    createStandardMovementContextForUpdate(context)
  );
}

function enterMothFleeingState(
  critter,
  preset,
  threat
) {
  critter.mothFlightState =
    MOTH_FLIGHT_STATES.FLEEING;

  critter.mothFlightStateRemainingMs =
    resolvePositiveNumber(
      preset.fleeDurationMs,
      1500
    );

  const awayX =
    critter.x -
    threat.x;

  const awayY =
    critter.y -
    threat.y;

  const awayLengthSquared =
    awayX *
      awayX +
    awayY *
      awayY;

  const fallbackRotation =
    Number.isFinite(
      critter.rotation
    )
      ? critter.rotation
      : randomRange(
          critter.random,
          -Math.PI,
          Math.PI
        );

  const fleeRotation =
    awayLengthSquared >
      0
      ? Math.atan2(
          awayY,
          awayX
        )
      : fallbackRotation;

  critter.mothFleeRotation =
    normaliseRotation(
      fleeRotation +
      randomRange(
        critter.random,
        -0.35,
        0.35
      )
    );

  critter.lastMothThreat =
    Object.freeze({
      x:
        threat.x,
      y:
        threat.y,
      distance:
        threat.distance
    });
}

function advanceMothFlightState(
  critter,
  preset,
  deltaMS
) {
  if (
    critter.mothFlightState ===
      MOTH_FLIGHT_STATES.FLEEING ||
    critter.mothFlightState ===
      MOTH_FLIGHT_STATES.HOVERING
  ) {
    critter.mothFlightStateRemainingMs =
      Math.max(
        0,
        resolveNonNegativeNumber(
          critter.mothFlightStateRemainingMs,
          0
        ) -
          deltaMS
      );

    if (
      critter.mothFlightStateRemainingMs >
        0
    ) {
      return;
    }

    if (
      critter.mothFlightState ===
        MOTH_FLIGHT_STATES.FLEEING
    ) {
      critter.mothFleeRotation =
        null;
    }

    critter.mothFlightState =
      MOTH_FLIGHT_STATES.WANDERING;
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.hoverChancePerSecond,
      deltaMS
    )
  ) {
    critter.mothFlightState =
      MOTH_FLIGHT_STATES.HOVERING;

    critter.mothFleeRotation =
      null;

    critter.mothFlightStateRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.hoverDurationRangeMs
      );
  }
}

function applyMothFlightMovementTuning(
  critter,
  preset
) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        42
      )
    );

  const baseTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        2.4
      )
    );

  if (
    critter.mothFlightState ===
      MOTH_FLIGHT_STATES.FLEEING
  ) {
    critter.currentSpeed =
      baseSpeed *
      resolvePositiveNumber(
        preset.fleeSpeedMultiplier,
        1.9
      );

    critter.currentTurnRate =
      baseTurnRate *
      resolvePositiveNumber(
        preset.fleeTurnRateMultiplier,
        1.8
      );

    return;
  }

  if (
    critter.mothFlightState ===
      MOTH_FLIGHT_STATES.HOVERING
  ) {
    critter.currentSpeed =
      baseSpeed *
      resolveNonNegativeNumber(
        preset.hoverSpeedMultiplier,
        0.16
      );

    critter.currentTurnRate =
      baseTurnRate *
      1.35;

    return;
  }

  critter.currentSpeed =
    baseSpeed;

  critter.currentTurnRate =
    baseTurnRate;
}

function applyMothFleeSteering(
  critter,
  deltaMS
) {
  if (
    critter.mothFlightState !==
      MOTH_FLIGHT_STATES.FLEEING
  ) {
    return;
  }

  steerCritterTowardRotation({
    critter,
    targetRotation:
      critter.mothFleeRotation,
    deltaMS,
    turnRate:
      resolveNonNegativeNumber(
        critter.currentTurnRate,
        0
      )
  });
}

function isMothFlightStateReady(
  critter
) {
  return Boolean(
    MOTH_FLIGHT_STATE_VALUES.includes(
      critter.mothFlightState
    ) &&
    Number.isFinite(
      critter.mothFlightStateRemainingMs
    )
  );
}

function shouldRunMothTargetDecision({
  critter,
  context,
  deltaMS
}) {
  const lightRevision = getLightTargetRevision();
  if (critter.mothLightTargetRevision !== lightRevision) {
    critter.mothLightTargetRevision = lightRevision;
    if (critter.mothLightTarget) return true;
  }

  const scheduler =
    context?.services?.decisions ??
    context?.population?.services?.decisions ??
    null;

  if (
    typeof scheduler?.isDue !==
      "function"
  ) {
    return true;
  }

  const validatingTarget =
    critter.mothMovementState ===
      MOTH_MOVEMENT_STATES.ORBITING &&
    Boolean(
      critter.mothLightTarget
    );

  return scheduler.isDue({
    critter,
    decisionId:
      validatingTarget
        ? "moth.light-target-validation"
        : "moth.light-target-search",
    deltaMS,
    intervalMs:
      validatingTarget
        ? MOTH_LIGHT_VALIDATION_INTERVAL_MS
        : MOTH_LIGHT_SEARCH_INTERVAL_MS,
    initialStaggerMs:
      validatingTarget
        ? MOTH_LIGHT_VALIDATION_INTERVAL_MS
        : MOTH_LIGHT_SEARCH_INTERVAL_MS
  });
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

function ensureMothBehaviourState(
  critter,
  preset
) {
  if (
    isMothOrbitStateReady(
      critter
    ) &&
    isMothFlightStateReady(
      critter
    ) &&
    isFlutterMotionStateReady(
      critter
    )
  ) {
    return;
  }

  initialiseMothBehaviourState(
    critter,
    preset
  );
}
