// scripts/config/sceneIntensityConfiguration.js

/** Supported semantic densities and intensity validation for Scene populations. */

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

import {
  DEFAULT_SCENE_CRITTER_INTENSITY
} from "./sceneConfigurationDefaults.js";

import {
  normaliseRequiredIdentifier,
  deepFreeze
} from "./sceneConfigurationValues.js";

/**
 * Supported semantic intensity identifiers.
 *
 * Intensities describe average visual density rather than a universal fixed
 * population. Each registered CritterType maps these identifiers to a
 * population suitable for that type and the current Scene size.
 */
export const CRITTER_INTENSITY_IDS =
  Object.freeze({
    SPARSE:
      "sparse",

    LIGHT:
      "light",

    MODERATE:
      "moderate",

    HEAVY:
      "heavy",

    SWARMING:
      "swarming",

    INFESTED:
      "infested"
  });

/**
 * Stable intensity order from least to most populated.
 */
export const CRITTER_INTENSITY_ORDER =
  Object.freeze([
    CRITTER_INTENSITY_IDS.SPARSE,
    CRITTER_INTENSITY_IDS.LIGHT,
    CRITTER_INTENSITY_IDS.MODERATE,
    CRITTER_INTENSITY_IDS.HEAVY,
    CRITTER_INTENSITY_IDS.SWARMING,
    CRITTER_INTENSITY_IDS.INFESTED
  ]);

if (
  !CRITTER_INTENSITY_ORDER.includes(
    DEFAULT_SCENE_CRITTER_INTENSITY
  )
) {
  throw new Error(
    `${MODULE_TITLE} | JSON-backed Scene Configuration default intensity "${DEFAULT_SCENE_CRITTER_INTENSITY}" is not supported.`
  );
}

/**
 * Human-readable intensity options for Scene Configuration UI consumers.
 *
 * The UI layer may consume this immutable data but owns all form rendering.
 */
export const CRITTER_INTENSITY_OPTIONS =
  deepFreeze([
    {
      id:
        CRITTER_INTENSITY_IDS.SPARSE,

      label:
        "Sparse"
    },
    {
      id:
        CRITTER_INTENSITY_IDS.LIGHT,

      label:
        "Light"
    },
    {
      id:
        CRITTER_INTENSITY_IDS.MODERATE,

      label:
        "Moderate"
    },
    {
      id:
        CRITTER_INTENSITY_IDS.HEAVY,

      label:
        "Heavy"
    },
    {
      id:
        CRITTER_INTENSITY_IDS.SWARMING,

      label:
        "Swarming"
    },
    {
      id:
        CRITTER_INTENSITY_IDS.INFESTED,

      label:
        "Infested"
    }
  ]);

/**
 * Determine whether one intensity identifier is supported.
 *
 * @param {unknown} intensityId - Candidate intensity identifier.
 * @returns {boolean} True when supported.
 */
export function isSupportedCritterIntensity(
  intensityId
) {
  return (
    typeof intensityId ===
      "string" &&
    CRITTER_INTENSITY_ORDER.includes(
      intensityId.trim()
    )
  );
}

/**
 * Return the immutable list of supported intensity options.
 *
 * @returns {readonly Readonly<object>[]} Supported intensity options.
 */
export function getCritterIntensityOptions() {
  return CRITTER_INTENSITY_OPTIONS;
}

/**
 * Normalise one persisted intensity identifier.
 *
 * Missing and empty values use the supplied fallback. Unknown present values
 * throw rather than silently changing Scene presentation.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate intensity.
 * @param {string} options.fallback - Default intensity.
 * @returns {string} Supported intensity identifier.
 */
export function normaliseIntensityId({
  value,
  fallback
}) {
  const intensity =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : normaliseRequiredIdentifier(
          value,
          `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.INTENSITY}`
        );

  if (
    !isSupportedCritterIntensity(
      intensity
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Unsupported Scene critter intensity "${intensity}". Supported intensities: ${CRITTER_INTENSITY_ORDER.join(", ")}.`
    );
  }

  return intensity;
}
