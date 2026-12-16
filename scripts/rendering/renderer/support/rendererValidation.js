// scripts/rendering/renderer/support/rendererValidation.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  CRITTER_RENDER_DEPTH_BANDS,
  CRITTER_RENDER_LAYER_MODES,
  DEFAULT_CRITTER_LEVEL_ELEVATION_BAND,
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX,
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  getCritterType
} from "../../../critters/registry/critterTypeRegistry.js";

import {
  normaliseOptionalIdentifier,
  normaliseRequiredIdentifier
} from "./rendererNumberUtils.js";

/**
 * Validate the minimum runtime shape used by the renderer.
 *
 * @param {object} runtime - Candidate runtime.
 */
export function validateRuntime(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object" ||
    !Array.isArray(
      runtime.critters
    ) ||
    !Array.isArray(
      runtime.trails
    ) ||
    !(
      runtime.frames instanceof
      Map
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A valid Ambient Critters runtime is required.`
    );
  }
}


/**
 * Validate the loaded populated frame array.
 *
 * @param {object[]} frames - Candidate frame textures.
 * @param {object} preset - Active preset.
 */
export function validateFrames(
  frames,
  preset
) {
  const frameCount =
    Number(
      preset?.frameCount
    );

  if (
    !Array.isArray(
      frames
    ) ||
    !Number.isInteger(
      frameCount
    ) ||
    frameCount <= 0 ||
    frames.length <
      frameCount
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${String(preset?.id)}" requires ${String(frameCount)} populated frame textures.`
    );
  }

  for (
    let index = 0;
    index < frameCount;
    index += 1
  ) {
    if (!frames[index]) {
      throw new Error(
        `${MODULE_TITLE} | Preset "${String(preset.id)}" is missing frame ${index}.`
      );
    }
  }
}


/**
 * Validate the Scene/type-resolved requested population.
 *
 * Zero is accepted defensively, although enabled Scene intensity mappings are
 * normally positive. The renderer does not apply a global minimum or choose a
 * preset-owned fallback count.
 *
 * @param {unknown} value - Requested population.
 * @returns {number} Non-negative integer population.
 */
export function normaliseRequestedPopulation(
  value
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
      `${MODULE_TITLE} | requestedPopulation must be a non-negative integer.`
    );
  }

  return numericValue;
}


/**
 * Validate one positive population ceiling.
 *
 * @param {unknown} value - Candidate ceiling.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number} Positive integer ceiling.
 */
export function normalisePositivePopulationLimit(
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
    numericValue <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive integer.`
    );
  }

  return numericValue;
}


/**
 * Resolve and validate the CritterType associated with one preset.
 *
 * @param {object} preset - Candidate registered preset.
 * @returns {import("../../../critters/base/CritterType.js").CritterType} Critter type.
 */
export function resolveAndValidateCritterType(
  preset
) {
  if (
    !preset ||
    typeof preset !==
      "object" ||
    Array.isArray(
      preset
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A valid critter preset is required.`
    );
  }

  const typeId =
    normaliseRequiredIdentifier(
      preset.typeId,
      "preset.typeId"
    );

  const critterType =
    getCritterType(
      typeId
    );

  critterType.validatePreset(
    preset
  );

  return critterType;
}


/**
 * Resolve the stable population identifier for one preset.
 *
 * Current ant presets use their preset ID as their population ID. Future
 * composite visual presets may share one populationId while retaining distinct
 * texture or appearance preset IDs.
 *
 * @param {object} preset - Active preset.
 * @returns {string} Stable population identifier.
 */
export function resolvePresetPopulationId(
  preset
) {
  return normaliseOptionalIdentifier(
    preset?.populationId
  ) ??
  normaliseRequiredIdentifier(
    preset?.id,
    "preset.id"
  );
}

/**
 * Resolve the stable identifier for one Scene population entry.
 *
 * Multi-population Scenes must not key critters only by preset ID. Two entries
 * may deliberately use the same preset with different Region tags, elevations,
 * ecology state. The population entry ID therefore wins
 * whenever it is available.
 *
 * @param {object|null} population - Scene population entry or runtime population.
 * @param {string|null} [fallback=null] - Optional fallback identifier.
 * @returns {string|null} Stable population entry identifier or null.
 */
