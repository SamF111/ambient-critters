// scripts/config/sceneCritterConfiguration.js

import {
  CRITTER_RENDER_OVERRIDE_MODES,
  CRITTER_NATURAL_FOOD_SOURCE_MODES,
  DEFAULT_CRITTER_LEVEL_ID,
  DEFAULT_CRITTER_LEVEL_PROVIDER_MODE,
  DEFAULT_CRITTER_LEVEL_SELECTION_MODE,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE,
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  validateSceneCritterFishDarkness,
  validateSceneCritterFishOpacity,
  validateSceneCritterFishTintColor,
  validateSceneCritterFishTintStrength,
  validateSceneCritterScale,
  validateSceneCritterSchoolingIntensity
} from "./sceneAppearanceConfiguration.js";

import {
  getCritterPreset,
  getCritterTypeForPreset
} from "../critters/registry/critterPresetRegistry.js";

import {
  DEFAULT_SCENE_WALL_POLICY
} from "./wallBehaviourConfiguration.js";

import {
  validateRegionTagListsAreUnique,
  validateSceneUserRegionRoleTags
} from "./sceneRegionRoleConfiguration.js";

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

import {
  readRawSceneCritterConfiguration
} from "./sceneCritterFlagReading.js";

import {
  createSceneCritterPopulationContext
} from "./scenePopulationSize.js";

import {
  doScenePopulationEntriesSupportNaturalFoodSources
} from "./scenePresetCapabilities.js";

import {
  DEFAULT_SCENE_CRITTER_ELEVATION,
  DEFAULT_SCENE_CRITTER_FISH_DARKNESS,
  DEFAULT_SCENE_CRITTER_FISH_OPACITY,
  DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
  DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,
  DEFAULT_SCENE_CRITTER_INTENSITY,
  DEFAULT_SCENE_CRITTER_PRESET_ID,
  DEFAULT_SCENE_CRITTER_SCALE,
  DEFAULT_SCENE_CRITTER_SCHOOLING_INTENSITY,
  DEFAULT_SCENE_IGNORE_TIME_SENSITIVITY,
  MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MAXIMUM_SCENE_CRITTER_FISH_OPACITY,
  MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_SCALE,
  MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MINIMUM_SCENE_CRITTER_FISH_OPACITY,
  MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MINIMUM_SCENE_CRITTER_SCALE,
  MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  NEUTRAL_SCENE_CRITTER_FISH_DARKNESS,
  NEUTRAL_SCENE_CRITTER_FISH_OPACITY,
  NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH,
  SCENE_CONFIGURATION_DEFAULTS,
  SCENE_CRITTER_FISH_DARKNESS_STEP,
  SCENE_CRITTER_FISH_OPACITY_STEP,
  SCENE_CRITTER_FISH_TINT_STRENGTH_STEP,
  SCENE_CRITTER_SCALE_STEP,
  SCENE_CRITTER_SCHOOLING_INTENSITY_STEP
} from "./sceneConfigurationDefaults.js";

import {
  normaliseIdentifierFromValues,
  validateIdentifierFromValues,
  normaliseRequiredIdentifier,
  requirePlainObject,
  areStringArraysEqual
} from "./sceneConfigurationValues.js";

import {
  isSupportedCritterIntensity,
  CRITTER_INTENSITY_ORDER
} from "./sceneIntensityConfiguration.js";

import {
  validateSceneRenderOverrideMode,
  validateSceneRenderLayerMode,
  validateSceneRenderDepthBand,
  validateSceneRenderZIndex
} from "./sceneRenderConfiguration.js";

import {
  resolveRuntimeSceneLevelProviderMode,
  normaliseSceneLevelProviderMode,
  validateSceneLevelProviderMode,
  validateSceneLevelSelectionMode,
  validateSceneLevelId,
  validateSceneCritterElevation
} from "./sceneLevelConfiguration.js";

import {
  normaliseScenePopulationEntries,
  validateScenePopulationEntries,
  arePopulationEntryArraysEqual,
  validateSceneCritterWallPolicy
} from "./scenePopulationConfiguration.js";

