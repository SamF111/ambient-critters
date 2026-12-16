// Purpose: Normalize and format level descriptors and elevation bands for diagnostics.

import {
  normaliseOptionalString,
  resolveNullableFiniteNumber,
  formatDebugNumber
} from "./debugOverlayValueUtils.js";

/**
 * Create a short level label from any level-bearing object.
 *
 * @param {object|null} value - Candidate level-bearing value.
 * @returns {string|null} Level label or null.
 */
export function createLevelShortLabel(
  value
) {
  return formatLevelDescriptorForDebug(
    normaliseLevelDescriptorForDebug(
      value
    )
  );
}

/**
 * Normalise one level descriptor for debug labels.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>|null} Level descriptor or null.
 */
export function normaliseLevelDescriptorForDebug(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  const levelId =
    normaliseOptionalString(
      value.levelId ??
      value.id ??
      value.tokenLevelId
    );

  const levelLabel =
    normaliseOptionalString(
      value.levelLabel ??
      value.label ??
      value.name ??
      value.tokenLevelLabel
    );

  const provider =
    normaliseOptionalString(
      value.provider ??
      value.levelProvider ??
      value.tokenLevelProvider
    );

  if (
    !levelId &&
    !levelLabel &&
    !provider
  ) {
    return null;
  }

  return Object.freeze({
    provider,
    levelId,
    levelLabel,
    elevationBand:
      normaliseElevationBandForDebug(
        value.elevationBand ??
        value.tokenElevationBand
      )
  });
}

/**
 * Format a level descriptor for compact labels.
 *
 * @param {object|null} level - Normalised level descriptor.
 * @returns {string} Compact label.
 */
export function formatLevelDescriptorForDebug(
  level
) {
  if (!level) {
    return "Base/unknown";
  }

  const label =
    level.levelLabel ??
    level.levelId ??
    "Base";

  const band =
    formatElevationBandForDebug(
      level.elevationBand
    );

  return band
    ? `${label} ${band}`
    : label;
}

/**
 * Normalise an elevation band for debug labels.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<object>|null} Elevation band or null.
 */
export function normaliseElevationBandForDebug(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  const bottom =
    resolveNullableFiniteNumber(
      value.bottom ??
      value.min ??
      value.minimum
    );

  const top =
    resolveNullableFiniteNumber(
      value.top ??
      value.max ??
      value.maximum
    );

  return bottom ===
    null &&
    top ===
      null
    ? null
    : Object.freeze({
        bottom,
        top
      });
}

/**
 * Format an elevation band for labels.
 *
 * @param {object|null} band - Elevation band.
 * @returns {string|null} Label or null.
 */
function formatElevationBandForDebug(
  band
) {
  if (!band) {
    return null;
  }

  const bottom =
    band.bottom ===
      null
      ? "-∞"
      : formatDebugNumber(
          band.bottom,
          0
        );

  const top =
    band.top ===
      null
      ? "+∞"
      : formatDebugNumber(
          band.top,
          0
        );

  return `[${bottom},${top}]`;
}
