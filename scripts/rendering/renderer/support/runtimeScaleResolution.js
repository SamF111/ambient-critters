// scripts/rendering/renderer/support/runtimeScaleResolution.js

/**
 * Purpose
 *
 * This renderer helper resolves the active runtime Scene scale and Foundry
 * grid-size multiplier used by critter rendering. It exists so population
 * construction and respawn reset code can ask for ready-to-use scale inputs
 * without carrying canvas/grid compatibility details.
 */

import {
  DEFAULT_SCENE_CRITTER_SCALE
} from "../../../config/sceneCritterConfiguration.js";

import {
  normaliseOptionalPositiveFiniteNumber
} from "./rendererNumberUtils.js";

import {
  normaliseGridSizeScale,
  normaliseSceneScale,
  REFERENCE_GRID_SIZE_PX
} from "../critter/scaleValues.js";

/**
 * Resolve the active Scene-wide critter scale from runtime configuration.
 *
 * Scene configuration normalisation already clamps this value. Renderer-side
 * validation protects against direct runtime mutation and partially migrated
 * states. A missing configuration uses the documented default of 1.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {number} Valid Scene scale multiplier.
 */
export function resolveRuntimeSceneScale(
  runtime
) {
  const candidate =
    runtime.activeSceneConfiguration
      ?.scale ??
    DEFAULT_SCENE_CRITTER_SCALE;

  return normaliseSceneScale(
    candidate
  );
}

/**
 * Resolve the current Foundry grid-size scale multiplier.
 *
 * Critter preset scale is authored against a 100 px reference grid. Foundry
 * Scenes with larger or smaller grid cells render critters larger or smaller
 * in world pixels so their apparent size relative to a grid square is stable.
 * Gridless scenes and scenes without readable grid data fall back to neutral.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {number} Positive grid-size multiplier.
 */
export function resolveRuntimeGridSizeScale(
  runtime
) {
  if (
    isRuntimeGridless(
      runtime
    )
  ) {
    return 1;
  }

  const gridSizePx =
    resolveRuntimeGridSizePx(
      runtime
    );

  if (
    gridSizePx ===
      null
  ) {
    return 1;
  }

  return normaliseGridSizeScale(
    gridSizePx /
      REFERENCE_GRID_SIZE_PX
  );
}

/**
 * Resolve the active Foundry grid size in world pixels.
 *
 * Foundry versions expose grid size through slightly different runtime shapes.
 * The renderer samples read-only candidates and does not mutate Scene, grid,
 * or canvas data.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {number|null} Positive grid size in pixels or null.
 */
function resolveRuntimeGridSizePx(
  runtime
) {
  const canvasObject =
    globalThis.canvas;

  const candidates = [
    runtime?.activeSceneConfiguration?.gridSizePx,
    runtime?.gridSizePx,
    canvasObject?.grid?.size,
    canvasObject?.dimensions?.size,
    canvasObject?.scene?.grid?.size,
    canvasObject?.scene?.gridSize,
    canvasObject?.scene?._source?.grid?.size,
    canvasObject?.scene?._source?.gridSize
  ];

  for (
    const candidate of
    candidates
  ) {
    const gridSizePx =
      normaliseOptionalPositiveFiniteNumber(
        candidate
      );

    if (
      gridSizePx !==
        null
    ) {
      return gridSizePx;
    }
  }

  return null;
}

/**
 * Determine whether the active Scene is gridless.
 *
 * Gridless Scenes should not inherit a stale or arbitrary canvas grid size, so
 * they use the neutral grid-size multiplier. Square, hex, and other gridded
 * Scenes continue to scale critters from the active grid cell size.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {boolean} True when the active Scene is explicitly gridless.
 */
function isRuntimeGridless(
  runtime
) {
  const canvasObject =
    globalThis.canvas;

  const candidates = [
    runtime?.activeSceneConfiguration?.gridType,
    runtime?.gridType,
    canvasObject?.grid?.type,
    canvasObject?.scene?.grid?.type,
    canvasObject?.scene?.gridType,
    canvasObject?.scene?._source?.grid?.type,
    canvasObject?.scene?._source?.gridType
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate ===
        0
    ) {
      return true;
    }

    if (
      typeof candidate ===
        "string"
    ) {
      const normalisedCandidate =
        candidate
          .trim()
          .toLowerCase();

      if (
        normalisedCandidate ===
          "gridless" ||
        normalisedCandidate ===
          "none" ||
        normalisedCandidate ===
          "0"
      ) {
        return true;
      }
    }
  }

  return false;
}