export {
  DEFAULT_SCENE_CRITTER_ELEVATION,
  DEFAULT_SCENE_CRITTER_FISH_DARKNESS,
  DEFAULT_SCENE_CRITTER_FISH_OPACITY,
  DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
  DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,
  DEFAULT_SCENE_CRITTER_SCALE,
  DEFAULT_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MAXIMUM_SCENE_CRITTER_FISH_OPACITY,
  MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_SCALE,
  MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MINIMUM_SCENE_CRITTER_FISH_OPACITY,
  MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MINIMUM_SCENE_CRITTER_SCALE,
  MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  NEUTRAL_SCENE_CRITTER_FISH_DARKNESS,
  NEUTRAL_SCENE_CRITTER_FISH_OPACITY,
  NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH,
  SCENE_CONFIGURATION_DEFAULTS,
  SCENE_CRITTER_FISH_DARKNESS_STEP,
  SCENE_CRITTER_FISH_OPACITY_STEP,
  SCENE_CRITTER_FISH_TINT_STRENGTH_STEP,
  SCENE_CRITTER_SCALE_STEP,
  SCENE_CRITTER_SCHOOLING_INTENSITY_STEP
};

export {
  doesSceneUpdateAffectAmbientCritters,
  doesSceneUpdateAffectCritterConfiguration,
  doesSceneUpdateAffectWallPolicy,
  SCENE_CONFIGURATION_FIELD_NAMES,
  SCENE_CONFIGURATION_KEYS,
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_NAMESPACE,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

export {
  createSceneCritterPopulationContext
} from "./scenePopulationSize.js";

export {
  CRITTER_INTENSITY_IDS,
  CRITTER_INTENSITY_ORDER,
  CRITTER_INTENSITY_OPTIONS,
  getCritterIntensityOptions,
  isSupportedCritterIntensity
} from "./sceneIntensityConfiguration.js";

/**
 * Default Scene configuration.
 *
 * Ambient Critters has no separate Scene-wide enabled flag. A Scene is active
 * when at least one population entry is configured, and inactive when the
 * population list is empty.
 *
 * wallPolicy defaults to respecting Scene walls for new population rows.
 *
 * Supported public wall-policy values are "ignore" and "respect".
 */
export const DEFAULT_SCENE_CRITTER_CONFIGURATION =
  Object.freeze({
    enabled:
      false,

    presetId:
      DEFAULT_SCENE_CRITTER_PRESET_ID,

    intensity:
      DEFAULT_SCENE_CRITTER_INTENSITY,

    scale:
      DEFAULT_SCENE_CRITTER_SCALE,

    schoolingIntensity:
      DEFAULT_SCENE_CRITTER_SCHOOLING_INTENSITY,

    fishOpacity:
      NEUTRAL_SCENE_CRITTER_FISH_OPACITY,

    fishDarkness:
      NEUTRAL_SCENE_CRITTER_FISH_DARKNESS,

    fishTintColor:
      DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,

    fishTintStrength:
      NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH,

    wallPolicy:
      DEFAULT_SCENE_WALL_POLICY,

    renderOverrideMode:
      CRITTER_RENDER_OVERRIDE_MODES.PRESET,

    renderLayerMode:
      DEFAULT_CRITTER_RENDER_LAYER_MODE,

    renderDepthBand:
      DEFAULT_CRITTER_RENDER_DEPTH_BAND,

    renderZIndex:
      DEFAULT_CRITTER_RENDER_Z_INDEX,

    levelProviderMode:
      DEFAULT_CRITTER_LEVEL_PROVIDER_MODE,

    levelSelectionMode:
      DEFAULT_CRITTER_LEVEL_SELECTION_MODE,

    levelId:
      DEFAULT_CRITTER_LEVEL_ID,

    critterElevation:
      DEFAULT_SCENE_CRITTER_ELEVATION,

    confineRegionTags:
      Object.freeze([]),

    spawnRegionTags:
      Object.freeze([]),

    excludeRegionTags:
      Object.freeze([]),

    occludedRegionTags:
      Object.freeze([]),

    naturalFoodSourceMode:
      DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE,

    ignoreTimeSensitivity:
      DEFAULT_SCENE_IGNORE_TIME_SENSITIVITY,

    populations:
      Object.freeze([])
  });

/**
 * Read, normalise, validate, and freeze one Scene's Ambient Critters
 * configuration.
 *
 * Missing module flags resolve to DEFAULT_SCENE_CRITTER_CONFIGURATION.
 * Present malformed values throw clear errors rather than silently selecting a
 * different preset, intensity, or wall policy.
 *
 * The selected preset is resolved through the preset registry and validated by
 * its registered CritterType before the configuration is returned.
 *
 * @param {object} scene - Foundry Scene document or Scene-like object.
 * @returns {Readonly<object>} Immutable normalised configuration.
 */
export function getSceneCritterConfiguration(
  scene
) {
  validateSceneObject(
    scene
  );

  const rawConfiguration =
    readRawSceneCritterConfiguration(
      scene
    );

  const configuration =
    normaliseSceneCritterConfiguration(
      rawConfiguration
    );

  validateSceneCritterConfiguration(
    configuration
  );

  return configuration;
}

/**
 * Normalise one raw Scene flag object.
 *
 * Missing values use module defaults. The retired Scene-wide enabled flag is
 * ignored; activity is derived entirely from whether populations are present.
 * Unknown non-empty intensity identifiers, unsupported wall policies, and
 * malformed booleans throw.
 *
 * @param {unknown} rawConfiguration - Candidate Scene flag object.
 * @returns {Readonly<object>} Immutable normalised configuration.
 */
export function normaliseSceneCritterConfiguration(
  rawConfiguration
) {
  const values =
    rawConfiguration ===
      null ||
    rawConfiguration ===
      undefined
      ? {}
      : requirePlainObject(
          rawConfiguration,
          "Scene critter configuration"
        );

  const presetId =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .presetId;

  const intensity =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .intensity;

  const scale =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .scale;

  const wallPolicy =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .wallPolicy;

  const schoolingIntensity =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .schoolingIntensity;

  const fishOpacity =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .fishOpacity;

  const fishDarkness =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .fishDarkness;

  const fishTintColor =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .fishTintColor;

  const fishTintStrength =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .fishTintStrength;

  const renderOverrideMode =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .renderOverrideMode;

  const renderLayerMode =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .renderLayerMode;

  const renderDepthBand =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .renderDepthBand;

  const renderZIndex =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .renderZIndex;

  const runtimeLevelProviderMode =
    resolveRuntimeSceneLevelProviderMode();

  const levelProviderMode =
    normaliseSceneLevelProviderMode({
      value:
        runtimeLevelProviderMode,

      fallback:
        runtimeLevelProviderMode
    });

  const critterElevation =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .critterElevation;

  const levelSelectionMode =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .levelSelectionMode;

  const levelId =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .levelId;

  const confineRegionTags =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .confineRegionTags;

  const spawnRegionTags =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .spawnRegionTags;

  const excludeRegionTags =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .excludeRegionTags;

  const occludedRegionTags =
    DEFAULT_SCENE_CRITTER_CONFIGURATION
      .occludedRegionTags;

  const requestedNaturalFoodSourceMode =
    normaliseSceneNaturalFoodSourceMode({
      value:
        values[
          SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE
        ],

      fallback:
        DEFAULT_SCENE_CRITTER_CONFIGURATION
          .naturalFoodSourceMode
    });

  const ignoreTimeSensitivity =
    normaliseBoolean({
      value:
        values[
          SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY
        ],

      fallback:
        DEFAULT_SCENE_CRITTER_CONFIGURATION
          .ignoreTimeSensitivity,

      contextLabel:
        `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY}`
    });

  const inheritedPopulationConfiguration =
    Object.freeze({
      presetId,
      intensity,
      scale,
      schoolingIntensity,
      fishOpacity,
      fishDarkness,
      fishTintColor,
      fishTintStrength,
      wallPolicy,
      renderOverrideMode,
      renderLayerMode,
      renderDepthBand,
      renderZIndex,
      levelProviderMode,
      levelSelectionMode,
      levelId,
      critterElevation,
      confineRegionTags,
      spawnRegionTags,
      excludeRegionTags,
      occludedRegionTags
    });

  const populationEntries =
    normaliseScenePopulationEntries({
      value:
        values[
          SCENE_CRITTER_FLAG_KEYS.POPULATIONS
        ],
      inheritedConfiguration:
        inheritedPopulationConfiguration
    });

  const enabled =
    populationEntries.length >
      0;

  const naturalFoodSourceMode =
    doScenePopulationEntriesSupportNaturalFoodSources(
      populationEntries
    )
      ? requestedNaturalFoodSourceMode
      : CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF;

  return Object.freeze({
    enabled,
    presetId,
    intensity,
    scale,
    schoolingIntensity,
    fishOpacity,
    fishDarkness,
    fishTintColor,
    fishTintStrength,
    wallPolicy,
    renderOverrideMode,
    renderLayerMode,
    renderDepthBand,
    renderZIndex,
    levelProviderMode,
    levelSelectionMode,
    levelId,
    critterElevation,
    confineRegionTags,
    spawnRegionTags,
    excludeRegionTags,
    occludedRegionTags,
    naturalFoodSourceMode,
    ignoreTimeSensitivity,
    populationEntries,
    populations:
      populationEntries
  });
}

/**
 * Validate one normalised Scene configuration.
 *
 * Preset validation is deliberately delegated through the central preset
 * registry and the preset's registered CritterType.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @returns {true} True when valid.
 */
export function validateSceneCritterConfiguration(
  configuration
) {
  const values =
    requirePlainObject(
      configuration,
      "Scene critter configuration"
    );

  if (
    typeof values.enabled !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Derived Scene critter activity state must be boolean.`
    );
  }

  const presetId =
    normaliseRequiredIdentifier(
      values.presetId,
      "Scene critter presetId"
    );

  const intensity =
    normaliseRequiredIdentifier(
      values.intensity,
      "Scene critter intensity"
    );

  if (
    !isSupportedCritterIntensity(
      intensity
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Unsupported Scene critter intensity "${intensity}". Supported intensities: ${CRITTER_INTENSITY_ORDER.join(", ")}.`
    );
  }

  validateSceneCritterScale(
    values.scale
  );

  validateSceneCritterSchoolingIntensity(
    values.schoolingIntensity
  );

  validateSceneCritterFishOpacity(
    values.fishOpacity
  );

  validateSceneCritterFishDarkness(
    values.fishDarkness
  );

  validateSceneCritterFishTintColor(
    values.fishTintColor
  );

  validateSceneCritterFishTintStrength(
    values.fishTintStrength
  );

  validateSceneCritterWallPolicy(
    values.wallPolicy
  );

  validateSceneRenderOverrideMode(
    values.renderOverrideMode
  );

  validateSceneRenderLayerMode(
    values.renderLayerMode
  );

  validateSceneRenderDepthBand(
    values.renderDepthBand
  );

  validateSceneRenderZIndex(
    values.renderZIndex
  );

  validateSceneLevelProviderMode(
    values.levelProviderMode
  );

  validateSceneLevelSelectionMode(
    values.levelSelectionMode
  );

  validateSceneLevelId(
    values.levelId
  );

  validateSceneCritterElevation(
    values.critterElevation
  );

  validateSceneUserRegionRoleTags(
    values.confineRegionTags
  );

  validateSceneUserRegionRoleTags(
    values.spawnRegionTags
  );

  validateSceneUserRegionRoleTags(
    values.excludeRegionTags
  );

  validateSceneUserRegionRoleTags(
    values.occludedRegionTags
  );

  validateRegionTagListsAreUnique({
    confine:
      values.confineRegionTags,
    spawn:
      values.spawnRegionTags,
    exclude:
      values.excludeRegionTags,
    occluded:
      values.occludedRegionTags
  });

  validateSceneNaturalFoodSourceMode(
    values.naturalFoodSourceMode
  );

  if (
    typeof values.ignoreTimeSensitivity !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene critter ignore-time-sensitivity state must be boolean.`
    );
  }

  const populationEntries =
    values.populationEntries ??
      values.populations ??
      [];

  validateScenePopulationEntries(
    populationEntries,
    values
  );

  if (
    values.enabled !==
      (
        populationEntries.length >
          0
      )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene critter activity must be derived from whether population entries are configured.`
    );
  }

  const preset =
    getCritterPreset(
      presetId
    );

  const critterType =
    getCritterTypeForPreset(
      preset
    );

  critterType.validatePreset(
    preset
  );

  return true;
}

