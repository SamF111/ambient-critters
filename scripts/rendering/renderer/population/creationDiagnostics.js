// scripts/rendering/renderer/population/creationDiagnostics.js

/**
 * Purpose
 *
 * This renderer helper owns population diagnostics and runtime population
 * request metadata. It exists so population construction can consume resolved
 * size and cap values without manually copying every diagnostic field onto the
 * runtime object.
 */

import {
  normaliseRuntimePopulationContext
} from "./contextResolution.js";

import {
  createRegionRestrictionDiagnostics
} from "../../../spatial/regionRestrictionIndex.js";

/**
 * Record the requested and capped population values before construction.
 *
 * @param {object} options - Runtime population request values.
 * @returns {Readonly<object>|null} Normalised population context or null.
 */
export function recordRuntimePopulationRequest({
  runtime,
  populationId = null,
  populationEntry = null,
  requestedPopulation,
  renderedPopulation,
  clientMaximum,
  typeMaximum,
  populationLevel = null,
  renderPolicy = null,
  wallContextSnapshot = null,
  regionRestrictionIndex = null
}) {
  const populationContext =
    normaliseRuntimePopulationContext(
      runtime,
      populationEntry
    );

  runtime.currentPopulationRequested =
    requestedPopulation;

  if (
    !Number.isInteger(
      Number(
        runtime.requestedPopulation
      )
    ) ||
    Number(
      runtime.requestedPopulation
    ) <=
      0
  ) {
    runtime.requestedPopulation =
      requestedPopulation;
  }

  runtime.populationContext =
    populationContext;

  runtime.populationDensityBasis =
    populationContext?.densityBasis ??
    null;

  runtime.populationSceneAreaPx =
    populationContext?.sceneAreaPx ??
    null;

  runtime.populationSceneAreaMegapixels =
    populationContext?.sceneAreaMegapixels ??
    null;

  runtime.populationClientMaximum =
    clientMaximum;

  runtime.populationTypeMaximum =
    typeMaximum;

  runtime.populationCapApplied =
    renderedPopulation <
      requestedPopulation;

  applyPopulationLevelDiagnostics({
    runtime,
    populationLevel,
    renderPolicy,
    wallContextSnapshot,
    regionRestrictionIndex
  });

  storePopulationDiagnosticFragment({
    runtime,
    populationId,
    diagnostics:
      Object.freeze({
        phase:
          "requested",
        populationId,
        populationEntryId:
          populationEntry?.id ??
          populationEntry?.populationId ??
          null,
        requestedPopulation,
        renderedPopulation,
        clientMaximum,
        typeMaximum,
        populationContext
      })
  });

  return populationContext;
}

/**
 * Record completed population diagnostics after successful construction.
 *
 * @param {object} options - Runtime population diagnostic values.
 * @returns {Readonly<object>} Stored population diagnostics.
 */
export function recordRuntimePopulationCompletion({
  runtime,
  populationId = null,
  populationEntry = null,
  requestedPopulation,
  renderedPopulation,
  clientMaximum,
  typeMaximum,
  populationLevel = null,
  renderPolicy = null,
  wallContextSnapshot = null,
  regionRestrictionIndex = null
}) {
  runtime.populationRendered =
    Number.isInteger(
      Number(
        runtime.renderedPopulation
      )
    )
      ? Number(
          runtime.renderedPopulation
        )
      : renderedPopulation;

  const diagnostics =
    createPopulationDiagnostics({
      runtime,
      populationId,
      populationEntry,
      requestedPopulation,
      renderedPopulation,
      clientMaximum,
      typeMaximum,
      populationLevel,
      renderPolicy,
      wallContextSnapshot,
      regionRestrictionIndex
    });

  runtime.populationDiagnostics =
    diagnostics;

  storePopulationDiagnosticFragment({
    runtime,
    populationId,
    diagnostics
  });

  return runtime.populationDiagnostics;
}

