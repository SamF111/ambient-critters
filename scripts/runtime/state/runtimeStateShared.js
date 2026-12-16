// scripts/runtime/state/runtimeStateShared.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDER_MODES,
  CRITTER_LEVEL_PROVIDERS,
  CRITTER_LEVEL_SELECTION_MODES,
  CRITTER_RENDER_DEPTH_BANDS,
  CRITTER_RENDER_LAYER_MODES,
  DEFAULT_CRITTER_LEVEL_ELEVATION_BAND,
  DEFAULT_CRITTER_LEVEL_PROVIDER_MODE,
  DEFAULT_CRITTER_LEVEL_SELECTION_MODE,
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX,
  MODULE_TITLE
} from "../../module/moduleConstants.js";

/**
 * Normalise a non-negative integer for runtime counters.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Non-negative integer or zero.
 */
export function normaliseNonNegativeIntegerForRuntime(
  value
) {
  const numericValue =
    Number(
      value ??
      0
    );

  return (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
  )
    ? numericValue
    : 0;
}

/**
 * Require a non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable identifier type.
 * @returns {string} Valid identifier.
 */
export function requireIdentifier(
  value,
  label
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} identifier must be a non-empty string.`
    );
  }

  return value.trim();
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Normalised identifier or null.
 */
export function normaliseOptionalIdentifier(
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
 * Normalise a required finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} label - Error context.
 * @returns {number} Finite number.
 */
export function normaliseRequiredFiniteNumber(
  value,
  label
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${label} must be finite.`
    );
  }

  return numericValue;
}

/**
 * Normalise an optional finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} label - Error context.
 * @returns {number|null} Finite number or null.
 */
export function normaliseOptionalFiniteNumber(
  value,
  label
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

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${label} must be finite.`
    );
  }

  return numericValue;
}

/**
 * Normalise an optional Boolean with a default.
 *
 * @param {unknown} value - Candidate Boolean.
 * @param {boolean} defaultValue - Value used when absent.
 * @param {string} label - Error context.
 * @returns {boolean} Boolean value.
 */
export function normaliseOptionalBoolean(
  value,
  defaultValue,
  label
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return defaultValue;
  }

  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} must be boolean.`
    );
  }

  return value;
}

/**
 * Normalise a nullable timestamp for diagnostics.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
export function normaliseNullableTimestampForDiagnostics(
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
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}

/**
 * Normalise a level provider identifier.
 *
 * @param {unknown} value - Candidate provider.
 * @param {string} [fallback=CRITTER_LEVEL_PROVIDERS.BASE] - Fallback provider.
 * @returns {string} Supported level provider.
 */
export function normaliseLevelProvider(
  value,
  fallback = CRITTER_LEVEL_PROVIDERS.BASE
) {
  return normaliseStringEnumValue({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_PROVIDERS
      ),
    label:
      "level provider"
  });
}

/**
 * Normalise a level provider mode identifier.
 *
 * @param {unknown} value - Candidate provider mode.
 * @param {string} [fallback=DEFAULT_CRITTER_LEVEL_PROVIDER_MODE]
 *   Fallback provider mode.
 * @returns {string} Supported provider mode.
 */
export function normaliseLevelProviderMode(
  value,
  fallback = DEFAULT_CRITTER_LEVEL_PROVIDER_MODE
) {
  return normaliseStringEnumValue({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_PROVIDER_MODES
      ),
    label:
      "level provider mode"
  });
}

/**
 * Normalise a level selection mode identifier.
 *
 * @param {unknown} value - Candidate selection mode.
 * @param {string} [fallback=DEFAULT_CRITTER_LEVEL_SELECTION_MODE]
 *   Fallback selection mode.
 * @returns {string} Supported selection mode.
 */
export function normaliseLevelSelectionMode(
  value,
  fallback = DEFAULT_CRITTER_LEVEL_SELECTION_MODE
) {
  return normaliseStringEnumValue({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_LEVEL_SELECTION_MODES
      ),
    label:
      "level selection mode"
  });
}

/**
 * Normalise a persisted level identifier.
 *
 * @param {unknown} value - Candidate level id.
 * @param {string} [fallback=BASE_CRITTER_LEVEL_ID] - Fallback level id.
 * @returns {string} Non-empty level id.
 */
export function normaliseLevelId(
  value,
  fallback = BASE_CRITTER_LEVEL_ID
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  return requireIdentifier(
    value,
    "level"
  );
}

