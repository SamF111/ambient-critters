import {
  randomRange,
  randomRangeFromTuple
} from "./movementSteering.js";

const FULL_ROTATION =
  Math.PI * 2;

/**
 * Initialise generic flutter oscillator state on one mutable critter.
 *
 * Flutter is a low-level visual movement primitive. Species still choose when
 * to initialise it, when to apply it, and which tuning ranges to supply.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} options - Flutter tuning.
 * @param {readonly number[]} options.frequencyRange - Frequency range in Hz.
 * @param {readonly number[]} options.rotationRange - Rotation amplitude range.
 * @returns {object} The same critter.
 */
export function initialiseFlutterMotion(
  critter,
  {
    frequencyRange,
    rotationRange
  }
) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    typeof critter.random !==
      "function"
  ) {
    return critter;
  }

  critter.flutterPhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.flutterFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      frequencyRange
    );

  critter.flutterRotationRadians =
    randomRangeFromTuple(
      critter.random,
      rotationRange
    );

  critter.flutterAppliedRotationRadians =
    0;

  return critter;
}

/**
 * Determine whether generic flutter state is ready for use.
 *
 * @param {object} critter - Candidate critter state.
 * @returns {boolean} True when required oscillator fields are finite.
 */
export function isFlutterMotionStateReady(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      critter.flutterPhaseRadians
    ) &&
    Number.isFinite(
      critter.flutterFrequencyHz
    ) &&
    Number.isFinite(
      critter.flutterRotationRadians
    )
  );
}

/**
 * Advance and apply generic flutter rotation without accumulating drift.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number} deltaMS - Elapsed milliseconds.
 * @param {object} [options={}] - Fallback tuning.
 * @param {number} [options.fallbackFrequencyHz=1] - Fallback frequency.
 * @param {number} [options.fallbackRotationRadians=0.025]
 *   Fallback rotation amplitude.
 * @returns {number} Applied flutter rotation in radians.
 */
export function applyFlutterRotation(
  critter,
  deltaMS,
  {
    fallbackFrequencyHz = 1,
    fallbackRotationRadians = 0.025
  } = {}
) {
  const elapsedMS =
    Number(
      deltaMS
    );

  if (
    !critter ||
    typeof critter !==
      "object" ||
    !Number.isFinite(
      elapsedMS
    ) ||
    elapsedMS <=
      0
  ) {
    return 0;
  }

  const frequencyHz =
    resolvePositiveNumber(
      critter.flutterFrequencyHz,
      fallbackFrequencyHz
    );

  critter.flutterPhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.flutterPhaseRadians,
        0
      ) +
        frequencyHz *
          FULL_ROTATION *
          elapsedMS /
          1000
    );

  const flutterRotation =
    Math.sin(
      critter.flutterPhaseRadians
    ) *
    resolveNonNegativeNumber(
      critter.flutterRotationRadians,
      fallbackRotationRadians
    );

  critter.rotation =
    normaliseRotation(
      Number(
        critter.rotation
      ) +
      flutterRotation -
      resolveFiniteNumber(
        critter.flutterAppliedRotationRadians,
        0
      )
    );

  critter.flutterAppliedRotationRadians =
    flutterRotation;

  return flutterRotation;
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
