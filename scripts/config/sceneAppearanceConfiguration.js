// scripts/config/sceneAppearanceConfiguration.js

/**
 * Purpose
 *
 * This module normalises and validates Scene population appearance values:
 * scale, loose schooling influence, and fish underwater visual controls. It
 * does not read Scene flags, resolve presets, or build population entries.
 */

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

import {
  DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
  MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MAXIMUM_SCENE_CRITTER_FISH_OPACITY,
  MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_SCALE,
  MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MINIMUM_SCENE_CRITTER_FISH_OPACITY,
  MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MINIMUM_SCENE_CRITTER_SCALE,
  MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY
} from "./sceneConfigurationDefaults.js";

/**
 * Normalise one persisted Scene-wide critter scale multiplier.
 *
 * Missing values use the supplied fallback. Foundry form submission may
 * provide the value as a numeric string, so finite numbers and non-empty
 * numeric strings are accepted.
 *
 * Values outside the supported range are clamped rather than rejected. This
 * keeps manually edited flags and future UI changes safe while guaranteeing
 * that downstream rendering always receives a usable multiplier.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate scale multiplier.
 * @param {number} options.fallback - Default scale multiplier.
 * @returns {number} Finite clamped scale multiplier.
 */
export function normaliseSceneCritterScale({
  value,
  fallback
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  const numericValue =
    normaliseFiniteNumericValue(
      candidate
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.SCALE} must be a finite number.`
    );
  }

  return clampNumber(
    numericValue,
    MINIMUM_SCENE_CRITTER_SCALE,
    MAXIMUM_SCENE_CRITTER_SCALE
  );
}

/**
 * Validate one normalised Scene-wide critter scale multiplier.
 *
 * This function is intentionally stricter than normalisation because callers
 * may invoke validateSceneCritterConfiguration() directly with data that did
 * not pass through normaliseSceneCritterConfiguration().
 *
 * @param {unknown} value - Candidate normalised scale multiplier.
 * @returns {true} True when valid.
 */
export function validateSceneCritterScale(
  value
) {
  if (
    typeof value !==
      "number" ||
    !Number.isFinite(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene critter scale must be a finite number.`
    );
  }

  if (
    value <
      MINIMUM_SCENE_CRITTER_SCALE ||
    value >
      MAXIMUM_SCENE_CRITTER_SCALE
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Scene critter scale must be between ${MINIMUM_SCENE_CRITTER_SCALE} and ${MAXIMUM_SCENE_CRITTER_SCALE}.`
    );
  }

  return true;
}

/**
 * Normalise one persisted loose-schooling influence value.
 *
 * Missing values use the supplied fallback. Numeric strings are accepted from
 * forms and values are clamped into the supported 0..1 range.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate schooling influence.
 * @param {number} options.fallback - Default schooling influence.
 * @returns {number} Finite clamped schooling influence.
 */
export function normaliseSceneCritterSchoolingIntensity({
  value,
  fallback
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  const numericValue =
    normaliseFiniteNumericValue(
      candidate
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.SCHOOLING_INTENSITY} must be a finite number.`
    );
  }

  return clampNumber(
    numericValue,
    MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
    MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY
  );
}

/**
 * Validate one normalised loose-schooling influence value.
 *
 * @param {unknown} value - Candidate normalised schooling influence.
 * @returns {true} True when valid.
 */
export function validateSceneCritterSchoolingIntensity(
  value
) {
  if (
    typeof value !==
      "number" ||
    !Number.isFinite(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene critter schooling intensity must be a finite number.`
    );
  }

  if (
    value <
      MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY ||
    value >
      MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Scene critter schooling intensity must be between ${MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY} and ${MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY}.`
    );
  }

  return true;
}

/**
 * Normalise one persisted fish opacity multiplier.
 *
 * @param {object} options - Normalisation values.
 * @returns {number} Finite clamped opacity multiplier.
 */
export function normaliseSceneCritterFishOpacity({
  value,
  fallback
}) {
  return normaliseUnitIntervalNumber({
    value,
    fallback,
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.FISH_OPACITY}`,
    minimum:
      MINIMUM_SCENE_CRITTER_FISH_OPACITY,
    maximum:
      MAXIMUM_SCENE_CRITTER_FISH_OPACITY
  });
}

/**
 * Validate one normalised fish opacity multiplier.
 *
 * @param {unknown} value - Candidate normalised opacity multiplier.
 * @returns {true} True when valid.
 */
export function validateSceneCritterFishOpacity(
  value
) {
  validateUnitIntervalNumber({
    value,
    contextLabel:
      "Scene critter fish opacity",
    minimum:
      MINIMUM_SCENE_CRITTER_FISH_OPACITY,
    maximum:
      MAXIMUM_SCENE_CRITTER_FISH_OPACITY
  });

  return true;
}

/**
 * Normalise one persisted underwater darkness strength.
 *
 * @param {object} options - Normalisation values.
 * @returns {number} Finite clamped darkness strength.
 */
export function normaliseSceneCritterFishDarkness({
  value,
  fallback
}) {
  return normaliseUnitIntervalNumber({
    value,
    fallback,
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.FISH_DARKNESS}`,
    minimum:
      MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
    maximum:
      MAXIMUM_SCENE_CRITTER_FISH_DARKNESS
  });
}