/**
 * Create immutable population diagnostics for runtime, API, and debug overlay
 * consumers.
 *
 * These diagnostics are renderer-owned because this is the layer that applies
 * local client and type-level caps after Scene density resolution has already
 * produced a requested population.
 *
 * @param {object} options - Diagnostic values.
 * @returns {Readonly<object>} Population diagnostics.
 */
export function createPopulationDiagnostics({
  runtime,
  populationId = null,
  populationEntry = null,
  requestedPopulation,
  renderedPopulation,
  clientMaximum,
  typeMaximum,
  populationLevel = null,
  renderPolicy = null,
  wallContextSnapshot = null,
  regionRestrictionIndex = null
}) {
  const populationContext =
    normaliseRuntimePopulationContext(
      runtime,
      populationEntry
    );

  return Object.freeze({
    populationId:
      normaliseOptionalIdentifier(
        populationId ??
        populationEntry?.populationId ??
        populationEntry?.id
      ),

    populationEntryId:
      normaliseOptionalIdentifier(
        populationEntry?.id ??
        populationId
      ),

    presetId:
      normaliseOptionalIdentifier(
        populationEntry?.presetId
      ),

    intensity:
      normaliseOptionalIdentifier(
        populationEntry?.intensity
      ),

    enabled:
      populationEntry?.enabled !==
        false,

    densityBasis:
      populationContext?.densityBasis ??
      null,

    sceneAreaPx:
      populationContext?.sceneAreaPx ??
      null,

    sceneAreaMegapixels:
      populationContext?.sceneAreaMegapixels ??
      null,

    requestedPopulation,
    renderedPopulation,
    clientMaximum,
    typeMaximum,

    localCapApplied:
      renderedPopulation <
        requestedPopulation,

    clientMaximumApplied:
      renderedPopulation <
        requestedPopulation &&
      clientMaximum <=
        typeMaximum,

    typeMaximumApplied:
      renderedPopulation <
        requestedPopulation &&
      typeMaximum <
        clientMaximum,

    ...createRenderPopulationDiagnostics({
      renderPolicy
    }),

    ...createLevelPopulationDiagnostics({
      populationLevel,
      wallContextSnapshot
    }),

    ...createRegionRestrictionPopulationDiagnostics({
      runtime,
      regionRestrictionIndex
    })
  });
}

/**
 * Store population level diagnostics directly on the runtime.
 *
 * @param {object} options - Runtime diagnostic values.
 */
function applyPopulationLevelDiagnostics({
  runtime,
  populationLevel = null,
  renderPolicy = null,
  wallContextSnapshot = null,
  regionRestrictionIndex = null
}) {
  const levelDiagnostics =
    createLevelPopulationDiagnostics({
      populationLevel,
      wallContextSnapshot
    });

  runtime.populationLevel =
    levelDiagnostics.populationLevel;

  runtime.populationLevelProvider =
    levelDiagnostics.levelProvider;

  runtime.populationLevelId =
    levelDiagnostics.levelId;

  runtime.populationLevelLabel =
    levelDiagnostics.levelLabel;

  runtime.populationElevationBand =
    levelDiagnostics.elevationBand;

  const renderDiagnostics =
    createRenderPopulationDiagnostics({
      renderPolicy
    });

  runtime.populationRenderPolicy =
    renderDiagnostics.renderPolicy;

  runtime.populationRenderLayerMode =
    renderDiagnostics.renderLayerMode;

  runtime.populationRenderDepthBand =
    renderDiagnostics.renderDepthBand;

  runtime.populationRenderZIndex =
    renderDiagnostics.renderZIndex;

  runtime.populationWallContext =
    wallContextSnapshot ??
    null;

  const regionRestrictionDiagnostics =
    createRegionRestrictionPopulationDiagnostics({
      runtime,
      regionRestrictionIndex
    });

  runtime.populationRegionRestriction =
    regionRestrictionDiagnostics.regionRestriction;

  runtime.populationRegionRestrictionActive =
    regionRestrictionDiagnostics.regionRestrictionActive;

  runtime.populationRegionRestrictionConfiguredTags =
    regionRestrictionDiagnostics.regionRestrictionConfiguredTags;

  runtime.populationRegionRestrictionConfineTags =
    regionRestrictionDiagnostics.regionRestrictionConfineTags;

  runtime.populationRegionRestrictionExcludeTags =
    regionRestrictionDiagnostics.regionRestrictionExcludeTags;

  runtime.populationRegionRestrictionConfineRegionCount =
    regionRestrictionDiagnostics.regionRestrictionConfineRegionCount;

  runtime.populationRegionRestrictionExcludeRegionCount =
    regionRestrictionDiagnostics.regionRestrictionExcludeRegionCount;

  runtime.populationRegionRestrictionMatchingRegionCount =
    regionRestrictionDiagnostics.regionRestrictionMatchingRegionCount;
}


