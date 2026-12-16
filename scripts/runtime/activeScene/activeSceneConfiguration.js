// scripts/runtime/activeScene/activeSceneConfiguration.js

/**
 * Purpose
 *
 * This module owns immutable active Scene configuration snapshots for runtime
 * storage. It validates the already-normalised Scene configuration and the
 * selected frozen preset before ActiveSceneRuntimeService stores them, keeping
 * configuration boundary rules separate from singleton mutation and rendering.
 */

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  createPopulationContextSnapshot
} from "./populationDiagnostics.js";

import {
  normaliseOptionalRuntimeIdentifier,
  normaliseRequiredRuntimeIdentifier
} from "../runtimeReferences.js";

/**
 * Create an immutable plain active Scene configuration snapshot.
 *
 * Only supported serialisable fields are retained. Any additional values or
 * document methods on the source object are deliberately discarded.
 *
 * Scale is already normalised and clamped by sceneConfiguration.js before
 * this boundary. Runtime validates that it remains a positive finite number
 * without importing Scene Configuration, because runtime initialisation occurs
 * before preset-dependent Scene Configuration modules are loaded.
 *
 * @param {unknown} configuration - Candidate normalised configuration.
 * @param {object|null} [populationContext=null] - Population context snapshot.
 * @returns {Readonly<object>} Immutable configuration snapshot.
 */
