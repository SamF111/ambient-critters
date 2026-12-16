// scripts/api/publicData.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Require a non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable label.
 * @returns {string} Trimmed identifier.
 */
export function requireIdentifier(
  value,
  label
) {
  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  if (!identifier) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} identifier must be a non-empty string.`
    );
  }

  return identifier;
}

/**
 * Normalise an optional non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length > 0
    ? identifier
    : null;
}

/**
 * Resolve the public population ID for one registered preset.
 *
 * Population ID falls back to the preset ID so immutable presets remain
 * readable while registry ownership changes.
 *
 * @param {object|null} preset - Registered preset or null.
 * @returns {string|null} Population ID or null.
 */
export function resolvePresetPopulationId(
  preset
) {
  return normaliseOptionalIdentifier(
    preset?.populationId ??
    preset?.id
  );
}

/**
 * Normalise an optional positive finite number for public diagnostics.
 *
 * Runtime Scene configuration is expected to have already passed through the
 * canonical Scene configuration normaliser. Returning null for an absent or
 * malformed value keeps the public diagnostic snapshot safe without inventing
 * a second fallback policy inside the API layer.
 *
 * @param {unknown} value - Candidate positive number.
 * @returns {number|null} Positive finite number or null.
 */
export function normaliseOptionalPositiveNumber(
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
    return null;
  }

  return numericValue;
}

/**
 * Normalise an optional finite number for public diagnostics.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Finite number or null.
 */
export function normaliseOptionalFiniteNumber(
  value
) {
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
 * Normalise an optional non-negative finite number for public diagnostics.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Non-negative finite number or null.
 */
export function normaliseOptionalNonNegativeNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  )
    ? numericValue
    : null;
}

/**
 * Normalise a non-negative integer for diagnostics.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Safe non-negative integer.
 */
export function normaliseNonNegativeInteger(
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
    return 0;
  }

  return numericValue;
}

/**
 * Create a public rendering-policy snapshot.
 *
 * @param {unknown} rendering - Candidate rendering policy.
 * @returns {object|null} Plain rendering policy or null.
 */
export function createPublicRenderingPolicySnapshot(
  rendering
) {
  if (
    !rendering ||
    typeof rendering !==
      "object" ||
    Array.isArray(
      rendering
    )
  ) {
    return null;
  }

  return {
    layerMode:
      normaliseOptionalIdentifier(
        rendering.layerMode ??
        rendering.renderLayerMode
      ),

    depthBand:
      normaliseOptionalIdentifier(
        rendering.depthBand ??
        rendering.renderDepthBand
      ),

    zIndex:
      normaliseOptionalFiniteNumber(
        rendering.zIndex ??
        rendering.baseZIndex
      ),

    depthOffset:
      normaliseOptionalFiniteNumber(
        rendering.depthOffset
      )
  };
}

/**
 * Normalise one level descriptor for public diagnostics.
 *
 * @param {unknown} level - Candidate level descriptor.
 * @returns {object|null} Plain level descriptor or null.
 */
export function normaliseLevelDescriptorSnapshot(
  level
) {
  if (
    !level ||
    typeof level !==
      "object" ||
    Array.isArray(
      level
    )
  ) {
    return null;
  }

  const levelId =
    normaliseOptionalIdentifier(
      level.levelId ??
      level.id
    );

  const levelLabel =
    normaliseOptionalIdentifier(
      level.levelLabel ??
      level.label ??
      level.name
    );

  const provider =
    normaliseOptionalIdentifier(
      level.provider ??
      level.levelProvider
    );

  if (
    !levelId &&
    !levelLabel &&
    !provider
  ) {
    return null;
  }

  return {
    provider,
    levelProvider:
      provider,
    levelId,
    levelLabel,
    elevationBand:
      normaliseElevationBandSnapshot(
        level.elevationBand
      )
  };
}

/**
 * Normalise an elevation band for diagnostics.
 *
 * @param {unknown} band - Candidate band.
 * @returns {{bottom:number|null,top:number|null}|null} Plain elevation band.
 */
export function normaliseElevationBandSnapshot(
  band
) {
  if (
    !band ||
    typeof band !==
      "object" ||
    Array.isArray(
      band
    )
  ) {
    return null;
  }

  const bottom =
    normaliseOptionalFiniteNumber(
      band.bottom ??
      band.min ??
      band.minimum
    );

  const top =
    normaliseOptionalFiniteNumber(
      band.top ??
      band.max ??
      band.maximum
    );

  if (
    bottom ===
      null &&
    top ===
      null
  ) {
    return null;
  }

  return {
    bottom,
    top
  };
}

/**
 * Deep-clone and freeze plain public data.
 *
 * @param {unknown} value - Plain serialisable value.
 * @returns {unknown} Deeply frozen clone.
 */
export function deepFreezeClone(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object"
  ) {
    return value;
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      value.map(
        deepFreezeClone
      )
    );
  }

  const clone =
    {};

  for (
    const [
      key,
      entry
    ] of Object.entries(
      value
    )
  ) {
    clone[
      key
    ] =
      deepFreezeClone(
        entry
      );
  }

  return Object.freeze(
    clone
  );
}

/**
 * Validate the minimum runtime structure required by the public API.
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
    !(runtime.textures instanceof
      Map) ||
    !(runtime.frames instanceof
      Map) ||
    !runtime.squashing ||
    typeof runtime.squashing !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid Ambient Critters runtime is required.`
    );
  }
}