/**
 * Validate one normalised underwater darkness strength.
 *
 * @param {unknown} value - Candidate normalised darkness strength.
 * @returns {true} True when valid.
 */
export function validateSceneCritterFishDarkness(
  value
) {
  validateUnitIntervalNumber({
    value,
    contextLabel:
      "Scene critter fish darkness",
    minimum:
      MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
    maximum:
      MAXIMUM_SCENE_CRITTER_FISH_DARKNESS
  });

  return true;
}

/**
 * Normalise one persisted fish water-tint colour.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Normalised #rrggbb colour.
 */
export function normaliseSceneCritterFishTintColor({
  value,
  fallback
}) {
  return normaliseHexColour({
    value,
    fallback,
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.FISH_TINT_COLOR}`
  });
}

/**
 * Validate one normalised fish water-tint colour.
 *
 * @param {unknown} value - Candidate normalised colour.
 * @returns {true} True when valid.
 */
export function validateSceneCritterFishTintColor(
  value
) {
  normaliseHexColour({
    value,
    fallback:
      DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
    contextLabel:
      "Scene critter fish tint color"
  });

  return true;
}

/**
 * Normalise one persisted fish water-tint strength.
 *
 * @param {object} options - Normalisation values.
 * @returns {number} Finite clamped tint strength.
 */
export function normaliseSceneCritterFishTintStrength({
  value,
  fallback
}) {
  return normaliseUnitIntervalNumber({
    value,
    fallback,
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.FISH_TINT_STRENGTH}`,
    minimum:
      MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
    maximum:
      MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH
  });
}

/**
 * Validate one normalised fish water-tint strength.
 *
 * @param {unknown} value - Candidate normalised tint strength.
 * @returns {true} True when valid.
 */
export function validateSceneCritterFishTintStrength(
  value
) {
  validateUnitIntervalNumber({
    value,
    contextLabel:
      "Scene critter fish tint strength",
    minimum:
      MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
    maximum:
      MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH
  });

  return true;
}

/**
 * Normalise a CSS hex colour into #rrggbb.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Normalised colour.
 */
function normaliseHexColour({
  value,
  fallback,
  contextLabel
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  if (
    typeof candidate !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a CSS hex colour.`
    );
  }

  const text =
    candidate
      .trim()
      .toLowerCase();

  const shorthand =
    /^#?([0-9a-f]{3})$/u.exec(
      text
    );

  if (shorthand) {
    return `#${shorthand[1]
      .split("")
      .map(
        (
          value
        ) =>
          `${value}${value}`
      )
      .join("")}`;
  }

  const full =
    /^#?([0-9a-f]{6})$/u.exec(
      text
    );

  if (full) {
    return `#${full[1]}`;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a CSS hex colour.`
  );
}

/**
 * Normalise a persisted finite number into an inclusive unit interval.
 *
 * @param {object} options - Normalisation values.
 * @returns {number} Clamped number.
 */
function normaliseUnitIntervalNumber({
  value,
  fallback,
  contextLabel,
  minimum,
  maximum
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  const numericValue =
    normaliseFiniteNumericValue(
      candidate
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite number.`
    );
  }

  return clampNumber(
    numericValue,
    minimum,
    maximum
  );
}

/**
 * Validate a normalised finite number in an inclusive unit interval.
 *
 * @param {object} options - Validation values.
 * @returns {true} True when valid.
 */
function validateUnitIntervalNumber({
  value,
  contextLabel,
  minimum,
  maximum
}) {
  if (
    typeof value !==
      "number" ||
    !Number.isFinite(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite number.`
    );
  }

  if (
    value <
      minimum ||
    value >
      maximum
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be between ${minimum} and ${maximum}.`
    );
  }

  return true;
}

/**
 * Convert finite numbers and non-empty numeric strings.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number} Finite number or NaN.
 */
function normaliseFiniteNumericValue(
  value
) {
  return typeof value ===
    "number"
    ? value
    : (
        typeof value ===
          "string" &&
        value.trim().length >
          0
          ? Number(
              value.trim()
            )
          : Number.NaN
      );
}

/**
 * Clamp one finite number to an inclusive range.
 *
 * @param {number} value - Finite numeric value.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @returns {number} Clamped value.
 */
function clampNumber(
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