export function createActiveSceneConfigurationSnapshot(
  configuration,
  populationContext = null
) {
  if (
    !configuration ||
    typeof configuration !==
      "object" ||
    Array.isArray(
      configuration
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Active Scene critter configuration must be an object.`
    );
  }

  const populationEntries =
    createActiveScenePopulationEntrySnapshots(
      configuration.populationEntries ??
        configuration.populations ??
        []
    );

  return Object.freeze({
    enabled:
      populationEntries.length >
        0,

    ignoreTimeSensitivity:
      configuration.ignoreTimeSensitivity ===
        true,

    presetId:
      normaliseRequiredRuntimeIdentifier(
        configuration.presetId,
        "Preset"
      ),

    intensity:
      normaliseRequiredRuntimeIdentifier(
        configuration.intensity,
        "Intensity"
      ),

    scale:
      normaliseActiveSceneScale(
        configuration.scale
      ),

    schoolingIntensity:
      normaliseActiveSceneUnitInterval(
        configuration.schoolingIntensity
      ),

    fishOpacity:
      normaliseActiveSceneUnitInterval(
        configuration.fishOpacity,
        1
      ),

    fishDarkness:
      normaliseActiveSceneUnitInterval(
        configuration.fishDarkness,
        0
      ),

    fishTintColor:
      normaliseActiveSceneHexColour(
        configuration.fishTintColor,
        "#6aaec7"
      ),

    fishTintStrength:
      normaliseActiveSceneUnitInterval(
        configuration.fishTintStrength,
        0
      ),

    wallPolicy:
      normaliseActiveSceneWallPolicy(
        configuration.wallPolicy
      ),

    renderOverrideMode:
      normaliseOptionalActiveSceneIdentifier(
        configuration.renderOverrideMode
      ),

    renderLayerMode:
      normaliseOptionalActiveSceneIdentifier(
        configuration.renderLayerMode
      ),

    renderDepthBand:
      normaliseOptionalActiveSceneIdentifier(
        configuration.renderDepthBand
      ),

    renderZIndex:
      normaliseNullableActiveSceneFiniteNumber(
        configuration.renderZIndex
      ),

    levelProviderMode:
      normaliseOptionalActiveSceneIdentifier(
        configuration.levelProviderMode
      ),

    levelSelectionMode:
      normaliseOptionalActiveSceneIdentifier(
        configuration.levelSelectionMode
      ),

    levelId:
      normaliseOptionalActiveSceneIdentifier(
        configuration.levelId
      ),

    critterElevation:
      normaliseActiveSceneCritterElevation(
        configuration.critterElevation
      ),

    confineRegionTags:
      normaliseActiveSceneStringArray(
        configuration.confineRegionTags
      ),

    spawnRegionTags:
      normaliseActiveSceneStringArray(
        configuration.spawnRegionTags
      ),

    excludeRegionTags:
      normaliseActiveSceneStringArray(
        configuration.excludeRegionTags
      ),

    occludedRegionTags:
      normaliseActiveSceneStringArray(
        configuration.occludedRegionTags
      ),

    populationEntries,

    populations:
      populationEntries,

    populationContext:
      populationContext ??
      createPopulationContextSnapshot(
        configuration.populationContext
      )
  });
}

/**
 * Validate one registered preset before storing it in runtime state.
 *
 * @param {unknown} preset - Candidate preset.
 * @param {Readonly<object>} configuration - Active configuration snapshot.
 */
export function validateActivePreset(
  preset,
  configuration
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
      `${MODULE_TITLE} | Active critter preset must be an object.`
    );
  }

  if (
    !Object.isFrozen(
      preset
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Active critter preset must be immutable before it is stored in runtime state.`
    );
  }

  const presetId =
    normaliseRequiredRuntimeIdentifier(
      preset.id,
      "Preset"
    );

  const configuredPresetIds =
    createConfiguredPopulationPresetIdSet(
      configuration
    );

  if (
    configuredPresetIds.size >
      0
  ) {
    if (
      configuredPresetIds.has(
        presetId
      )
    ) {
      return;
    }

    throw new Error(
      `${MODULE_TITLE} | Active preset "${presetId}" does not match any configured Scene population preset: ${Array.from(configuredPresetIds).join(", ")}.`
    );
  }

  if (
    presetId !==
      configuration.presetId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Active preset "${presetId}" does not match Scene configuration preset "${configuration.presetId}".`
    );
  }
}

function createConfiguredPopulationPresetIdSet(
  configuration
) {
  const entries =
    Array.isArray(
      configuration?.populationEntries
    )
      ? configuration.populationEntries
      : [];

  return new Set(
    entries
      .map(
        (entry) =>
          normaliseOptionalActiveSceneIdentifier(
            entry?.presetId
          )
      )
      .filter(
        (presetId) =>
          typeof presetId ===
            "string" &&
          presetId.length >
            0
      )
  );
}

/**
 * Create immutable active Scene population-entry snapshots.
 *
 * @param {unknown} entries - Candidate population entries.
 * @returns {readonly Readonly<object>[]} Population snapshots.
 */
function createActiveScenePopulationEntrySnapshots(
  entries
) {
  if (
    !Array.isArray(
      entries
    )
  ) {
    return Object.freeze([]);
  }

  return Object.freeze(
    entries.map(
      (
        entry,
        index
      ) =>
        createActiveScenePopulationEntrySnapshot(
          entry,
          index
        )
    )
  );
}

/**
 * Create one immutable active Scene population-entry snapshot.
 *
 * @param {object} entry - Normalised population entry.
 * @param {number} index - Entry index.
 * @returns {Readonly<object>} Population snapshot.
 */
function createActiveScenePopulationEntrySnapshot(
  entry,
  index
) {
  if (
    !entry ||
    typeof entry !==
      "object" ||
    Array.isArray(
      entry
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Active Scene population entry ${index + 1} must be an object.`
    );
  }

  const id =
    normaliseRequiredRuntimeIdentifier(
      entry.id ??
        entry.populationId,
      `Population ${index + 1}`
    );

  return Object.freeze({
    id,
    populationId:
      id,
    enabled:
      true,
    presetId:
      normaliseRequiredRuntimeIdentifier(
        entry.presetId,
        `Population ${id} preset`
      ),
    intensity:
      normaliseRequiredRuntimeIdentifier(
        entry.intensity,
        `Population ${id} intensity`
      ),
    scale:
      normaliseActiveSceneScale(
        entry.scale
      ),
    schoolingIntensity:
      normaliseActiveSceneUnitInterval(
        entry.schoolingIntensity
      ),
    spiderHunting: normaliseActiveSceneUnitInterval(entry.spiderHunting, 1),
    fishOpacity:
      normaliseActiveSceneUnitInterval(
        entry.fishOpacity,
        1
      ),
    fishDarkness:
      normaliseActiveSceneUnitInterval(
        entry.fishDarkness,
        0
      ),
    fishTintColor:
      normaliseActiveSceneHexColour(
        entry.fishTintColor,
        "#6aaec7"
      ),
    fishTintStrength:
      normaliseActiveSceneUnitInterval(
        entry.fishTintStrength,
        0
      ),
    wallPolicy:
      normaliseActiveSceneWallPolicy(
        entry.wallPolicy
      ),
    renderOverrideMode:
      normaliseOptionalActiveSceneIdentifier(
        entry.renderOverrideMode
      ),
    renderLayerMode:
      normaliseOptionalActiveSceneIdentifier(
        entry.renderLayerMode
      ),
    renderDepthBand:
      normaliseOptionalActiveSceneIdentifier(
        entry.renderDepthBand
      ),
    renderZIndex:
      normaliseNullableActiveSceneFiniteNumber(
        entry.renderZIndex
      ),
    levelProviderMode:
      normaliseOptionalActiveSceneIdentifier(
        entry.levelProviderMode
      ),
    levelSelectionMode:
      normaliseOptionalActiveSceneIdentifier(
        entry.levelSelectionMode
      ),
    levelId:
      normaliseOptionalActiveSceneIdentifier(
        entry.levelId
      ),
    critterElevation:
      normaliseActiveSceneCritterElevation(
        entry.critterElevation
      ),
    confineRegionTags:
      normaliseActiveSceneStringArray(
        entry.confineRegionTags
      ),
    spawnRegionTags:
      normaliseActiveSceneStringArray(
        entry.spawnRegionTags
      ),
    excludeRegionTags:
      normaliseActiveSceneStringArray(
        entry.excludeRegionTags
      ),

    occludedRegionTags:
      normaliseActiveSceneStringArray(
        entry.occludedRegionTags
      ),
    requestedPopulation:
      normaliseNonNegativeInteger(
        entry.requestedPopulation
      ),
    typeId:
      normaliseOptionalActiveSceneIdentifier(
        entry.typeId ??
          entry.critterTypeId
      ),
    source:
      normaliseOptionalActiveSceneIdentifier(
        entry.source
      )
  });
}

