// scripts/foundry/levelSupportCompatibility.js
// Purpose: Normalize provider level documents into stable elevation metadata.

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  readObjectPropertySafely
} from "./documentPropertyAccess.js";

import {
  normaliseOptionalElevationBoundary as normaliseElevationBoundary
} from "../spatial/elevationBoundaryNormalisation.js";

/**
 * Create a stable level id from an elevation band when provider records have
 * no useful identifier.
 *
 * @param {number|null} bottom - Bottom elevation.
 * @param {number|null} top - Top elevation.
 * @returns {string|null} Band id or null.
 */
export function createElevationBandLevelId(
  bottom,
  top
) {
  const resolvedBottom =
    firstElevationNumber(
      bottom
    );

  const resolvedTop =
    firstElevationNumber(
      top,
      bottom
    );

  if (
    resolvedBottom ===
      null ||
    resolvedTop ===
      null
  ) {
    return null;
  }

  return `${resolvedBottom}:${resolvedTop}`;
}

/**
 * Decide whether an elevation-band id is more stable than a provider label.
 *
 * theripper93's Levels UI may expose several rows all named "Level". In that
 * shape the visible elevation band is the actual unique level identity.
 *
 * @param {string|null} candidateId - Candidate provider id or label.
 * @param {string|null} bandId - Derived elevation-band id.
 * @returns {boolean} True when the band id should be used.
 */
export function shouldPreferElevationBandLevelId(
  candidateId,
  bandId
) {
  if (!bandId) {
    return false;
  }

  if (!candidateId) {
    return true;
  }

  const normalised =
    candidateId
      .trim()
      .toLowerCase();

  return normalised ===
    "level" ||
    normalised ===
    "levels" ||
    normalised ===
    "scene level" ||
    normalised ===
    "scene-level" ||
    normalised ===
    "new level";
}

/**
 * Format an inferred elevation band for display.
 *
 * @param {object} band - Elevation band.
 * @returns {string} Display label.
 */
export function formatElevationBandLabel(
  band
) {
  if (
    band.bottom === band.top
  ) {
    return `Elevation ${band.bottom}`;
  }

  return `Elevation ${band.bottom} to ${band.top}`;
}

/**
 * Freeze a level-option collection with Base Level present first.
 *
 * @param {Iterable<object>} options - Candidate level options.
 * @returns {readonly Readonly<object>[]} Frozen level options.
 */
export function freezeLevelOptions(
  options
) {
  const byKey =
    new Map();

  const baseOption =
    createBaseLevelOption();

  byKey.set(
    `${baseOption.provider}:${baseOption.levelId}`,
    baseOption
  );

  for (
    const option of
    iterateCollectionValues(
      options
    )
  ) {
    const normalisedOption =
      normaliseLevelOption(
        option,
        null
      );

    if (!normalisedOption) {
      continue;
    }

    const key =
      `${normalisedOption.provider}:${normalisedOption.levelId}`;

    if (
      !byKey.has(
        key
      )
    ) {
      byKey.set(
        key,
        normalisedOption
      );
    }
  }

  return Object.freeze(
    Array.from(
      byKey.values()
    )
  );
}

/**
 * Collect level options from several possible Foundry or module shapes.
 *
 * @param {unknown[]} sources - Candidate level collections.
 * @param {string} provider - Provider assigned to options without one.
 * @returns {object[]} Normalised level options.
 */
export function collectLevelOptions(
  sources,
  provider
) {
  const options =
    [];

  for (
    const source of
    sources
  ) {
    for (
      const value of
      iterateCollectionValues(
        source
      )
    ) {
      const option =
        normaliseLevelOption(
          value,
          provider
        );

      if (option) {
        options.push(
          option
        );
      }
    }
  }

  return options;
}

/**
 * Iterate arrays, Maps, Foundry Collections, object values, and single objects.
 *
 * @param {unknown} value - Candidate collection.
 * @returns {unknown[]} Candidate entries.
 */
