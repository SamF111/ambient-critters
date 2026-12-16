// scripts/rendering/renderer/support/rendererNumberUtils.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

/**
 * Normalise an optional positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Positive finite number or null.
 */
export function normaliseOptionalPositiveFiniteNumber(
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
    return null;
  }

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
    : null;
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
 * Normalise one required non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Error context.
 * @returns {string} Trimmed identifier.
 */
export function normaliseRequiredIdentifier(
  value,
  label
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} must be a string.`
    );
  }

  const normalisedValue =
    value.trim();

  if (
    normalisedValue.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${label} cannot be empty.`
    );
  }

  return normalisedValue;
}


/**
 * Normalise one non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} label - Error context.
 * @returns {number} Non-negative integer.
 */
export function normaliseNonNegativeInteger(
  value,
  label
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
    throw new Error(
      `${MODULE_TITLE} | ${label} must be a non-negative integer.`
    );
  }

  return numericValue;
}


/**
 * Normalise a non-negative numeric value with a fallback.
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

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >= 0
  )
    ? numericValue
    : fallback;
}


/**
 * Normalise an optional authoritative respawn seed.
 *
 * @param {unknown} value - Candidate seed.
 * @returns {string|null} String seed or null.
 */
export function normaliseOptionalSeed(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | respawnSeed must be a string, number, or null.`
    );
  }

  const seed =
    String(
      value
    ).trim();

  if (
    seed.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | respawnSeed cannot be empty.`
    );
  }

  return seed;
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
 * Clamp a candidate numeric value.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} minimum - Inclusive lower bound.
 * @param {number} maximum - Inclusive upper bound.
 * @param {number} fallback - Value used for non-finite input.
 * @returns {number} Clamped number.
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