/**
 * Normalise a level label.
 *
 * @param {unknown} value - Candidate label.
 * @param {string} [fallback=BASE_CRITTER_LEVEL_LABEL] - Fallback label.
 * @returns {string} Non-empty label.
 */
export function normaliseLevelLabel(
  value,
  fallback = BASE_CRITTER_LEVEL_LABEL
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return fallback;
  }

  return value.trim();
}

/**
 * Normalise an elevation band.
 *
 * Infinite bounds are valid and represent Base Level's unbounded band.
 *
 * @param {unknown} value - Candidate elevation band.
 * @param {object} [fallback=DEFAULT_CRITTER_LEVEL_ELEVATION_BAND]
 *   Fallback elevation band.
 * @returns {Readonly<{bottom:number,top:number}>} Normalised elevation band.
 */
export function normaliseElevationBand(
  value,
  fallback = DEFAULT_CRITTER_LEVEL_ELEVATION_BAND
) {
  const source =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : fallback;

  const bottom =
    normaliseElevationBoundary(
      source.bottom ??
        source.minimum ??
        source.min ??
        source.elevation ??
        fallback.bottom,
      fallback.bottom,
      "elevation band bottom"
    );

  const top =
    normaliseElevationBoundary(
      source.top ??
        source.maximum ??
        source.max ??
        source.elevationTop ??
        fallback.top,
      fallback.top,
      "elevation band top"
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),

    top:
      Math.max(
        bottom,
        top
      )
  });
}

/**
 * Normalise an optional elevation band.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<{bottom:number,top:number}>|null} Band or null.
 */
export function normaliseOptionalElevationBand(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  return normaliseElevationBand(
    value
  );
}

/**
 * Normalise a render-layer mode.
 *
 * @param {unknown} value - Candidate render-layer mode.
 * @param {string} [fallback=DEFAULT_CRITTER_RENDER_LAYER_MODE]
 *   Fallback render-layer mode.
 * @returns {string} Supported render-layer mode.
 */
export function normaliseRenderLayerMode(
  value,
  fallback = DEFAULT_CRITTER_RENDER_LAYER_MODE
) {
  return normaliseStringEnumValue({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_RENDER_LAYER_MODES
      ),
    label:
      "render layer mode"
  });
}

/**
 * Normalise a render-depth band.
 *
 * @param {unknown} value - Candidate render-depth band.
 * @param {string} [fallback=DEFAULT_CRITTER_RENDER_DEPTH_BAND]
 *   Fallback render-depth band.
 * @returns {string} Supported render-depth band.
 */
export function normaliseRenderDepthBand(
  value,
  fallback = DEFAULT_CRITTER_RENDER_DEPTH_BAND
) {
  return normaliseStringEnumValue({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_RENDER_DEPTH_BANDS
      ),
    label:
      "render depth band"
  });
}

/**
 * Normalise a z-index value.
 *
 * @param {unknown} value - Candidate z-index.
 * @param {number} [fallback=DEFAULT_CRITTER_RENDER_Z_INDEX]
 *   Fallback z-index.
 * @returns {number} Finite z-index.
 */
export function normaliseZIndex(
  value,
  fallback = DEFAULT_CRITTER_RENDER_Z_INDEX
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  return normaliseRequiredFiniteNumber(
    value,
    "z-index"
  );
}

/**
 * Normalise a Scene population-entry identifier.
 *
 * Population entry IDs are Scene-local stable identifiers. They must be stable
 * across rebuilds because lifecycle, squashing, debug, and future ecology
 * state are keyed by them.
 *
 * @param {unknown} value - Candidate population id.
 * @param {string|null} [fallback=null] - Optional fallback.
 * @returns {string|null} Population id or null.
 */
export function normalisePopulationEntryId(
  value,
  fallback = null
) {
  return normaliseOptionalIdentifier(
    value
  ) ??
  normaliseOptionalIdentifier(
    fallback
  );
}

/**
 * Normalise one enabled flag for a population entry.
 *
 * @param {unknown} value - Candidate enabled value.
 * @param {boolean} [fallback=true] - Fallback when absent.
 * @returns {boolean} Enabled state.
 */
export function normalisePopulationEntryEnabled(
  value,
  fallback = true
) {
  if (
    value === null ||
    value === undefined
  ) {
    return fallback;
  }

  return value ===
    true;
}

