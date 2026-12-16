// scripts/critters/species/flies/flyBehaviour.js
// Purpose: own fly behaviour while delegating standard movement preparation to the shared resolver.

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

import {
  createStandardMovementContextForUpdate
} from "../../../simulation/movement/MovementResolver.js";

import {
  FULL_ROTATION,
  isUsableFly,
  normalisePositiveDeltaMS,
  normaliseRotation,
  normaliseRotationPositive,
  randomRange,
  randomRangeFromTuple,
  resolveFiniteNumber,
  resolveNonNegativeNumber,
  resolvePositiveNumber,
  shouldBeginTimedEvent
} from "./flyValueUtils.js";

import {
  resolveFlyTargetOcclusionWallSegments
} from "./flyTargetOcclusion.js";

import {
  FLY_MOVEMENT_STATES,
  advanceFlyAttractorIgnoreState,
  advanceFlyOrbitState,
  advanceFlyTargetSearchState,
  applyFlyOrbitMovementTuning,
  applyFlyOrbitSteering,
  enterOrRefreshFlyOrbitState,
  exitFlyOrbitState,
  ignoreFlyAttractorTarget,
  initialiseFlyOrbitState,
  isFlyOrbitStateReady,
  releaseFlyIfOutsideAttractorRadius,
  resolveFlyOrbitTarget,
  shouldFlyEscapeAttractorOrbit
} from "./flyOrbitState.js";

const FLY_TARGET_VALIDATION_INTERVAL_MS =
  250;

export {
  FLY_MOVEMENT_STATES
} from "./flyOrbitState.js";

/**
 * Create or reset independent fly movement state.
 *
 * Flies share only the neutral movement infrastructure. They do not inherit
 * from, import, or delegate to moth or butterfly behaviour.
 *
 * @param {object} critter - Mutable fly runtime state.
 * @param {object} preset - Active fly preset.
 * @returns {object} The same critter.
 */
export function initialiseFlyBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableFly(
      critter
    )
  ) {
    return critter;
  }

  critter.flyMovementState =
    FLY_MOVEMENT_STATES.WANDERING;

  critter.flyMovementStateRemainingMs =
    0;

  critter.flyDartRotation =
    null;

  critter.flyFlutterPhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.flyFlutterFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.flutterFrequencyHzRange
    );

  critter.flyFlutterRotationRadians =
    randomRangeFromTuple(
      critter.random,
      preset.flutterRotationRadiansRange
    );

  critter.flyFlutterAppliedRotationRadians =
    0;

  initialiseFlyOrbitState(
    critter,
    preset
  );

  return critter;
}

