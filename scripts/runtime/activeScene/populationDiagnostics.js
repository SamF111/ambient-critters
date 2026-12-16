// scripts/runtime/activeScene/populationDiagnostics.js

/**
 * Purpose
 *
 * This module owns runtime population diagnostics: immutable Scene-size
 * population context snapshots, requested/rendered population count
 * normalisation, and the baseline diagnostics object used before and after
 * renderer construction. It keeps population reporting separate from the
 * runtime singleton's lifecycle, squashing, wall, trail, and PIXI state.
 */

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

/**
 * Create an immutable Scene-size population context snapshot.
 *
 * sceneConfiguration.js owns canonical Scene-size detection. Runtime stores
 * only a plain immutable copy so renderer diagnostics, API diagnostics, and
 * the GM debug overlay can display the exact context used for density-based
 * population resolution.
 *
 * @param {object|null} populationContext - Candidate population context.
 * @returns {Readonly<object>|null} Normalised context or null.
 */
export function createPopulationContextSnapshot(
  populationContext
) {
  if (
    !populationContext ||
    typeof populationContext !==
      "object" ||
    Array.isArray(
      populationContext
    )
  ) {
    return null;
  }

  const sceneWidthPx =
    normaliseOptionalPositiveFiniteNumber(
      populationContext.sceneWidthPx ??
      populationContext.width
    );

  const sceneHeightPx =
    normaliseOptionalPositiveFiniteNumber(
      populationContext.sceneHeightPx ??
      populationContext.height
    );

  const explicitSceneAreaPx =
    normaliseOptionalPositiveFiniteNumber(
      populationContext.sceneAreaPx ??
      populationContext.areaPx
    );

  const sceneAreaPx =
    explicitSceneAreaPx ??
    (
      sceneWidthPx !==
        null &&
      sceneHeightPx !==
        null
        ? sceneWidthPx *
          sceneHeightPx
        : null
    );

  const sceneAreaMegapixels =
    normaliseOptionalPositiveFiniteNumber(
      populationContext.sceneAreaMegapixels
    ) ??
    (
      sceneAreaPx ===
        null
        ? null
        : sceneAreaPx /
          1000000
    );

  return Object.freeze({
    densityBasis:
      normaliseOptionalIdentifier(
        populationContext.densityBasis
      ) ??
      "scene-area",

    sceneId:
      normaliseOptionalIdentifier(
        populationContext.sceneId
      ),

    sceneWidthPx,
    sceneHeightPx,
    sceneAreaPx,
    sceneAreaMegapixels,

    hasSceneSize:
      sceneAreaPx !==
        null
  });
}

/**
 * Create immutable population diagnostics from the current runtime selection.
 *
 * Renderer-owned diagnostics may add cap details later. Runtime owns the
 * baseline requested, rendered, and Scene-area values so diagnostics are
 * available before and after renderer construction.
 *
 * @param {object} options - Diagnostic values.
 * @returns {Readonly<object>} Population diagnostics.
 */
export function createPopulationRuntimeDiagnostics({
  populationContext,
  requestedPopulation,
  renderedPopulation,
  existingDiagnostics = null,
  renderPolicy = null,
  populationLevel = null
}) {
  const contextSnapshot =
    createPopulationContextSnapshot(
      populationContext
    );

  const requested =
    normalisePopulationCount(
      requestedPopulation,
      "populationDiagnostics.requestedPopulation"
    );

  const rendered =
    normalisePopulationCount(
      renderedPopulation,
      "populationDiagnostics.renderedPopulation"
    );

  return Object.freeze({
    ...(existingDiagnostics &&
    typeof existingDiagnostics ===
      "object" &&
    !Array.isArray(
      existingDiagnostics
    )
      ? existingDiagnostics
      : {}),

    densityBasis:
      contextSnapshot?.densityBasis ??
      null,

    sceneId:
      contextSnapshot?.sceneId ??
      null,

    sceneWidthPx:
      contextSnapshot?.sceneWidthPx ??
      null,

    sceneHeightPx:
      contextSnapshot?.sceneHeightPx ??
      null,

    sceneAreaPx:
      contextSnapshot?.sceneAreaPx ??
      null,

    sceneAreaMegapixels:
      contextSnapshot?.sceneAreaMegapixels ??
      null,

    requestedPopulation:
      requested,

    renderedPopulation:
      rendered,

    renderLayerMode:
      normaliseOptionalIdentifier(
        renderPolicy?.renderLayerMode ??
        renderPolicy?.layerMode ??
        existingDiagnostics?.renderLayerMode
      ),

    renderDepthBand:
      normaliseOptionalIdentifier(
        renderPolicy?.renderDepthBand ??
        renderPolicy?.depthBand ??
        existingDiagnostics?.renderDepthBand
      ),

    baseZIndex:
      normaliseOptionalFiniteNumber(
        renderPolicy?.baseZIndex ??
        renderPolicy?.zIndex ??
        existingDiagnostics?.baseZIndex
      ),

    levelProvider:
      normaliseOptionalIdentifier(
        populationLevel?.provider ??
        populationLevel?.levelProvider ??
        existingDiagnostics?.levelProvider
      ),

    levelId:
      normaliseOptionalIdentifier(
        populationLevel?.levelId ??
        existingDiagnostics?.levelId
      ),

    levelLabel:
      normaliseOptionalIdentifier(
        populationLevel?.levelLabel ??
        existingDiagnostics?.levelLabel
      ),

    elevationBand:
      normaliseElevationBandSnapshot(
        populationLevel?.elevationBand ??
        existingDiagnostics?.elevationBand
      ),

    localCapApplied:
      rendered <
        requested
  });
}

/**
 * Normalise a runtime population count.
 *
 * Zero is valid for disabled Scenes and cleared renderer state.
 *
 * @param {unknown} value - Candidate count.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative integer.
 */
export function normalisePopulationCount(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}


/**
 * Normalise an optional finite number for population diagnostics.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Finite number or null.
 */
function normaliseOptionalFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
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

/**
 * Normalise an elevation band for diagnostics.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {{bottom:number|null,top:number|null}|null} Plain elevation band.
 */
function normaliseElevationBandSnapshot(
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
    normaliseOptionalFiniteNumber(
      value.bottom ??
      value.min ??
      value.minimum
    );

  const top =
    normaliseOptionalFiniteNumber(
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
 * Normalise an optional identifier for population diagnostics.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Normalised identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    return null;
  }

  return value.trim();
}

/**
 * Normalise an optional positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Positive finite number or null.
 */
function normaliseOptionalPositiveFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  )
    ? numericValue
    : null;
}