export function iterateCollectionValues(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return [];
  }

  if (
    typeof value === "string"
  ) {
    const parsedValue =
      tryParseJsonLevelCollection(
        value
      );

    if (
      parsedValue !== null
    ) {
      return iterateCollectionValues(
        parsedValue
      );
    }

    return [
      value
    ];
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return value;
  }

  if (
    value instanceof Map
  ) {
    return Array.from(
      value.values()
    );
  }

  if (
    typeof value?.values === "function"
  ) {
    try {
      return Array.from(
        value.values()
      );
    } catch (error) {
      logDebug(
        `${MODULE_TITLE} | Could not iterate level collection values.`,
        error
      );
    }
  }

  if (
    typeof value === "object"
  ) {
    const nestedCollections =
      [
        value.contents,
        value.collection,
        value.levels,
        value.sceneLevels,
        value.scenelevels,
        value.scene_levels,
        value.levelOptions,
        value.options,
        value.regions,
        value.children
      ];

    for (
      const nestedCollection of
      nestedCollections
    ) {
      const nestedValues =
        iterateCollectionValues(
          nestedCollection
        );

      if (
        nestedValues.length >
          0
      ) {
        return nestedValues;
      }
    }

    return Object.values(
      value
    );
  }

  return [
    value
  ];
}

/**
 * Normalise one level-like object to the plain Ambient Critters level shape.
 *
 * @param {unknown} candidate - Candidate level descriptor.
 * @param {string|null} providerFallback - Provider fallback.
 * @returns {Readonly<object>|null} Level option or null.
 */
export function normaliseLevelOption(
  candidate,
  providerFallback
) {
  if (
    candidate === null ||
    candidate === undefined ||
    candidate === ""
  ) {
    return null;
  }

  if (
    typeof candidate === "string"
  ) {
    const id =
      normaliseOptionalString(
        candidate
      );

    if (!id) {
      return null;
    }

    const provider =
      normaliseLevelProviderValue(
        providerFallback
      );

    return Object.freeze({
      provider,
      levelProvider:
        provider,
      levelId:
        id,
      levelLabel:
        id,
      elevationBand:
        createBasePointElevationBand(),
      levelSource:
        "string"
    });
  }

  if (
    typeof candidate !== "object"
  ) {
    return null;
  }

  const descriptor =
    resolveDocumentLike(
      candidate
    ) ??
    candidate;

  const explicitBand =
    readDocumentField(
      descriptor,
      [
        "elevationBand",
        "elevation"
      ]
    );

  const bottom =
    firstElevationNumber(
      explicitBand?.bottom,
      explicitBand?.minimum,
      explicitBand?.min,
      readDocumentField(
        descriptor,
        [
          "bottom",
          "elevationBottom",
          "rangeBottom",
          "minimum",
          "min",
          "elevation",
          "elevationMin",
          "minElevation"
        ]
      )
    );

  const top =
    firstElevationNumber(
      explicitBand?.top,
      explicitBand?.maximum,
      explicitBand?.max,
      readDocumentField(
        descriptor,
        [
          "top",
          "elevationTop",
          "rangeTop",
          "maximum",
          "max",
          "elevationMax",
          "maxElevation"
        ]
      )
    );

  const bandId =
    createElevationBandLevelId(
      bottom,
      top
    );

  const rawId =
    normaliseOptionalString(
      readDocumentField(
        descriptor,
        [
          "id",
          "_id",
          "levelId",
          "value",
          "key",
          "name",
          "label"
        ]
      )
    );

  const id =
    shouldPreferElevationBandLevelId(
      rawId,
      bandId
    )
      ? bandId
      : rawId;

  if (!id) {
    return null;
  }

  const rawLabel =
    normaliseOptionalString(
      readDocumentField(
        descriptor,
        [
          "label",
          "name",
          "title",
          "text"
        ]
      )
    );

  const resolvedBand =
    freezeElevationBand(
      bottom ??
        0,
      top ??
        bottom ??
        0
    );

  const label =
    shouldPreferElevationBandLevelId(
      rawLabel,
      bandId
    )
      ? formatElevationBandLabel(
          resolvedBand
        )
      : (
        rawLabel ??
        id
      );

  const provider =
    normaliseLevelProviderValue(
      readDocumentField(
        descriptor,
        [
          "provider",
          "levelProvider"
        ]
      ) ??
      providerFallback
    );

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      id,
    levelLabel:
      label,
    elevationBand:
      resolvedBand,
    levelSource:
      normaliseOptionalString(
        readDocumentField(
          descriptor,
          [
            "levelSource",
            "source"
          ]
        )
      ) ??
      (
        bandId
          ? "provider-elevation-band"
          : "provider"
      )
  });
}

