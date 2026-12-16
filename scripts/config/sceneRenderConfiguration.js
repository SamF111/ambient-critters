// scripts/config/sceneRenderConfiguration.js

/** Normalise and validate Scene population render overrides, layers and depth. */

import {
  CRITTER_RENDER_DEPTH_BANDS,
  CRITTER_RENDER_LAYER_MODES,
  CRITTER_RENDER_OVERRIDE_MODES,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

import {
  normaliseIdentifierFromValues,
  validateIdentifierFromValues
} from "./sceneConfigurationValues.js";

/**
 * Normalise one Scene render override mode.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate render override mode.
 * @param {string} options.fallback - Default render override mode.
 * @returns {string} Supported render override mode.
 */
export function normaliseSceneRenderOverrideMode({
  value,
  fallback
}) {
  return normaliseIdentifierFromValues({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_RENDER_OVERRIDE_MODES
      ),
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.RENDER_OVERRIDE_MODE}`
  });
}

/**
 * Validate one normalised Scene render override mode.
 *
 * @param {unknown} value - Candidate mode.
 * @returns {true} True when valid.
 */
export function validateSceneRenderOverrideMode(
  value
) {
  validateIdentifierFromValues({
    value,
    supportedValues:
      Object.values(
        CRITTER_RENDER_OVERRIDE_MODES
      ),
    contextLabel:
      "Scene render override mode"
  });

  return true;
}

/**
 * Normalise one Scene render layer mode.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Supported render layer mode.
 */
export function normaliseSceneRenderLayerMode({
  value,
  fallback
}) {
  return normaliseIdentifierFromValues({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_RENDER_LAYER_MODES
      ),
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.RENDER_LAYER_MODE}`
  });
}

export function validateSceneRenderLayerMode(
  value
) {
  validateIdentifierFromValues({
    value,
    supportedValues:
      Object.values(
        CRITTER_RENDER_LAYER_MODES
      ),
    contextLabel:
      "Scene render layer mode"
  });

  return true;
}

/**
 * Normalise one Scene render depth band.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Supported render depth band.
 */
export function normaliseSceneRenderDepthBand({
  value,
  fallback
}) {
  return normaliseIdentifierFromValues({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_RENDER_DEPTH_BANDS
      ),
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.RENDER_DEPTH_BAND}`
  });
}

export function validateSceneRenderDepthBand(
  value
) {
  validateIdentifierFromValues({
    value,
    supportedValues:
      Object.values(
        CRITTER_RENDER_DEPTH_BANDS
      ),
    contextLabel:
      "Scene render depth band"
  });

  return true;
}

/**
 * Normalise one Scene render z-index.
 *
 * @param {object} options - Normalisation values.
 * @returns {number} Finite z-index.
 */
export function normaliseSceneRenderZIndex({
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
    Number(
      candidate
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.RENDER_Z_INDEX} must be a finite number.`
    );
  }

  return numericValue;
}

export function validateSceneRenderZIndex(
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
      `${MODULE_TITLE} | Scene render z-index must be a finite number.`
    );
  }

  return true;
}