/**
 * Resolve the registered immutable preset selected by one Scene configuration.
 *
 * The configuration is validated before the preset is returned.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @returns {Readonly<object>} Registered immutable preset.
 */
export function resolveSceneCritterPreset(
  configuration
) {
  validateSceneCritterConfiguration(
    configuration
  );

  return getCritterPreset(
    configuration.presetId
  );
}

/**
 * Resolve the requested population for one Scene configuration.
 *
 * Population resolution belongs to the registered CritterType because the
 * meaning of "heavy" or "infested" differs substantially between ants, rats,
 * fish, and other future critter types.
 *
 * Intensity is treated as average visual density, not as a fixed universal
 * count. The selected CritterType receives a Scene population context
 * containing the resolved Scene area in world-space pixels and may scale the
 * requested population from that area.
 *
 * This function validates the configuration and preset, delegates semantic
 * density resolution to CritterType.getPopulationForIntensity(), and validates
 * the resulting positive integer.
 *
 * The local Maximum Critters setting is not applied here. Renderer code owns
 * that per-client performance ceiling after Scene population resolution.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @param {object|null} [sceneOrContext=null] - Scene document or context.
 * @returns {number} Positive requested Scene population.
 */
export function resolveSceneCritterPopulation(
  configuration,
  sceneOrContext = null
) {
  validateSceneCritterConfiguration(
    configuration
  );

  const preset =
    getCritterPreset(
      configuration.presetId
    );

  const critterType =
    getCritterTypeForPreset(
      preset
    );

  const resolver =
    critterType
      ?.getPopulationForIntensity;

  if (
    typeof resolver !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter type "${String(critterType?.typeId)}" does not implement getPopulationForIntensity().`
    );
  }

  const populationContext =
    createSceneCritterPopulationContext(
      sceneOrContext
    );

  const requestedPopulation =
    resolver.call(
      critterType,
      configuration.intensity,
      preset,
      populationContext
    );

  if (
    !Number.isInteger(
      requestedPopulation
    ) ||
    requestedPopulation <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter type "${critterType.typeId}" resolved intensity "${configuration.intensity}" to invalid population ${String(requestedPopulation)}.`
    );
  }

  return requestedPopulation;
}