export function resolvePopulationEntryId(
  population,
  fallback = null
) {
  return normaliseOptionalIdentifier(
    population?.populationId
  ) ??
  normaliseOptionalIdentifier(
    population?.id
  ) ??
  normaliseOptionalIdentifier(
    population?.entryId
  ) ??
  normaliseOptionalIdentifier(
    population?.configuration?.populationId
  ) ??
  normaliseOptionalIdentifier(
    population?.configuration?.id
  ) ??
  normaliseOptionalIdentifier(
    fallback
  );
}

/**
 * Resolve the population ID that should be stamped onto rendered state.
 *
 * @param {object} options - Population identity options.
 * @returns {string} Stable rendered population identifier.
 */
export function resolveRenderedPopulationId({
  preset,
  population = null,
  environment = null
}) {
  const populationId =
    resolvePopulationEntryId(
      population,
      resolvePopulationEntryId(
        environment,
        null
      )
    );

  if (populationId) {
    return populationId;
  }

  if (
    preset &&
    typeof preset ===
      "object"
  ) {
    return resolvePresetPopulationId(
      preset
    );
  }

  return "active-population";
}


/**
 * Create one stable deterministic critter ID.
 *
 * @param {object} preset - Active critter preset.
 * @param {number} index - Stable population index.
 * @param {object|null} [population=null] - Optional Scene population entry.
 * @returns {string} Stable critter identifier.
 */
export function createCritterId(
  preset,
  index,
  population = null
) {
  return `${resolveRenderedPopulationId({ preset, population })}-${index}`;
}

/**
 * Normalise a renderer layer mode.
 *
 * @param {unknown} value - Candidate layer mode.
 * @param {string} [fallback=DEFAULT_CRITTER_RENDER_LAYER_MODE] - Fallback.
 * @returns {string} Supported render layer mode.
 */
export function normaliseRendererRenderLayerMode(
  value,
  fallback = DEFAULT_CRITTER_RENDER_LAYER_MODE
) {
  return normaliseIdentifierFromAllowedValues({
    value,
    fallback,
    allowedValues:
      Object.values(
        CRITTER_RENDER_LAYER_MODES
      ),
    contextLabel:
      "renderer render layer mode"
  });
}

/**
 * Normalise a renderer depth band.
 *
 * @param {unknown} value - Candidate depth band.
 * @param {string} [fallback=DEFAULT_CRITTER_RENDER_DEPTH_BAND] - Fallback.
 * @returns {string} Supported render depth band.
 */
export function normaliseRendererRenderDepthBand(
  value,
  fallback = DEFAULT_CRITTER_RENDER_DEPTH_BAND
) {
  return normaliseIdentifierFromAllowedValues({
    value,
    fallback,
    allowedValues:
      Object.values(
        CRITTER_RENDER_DEPTH_BANDS
      ),
    contextLabel:
      "renderer render depth band"
  });
}

/**
 * Normalise a renderer z-index/depth value.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} [fallback=DEFAULT_CRITTER_RENDER_Z_INDEX] - Fallback.
 * @returns {number} Finite z-index.
 */
