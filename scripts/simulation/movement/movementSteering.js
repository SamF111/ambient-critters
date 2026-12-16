// scripts/simulation/movement/movementSteering.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  resolveCritterTurnRate
} from "./movementConfiguration.js";

/**
 * Update one critter's gradual steering segment.
 *
 * Each critter turns consistently for a randomly selected interval. When that
 * interval expires, a new direction, strength, and duration are selected from
 * the active movement configuration.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} configuration - Normalised movement configuration.
 * @param {number} deltaMS - Elapsed movement time.
 */
export function updateSteering(
  critter,
  configuration,
  deltaMS
) {
  initialiseSteeringState(
    critter,
    configuration
  );

  critter.steeringRemainingMs -=
    deltaMS;

  while (
    critter.steeringRemainingMs <=
      0
  ) {
    const overflowMS =
      Math.abs(
        critter.steeringRemainingMs
      );

    selectNewSteeringSegment(
      critter,
      configuration
    );

    critter.steeringRemainingMs -=
      overflowMS;
  }
}

/**
 * Select a new gradual steering direction, strength, and duration.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} configuration - Normalised movement configuration.
 */
export function selectNewSteeringSegment(
  critter,
  configuration
) {
  const direction =
    critter.random() < 0.5
      ? -1
      : 1;

  const strength =
    randomRangeFromTuple(
      critter.random,
      configuration.steeringStrengthRange
    );

  critter.steeringRate =
    resolveCritterTurnRate(
      critter
    ) *
    strength *
    direction;

  critter.steeringRemainingMs =
    randomRangeFromTuple(
      critter.random,
      configuration.steeringDurationRangeMs
    );
}

/**
 * Determine whether a critter should begin a short movement pause.
 *
 * probability = 1 - exp(-rate x elapsedSeconds)
 *
 * @param {Function} random - Seeded random-number function.
 * @param {number} chancePerSecond - Average pause chance per second.
 * @param {number} deltaMS - Elapsed time in milliseconds.
 * @returns {boolean} True when a pause should begin.
 */
export function shouldBeginPause(
  random,
  chancePerSecond,
  deltaMS
) {
  if (
    typeof random !==
      "function" ||
    !Number.isFinite(
      chancePerSecond
    ) ||
    chancePerSecond <=
      0
  ) {
    return false;
  }

  const deltaSeconds =
    deltaMS / 1000;

  const probability =
    1 -
    Math.exp(
      -chancePerSecond *
      deltaSeconds
    );

  return random() <
    probability;
}

/**
 * Steer one critter toward an absolute rotation over an elapsed interval.
 *
 * Species choose the target heading and tuning. This helper only applies the
 * shared gradual-turn mechanic and protects the steering segment from being
 * replaced by generic wandering during the same update.
 *
 * @param {object} options - Steering values.
 * @param {object} options.critter - Mutable critter state.
 * @param {number} options.targetRotation - Desired absolute rotation.
 * @param {number} options.deltaMS - Elapsed milliseconds.
 * @param {number|null} [options.turnRate=null] - Base turn rate override.
 * @param {number} [options.turnRateMultiplier=1] - Turn-rate multiplier.
 * @param {number} [options.steeringTailMs=1] - Small retained steering tail.
 * @param {boolean} [options.snapWhenTurnRateZero=false]
 *   Preserve callers that intentionally snap when turn rate is zero.
 * @returns {number} Applied steering step in radians.
 */
export function steerCritterTowardRotation({
  critter,
  targetRotation,
  deltaMS,
  turnRate = null,
  turnRateMultiplier = 1,
  steeringTailMs = 1,
  snapWhenTurnRateZero = false
}) {
  const elapsedMS =
    Number(
      deltaMS
    );

  const desiredRotation =
    Number(
      targetRotation
    );

  if (
    !critter ||
    typeof critter !==
      "object" ||
    !Number.isFinite(
      desiredRotation
    ) ||
    !Number.isFinite(
      elapsedMS
    ) ||
    elapsedMS <=
      0
  ) {
    return 0;
  }

  const deltaSeconds =
    elapsedMS /
    1000;

  const candidateTurnRate =
    Number(
      turnRate ??
      critter.currentTurnRate ??
      critter.turnRate ??
      critter.baseTurnRate ??
      0
    );

  const multiplier =
    Number(
      turnRateMultiplier
    );

  const effectiveTurnRate =
    Math.max(
      0,
      Number.isFinite(
        candidateTurnRate
      )
        ? candidateTurnRate
        : 0
    ) *
    (
      Number.isFinite(
        multiplier
      ) &&
      multiplier >=
        0
        ? multiplier
        : 1
    );

  const rotationDelta =
    normaliseSteeringRotation(
      desiredRotation -
        Number(
          critter.rotation
        )
    );

  const maximumStep =
    effectiveTurnRate *
    deltaSeconds;

  const steeringStep =
    effectiveTurnRate <=
      0
      ? (
          snapWhenTurnRateZero
            ? rotationDelta
            : 0
        )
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
    elapsedMS +
    Math.max(
      0,
      Number.isFinite(
        Number(
          steeringTailMs
        )
      )
        ? Number(
            steeringTailMs
          )
        : 0
    );

  return steeringStep;
}

/**
 * Return a random value between the two entries in a numeric tuple.
 *
 * @param {Function} random - Seeded random-number function.
 * @param {readonly number[]} range - Two-value numeric range.
 * @returns {number} Random value within the range.
 */
export function randomRangeFromTuple(
  random,
  range
) {
  return randomRange(
    random,
    range[0],
    range[1]
  );
}

/**
 * Return a random floating-point value within a range.
 *
 * @param {Function} random - Seeded random-number function.
 * @param {number} minimum - Lower bound.
 * @param {number} maximum - Upper bound.
 * @returns {number} Random value.
 */
export function randomRange(
  random,
  minimum,
  maximum
) {
  if (
    typeof random !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A random-number function is required.`
    );
  }

  if (
    !Number.isFinite(
      minimum
    ) ||
    !Number.isFinite(
      maximum
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | Random range bounds must be finite numbers.`
    );
  }

  if (
    maximum <=
      minimum
  ) {
    return minimum;
  }

  return (
    minimum +
    (
      maximum -
      minimum
    ) *
    random()
  );
}

function initialiseSteeringState(
  critter,
  configuration
) {
  if (
    Number.isFinite(
      critter.steeringRate
    ) &&
    Number.isFinite(
      critter.steeringRemainingMs
    ) &&
    critter.steeringRemainingMs >
      0
  ) {
    return;
  }

  selectNewSteeringSegment(
    critter,
    configuration
  );
}


function normaliseSteeringRotation(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  const fullRotation =
    Math.PI * 2;

  return (
    (
      (
        rotation +
        Math.PI
      ) %
        fullRotation +
      fullRotation
    ) %
      fullRotation
  ) -
    Math.PI;
}