/**
 * Resolve complete immutable Scene critter selection data.
 *
 * This convenience helper gives lifecycle code one validated read containing:
 *
 * - Normalised Scene configuration.
 * - Registered preset.
 * - Registered critter type ID.
 * - Requested population before the local client ceiling is applied.
 * - Scene-size population context used for density scaling.
 * - Resolved population-entry scale, wall, level, and region settings.
 *
 * Scenes with no configured populations return requestedPopulation zero.
 *
 * @param {object} scene - Foundry Scene document or Scene-like object.
 * @returns {Readonly<object>} Immutable resolved Scene selection.
 */
export function resolveSceneCritterSelection(
  scene
) {
  const configuration =
    getSceneCritterConfiguration(
      scene
    );

  const populationContext =
    createSceneCritterPopulationContext(
      scene
    );

  const populationEntries =
    resolveSceneCritterPopulationEntries({
      configuration,
      sceneOrContext:
        populationContext
    });

  const totalRequestedPopulation =
    populationEntries.reduce(
      (total, entry) =>
        total +
        entry.requestedPopulation,
      0
    );

  return Object.freeze({
    configuration,
    totalRequestedPopulation,
    populationContext,
    populationEntries
  });
}

/**
 * Resolve every Scene population entry into preset, type, and requested count.
 *
 * @param {object} options - Resolution options.
 * @returns {readonly Readonly<object>[]} Resolved population entries.
 */
