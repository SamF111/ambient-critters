// scripts/rendering/animation/numberUtils.js

import {
  MAXIMUM_DELTA_MS
} from "../../module/moduleConstants.js";

const DEFAULT_DELTA_MS = 1000 / 60;

/**
 * Normalise a debug revision value for cheap animation-loop comparisons.
 *
 * @param {unknown} value - Candidate revision.
 * @returns {number|string} Stable comparable revision.
 */
export function normaliseDebugRevision(
  value
) {
  if (
    typeof value ===
      "string" &&
    value.trim().length >
      0
  ) {
    return value.trim();
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : 0;
}

/**
 * Normalise an optional non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const normalisedValue =
    value.trim();

  return normalisedValue.length > 0
    ? normalisedValue
    : null;
}

/**
 * Normalise a non-negative integer with zero fallback.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Safe non-negative integer.
 */
export function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value
    );

  return (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
      ? numericValue
      : 0
  );
}

/**
 * Normalise one lifecycle number for defensive comparison.
 *
 * @param {unknown} value - Candidate lifecycle.
 * @returns {number} Safe non-negative integer.
 */
export function normaliseLifecycleNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    return 0;
  }

  return numericValue;
}

/**
 * Normalise a populated source-frame index.
 *
 * @param {unknown} value - Candidate frame index.
 * @param {unknown} frameCount - Populated frame count.
 * @returns {number} Safe frame index.
 */
export function normaliseFrameIndex(
  value,
  frameCount
) {
  const validFrameCount =
    Number(
      frameCount
    );

  if (
    !Number.isInteger(
      validFrameCount
    ) ||
    validFrameCount <= 0
  ) {
    return 0;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    )
  ) {
    return 0;
  }

  return positiveModulo(
    numericValue,
    validFrameCount
  );
}

/**
 * Determine whether an optional stored value is a genuine finite number.
 *
 * Number(null) and Number("") both produce zero. Those values represent
 * missing state here and must not be mistaken for a deliberately stored alpha
 * of zero.
 *
 * @param {unknown} value - Candidate stored value.
 * @returns {boolean} True only for a present finite numeric value.
 */
export function hasFiniteStoredNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return false;
  }

  return Number.isFinite(
    Number(
      value
    )
  );
}

/**
 * Return a positive modulo result.
 *
 * @param {number} value - Candidate number.
 * @param {number} modulus - Positive modulus.
 * @returns {number} Positive modulo result.
 */
export function positiveModulo(
  value,
  modulus
) {
  if (
    !Number.isFinite(
      value
    ) ||
    !Number.isFinite(
      modulus
    ) ||
    modulus <= 0
  ) {
    return 0;
  }

  return (
    (
      value %
      modulus
    ) +
    modulus
  ) %
    modulus;
}

/**
 * Normalise a stored elapsed-time accumulator.
 *
 * @param {unknown} value - Candidate elapsed time.
 * @returns {number} Safe non-negative elapsed time.
 */
export function normaliseElapsedTime(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0
  ) {
    return 0;
  }

  return numericValue;
}

/**
 * Resolve safe elapsed time from the PIXI ticker.
 *
 * Movement uses a clamp after long browser pauses. Death and fade timing is
 * timestamp-based and is not affected by this clamp.
 *
 * @param {object|null} ticker - Foundry PIXI ticker.
 * @returns {number} Safe elapsed milliseconds.
 */
export function getSafeDeltaMS(
  ticker
) {
  const candidateValues = [
    ticker?.deltaMS,
    ticker?.elapsedMS
  ];

  for (
    const value of
    candidateValues
  ) {
    const numericValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue > 0
    ) {
      return Math.min(
        numericValue,
        MAXIMUM_DELTA_MS
      );
    }
  }

  return DEFAULT_DELTA_MS;
}

/**
 * Resolve a finite number or return a fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
export function resolveFiniteNumber(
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

/**
 * Clamp a number to an inclusive range.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @param {number} fallback - Fallback for non-finite values.
 * @returns {number} Clamped value.
 */
export function clamp(
  value,
  minimum,
  maximum,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return fallback;
  }

  return Math.min(
    maximum,
    Math.max(
      minimum,
      numericValue
    )
  );
}