/**
 * Create render policy diagnostics.
 *
 * @param {object} options - Render policy values.
 * @returns {object} Plain diagnostic fragment.
 */
function createRenderPopulationDiagnostics({
  renderPolicy = null
}) {
  const policy =
    renderPolicy &&
    typeof renderPolicy ===
      "object" &&
    !Array.isArray(
      renderPolicy
    )
      ? renderPolicy
      : null;

  return {
    renderPolicy:
      policy,
    renderLayerMode:
      policy?.layerMode ??
      policy?.renderLayerMode ??
      null,
    renderDepthBand:
      policy?.depthBand ??
      policy?.renderDepthBand ??
      null,
    renderZIndex:
      policy?.zIndex ??
      policy?.baseZIndex ??
      null,
    renderDepthOffset:
      policy?.depthOffset ??
      null
  };
}

/**
 * Create render/population diagnostics for level-aware wall state.
 *
 * @param {object} options - Diagnostic values.
 * @returns {object} Plain diagnostic fragment.
 */
function createLevelPopulationDiagnostics({
  populationLevel = null,
  wallContextSnapshot = null
}) {
  const normalisedLevel =
    normalisePopulationLevel(
      populationLevel ??
      wallContextSnapshot?.populationLevel
    );

  return {
    populationLevel:
      normalisedLevel,

    levelProvider:
      normalisedLevel?.provider ??
      normalisedLevel?.levelProvider ??
      null,

    levelId:
      normalisedLevel?.levelId ??
      null,

    levelLabel:
      normalisedLevel?.levelLabel ??
      null,

    elevationBand:
      normalisedLevel?.elevationBand ??
      null,

    wallGeometryRevision:
      wallContextSnapshot?.wallGeometryRevision ??
      null,

    levelRevision:
      wallContextSnapshot?.levelRevision ??
      null
  };
}


/**
 * Create population diagnostics for Region restriction state.
 *
 * @param {object} options - Diagnostic values.
 * @returns {object} Plain diagnostic fragment.
 */