export function resolveSceneCritterPopulationEntries({
  configuration,
  sceneOrContext = null
}) {
  validateSceneCritterConfiguration(
    configuration
  );

  const entries =
    Array.isArray(
      configuration.populationEntries
    )
      ? configuration.populationEntries
      : Array.isArray(
          configuration.populations
        )
        ? configuration.populations
        : [];

  return Object.freeze(
    entries.map(
      (
        entry,
        index
      ) =>
        resolveSceneCritterPopulationEntry({
          configuration,
          entry,
          index,
          sceneOrContext
        })
    )
  );
}

/**
 * Resolve one Scene population entry.
 *
 * @param {object} options - Resolution options.
 * @returns {Readonly<object>} Resolved population entry.
 */
function resolveSceneCritterPopulationEntry({
  configuration,
  entry,
  index,
  sceneOrContext
}) {
  const preset =
    getCritterPreset(
      entry.presetId
    );

  const critterType =
    getCritterTypeForPreset(
      preset
    );

  const requestedPopulation =
    resolveSceneCritterPopulationForEntry({
      entry,
      preset,
      critterType,
      sceneOrContext
    });

  const populationContext =
    createSceneCritterPopulationContext(
      sceneOrContext
    );

  return Object.freeze({
    ...entry,

    index,

    preset,

    typeId:
      preset.typeId,

    critterTypeId:
      preset.typeId,

    requestedPopulation,

    populationContext
  });
}

