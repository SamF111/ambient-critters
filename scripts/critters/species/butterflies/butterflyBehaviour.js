// scripts/critters/species/butterflies/butterflyBehaviour.js
// Purpose: update butterfly steering and state using the shared movement resolver.

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

import {
  createStandardMovementContextForUpdate
} from "../../../simulation/movement/MovementResolver.js";

import {
  applyFlutterRotation as applyGenericFlutterRotation,
  initialiseFlutterMotion,
  isFlutterMotionStateReady
} from "../../../simulation/movement/flutterMotion.js";

import {
  steerCritterTowardRotation
} from "../../../simulation/movement/movementSteering.js";

import {
  shouldBeginTimedEvent
} from "../../../simulation/behaviour/timedEvent.js";

import {
  findNearestTokenMovementDisturbance
} from "../../../simulation/perception/tokenMovementDisturbance.js";

const FULL_ROTATION =
  Math.PI * 2;

export const BUTTERFLY_MOVEMENT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    HOVERING:
      "hovering",

    FLEEING:
      "fleeing"
  });

const BUTTERFLY_MOVEMENT_STATE_VALUES =
  Object.freeze(
    Object.values(
      BUTTERFLY_MOVEMENT_STATES
    )
  );

/**
 * Create or reset the lightweight butterfly movement state.
 *
 * @param {object} critter - Mutable butterfly runtime state.
 * @param {object} preset - Active preset.
 * @returns {object} The same critter.
 */
export function initialiseButterflyBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableButterfly(
      critter
    )
  ) {
    return critter;
  }

  critter.butterflyMovementState =
    BUTTERFLY_MOVEMENT_STATES.WANDERING;

  critter.butterflyMovementStateRemainingMs =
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

  critter.lastButterflyThreat =
    null;

  critter.butterflyFleeRotation =
    null;

  return critter;
}

/**
 * Update one butterfly's flying behaviour.
 *
 * Butterflies wander independently, sometimes hover in place, briefly flee
 * recent token movement, and steer away from nearby walls. Walls are hard
 * movement barriers, but butterflies redirect away from the wall normal rather
 * than entering any wall-following behaviour.
 *
 * @param {object} critter - Mutable butterfly runtime state.
 * @param {object} context - Generic CritterType update context.
 * @param {readonly object[]|null} [movementWallSegments=null]
 *   Optional already-resolved movement walls.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateButterflyBehaviourState(
  critter,
  context = {},
  movementWallSegments = null
) {
  if (
    !isUsableButterfly(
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

  if (
    !sceneRect
  ) {
    return null;
  }

  ensureButterflyBehaviourState(
    critter,
    preset
  );

  const threat =
    findNearestTokenDisturbance(
      critter,
      context,
      preset
    );

  if (
    threat
  ) {
    enterButterflyFleeingState(
      critter,
      preset,
      threat
    );
  }

  advanceButterflyMovementState(
    critter,
    preset,
    deltaMS
  );

  applyButterflyMovementTuning(
    critter,
    preset
  );

  applyGenericFlutterRotation(
    critter,
    deltaMS,
    {
      fallbackFrequencyHz:
        1,
      fallbackRotationRadians:
        0.025
    }
  );

  applyButterflyFleeSteering(
    critter,
    deltaMS
  );

  const wallSegments = Array.isArray(movementWallSegments)
    ? movementWallSegments : context.movementWallSegments;
  const movementContext = createStandardMovementContextForUpdate(
    context, Array.isArray(wallSegments) ? {wallSegments} : null
  );

  const movementResult = updateCritterMovement(critter, preset, movementContext);

  return movementResult;
}

function ensureButterflyBehaviourState(
  critter,
  preset
) {
  if (
    BUTTERFLY_MOVEMENT_STATE_VALUES.includes(
      critter.butterflyMovementState
    ) &&
    isFlutterMotionStateReady(
      critter
    )
  ) {
    return;
  }

  initialiseButterflyBehaviourState(
    critter,
    preset
  );
}

function findNearestTokenDisturbance(
  critter,
  context,
  preset
) {
  return findNearestTokenMovementDisturbance({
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
}

function enterButterflyFleeingState(
  critter,
  preset,
  threat
) {
  critter.butterflyMovementState =
    BUTTERFLY_MOVEMENT_STATES.FLEEING;

  critter.butterflyMovementStateRemainingMs =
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

  const awayLength =
    Math.hypot(
      awayX,
      awayY
    );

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
    awayLength >
      0
      ? Math.atan2(
          awayY,
          awayX
        )
      : fallbackRotation;

  critter.butterflyFleeRotation =
    normaliseRotation(
      fleeRotation +
      randomRange(
        critter.random,
        -0.35,
        0.35
      )
    );

  critter.lastButterflyThreat =
    Object.freeze({
      x:
        threat.x,
      y:
        threat.y,
      distance:
        threat.distance
    });
}

function advanceButterflyMovementState(
  critter,
  preset,
  deltaMS
) {
  if (
    critter.butterflyMovementState ===
      BUTTERFLY_MOVEMENT_STATES.FLEEING ||
    critter.butterflyMovementState ===
      BUTTERFLY_MOVEMENT_STATES.HOVERING
  ) {
    critter.butterflyMovementStateRemainingMs =
      Math.max(
        0,
        resolveNonNegativeNumber(
          critter.butterflyMovementStateRemainingMs,
          0
        ) -
          deltaMS
      );

    if (
      critter.butterflyMovementStateRemainingMs >
        0
    ) {
      return;
    }

    if (
      critter.butterflyMovementState ===
        BUTTERFLY_MOVEMENT_STATES.FLEEING
    ) {
      critter.butterflyFleeRotation =
        null;
    }

    critter.butterflyMovementState =
      BUTTERFLY_MOVEMENT_STATES.WANDERING;
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.hoverChancePerSecond,
      deltaMS
    )
  ) {
    critter.butterflyMovementState =
      BUTTERFLY_MOVEMENT_STATES.HOVERING;

    critter.butterflyFleeRotation =
      null;

    critter.butterflyMovementStateRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.hoverDurationRangeMs
      );
  }
}

function applyButterflyMovementTuning(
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
    critter.butterflyMovementState ===
      BUTTERFLY_MOVEMENT_STATES.FLEEING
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
    critter.butterflyMovementState ===
      BUTTERFLY_MOVEMENT_STATES.HOVERING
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

function applyButterflyFleeSteering(
  critter,
  deltaMS
) {
  if (
    critter.butterflyMovementState !==
      BUTTERFLY_MOVEMENT_STATES.FLEEING
  ) {
    return;
  }

  steerCritterTowardRotation({
    critter,
    targetRotation:
      critter.butterflyFleeRotation,
    deltaMS,
    turnRate:
      resolveNonNegativeNumber(
        critter.currentTurnRate,
        0
      )
  });
}

function isUsableButterfly(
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

