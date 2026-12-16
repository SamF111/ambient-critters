// scripts/rendering/renderer/critter/scaleValues.js

/**
 * Purpose
 *
 * This renderer helper owns shared scale constants and validation for rendered
 * critters. It exists so scale composition, runtime scale resolution, and
 * sprite application use the same Scene, grid-size, and positive-scale rules
 * without importing each other's broader responsibilities.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  MAXIMUM_SCENE_CRITTER_SCALE,
  MINIMUM_SCENE_CRITTER_SCALE
} from "../../../config/sceneCritterConfiguration.js";

import {
  clamp
} from "../support/rendererNumberUtils.js";

/**
 * Reference Foundry grid size used when composing final critter sprite scale.
 *
 * Critter presets define species scale in sprite/world pixels. Scaling that
 * directly makes critters appear smaller on Scenes with large grid cells. A
 * 100 px grid is treated as the neutral baseline.
 */
export const REFERENCE_GRID_SIZE_PX = 100;
const MINIMUM_GRID_SIZE_SCALE_MULTIPLIER = 0.1;
const MAXIMUM_GRID_SIZE_SCALE_MULTIPLIER = 10;

/**
 * Normalise one grid-size scale multiplier.
 *
 * Invalid or absent grid data falls back to a neutral multiplier. Extremely
 * unusual grid sizes are clamped so a malformed Scene cannot create invisible
 * or enormous sprites.
 *
 * @param {unknown} value - Candidate grid-size multiplier.
 * @returns {number} Positive finite grid-size multiplier.
 */
export function normaliseGridSizeScale(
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
    numericValue <=
      0
  ) {
    return 1;
  }

  return clamp(
    numericValue,
    MINIMUM_GRID_SIZE_SCALE_MULTIPLIER,
    MAXIMUM_GRID_SIZE_SCALE_MULTIPLIER,
    1
  );
}

/**
 * Validate one Scene-wide critter scale multiplier.
 *
 * @param {unknown} value - Candidate Scene multiplier.
 * @returns {number} Valid Scene multiplier.
 */
export function normaliseSceneScale(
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
    numericValue <
      MINIMUM_SCENE_CRITTER_SCALE ||
    numericValue >
      MAXIMUM_SCENE_CRITTER_SCALE
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Scene critter scale must be between ${MINIMUM_SCENE_CRITTER_SCALE} and ${MAXIMUM_SCENE_CRITTER_SCALE}.`
    );
  }

  return numericValue;
}

/**
 * Validate one positive finite scale value.
 *
 * @param {unknown} value - Candidate scale.
 * @param {string} contextLabel - Error context.
 * @returns {number} Positive finite scale.
 */
export function normalisePositiveScale(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }

  return numericValue;
}