/**
 * Normalise an active Scene string array.
 *
 * @param {unknown} value - Candidate string array.
 * @returns {readonly string[]} Normalised string array.
 */
function normaliseActiveSceneStringArray(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze([]);
  }

  return Object.freeze(
    value
      .filter(
        (entry) =>
          typeof entry ===
            "string" &&
          entry.trim().length >
            0
      )
      .map(
        (entry) =>
          entry.trim()
      )
  );
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value ??
        0
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

/**
 * Normalise an optional active-Scene identifier.
 *
 * Scene Configuration already validates identifiers. This runtime snapshot
 * boundary preserves supported optional fields without reinterpreting them or
 * silently dropping level/render metadata needed by population creation.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseOptionalActiveSceneIdentifier(
  value
) {
  return normaliseOptionalRuntimeIdentifier(
    value
  );
}

/**
 * Normalise an optional finite number for active-Scene snapshots.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Finite number or null.
 */
function normaliseNullableActiveSceneFiniteNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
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
 * Normalise an optional 0..1 active-Scene numeric value.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} [fallback=0] - Fallback value.
 * @returns {number} Clamped unit value.
 */
function normaliseActiveSceneUnitInterval(
  value,
  fallback = 0
) {
  const numericValue =
    Number(
      value ??
        fallback
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return Math.min(
      1,
      Math.max(
        0,
        Number.isFinite(
          Number(
            fallback
          )
        )
          ? Number(
              fallback
            )
          : 0
      )
    );
  }

  return Math.min(
    1,
    Math.max(
      0,
      numericValue
    )
  );
}

/**
 * Normalise an active-Scene CSS hex colour.
 *
 * @param {unknown} value - Candidate colour.
 * @param {string} fallback - Fallback colour.
 * @returns {string} Normalised #rrggbb colour.
 */
function normaliseActiveSceneHexColour(
  value,
  fallback
) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  if (
    typeof candidate !==
      "string"
  ) {
    return fallback;
  }

  const text =
    candidate
      .trim()
      .toLowerCase();

  const shorthand =
    /^#?([0-9a-f]{3})$/u.exec(
      text
    );

  if (shorthand) {
    return `#${shorthand[1]
      .split("")
      .map(
        (
          value
        ) =>
          `${value}${value}`
      )
      .join("")}`;
  }

  const full =
    /^#?([0-9a-f]{6})$/u.exec(
      text
    );

  return full
    ? `#${full[1]}`
    : fallback;
}

/**
 * Normalise the Scene critter elevation carried into renderer creation.
 *
 * Missing or malformed values resolve to Base elevation 0. This fallback never
 * inherits token elevation, viewed level, or a previously selected level.
 *
 * @param {unknown} value - Candidate elevation.
 * @returns {number} Finite critter elevation.
 */
function normaliseActiveSceneCritterElevation(
  value
) {
  const numericValue =
    Number(
      value ??
      0
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : 0;
}

/**
 * Normalise the active Scene-wide critter scale.
 *
 * sceneConfiguration.js owns the canonical default, clamping range, and form
 * coercion. This runtime boundary receives that already normalised value and
 * verifies only the invariant required by rendering: a positive finite
 * multiplier.
 *
 * @param {unknown} value - Candidate Scene multiplier.
 * @returns {number} Positive finite Scene multiplier.
 */
function normaliseActiveSceneScale(
  value
) {
  const numericValue =
    Number(
      value ??
      1
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Active Scene critter scale must be a positive finite number.`
    );
  }

  return numericValue;
}

/**
 * Normalise the active Scene wall policy for runtime storage.
 *
 * @param {unknown} value - Candidate wall policy.
 * @returns {string} Stored wall policy string.
 */
function normaliseActiveSceneWallPolicy(
  value
) {
  return (
    normaliseOptionalRuntimeIdentifier(
      value
    ) ??
    "ignore"
  );
}
