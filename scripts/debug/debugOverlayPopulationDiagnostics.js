// scripts/debug/debugOverlayPopulationDiagnostics.js

import {
  formatDebugNumber,
  normaliseOptionalString,
  resolveNonNegativeInteger,
  resolveNullableNonNegativeInteger,
  resolveOptionalPositiveFiniteNumber
} from "./debugOverlayValueUtils.js";

/**
 * Create a density/population diagnostic summary for the debug overlay.
 *
 * This is display-only. Renderer.js and Scene Configuration remain the
 * authoritative layers for requested population, Scene density context, and
 * local cap application.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critterSummary - Existing critter count summary.
 * @returns {Readonly<object>} Population debug summary.
 */
export function createPopulationDebugSummary(
  runtime,
  critterSummary
) {
  const diagnostics =
    normalisePopulationDiagnostics(
      runtime
    );

  const requestedPopulation =
    diagnostics.requestedPopulation ??
    critterSummary?.requestedCount ??
    0;

  const renderedPopulation =
    diagnostics.renderedPopulation ??
    critterSummary?.renderedCount ??
    0;

  const sceneAreaMegapixels =
    diagnostics.sceneAreaMegapixels;

  const sceneAreaLabel =
    sceneAreaMegapixels ===
      null
      ? "unknown Scene area"
      : `${formatDebugNumber(sceneAreaMegapixels, 2)} MPx`;

  return Object.freeze({
    densityBasis:
      diagnostics.densityBasis,

    densityBasisLabel:
      diagnostics.densityBasis ??
      "unknown",

    sceneAreaPx:
      diagnostics.sceneAreaPx,

    sceneAreaMegapixels,

    sceneAreaLabel,

    requestedPopulation,

    requestedPopulationLabel:
      String(
        requestedPopulation
      ),

    renderedPopulation,

    clientMaximum:
      diagnostics.clientMaximum,

    clientMaximumLabel:
      diagnostics.clientMaximum ===
        null
        ? "n/a"
        : String(
            diagnostics.clientMaximum
          ),

    typeMaximum:
      diagnostics.typeMaximum,

    typeMaximumLabel:
      diagnostics.typeMaximum ===
        null
        ? "n/a"
        : String(
            diagnostics.typeMaximum
          ),

    capApplied:
      diagnostics.localCapApplied ??
      renderedPopulation <
        requestedPopulation
  });
}

/**
 * Create an empty density/population diagnostic summary.
 *
 * @param {object} [critterSummary=null] - Optional critter summary fallback.
 * @returns {Readonly<object>} Empty population summary.
 */
export function createEmptyPopulationDebugSummary(
  critterSummary = null
) {
  const requestedPopulation =
    resolveNonNegativeInteger(
      critterSummary?.requestedCount,
      0
    );

  const renderedPopulation =
    resolveNonNegativeInteger(
      critterSummary?.renderedCount,
      0
    );

  return Object.freeze({
    densityBasis:
      null,

    densityBasisLabel:
      "unknown",

    sceneAreaPx:
      null,

    sceneAreaMegapixels:
      null,

    sceneAreaLabel:
      "unknown Scene area",

    requestedPopulation,

    requestedPopulationLabel:
      String(
        requestedPopulation
      ),

    renderedPopulation,

    clientMaximum:
      null,

    clientMaximumLabel:
      "n/a",

    typeMaximum:
      null,

    typeMaximumLabel:
      "n/a",

    capApplied:
      renderedPopulation <
        requestedPopulation
  });
}

/**
 * Normalise renderer-owned population diagnostics from supported runtime shapes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Normalised population diagnostics.
 */
function normalisePopulationDiagnostics(
  runtime
) {
  const diagnostics =
    runtime?.populationDiagnostics &&
    typeof runtime.populationDiagnostics ===
      "object"
      ? runtime.populationDiagnostics
      : {};

  const populationContext =
    normalisePopulationContextForDebug(
      runtime?.populationContext ??
      runtime?.activeSceneConfiguration?.populationContext ??
      diagnostics
    );

  const requestedPopulation =
    resolveNullableNonNegativeInteger(
      diagnostics.requestedPopulation ??
      runtime?.requestedPopulation
    );

  const renderedPopulation =
    resolveNullableNonNegativeInteger(
      diagnostics.renderedPopulation ??
      runtime?.populationRendered ??
      runtime?.renderedPopulation
    );

  const clientMaximum =
    resolveNullableNonNegativeInteger(
      diagnostics.clientMaximum ??
      runtime?.populationClientMaximum
    );

  const typeMaximum =
    resolveNullableNonNegativeInteger(
      diagnostics.typeMaximum ??
      runtime?.populationTypeMaximum
    );

  const localCapApplied =
    typeof diagnostics.localCapApplied ===
      "boolean"
      ? diagnostics.localCapApplied
      : typeof runtime?.populationCapApplied ===
        "boolean"
        ? runtime.populationCapApplied
        : null;

  return Object.freeze({
    densityBasis:
      normaliseOptionalString(
        diagnostics.densityBasis
      ) ??
      populationContext.densityBasis,

    sceneAreaPx:
      populationContext.sceneAreaPx,

    sceneAreaMegapixels:
      populationContext.sceneAreaMegapixels,

    requestedPopulation,

    renderedPopulation,

    clientMaximum,

    typeMaximum,

    localCapApplied
  });
}

/**
 * Normalise population-context Scene area values for debug display.
 *
 * @param {object|null} value - Candidate population context.
 * @returns {Readonly<object>} Normalised context.
 */
function normalisePopulationContextForDebug(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return Object.freeze({
      densityBasis:
        "unknown",

      sceneAreaPx:
        null,

      sceneAreaMegapixels:
        null
    });
  }

  const sceneAreaPx =
    resolveOptionalPositiveFiniteNumber(
      value.sceneAreaPx ??
      value.areaPx
    ) ??
    resolveAreaFromDimensionsForDebug(
      value
    );

  const sceneAreaMegapixels =
    resolveOptionalPositiveFiniteNumber(
      value.sceneAreaMegapixels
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
      normaliseOptionalString(
        value.densityBasis
      ) ??
      "scene-area",

    sceneAreaPx,

    sceneAreaMegapixels
  });
}

/**
 * Resolve Scene area from width and height fields when direct area is absent.
 *
 * @param {object} value - Candidate context object.
 * @returns {number|null} Positive area or null.
 */
function resolveAreaFromDimensionsForDebug(
  value
) {
  const width =
    resolveOptionalPositiveFiniteNumber(
      value.sceneWidthPx ??
      value.width
    );

  const height =
    resolveOptionalPositiveFiniteNumber(
      value.sceneHeightPx ??
      value.height
    );

  if (
    width ===
      null ||
    height ===
      null
  ) {
    return null;
  }

  return width *
    height;
}