/**
 * Create the unbounded Base Level option.
 *
 * @returns {Readonly<object>} Base Level option.
 */
export function createBaseLevelOption() {
  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      createBasePointElevationBand(),
    levelSource:
      "base"
  });
}

/**
 * Create Base Level metadata with a diagnostic source reason.
 *
 * @param {string} levelSource - Diagnostic source reason.
 * @returns {Readonly<object>} Base Level metadata.
 */
export function createBaseLevelMetadata(
  levelSource
) {
  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      createBasePointElevationBand(),
    levelSource:
      normaliseOptionalString(
        levelSource
      ) ??
      "base"
  });
}

/**
 * Create the Base elevation point used by interaction fallbacks.
 *
 * @returns {Readonly<{bottom:number,top:number}>} Point elevation 0 band.
 */
export function createBasePointElevationBand() {
  return freezeElevationBand(
    0,
    0
  );
}

/**
 * Resolve the Levels inRange helper without depending on the module at import
 * time.
 *
 * @returns {Function|null} Range helper or null.
 */
export function resolveLevelsInRangeHelper() {
  const configHelper =
    globalThis.CONFIG?.Levels?.helpers?.inRange;

  if (
    typeof configHelper ===
      "function"
  ) {
    return (document, elevation) =>
      configHelper.call(
        globalThis.CONFIG.Levels.helpers,
        document,
        elevation
      );
  }

  const apiHelper =
    globalThis.LevelsAPI?.inRange ??
    globalThis.Levels?.API?.inRange ??
    globalThis.Levels?.api?.inRange;

  if (
    typeof apiHelper ===
      "function"
  ) {
    return (document, elevation) =>
      apiHelper.call(
        globalThis.LevelsAPI ??
        globalThis.Levels?.API ??
        globalThis.Levels?.api,
        document,
        elevation
      );
  }

  return null;
}

/**
 * Create finite elevation samples for a provider point-in-document range test.
 *
 * @param {object|null} elevationBand - Candidate elevation band.
 * @returns {number[]} Finite sample elevations.
 */
export function createElevationBandTestSamples(
  elevationBand
) {
  const band =
    elevationBand &&
    typeof elevationBand === "object"
      ? freezeElevationBand(
          elevationBand.bottom,
          elevationBand.top
        )
      : createBasePointElevationBand();

  const samples =
    [];

  if (
    Number.isFinite(
      band.bottom
    )
  ) {
    samples.push(
      band.bottom
    );
  }

  if (
    Number.isFinite(
      band.top
    ) &&
    band.top !==
      band.bottom
  ) {
    samples.push(
      band.top
    );
  }

  const midpoint =
    (band.bottom +
      band.top) /
    2;

  if (
    Number.isFinite(
      midpoint
    ) &&
    !samples.includes(
      midpoint
    )
  ) {
    samples.push(
      midpoint
    );
  }

  return samples;
}

/**
 * Resolve a document-like object from a document or placeable object.
 *
 * @param {unknown} value - Candidate document or placeable.
 * @returns {object|null} Document-like object or null.
 */