/**
 * Update one fly.
 *
 * Unattracted flies roam independently using short darts, irregular steering,
 * occasional hovering, Scene bounds, Region restrictions, and hard wall
 * collision. Eligible actor-backed tokens pull flies into an irregular orbit.
 * An actor is eligible when it has the Ambient Critters flyAttractor flag, or
 * when the generic D&D 5e/PF2e compatibility layer reports HP at or below zero.
 *
 * @param {object} critter - Mutable fly runtime state.
 * @param {object} context - Generic CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateFlyBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableFly(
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
    typeof context.speciesProfiler?.now ===
      "function" &&
    typeof context.speciesProfiler?.record ===
      "function"
      ? context.speciesProfiler
      : null;

  let phaseStartedAt =
    speciesProfiler
      ? readFlyProfilerTime(
          speciesProfiler
        )
      : null;

  ensureFlyBehaviourState(
    critter,
    preset
  );

  advanceFlyTargetSearchState(
    critter,
    deltaMS
  );

  advanceFlyAttractorIgnoreState(
    critter,
    deltaMS
  );

  if (speciesProfiler) {
    phaseStartedAt =
      recordFlyProfilerPhase(
        speciesProfiler,
        "stateAdvance",
        phaseStartedAt
      );
  }

  const targetDecisionDue =
    shouldRunFlyTargetDecision({
      critter,
      context,
      deltaMS
    });

  let attractorTarget =
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.ORBITING
      ? critter.flyAttractorTarget
      : null;

  if (targetDecisionDue) {
    const targetOcclusionWallSegments =
      resolveFlyTargetOcclusionWallSegments(
        context
      );

    if (speciesProfiler) {
      recordFlyProfilerPhase(
        speciesProfiler,
        "targetWallResolution",
        phaseStartedAt
      );
    }

    attractorTarget =
      resolveFlyOrbitTarget(
        critter,
        context,
        preset,
        targetOcclusionWallSegments,
        speciesProfiler
      );
  }

  if (attractorTarget) {
    phaseStartedAt =
      speciesProfiler
        ? readFlyProfilerTime(
            speciesProfiler
          )
        : null;

    enterOrRefreshFlyOrbitState(
      critter,
      preset,
      attractorTarget
    );

    advanceFlyOrbitState(
      critter,
      preset,
      deltaMS
    );

    const escapeOrbit =
      shouldFlyEscapeAttractorOrbit(
        critter,
        preset,
        deltaMS
      );

    if (escapeOrbit) {
      ignoreFlyAttractorTarget(
        critter,
        preset,
        attractorTarget
      );
    }

    if (speciesProfiler) {
      recordFlyProfilerPhase(
        speciesProfiler,
        "orbitState",
        phaseStartedAt
      );
    }

    if (escapeOrbit) {
      return updateFreeFlyingState({
        critter,
        context,
        preset,
        deltaMS,
        speciesProfiler
      });
    }

    phaseStartedAt =
      speciesProfiler
        ? readFlyProfilerTime(
            speciesProfiler
          )
        : null;

    applyFlyOrbitMovementTuning(
      critter,
      preset
    );

    applyFlyFlutterRotation(
      critter,
      deltaMS
    );

    applyFlyOrbitSteering(
      critter,
      preset,
      attractorTarget,
      deltaMS
    );

    if (speciesProfiler) {
      recordFlyProfilerPhase(
        speciesProfiler,
        "orbitSteering",
        phaseStartedAt
      );
    }

    const movementResult =
      runFlyMovement({
        critter,
        context,
        preset,
        speciesProfiler
      });

    phaseStartedAt =
      speciesProfiler
        ? readFlyProfilerTime(
            speciesProfiler
          )
        : null;

    releaseFlyIfOutsideAttractorRadius(
      critter,
      preset,
      attractorTarget
    );

    if (speciesProfiler) {
      recordFlyProfilerPhase(
        speciesProfiler,
        "orbitState",
        phaseStartedAt
      );
    }

    return movementResult;
  }

  phaseStartedAt =
    speciesProfiler
      ? readFlyProfilerTime(
          speciesProfiler
        )
      : null;

  exitFlyOrbitState(
    critter
  );

  if (speciesProfiler) {
    recordFlyProfilerPhase(
      speciesProfiler,
      "orbitState",
      phaseStartedAt
    );
  }

  return updateFreeFlyingState({
    critter,
    context,
    preset,
    deltaMS,
    speciesProfiler
  });
}

function shouldRunFlyTargetDecision({
  critter,
  context,
  deltaMS
}) {
  const currentTarget =
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.ORBITING
      ? critter.flyAttractorTarget
      : null;

  if (!currentTarget) {
    return resolveNonNegativeNumber(
      critter.flyTargetSearchRemainingMs,
      0
    ) <=
      0;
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

  return scheduler.isDue({
    critter,
    decisionId:
      "fly.attractor-target-validation",
    deltaMS,
    intervalMs:
      FLY_TARGET_VALIDATION_INTERVAL_MS,
    initialStaggerMs:
      FLY_TARGET_VALIDATION_INTERVAL_MS
  });
}

function updateFreeFlyingState({
  critter,
  context,
  preset,
  deltaMS,
  speciesProfiler = null
}) {
  const phaseStartedAt =
    speciesProfiler
      ? readFlyProfilerTime(
          speciesProfiler
        )
      : null;

  advanceFlyFreeMovementState(
    critter,
    preset,
    deltaMS
  );

  applyFlyFreeMovementTuning(
    critter,
    preset
  );

  applyFlyFlutterRotation(
    critter,
    deltaMS
  );

  applyFlyDartSteering(
    critter,
    deltaMS
  );

  if (speciesProfiler) {
    recordFlyProfilerPhase(
      speciesProfiler,
      "freeFlightState",
      phaseStartedAt
    );
  }

  return runFlyMovement({
    critter,
    context,
    preset,
    speciesProfiler
  });
}

function runFlyMovement({
  critter,
  context,
  preset,
  speciesProfiler = null
}) {
  let phaseStartedAt =
    speciesProfiler
      ? readFlyProfilerTime(
          speciesProfiler
        )
      : null;

  const movementContext =
    createStandardMovementContextForUpdate(context);

  if (speciesProfiler) {
    phaseStartedAt =
      recordFlyProfilerPhase(
        speciesProfiler,
        "movementContext",
        phaseStartedAt
      );
  }

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      movementContext
    );

  if (speciesProfiler) {
    recordFlyProfilerPhase(
      speciesProfiler,
      "movementResolution",
      phaseStartedAt
    );
  }

  return movementResult;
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

function ensureFlyBehaviourState(
  critter,
  preset
) {
  if (
    isFlyOrbitStateReady(
      critter
    )
  ) {
    return;
  }

  initialiseFlyBehaviourState(
    critter,
    preset
  );
}

function advanceFlyFreeMovementState(
  critter,
  preset,
  deltaMS
) {
  if (
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.DARTING ||
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.HOVERING
  ) {
    critter.flyMovementStateRemainingMs =
      Math.max(
        0,
        resolveNonNegativeNumber(
          critter.flyMovementStateRemainingMs,
          0
        ) -
          deltaMS
      );

    if (
      critter.flyMovementStateRemainingMs >
        0
    ) {
      return;
    }

    critter.flyMovementState =
      FLY_MOVEMENT_STATES.WANDERING;

    critter.flyDartRotation =
      null;
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.dartChancePerSecond,
      deltaMS
    )
  ) {
    critter.flyMovementState =
      FLY_MOVEMENT_STATES.DARTING;

    critter.flyMovementStateRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.dartDurationRangeMs
      );

    critter.flyDartRotation =
      normaliseRotation(
        critter.rotation +
        randomRangeFromTuple(
          critter.random,
          preset.dartRotationOffsetRangeRadians
        )
      );

    return;
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.hoverChancePerSecond,
      deltaMS
    )
  ) {
    critter.flyMovementState =
      FLY_MOVEMENT_STATES.HOVERING;

    critter.flyMovementStateRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.hoverDurationRangeMs
      );

    critter.flyDartRotation =
      null;
  }
}

function applyFlyFreeMovementTuning(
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

  if (
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.DARTING
  ) {
    critter.currentSpeed =
      baseSpeed *
      resolvePositiveNumber(
        preset.dartSpeedMultiplier,
        1.8
      );

    critter.currentTurnRate =
      baseTurnRate *
      resolvePositiveNumber(
        preset.dartTurnRateMultiplier,
        1.35
      );

    return;
  }

  if (
    critter.flyMovementState ===
      FLY_MOVEMENT_STATES.HOVERING
  ) {
    critter.currentSpeed =
      baseSpeed *
      resolveNonNegativeNumber(
        preset.hoverSpeedMultiplier,
        0.18
      );

    critter.currentTurnRate =
      baseTurnRate *
      1.5;

    return;
  }

  critter.currentSpeed =
    baseSpeed;

  critter.currentTurnRate =
    baseTurnRate;
}

function applyFlyDartSteering(
  critter,
  deltaMS
) {
  if (
    critter.flyMovementState !==
      FLY_MOVEMENT_STATES.DARTING
  ) {
    return;
  }

  const targetRotation =
    Number(
      critter.flyDartRotation
    );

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

  steerTowardRotation({
    critter,
    targetRotation,
    deltaSeconds,
    remainingMS:
      deltaMS +
      1
  });
}

function applyFlyFlutterRotation(
  critter,
  deltaMS
) {
  const frequencyHz =
    resolvePositiveNumber(
      critter.flyFlutterFrequencyHz,
      1
    );

  critter.flyFlutterPhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.flyFlutterPhaseRadians,
        0
      ) +
        frequencyHz *
          FULL_ROTATION *
          deltaMS /
          1000
    );

  const flutterRotation =
    Math.sin(
      critter.flyFlutterPhaseRadians
    ) *
    resolveNonNegativeNumber(
      critter.flyFlutterRotationRadians,
      0.08
    );

  critter.rotation =
    normaliseRotation(
      critter.rotation +
      flutterRotation -
      resolveFiniteNumber(
        critter.flyFlutterAppliedRotationRadians,
        0
      )
    );

  critter.flyFlutterAppliedRotationRadians =
    flutterRotation;
}

function steerTowardRotation({
  critter,
  targetRotation,
  deltaSeconds,
  remainingMS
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
    remainingMS;
}
