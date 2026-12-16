// scripts/spatial/elevationBoundaryNormalisation.js

const POSITIVE_INFINITY_LABELS =
  Object.freeze([
    "inf",
    "+inf",
    "infinity",
    "+infinity",
    "\u221e",
    "+\u221e",
    "\u00e2\u02c6\u017e",
    "+\u00e2\u02c6\u017e"
  ]);

const NEGATIVE_INFINITY_LABELS =
  Object.freeze([
    "-inf",
    "-infinity",
    "-\u221e",
    "-\u00e2\u02c6\u017e"
  ]);

/**
 * Normalise one optional elevation boundary.
 *
 * Finite numbers and signed infinities are accepted. Nullish, empty, and
 * malformed values return null so callers can apply context-specific
 * fallbacks.
 *
 * @param {unknown} value - Candidate boundary.
 * @returns {number|null} Numeric boundary or null.
 */
export function normaliseOptionalElevationBoundary(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const text =
    typeof value === "string"
      ? value.trim().toLowerCase()
      : null;

  if (
    POSITIVE_INFINITY_LABELS.includes(
      text
    )
  ) {
    return Number.POSITIVE_INFINITY;
  }

  if (
    NEGATIVE_INFINITY_LABELS.includes(
      text
    )
  ) {
    return Number.NEGATIVE_INFINITY;
  }

  if (
    value === Infinity ||
    value === -Infinity
  ) {
    return value;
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

/**
 * Normalise one elevation boundary with a caller-supplied fallback.
 *
 * @param {unknown} value - Candidate boundary.
 * @param {number} fallback - Fallback boundary.
 * @returns {number} Numeric boundary or fallback.
 */
export function normaliseElevationBoundaryWithFallback(
  value,
  fallback = 0
) {
  return normaliseOptionalElevationBoundary(
    value
  ) ??
    fallback;
}