export function resolveDocumentLike(
  value
) {
  if (
    value?.document &&
    typeof value.document === "object"
  ) {
    return value.document;
  }

  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
  ) {
    return value;
  }

  return null;
}

/**
 * Read one document flag from getFlag() or serialised flag data.
 *
 * @param {object|null} documentLike - Candidate document.
 * @param {string} namespace - Flag namespace.
 * @param {string} key - Flag key.
 * @returns {unknown} Flag value or undefined.
 */
export function readDocumentFlag(
  documentLike,
  namespace,
  key
) {
  const document =
    resolveDocumentLike(
      documentLike
    );

  if (!document) {
    return undefined;
  }

  const rawValue =
    readDocumentFlagFromSources(
      document,
      namespace,
      key
    );

  if (
    rawValue !==
      undefined
  ) {
    return rawValue;
  }

  if (
    typeof document.getFlag === "function" &&
    shouldAttemptDocumentGetFlag(
      namespace
    )
  ) {
    try {
      const value =
        document.getFlag(
          namespace,
          key
        );

      if (
        value !==
          undefined
      ) {
        return value;
      }
    } catch (error) {
      if (
        !isBenignDocumentFlagReadError(
          error
        )
      ) {
        logDebug(
          `${MODULE_TITLE} | Could not read document flag ${namespace}.${key}.`,
          error
        );
      }
    }
  }

  return undefined;
}

/**
 * Read a field from direct, source, serialised, and proxy document shapes.
 *
 * @param {object|null} documentLike - Candidate document.
 * @param {string[]} keys - Candidate field keys.
 * @returns {unknown} First present value or undefined.
 */
export function readDocumentField(
  documentLike,
  keys
) {
  const document =
    resolveDocumentLike(
      documentLike
    );

  if (!document) {
    return undefined;
  }

  for (
    const source of
    createDocumentSources(
      document
    )
  ) {
    if (
      !source ||
      typeof source !== "object"
    ) {
      continue;
    }

    for (
      const key of
      keys
    ) {
      const value =
        readObjectPropertySafely(
          source,
          key
        );

      if (
        value !==
          undefined
      ) {
        return value;
      }
    }
  }

  return undefined;
}

/**
 * Create read sources for a generic Foundry document-like object.
 *
 * @param {object} documentLike - Candidate document.
 * @returns {object[]} Candidate source objects.
 */
export function createDocumentSources(
  documentLike
) {
  const sources =
    [
      documentLike,
      documentLike._source,
      documentLike.source,
      documentLike.data,
      documentLike.system
    ];

  const serialised =
    safeToObject(
      documentLike
    );

  if (serialised) {
    sources.push(
      serialised
    );
  }

  return sources;
}

/**
 * Safely serialise a Foundry document-like object.
 *
 * @param {object|null} value - Candidate document.
 * @returns {object|null} Plain-ish serialised object or null.
 */
export function safeToObject(
  value
) {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return null;
  }

  if (
    typeof value.toObject === "function"
  ) {
    try {
      return value.toObject(
        false
      );
    } catch (firstError) {
      try {
        return value.toObject();
      } catch (secondError) {
        logDebug(
          `${MODULE_TITLE} | Could not serialise a document while resolving compatibility data.`,
          firstError,
          secondError
        );
      }
    }
  }

  if (
    typeof value.toJSON === "function"
  ) {
    try {
      return value.toJSON();
    } catch (error) {
      logDebug(
        `${MODULE_TITLE} | Could not JSON-serialise a document while resolving compatibility data.`,
        error
      );
    }
  }

  return null;
}

/**
 * Resolve a Scene-like owner for a Region/Wall/Token document.
 *
 * @param {object|null} documentLike - Candidate embedded document.
 * @returns {object|null} Scene document or null.
 */