export function normaliseRendererZIndex(
  value,
  fallback = DEFAULT_CRITTER_RENDER_Z_INDEX
) {
  const candidate =
    value ??
    fallback;

  const numericValue =
    Number(
      candidate
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : Number(
        fallback
      );
}

/**
 * Normalise one level provider for renderer state.
 *
 * @param {unknown} value - Candidate provider.
 * @param {string} [fallback=CRITTER_LEVEL_PROVIDERS.BASE] - Fallback.
 * @returns {string} Supported provider.
 */
export function normaliseRendererLevelProvider(
  value,
  fallback = CRITTER_LEVEL_PROVIDERS.BASE
) {
  return normaliseIdentifierFromAllowedValues({
    value,
    fallback,
    allowedValues:
      Object.values(
        CRITTER_LEVEL_PROVIDERS
      ),
    contextLabel:
      "renderer level provider"
  });
}

/**
 * Normalise one level identifier for renderer state.
 *
 * @param {unknown} value - Candidate level id.
 * @param {string} [fallback=BASE_CRITTER_LEVEL_ID] - Fallback.
 * @returns {string} Non-empty level id.
 */
export function normaliseRendererLevelId(
  value,
  fallback = BASE_CRITTER_LEVEL_ID
) {
  return normaliseRendererIdentifier(
    value,
    fallback
  );
}

/**
 * Normalise one level label for renderer state.
 *
 * @param {unknown} value - Candidate level label.
 * @param {string} [fallback=BASE_CRITTER_LEVEL_LABEL] - Fallback.
 * @returns {string} Non-empty level label.
 */
export function normaliseRendererLevelLabel(
  value,
  fallback = BASE_CRITTER_LEVEL_LABEL
) {
  return normaliseRendererIdentifier(
    value,
    fallback
  );
}

/**
 * Normalise one elevation band.
 *
 * @param {unknown} value - Candidate elevation band.
 * @param {object} [fallback=DEFAULT_CRITTER_LEVEL_ELEVATION_BAND] - Fallback.
 * @returns {Readonly<object>} Normalised elevation band.
 */
export function normaliseRendererElevationBand(
  value,
  fallback = DEFAULT_CRITTER_LEVEL_ELEVATION_BAND
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : fallback;

  const bottom =
    Number(
      candidate.bottom
    );

  const top =
    Number(
      candidate.top
    );

  if (
    Number.isFinite(
      bottom
    ) &&
    Number.isFinite(
      top
    ) &&
    bottom <=
      top
  ) {
    return Object.freeze({
      bottom,
      top
    });
  }

  return Object.freeze({
    bottom:
      Number(
        fallback.bottom
      ),
    top:
      Number(
        fallback.top
      )
  });
}

/**
 * Normalise renderer-level metadata from a population or critter.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>} Normalised level descriptor.
 */
export function normaliseRendererLevelMetadata(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const provider =
    normaliseRendererLevelProvider(
      candidate.provider ??
      candidate.levelProvider ??
      CRITTER_LEVEL_PROVIDERS.BASE
    );

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseRendererLevelId(
        candidate.levelId
      ),
    levelLabel:
      normaliseRendererLevelLabel(
        candidate.levelLabel
      ),
    elevationBand:
      normaliseRendererElevationBand(
        candidate.elevationBand
      )
  });
}

/**
 * Normalise a visibility boolean used by renderer state.
 *
 * @param {unknown} value - Candidate value.
 * @param {boolean} [fallback=true] - Fallback.
 * @returns {boolean} Boolean value.
 */
export function normaliseRendererBoolean(
  value,
  fallback = true
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return fallback;
  }

  return value ===
    true;
}

/**
 * Normalise a value from a fixed set of supported identifiers.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Supported identifier.
 */
function normaliseIdentifierFromAllowedValues({
  value,
  fallback,
  allowedValues,
  contextLabel
}) {
  const candidate =
    value ??
    fallback;

  if (
    typeof candidate !==
      "string"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const trimmed =
    candidate.trim();

  if (
    allowedValues.includes(
      trimmed
    )
  ) {
    return trimmed;
  }

  if (
    allowedValues.includes(
      fallback
    )
  ) {
    return fallback;
  }

  throw new Error(
    `${MODULE_TITLE} | ${contextLabel} "${String(value)}" is not supported.`
  );
}

/**
 * Normalise a non-empty renderer identifier with fallback.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} fallback - Fallback identifier.
 * @returns {string} Identifier.
 */
function normaliseRendererIdentifier(
  value,
  fallback
) {
  if (
    value ===
      undefined ||
    value ===
      null ||
    value ===
      ""
  ) {
    return fallback;
  }

  if (
    typeof value !==
      "string"
  ) {
    return fallback;
  }

  const trimmed =
    value.trim();

  return trimmed ||
    fallback;
}
