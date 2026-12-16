// Purpose: Normalize ecology options, points, timestamps and numeric values.

import {
  DEFAULT_TRAIL_ECOLOGY_OPTIONS
} from "./trailEcologyConstants.js";

/**
 * Normalise trail ecology options.
 *
 * @param {object|null} options - Candidate options.
 * @returns {object} Complete options object.
 */
export function normaliseTrailEcologyOptions(
  options = {}
) {
  const candidateOptions =
    options &&
    typeof options ===
      "object"
      ? options
      : {};

  return {
    initialStrength:
      normalisePositiveNumber(
        candidateOptions.initialStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.initialStrength
      ),

    minimumStrength:
      normaliseNonNegativeNumber(
        candidateOptions.minimumStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.minimumStrength
      ),

    maximumStrength:
      normalisePositiveNumber(
        candidateOptions.maximumStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumStrength
      ),

    decayPerSecond:
      normaliseNonNegativeNumber(
        candidateOptions.decayPerSecond,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.decayPerSecond
      ),

    unusedDecayMultiplier:
      normalisePositiveNumber(
        candidateOptions.unusedDecayMultiplier,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.unusedDecayMultiplier
      ),

    reinforcementAmount:
      normaliseNonNegativeNumber(
        candidateOptions.reinforcementAmount,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.reinforcementAmount
      ),

    fadeOutBelowStrength:
      normaliseNonNegativeNumber(
        candidateOptions.fadeOutBelowStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.fadeOutBelowStrength
      ),

    retireBelowStrength:
      normaliseNonNegativeNumber(
        candidateOptions.retireBelowStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.retireBelowStrength
      ),

    maximumAgeMs:
      normalisePositiveNumber(
        candidateOptions.maximumAgeMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumAgeMs
      ),

    influenceRadiusPx:
      normalisePositiveNumber(
        candidateOptions.influenceRadiusPx,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.influenceRadiusPx
      ),

    positiveInfluenceMultiplier:
      normaliseFiniteNumber(
        candidateOptions.positiveInfluenceMultiplier,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.positiveInfluenceMultiplier
      ),

    negativeInfluenceMultiplier:
      normaliseFiniteNumber(
        candidateOptions.negativeInfluenceMultiplier,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.negativeInfluenceMultiplier
      ),

    endpointScoreBonus:
      normaliseFiniteNumber(
        candidateOptions.endpointScoreBonus,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.endpointScoreBonus
      ),

    offSceneEndpointScoreBonus:
      normaliseFiniteNumber(
        candidateOptions.offSceneEndpointScoreBonus,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.offSceneEndpointScoreBonus
      ),

    recentUseWindowMs:
      normalisePositiveNumber(
        candidateOptions.recentUseWindowMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.recentUseWindowMs
      ),

    recentUseScoreBonus:
      normaliseFiniteNumber(
        candidateOptions.recentUseScoreBonus,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.recentUseScoreBonus
      ),

    maximumInfluenceAgeMs:
      normalisePositiveNumber(
        candidateOptions.maximumInfluenceAgeMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumInfluenceAgeMs
      ),

    maximumDebugTypeSummaries:
      normaliseNonNegativeInteger(
        candidateOptions.maximumDebugTypeSummaries,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumDebugTypeSummaries
      ),

    disturbanceRadiusPx:
      normalisePositiveNumber(
        candidateOptions.disturbanceRadiusPx,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.disturbanceRadiusPx
      ),

    disturbanceStrengthLoss:
      normaliseNonNegativeNumber(
        candidateOptions.disturbanceStrengthLoss,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.disturbanceStrengthLoss
      ),

    disturbanceInfluenceRadiusPx:
      normalisePositiveNumber(
        candidateOptions.disturbanceInfluenceRadiusPx,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.disturbanceInfluenceRadiusPx
      ),

    disturbanceInfluenceMagnitude:
      normaliseNonNegativeNumber(
        candidateOptions.disturbanceInfluenceMagnitude,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.disturbanceInfluenceMagnitude
      ),

    disturbanceInfluenceDurationMs:
      normaliseNonNegativeNumber(
        candidateOptions.disturbanceInfluenceDurationMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.disturbanceInfluenceDurationMs
      )
  };
}

/**
 * Determine whether a trail was used recently.
 *
 * @param {object} trail - Ecological trail.
 * @param {number} currentTime - Current timestamp.
 * @param {object} options - Ecology options.
 * @returns {boolean} True when recently used.
 */
export function wasTrailUsedRecently(
  trail,
  currentTime,
  options
) {
  const lastUsedAt =
    resolveNullableTimestamp(
      trail.lastUsedAt
    );

  return lastUsedAt !==
    null &&
    currentTime -
      lastUsedAt <=
      options.recentUseWindowMs;
}

/**
 * Normalise an optional Boolean with a fallback.
 *
 * @param {unknown} value - Candidate Boolean.
 * @param {boolean} fallback - Fallback value.
 * @returns {boolean} Boolean value.
 */
export function normaliseOptionalBoolean(
  value,
  fallback
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return fallback ===
      true;
  }

  return value ===
    true;
}

/**
 * Return the first array from candidate values.
 *
 * @param {...unknown} candidates - Candidate arrays.
 * @returns {readonly object[]} First array or empty array.
 */
export function firstArray(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return [];
}

/**
 * Normalise one point-like object or array.
 *
 * @param {unknown} value - Candidate point.
 * @returns {{x:number,y:number}|null} Point or null.
 */
export function normalisePoint(
  value
) {
  const x =
    Number(
      value?.x ??
      value?.[0]
    );

  const y =
    Number(
      value?.y ??
      value?.[1]
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return {
    x,
    y
  };
}

/**
 * Normalise an optional string.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Trimmed string or null.
 */
export function normaliseOptionalString(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}

/**
 * Resolve a timestamp with fallback.
 *
 * @param {unknown} value - Candidate timestamp.
 * @param {number} fallback - Fallback timestamp.
 * @returns {number} Timestamp.
 */
export function resolveTimestamp(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return Number.isFinite(
    fallback
  )
    ? fallback
    : Date.now();
}

/**
 * Resolve a nullable timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
export function resolveNullableTimestamp(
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
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}

/**
 * Normalise one finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
export function normaliseFiniteNumber(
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
 * Normalise a positive number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive number.
 */
export function normalisePositiveNumber(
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

/**
 * Normalise a non-negative number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative number.
 */
export function normaliseNonNegativeNumber(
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

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative integer.
 */
export function normaliseNonNegativeInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

/**
 * Clamp one number to an inclusive range.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} minimum - Minimum.
 * @param {number} maximum - Maximum.
 * @param {number} fallback - Fallback value.
 * @returns {number} Clamped value.
 */
export function clampNumber(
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

  const safeMinimum =
    Number.isFinite(
      minimum
    )
      ? minimum
      : 0;

  const safeMaximum =
    Number.isFinite(
      maximum
    ) &&
    maximum >=
      safeMinimum
      ? maximum
      : safeMinimum;

  return Math.min(
    safeMaximum,
    Math.max(
      safeMinimum,
      numericValue
    )
  );
}