export function resolveSceneForDocumentLike(
  documentLike
) {
  const document =
    resolveDocumentLike(
      documentLike
    );

  if (!document) {
    return globalThis.canvas?.scene ??
      null;
  }

  const candidates = [
    document.parent,
    document.scene,
    document.collection?.document,
    document.collection?.parent,
    document._parent,
    document.document?.parent,
    globalThis.canvas?.scene
  ];

  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate === "object"
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Read an identifier from a nested provider level object.
 *
 * @param {unknown} value - Candidate provider level value.
 * @returns {string|null} Level identifier or null.
 */
export function readLevelIdentifierFromValue(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  if (
    typeof value === "string"
  ) {
    return normaliseOptionalString(
      value
    );
  }

  if (
    typeof value !== "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  return normaliseOptionalString(
    readObjectPropertySafely(
      value,
      "levelId"
    ) ??
    readObjectPropertySafely(
      value,
      "id"
    ) ??
    readObjectPropertySafely(
      value,
      "_id"
    ) ??
    readObjectPropertySafely(
      value,
      "value"
    ) ??
    readObjectPropertySafely(
      value,
      "key"
    ) ??
    readObjectPropertySafely(
      value,
      "name"
    ) ??
    readObjectPropertySafely(
      value,
      "label"
    )
  );
}

/**
 * Normalise a level lookup identifier.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Normalised lookup text or null.
 */
export function normaliseLevelLookupText(
  value
) {
  const text =
    normaliseOptionalString(
      value
    );

  return text
    ? text.toLowerCase()
    : null;
}

/**
 * Resolve a generic elevation-band shaped object from a document.
 *
 * @param {object|null} documentLike - Candidate document.
 * @returns {Readonly<{bottom:number,top:number}>|null} Elevation band or null.
 */
export function resolveDocumentElevationBand(
  documentLike
) {
  const document =
    resolveDocumentLike(
      documentLike
    );

  if (!document) {
    return null;
  }

  for (
    const source of
    createDocumentSources(
      document
    )
  ) {
    const explicitBand =
      normaliseElevationBandCandidate(
        readObjectPropertySafely(
          source,
          "elevationBand"
        ) ??
        readObjectPropertySafely(
          source,
          "elevationRange"
        ) ??
        readObjectPropertySafely(
          source,
          "range"
        ) ??
        readObjectPropertySafely(
          source,
          "levelRange"
        )
      );

    if (explicitBand) {
      return explicitBand;
    }

    const elevationValue =
      readObjectPropertySafely(
        source,
        "elevation"
      );

    const nestedElevationBand =
      normaliseElevationBandCandidate(
        elevationValue
      );

    if (nestedElevationBand) {
      return nestedElevationBand;
    }

    const bottom =
      firstElevationNumber(
        readObjectPropertySafely(
          source,
          "rangeBottom"
        ),
        readObjectPropertySafely(
          source,
          "bottom"
        ),
        readObjectPropertySafely(
          source,
          "elevationBottom"
        ),
        readObjectPropertySafely(
          source,
          "elevationMin"
        ),
        readObjectPropertySafely(
          source,
          "minElevation"
        ),
        readObjectPropertySafely(
          source,
          "minimum"
        ),
        readObjectPropertySafely(
          source,
          "min"
        ),
        readObjectPropertySafely(
          source,
          "lower"
        ),
        elevationValue
      );

    const top =
      firstElevationNumber(
        readObjectPropertySafely(
          source,
          "rangeTop"
        ),
        readObjectPropertySafely(
          source,
          "top"
        ),
        readObjectPropertySafely(
          source,
          "elevationTop"
        ),
        readObjectPropertySafely(
          source,
          "elevationMax"
        ),
        readObjectPropertySafely(
          source,
          "maxElevation"
        ),
        readObjectPropertySafely(
          source,
          "maximum"
        ),
        readObjectPropertySafely(
          source,
          "max"
        ),
        readObjectPropertySafely(
          source,
          "upper"
        )
      );

    const height =
      firstElevationNumber(
        readObjectPropertySafely(
          source,
          "height"
        ),
        readObjectPropertySafely(
          source,
          "elevationHeight"
        ),
        readObjectPropertySafely(
          source,
          "rangeHeight"
        )
      );

    const derivedBand =
      createElevationBandFromBoundaries({
        bottom,
        top,
        height
      });

    if (derivedBand) {
      return derivedBand;
    }
  }

  return null;
}

/**
 * Normalise a nested elevation-band object.
 *
 * @param {unknown} value - Candidate elevation-band object.
 * @returns {Readonly<{bottom:number,top:number}>|null} Elevation band or null.
 */
export function normaliseElevationBandCandidate(
  value
) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  const bottom =
    firstElevationNumber(
      readObjectPropertySafely(
        value,
        "bottom"
      ),
      readObjectPropertySafely(
        value,
        "rangeBottom"
      ),
      readObjectPropertySafely(
        value,
        "elevationBottom"
      ),
      readObjectPropertySafely(
        value,
        "elevationMin"
      ),
      readObjectPropertySafely(
        value,
        "minElevation"
      ),
      readObjectPropertySafely(
        value,
        "minimum"
      ),
      readObjectPropertySafely(
        value,
        "min"
      ),
      readObjectPropertySafely(
        value,
        "lower"
      )
    );

  const top =
    firstElevationNumber(
      readObjectPropertySafely(
        value,
        "top"
      ),
      readObjectPropertySafely(
        value,
        "rangeTop"
      ),
      readObjectPropertySafely(
        value,
        "elevationTop"
      ),
      readObjectPropertySafely(
        value,
        "elevationMax"
      ),
      readObjectPropertySafely(
        value,
        "maxElevation"
      ),
      readObjectPropertySafely(
        value,
        "maximum"
      ),
      readObjectPropertySafely(
        value,
        "max"
      ),
      readObjectPropertySafely(
        value,
        "upper"
      )
    );

  const height =
    firstElevationNumber(
      readObjectPropertySafely(
        value,
        "height"
      ),
      readObjectPropertySafely(
        value,
        "elevationHeight"
      ),
      readObjectPropertySafely(
        value,
        "rangeHeight"
      )
    );

  return createElevationBandFromBoundaries({
    bottom,
    top,
    height
  });
}