/**
 * Normalise a plain Scene population-entry list.
 *
 * This helper deliberately accepts only plain serialisable data. It does not
 * resolve registered presets, create CritterPopulation objects, build wall
 * contexts, or mutate Scene flags. Those responsibilities belong to the Scene
 * configuration, lifecycle, and renderer layers.
 *
 * @param {unknown} value - Candidate population entries.
 * @returns {Readonly<object[]>} Normalised population-entry snapshots.
 */
export function normalisePopulationEntryList(
  value
) {
  const entries =
    Array.isArray(
      value
    )
      ? value
      : [];

  const normalisedEntries =
    entries
      .filter(
        (entry) =>
          entry &&
          typeof entry ===
            "object" &&
          !Array.isArray(
            entry
          )
      )
      .map(
        (entry, index) =>
          normalisePopulationEntry(
            entry,
            index
          )
      );

  return Object.freeze(
    normalisedEntries
  );
}

/**
 * Normalise one plain Scene population entry.
 *
 * @param {object} entry - Candidate entry.
 * @param {number} index - Entry index.
 * @returns {Readonly<object>} Normalised entry.
 */
export function normalisePopulationEntry(
  entry,
  index = 0
) {
  const presetId =
    requireIdentifier(
      entry.presetId,
      "population preset"
    );

  const fallbackId =
    `${presetId}-${Number.isInteger(index) ? index + 1 : 1}`;

  const populationId =
    normalisePopulationEntryId(
      entry.populationId ??
        entry.id ??
        entry.entryId,
      fallbackId
    );

  return Object.freeze({
    id:
      populationId,

    populationId,

    presetId,

    enabled:
      normalisePopulationEntryEnabled(
        entry.enabled,
        true
      ),

    intensity:
      normaliseOptionalIdentifier(
        entry.intensity
      ),

    scale:
      entry.scale,

    wallPolicy:
      normaliseOptionalIdentifier(
        entry.wallPolicy
      ),

    confineRegionTags:
      Object.freeze(
        Array.isArray(
          entry.confineRegionTags
        )
          ? entry.confineRegionTags
              .map(
                normaliseOptionalIdentifier
              )
              .filter(
                Boolean
              )
          : []
      ),

    spawnRegionTags:
      Object.freeze(
        Array.isArray(
          entry.spawnRegionTags
        )
          ? entry.spawnRegionTags
              .map(
                normaliseOptionalIdentifier
              )
              .filter(
                Boolean
              )
          : []
      ),

    excludeRegionTags:
      Object.freeze(
        Array.isArray(
          entry.excludeRegionTags
        )
          ? entry.excludeRegionTags
              .map(
                normaliseOptionalIdentifier
              )
              .filter(
                Boolean
              )
          : []
      ),

    occludedRegionTags:
      Object.freeze(
        Array.isArray(
          entry.occludedRegionTags
        )
          ? entry.occludedRegionTags
              .map(
                normaliseOptionalIdentifier
              )
              .filter(
                Boolean
              )
          : []
      ),

    critterElevation:
      entry.critterElevation,

    renderOverrideMode:
      normaliseOptionalIdentifier(
        entry.renderOverrideMode
      ),

    renderLayerMode:
      normaliseOptionalIdentifier(
        entry.renderLayerMode
      ),

    renderDepthBand:
      normaliseOptionalIdentifier(
        entry.renderDepthBand
      ),

    renderZIndex:
      entry.renderZIndex,

    levelProviderMode:
      normaliseOptionalIdentifier(
        entry.levelProviderMode
      ),

    levelSelectionMode:
      normaliseOptionalIdentifier(
        entry.levelSelectionMode
      ),

    levelId:
      normaliseOptionalIdentifier(
        entry.levelId
      )
  });
}

function normaliseStringEnumValue(
  options
) {
  const value =
    options.value;

  const fallback =
    options.fallback;

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  if (
    typeof value !== "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${options.label} must be a string.`
    );
  }

  const normalisedValue =
    value.trim();

  if (
    !options.supportedValues.includes(
      normalisedValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Unsupported ${options.label}: ${normalisedValue}.`
    );
  }

  return normalisedValue;
}

function normaliseElevationBoundary(
  value,
  fallback,
  label
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const numericValue =
    Number(
      value
    );

  if (
    Number.isNaN(
      numericValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${label} must be numeric.`
    );
  }

  return numericValue;
}