/**
 * Resolve requested population for one population entry.
 *
 * @param {object} options - Resolution options.
 * @returns {number} Requested population count.
 */
function resolveSceneCritterPopulationForEntry({
  entry,
  preset,
  critterType,
  sceneOrContext
}) {
  const resolver =
    critterType
      ?.getPopulationForIntensity;

  if (
    typeof resolver !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter type "${String(critterType?.typeId)}" does not implement getPopulationForIntensity().`
    );
  }

  const populationContext =
    createSceneCritterPopulationContext(
      sceneOrContext
    );

  const requestedPopulation =
    resolver.call(
      critterType,
      entry.intensity,
      preset,
      populationContext
    );

  if (
    !Number.isInteger(
      requestedPopulation
    ) ||
    requestedPopulation <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter type "${critterType.typeId}" resolved population "${entry.id}" intensity "${entry.intensity}" to invalid population ${String(requestedPopulation)}.`
    );
  }

  return requestedPopulation;
}

/**
 * Compare two Scene critter configurations after normalisation.
 *
 * @param {unknown} firstConfiguration - First configuration.
 * @param {unknown} secondConfiguration - Second configuration.
 * @returns {boolean} True when both configurations are equivalent.
 */
export function areSceneCritterConfigurationsEqual(
  firstConfiguration,
  secondConfiguration
) {
  const first =
    normaliseSceneCritterConfiguration(
      firstConfiguration
    );

  const second =
    normaliseSceneCritterConfiguration(
      secondConfiguration
    );

  return (
    first.presetId ===
      second.presetId &&
    first.intensity ===
      second.intensity &&
    first.scale ===
      second.scale &&
    first.wallPolicy ===
      second.wallPolicy &&
    first.renderOverrideMode ===
      second.renderOverrideMode &&
    first.renderLayerMode ===
      second.renderLayerMode &&
    first.renderDepthBand ===
      second.renderDepthBand &&
    first.renderZIndex ===
      second.renderZIndex &&
    first.levelProviderMode ===
      second.levelProviderMode &&
    first.levelSelectionMode ===
      second.levelSelectionMode &&
    first.levelId ===
      second.levelId &&
    first.critterElevation ===
      second.critterElevation &&
    areStringArraysEqual(
      first.confineRegionTags,
      second.confineRegionTags
    ) &&
    areStringArraysEqual(
      first.spawnRegionTags,
      second.spawnRegionTags
    ) &&
    areStringArraysEqual(
      first.excludeRegionTags,
      second.excludeRegionTags
    ) &&
    areStringArraysEqual(
      first.occludedRegionTags,
      second.occludedRegionTags
    ) &&
    first.naturalFoodSourceMode ===
      second.naturalFoodSourceMode &&
    first.ignoreTimeSensitivity ===
      second.ignoreTimeSensitivity &&
    arePopulationEntryArraysEqual(
      first.populationEntries ??
        first.populations ??
        [],
      second.populationEntries ??
        second.populations ??
        []
    )
  );
}

