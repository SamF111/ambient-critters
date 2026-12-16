// scripts/rendering/renderer/population/contextResolution.js

/**
 * Purpose
 *
 * This renderer helper normalises Scene-size population context for renderer
 * diagnostics and logging. It exists so population diagnostics can consume a
 * stable context object without owning compatibility details for partially
 * current runtime and active Scene configuration shapes.
 */

import {
  normaliseOptionalIdentifier,
  normaliseOptionalPositiveFiniteNumber
} from "../support/rendererNumberUtils.js";

/**
 * Resolve the active population context from runtime state.
 *
 * lifecycle.js stores the Scene-size population context on the active Scene
 * configuration object before renderer population begins. This helper keeps
 * renderer diagnostics tolerant of older runtime shapes while preserving the
 * renderer's main responsibility: consume a resolved population, then cap it.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>|null} Normalised population context or null.
 */
export function normaliseRuntimePopulationContext(
  runtime,
  populationEntry = null
) {
  const source =
    populationEntry?.populationContext ??
    runtime?.activeSceneConfiguration?.populationContext ??
    runtime?.populationContext ??
    null;

  if (
    !source ||
    typeof source !==
      "object"
  ) {
    return null;
  }

  const sceneAreaPx =
    normaliseOptionalPositiveFiniteNumber(
      source.sceneAreaPx ??
      source.areaPx
    );

  const sceneWidthPx =
    normaliseOptionalPositiveFiniteNumber(
      source.sceneWidthPx ??
      source.width
    );

  const sceneHeightPx =
    normaliseOptionalPositiveFiniteNumber(
      source.sceneHeightPx ??
      source.height
    );

  const resolvedSceneAreaPx =
    sceneAreaPx ??
    (
      sceneWidthPx !==
        null &&
      sceneHeightPx !==
        null
        ? sceneWidthPx *
          sceneHeightPx
        : null
    );

  return Object.freeze({
    densityBasis:
      normaliseOptionalIdentifier(
        source.densityBasis
      ) ??
      "scene-area",

    sceneId:
      normaliseOptionalIdentifier(
        source.sceneId
      ),

    sceneWidthPx,

    sceneHeightPx,

    sceneAreaPx:
      resolvedSceneAreaPx,

    sceneAreaMegapixels:
      resolvedSceneAreaPx ===
        null
        ? null
        : resolvedSceneAreaPx /
          1000000,

    hasSceneSize:
      resolvedSceneAreaPx !==
        null
  });
}

/**
 * Format Scene area for renderer diagnostics.
 *
 * @param {object|null} populationContext - Population context.
 * @returns {string} Human-readable Scene area.
 */
export function formatPopulationSceneAreaForLog(
  populationContext
) {
  const sceneAreaMegapixels =
    Number(
      populationContext?.sceneAreaMegapixels
    );

  if (
    Number.isFinite(
      sceneAreaMegapixels
    ) &&
    sceneAreaMegapixels >
      0
  ) {
    return `${sceneAreaMegapixels.toFixed(2)} MPx`;
  }

  const sceneAreaPx =
    Number(
      populationContext?.sceneAreaPx
    );

  if (
    Number.isFinite(
      sceneAreaPx
    ) &&
    sceneAreaPx >
      0
  ) {
    return `${(sceneAreaPx / 1000000).toFixed(2)} MPx`;
  }

  return "unknown";
}