/**
 * Return the first valid elevation number, including infinities.
 *
 * @param {...unknown} values - Candidate elevation values.
 * @returns {number|null} Numeric elevation or null.
 */
export function firstElevationNumber(
  ...values
) {
  for (
    const value of
    values
  ) {
    const numericValue =
      normaliseElevationBoundary(
        value
      );

    if (
      numericValue !== null
    ) {
      return numericValue;
    }
  }

  return null;
}

/**
 * Freeze a normalised elevation band.
 *
 * @param {unknown} bottom - Bottom boundary.
 * @param {unknown} top - Top boundary.
 * @returns {Readonly<{bottom:number,top:number}>} Elevation band.
 */
export function freezeElevationBand(
  bottom,
  top
) {
  const normalisedBottom =
    normaliseElevationBoundary(
      bottom
    ) ??
    0;

  const normalisedTop =
    normaliseElevationBoundary(
      top
    ) ??
    normalisedBottom;

  return Object.freeze({
    bottom:
      Math.min(
        normalisedBottom,
        normalisedTop
      ),
    top:
      Math.max(
        normalisedBottom,
        normalisedTop
      )
  });
}

/**
 * Normalise one optional string.
 *
 * @param {unknown} value - Candidate string.
 * @returns {string|null} Trimmed string or null.
 */