function createRegionRestrictionPopulationDiagnostics({
  runtime = null,
  regionRestrictionIndex = null
}) {
  const index =
    regionRestrictionIndex ??
    runtime?.populationRegionRestrictionIndex ??
    runtime?.regionRestrictions?.index ??
    null;

  const diagnostics =
    index
      ? createRegionRestrictionDiagnostics(
          index
        )
      : runtime?.populationRegionRestrictionDiagnostics ??
        runtime?.regionRestrictions?.diagnostics ??
        null;

  const configuredTags =
    Array.isArray(
      diagnostics?.configuredTags
    )
      ? Object.freeze([
          ...diagnostics.configuredTags
        ])
      : Object.freeze([]);

  const confineTags =
    Array.isArray(
      diagnostics?.confineTags
    )
      ? Object.freeze([
          ...diagnostics.confineTags
        ])
      : Object.freeze([]);

  const excludeTags =
    Array.isArray(
      diagnostics?.excludeTags
    )
      ? Object.freeze([
          ...diagnostics.excludeTags
        ])
      : Object.freeze([]);

  const occludedTags =
    Array.isArray(
      diagnostics?.occludedTags
    )
      ? Object.freeze([
          ...diagnostics.occludedTags
        ])
      : Object.freeze([]);

  const regionRestriction =
    diagnostics
      ? Object.freeze({
          active:
            diagnostics.active ===
              true,
          configuredTags,
          confineTags,
          occludedTags,
          excludeTags,
          confineRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.confineRegionCount
            ),
          occludedRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.occludedRegionCount
            ),
          allowedRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.allowedRegionCount
            ),
          excludeRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.excludeRegionCount
            ),
          regionCount:
            normaliseNonNegativeInteger(
              diagnostics.regionCount
            ),
          taggedRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.taggedRegionCount
            ),
          matchingRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.matchingRegionCount
            ),
          ignoredRegionCount:
            normaliseNonNegativeInteger(
              diagnostics.ignoredRegionCount
            )
        })
      : Object.freeze({
          active:
            false,
          configuredTags,
          confineTags,
          occludedTags,
          excludeTags,
          confineRegionCount:
            0,
          occludedRegionCount:
            0,
          allowedRegionCount:
            0,
          excludeRegionCount:
            0,
          regionCount:
            0,
          taggedRegionCount:
            0,
          matchingRegionCount:
            0,
          ignoredRegionCount:
            0
        });

  return {
    regionRestriction,
    regionRestrictionActive:
      regionRestriction.active,
    regionRestrictionConfiguredTags:
      regionRestriction.configuredTags,
    regionRestrictionConfineTags:
      regionRestriction.confineTags,
    regionRestrictionOccludedTags:
      regionRestriction.occludedTags,
    regionRestrictionExcludeTags:
      regionRestriction.excludeTags,
    regionRestrictionConfineRegionCount:
      regionRestriction.confineRegionCount,
    regionRestrictionOccludedRegionCount:
      regionRestriction.occludedRegionCount,
    regionRestrictionAllowedRegionCount:
      regionRestriction.allowedRegionCount,
    regionRestrictionExcludeRegionCount:
      regionRestriction.excludeRegionCount,
    regionRestrictionRegionCount:
      regionRestriction.regionCount,
    regionRestrictionTaggedRegionCount:
      regionRestriction.taggedRegionCount,
    regionRestrictionMatchingRegionCount:
      regionRestriction.matchingRegionCount,
    regionRestrictionIgnoredRegionCount:
      regionRestriction.ignoredRegionCount
  };
}

/**
 * Normalise a population level for diagnostics.
 *
 * @param {unknown} value - Candidate level.
 * @returns {Readonly<object>} Level descriptor.
 */
function normalisePopulationLevel(
  value
) {
  if (
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze({
      provider:
        value.provider ??
        value.levelProvider ??
        "base",
      levelProvider:
        value.levelProvider ??
        value.provider ??
        "base",
      levelId:
        value.levelId ??
        "base",
      levelLabel:
        value.levelLabel ??
        "Base Level",
      elevationBand:
        value.elevationBand ??
        Object.freeze({
          bottom:
            0,
          top:
            0
        })
    });
  }

  return Object.freeze({
    provider:
      "base",
    levelProvider:
      "base",
    levelId:
      "base",
    levelLabel:
      "Base Level",
    elevationBand:
      Object.freeze({
        bottom:
          0,
        top:
          0
      })
  });
}

/**
 * Normalise a non-negative integer for diagnostics.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Safe non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numberValue =
    Number(
      value
    );

  return Number.isInteger(
    numberValue
  ) &&
    numberValue >=
      0
    ? numberValue
    : 0;
}




/**
 * Store a per-population diagnostic snapshot in runtime maps and lists.
 *
 * @param {object} options - Storage values.
 */
function storePopulationDiagnosticFragment({
  runtime,
  populationId,
  diagnostics
}) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  const id =
    normaliseOptionalIdentifier(
      populationId ??
      diagnostics?.populationId
    );

  if (!id) {
    return;
  }

  if (!(runtime.populationDiagnosticsById instanceof Map)) {
    runtime.populationDiagnosticsById =
      new Map();
  }

  runtime.populationDiagnosticsById.set(
    id,
    diagnostics
  );

  runtime.populationDiagnosticsList =
    Object.freeze(
      Array.from(
        runtime.populationDiagnosticsById.values()
      )
    );
}

/**
 * Normalise an optional identifier for diagnostics.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}
