// scripts/lifecycle/sceneLifecycle/sceneLifecycleValues.js

/**
 * Normalise one required identifier.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseIdentifier(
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

  return trimmedValue.length > 0
    ? trimmedValue
    : null;
}

/**
 * Normalise one optional identifier.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseOptionalIdentifier(
  value
) {
  return normaliseIdentifier(
    value
  );
}

/**
 * Normalise one optional finite number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
export function normaliseOptionalFiniteNumber(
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
  )
    ? numericValue
    : null;
}
