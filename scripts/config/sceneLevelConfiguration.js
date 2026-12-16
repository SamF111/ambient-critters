// scripts/config/sceneLevelConfiguration.js

/** Normalise and validate Scene population levels and retain v13/v14 provider selection. */

import {
  BASE_CRITTER_LEVEL_ID,
  CRITTER_LEVEL_PROVIDER_MODES,
  CRITTER_LEVEL_SELECTION_MODES,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  getLevelAwarenessProviderMode
} from "./moduleSettings.js";

import {
  detectFoundryMajorVersion
} from "../foundry/foundryCompatibility.js";

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

import {
  normaliseOptionalIdentifier,
  normaliseIdentifierFromValues,
  validateIdentifierFromValues,
  normaliseRequiredIdentifier
} from "./sceneConfigurationValues.js";

/**
 * Resolve the provider mode Scene configuration should expose to runtime code
 * for the current Foundry generation.
 *
 * Foundry v14 and later use the native Scene elevation model. The global
 * provider selector is hidden there, so Scene flags must not inherit a stale
 * Base-only World setting. Foundry v13 continues to use the World setting so
 * theripper93's Levels support remains unchanged.
 *
 * @returns {string} Runtime provider mode for Scene configuration.
 */
export function resolveRuntimeSceneLevelProviderMode() {
  if (detectFoundryMajorVersion() >= 14) {
    return CRITTER_LEVEL_PROVIDER_MODES.FOUNDRY_V14;
  }

  return getLevelAwarenessProviderMode();
}

/**
 * Normalise one requested level-provider mode.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Supported provider mode.
 */
export function normaliseSceneLevelProviderMode({
  value,
  fallback
}) {
  return normaliseIdentifierFromValues({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_PROVIDER_MODES
      ),
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.LEVEL_PROVIDER_MODE}`
  });
}

export function validateSceneLevelProviderMode(
  value
) {
  validateIdentifierFromValues({
    value,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_PROVIDER_MODES
      ),
    contextLabel:
      "Scene level provider mode"
  });

  return true;
}

/**
 * Normalise one Scene level selection mode.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Supported selection mode.
 */
export function normaliseSceneLevelSelectionMode({
  value,
  fallback
}) {
  return normaliseIdentifierFromValues({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_SELECTION_MODES
      ),
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.LEVEL_SELECTION_MODE}`
  });
}

export function validateSceneLevelSelectionMode(
  value
) {
  validateIdentifierFromValues({
    value,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_SELECTION_MODES
      ),
    contextLabel:
      "Scene level selection mode"
  });

  return true;
}

/**
 * Normalise one persisted critter level identifier.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Non-empty level identifier.
 */
export function normaliseSceneLevelId({
  value,
  fallback
}) {
  return normaliseOptionalIdentifier({
    value,
    fallback:
      fallback ??
      BASE_CRITTER_LEVEL_ID,
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.LEVEL_ID}`
  });
}

export function validateSceneLevelId(
  value
) {
  normaliseRequiredIdentifier(
    value,
    "Scene level id"
  );

  return true;
}

/**
 * Resolve the raw Scene critter elevation from the current field name.
 *
 * @param {object} values - Raw Scene flag object.
 * @returns {unknown} Raw elevation value or undefined.
 */
export function resolveRawSceneCritterElevation(
  values
) {
  if (
    !values ||
    typeof values !==
      "object"
  ) {
    return undefined;
  }

  if (
    Object.prototype.hasOwnProperty.call(
      values,
      SCENE_CRITTER_FLAG_KEYS.CRITTER_ELEVATION
    )
  ) {
    return values[
      SCENE_CRITTER_FLAG_KEYS.CRITTER_ELEVATION
    ];
  }

  return undefined;
}

/**
 * Normalise one Scene critter elevation.
 *
 * The value is deliberately a free finite number. For theripper93's Levels,
 * the GM enters any elevation inside the desired level band, such as 0 for
 * 0-9, 10 for 10-19, or 20 for 20-29.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate elevation.
 * @param {number} options.fallback - Fallback elevation.
 * @returns {number} Finite elevation.
 */
export function normaliseSceneCritterElevation({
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
    typeof candidate ===
      "number"
      ? candidate
      : Number(
          candidate
        );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene critter elevation must be a finite number.`
    );
  }

  return numericValue;
}

/**
 * Validate one normalised Scene critter elevation.
 *
 * @param {unknown} value - Candidate elevation.
 * @returns {true} True when valid.
 */
export function validateSceneCritterElevation(
  value
) {
  if (
    !Number.isFinite(
      Number(
        value
      )
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene critter elevation must be a finite number.`
    );
  }

  return true;
}