/**
 * Determine whether two Scene critter configurations differ.
 *
 * @param {unknown} previousConfiguration - Previous configuration.
 * @param {unknown} nextConfiguration - Next configuration.
 * @returns {boolean} True when any normalised configuration value changed.
 */
export function doesSceneCritterConfigurationChange(
  previousConfiguration,
  nextConfiguration
) {
  return !areSceneCritterConfigurationsEqual(
    previousConfiguration,
    nextConfiguration
  );
}

/**
 * Normalise one persisted natural food-source mode.
 *
 * The mode is intentionally coarse. OFF is the default, while SUBTLE and
 * ACTIVE let a GM opt into small automatic food-source ecology without seeing
 * every timing and strength number in Scene Configuration.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate mode.
 * @param {string} options.fallback - Fallback mode.
 * @returns {string} Supported natural food-source mode.
 */
function normaliseSceneNaturalFoodSourceMode({
  value,
  fallback
}) {
  return normaliseIdentifierFromValues({
    value,
    fallback,
    supportedValues:
      Object.values(
        CRITTER_NATURAL_FOOD_SOURCE_MODES
      ),
    contextLabel:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE}`
  });
}

/**
 * Validate one normalised natural food-source mode.
 *
 * @param {unknown} value - Candidate mode.
 * @returns {true} True when valid.
 */
function validateSceneNaturalFoodSourceMode(
  value
) {
  validateIdentifierFromValues({
    value,
    supportedValues:
      Object.values(
        CRITTER_NATURAL_FOOD_SOURCE_MODES
      ),
    contextLabel:
      "Scene natural food-source mode"
  });

  return true;
}

/**
 * Normalise one persisted boolean.
 *
 * Foundry normally stores a real boolean. Common form representations are
 * accepted to keep Scene-like tests and migration data predictable.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate boolean.
 * @param {boolean} options.fallback - Default boolean.
 * @param {string} options.contextLabel - Error context.
 * @returns {boolean} Normalised boolean.
 */
function normaliseBoolean({
  value,
  fallback,
  contextLabel
}) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return fallback;
  }

  if (
    typeof value ===
      "boolean"
  ) {
    return value;
  }

  if (
    value ===
      1 ||
    value ===
      "1" ||
    value ===
      "true" ||
    value ===
      "on"
  ) {
    return true;
  }

  if (
    value ===
      0 ||
    value ===
      "0" ||
    value ===
      "false" ||
    value ===
      "off" ||
    value ===
      ""
  ) {
    return false;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be boolean.`
  );
}

/**
 * Validate a Scene-like object.
 *
 * @param {unknown} scene - Candidate Scene.
 */
function validateSceneObject(
  scene
) {
  if (
    !scene ||
    typeof scene !==
      "object" ||
    Array.isArray(
      scene
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A Scene document is required to read Ambient Critters configuration.`
    );
  }
}