export function normaliseOptionalString(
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

/**
 * Normalise one level-provider identifier.
 *
 * @param {unknown} value - Candidate provider.
 * @returns {string} Supported provider identifier.
 */
export function normaliseLevelProviderValue(
  value
) {
  const provider =
    normaliseOptionalString(
      value
    );

  return Object.values(
    CRITTER_LEVEL_PROVIDERS
  ).includes(
    provider
  )
    ? provider
    : CRITTER_LEVEL_PROVIDERS.BASE;
}

/**
 * Parse a JSON-encoded level collection when a provider stores one as text.
 *
 * @param {string} value - Candidate JSON string.
 * @returns {unknown|null} Parsed collection or null.
 */
function tryParseJsonLevelCollection(
  value
) {
  const text =
    value.trim();

  if (
    !text.startsWith("[") &&
    !text.startsWith("{")
  ) {
    return null;
  }

  try {
    return JSON.parse(
      text
    );
  } catch (error) {
    logDebug(
      `${MODULE_TITLE} | Could not parse a JSON level collection.`,
      error
    );
  }

  return null;
}

/**
 * Read one document flag from raw serialised flag data.
 *
 * This deliberately runs before Foundry's getFlag() helper. Optional
 * integration namespaces such as wall-height and legacy wallHeight may not be
 * registered for every world or document type. Raw persisted flag data is safe
 * to inspect without asking Foundry to validate that scope first.
 *
 * @param {object} document - Resolved document-like object.
 * @param {string} namespace - Flag namespace.
 * @param {string} key - Flag key.
 * @returns {unknown} Flag value or undefined.
 */
function readDocumentFlagFromSources(
  document,
  namespace,
  key
) {
  for (
    const source of
    createDocumentSources(
      document
    )
  ) {
    const flags =
      readObjectPropertySafely(
        source,
        "flags"
      );

    if (
      !flags ||
      typeof flags !== "object"
    ) {
      continue;
    }

    const namespaceFlags =
      readObjectPropertySafely(
        flags,
        namespace
      );

    if (
      namespaceFlags &&
      typeof namespaceFlags === "object"
    ) {
      const value =
        readObjectPropertySafely(
          namespaceFlags,
          key
        );

      if (
        value !==
          undefined
      ) {
        return value;
      }
    }
  }

  return undefined;
}

/**
 * Decide whether it is safe and useful to call Document#getFlag().
 *
 * Foundry validates flag scopes when getFlag() is called. That is useful for
 * module-owned flags, but noisy for optional compatibility probes. Legacy or
 * inactive scopes are still read from raw serialised data by
 * readDocumentFlagFromSources().
 *
 * @param {string} namespace - Candidate flag namespace.
 * @returns {boolean} True when getFlag() should be attempted.
 */
function shouldAttemptDocumentGetFlag(
  namespace
) {
  const scope =
    normaliseOptionalString(
      namespace
    );

  if (!scope) {
    return false;
  }

  if (
    scope === MODULE_ID ||
    scope === globalThis.game?.system?.id
  ) {
    return true;
  }

  const moduleRecord =
    globalThis.game?.modules?.get?.(
      scope
    );

  return Boolean(
    moduleRecord?.active
  );
}

/**
 * Return whether a getFlag() failure is an expected optional-scope miss.
 *
 * @param {unknown} error - Caught getFlag() error.
 * @returns {boolean} True when the error should be silent.
 */
function isBenignDocumentFlagReadError(
  error
) {
  const message =
    String(
      error?.message ??
        error ??
        ""
    );

  return (
    message.includes(
      "Flag scope"
    ) &&
    (
      message.includes(
        "not valid"
      ) ||
      message.includes(
        "not currently active"
      )
    )
  );
}

/**
 * Create an elevation band from bottom/top/height values.
 *
 * @param {object} options - Boundary values.
 * @returns {Readonly<{bottom:number,top:number}>|null} Elevation band or null.
 */
function createElevationBandFromBoundaries({
  bottom,
  top,
  height
}) {
  if (
    bottom === null &&
    top === null
  ) {
    return null;
  }

  const resolvedBottom =
    bottom ??
    (
      top !== null &&
      Number.isFinite(
        height
      )
        ? top - height
        : top
    );

  const resolvedTop =
    top ??
    (
      bottom !== null &&
      Number.isFinite(
        height
      )
        ? bottom + height
        : bottom
    );

  return freezeElevationBand(
    resolvedBottom,
    resolvedTop
  );
}
