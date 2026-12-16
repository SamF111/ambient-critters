// scripts/ui/sceneConfigTemplateContext.js

/**
 * Purpose
 *
 * This module builds the immutable context consumed by
 * templates/ui/scene-config.hbs. It owns presentation data assembly for Scene
 * Configuration only; DOM listeners, form serialisation, and save behaviour
 * remain in the Scene Configuration application integration.
 */

import {
  BASE_CRITTER_LEVEL_ID,
  CRITTER_LEVEL_SELECTION_MODES,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  DEFAULT_SCENE_CRITTER_FISH_DARKNESS,
  DEFAULT_SCENE_CRITTER_FISH_OPACITY,
  DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
  DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MAXIMUM_SCENE_CRITTER_FISH_OPACITY,
  MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MAXIMUM_SCENE_CRITTER_SCALE,
  MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MINIMUM_SCENE_CRITTER_FISH_OPACITY,
  MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MINIMUM_SCENE_CRITTER_SCALE,
  SCENE_CRITTER_FISH_DARKNESS_STEP,
  SCENE_CRITTER_FISH_OPACITY_STEP,
  SCENE_CRITTER_FISH_TINT_STRENGTH_STEP,
  SCENE_CRITTER_SCHOOLING_INTENSITY_STEP,
  SCENE_CRITTER_SCALE_STEP,
  getSceneCritterConfiguration
} from "../config/sceneCritterConfiguration.js";

import {
  formatRegionRoleTagsForInput,
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

import {
  resolveEffectiveLevelProvider
} from "../spatial/levelAwareness.js";

import {
  SCENE_CONFIG_FIELD_NAMES
} from "./sceneConfigFieldNames.js";

import {
  SCENE_CONFIG_FIELD_DESCRIPTIONS,
  SCENE_CONFIG_FIELD_LABELS,
  createLevelProviderDisplay,
  createNaturalFoodSourceModeOptions,
  createWallPolicyOptions,
  resolveSceneWallPolicyValue
} from "./sceneConfigDisplayMetadata.js";

import {
  createCritterSubsetOptions,
  createCritterTypeOptionSections,
  createCritterTypeOptions,
  createPresetOptions,
  doesPresetSupportNaturalFoodSources,
  doesPresetSupportSchooling,
  resolveFirstRegisteredCritterTypeId,
  resolvePresetById
} from "./sceneConfigCritterOptions.js";

import {
  createScenePresetControl
} from "./sceneConfigPresetControls.js";

import {
  createIntensityOptions,
  createWallBehaviourSummary,
  resolveNaturalFoodSourceModeForPopulationEntries
} from "./sceneConfigPopulationOptions.js";

import {
  createPopulationEntrySummary
} from "./sceneConfigPopulationSummaries.js";

import {
  createCritterLevelOptions,
  resolveSceneConfigDisplayLevelProvider,
  resolveSceneConfigLevelProviderMode,
  shouldShowSceneLevelControls
} from "./sceneConfigLevelControls.js";

import {
  createRegionRestrictionSummary
} from "./sceneConfigRegionTagControls.js";

let nextSceneControlId = 1;

/**
 * Build data consumed by templates/ui/scene-config.hbs.
 *
 * Preset choices come directly from the registered immutable preset registry.
 * Intensity choices, Scene-scale constraints, wall policy choices, and
 * wall-spawn choices come directly from the configuration layers.
 *
 * @param {object} options - Context values.
 * @param {object} options.application - SceneConfig application.
 * @param {object} options.scene - Configured Scene document.
 * @returns {Promise<Readonly<object>>} Immutable module template context.
 */
export async function createSceneConfigTemplateContext({
  application,
  scene
}) {
  const configuration =
    getSceneCritterConfiguration(
      scene
    );

  const configuredLevelProviderMode =
    resolveSceneConfigLevelProviderMode();

  const effectiveLevelProvider =
    resolveEffectiveLevelProvider({
      scene,
      providerMode:
        configuredLevelProviderMode
    });

  const displayLevelProvider =
    resolveSceneConfigDisplayLevelProvider({
      configuredLevelProviderMode,
      effectiveLevelProvider
    });

  const showLevelControls =
    shouldShowSceneLevelControls({
      effectiveLevelProvider
    });

  const populationEntries =
    resolveTemplatePopulationEntries(
      configuration
    );

  const presetOptions =
    createPresetOptions(
      configuration.presetId
    );

  if (
    presetOptions.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene Configuration cannot be rendered because no critter presets are registered.`
    );
  }

  const intensityOptions =
    createIntensityOptions(
      configuration.intensity
    );

  const wallPolicyOptions =
    createWallPolicyOptions(
      configuration.wallPolicy
    );

  const naturalFoodSourceModeOptions =
    createNaturalFoodSourceModeOptions(
      resolveNaturalFoodSourceModeForPopulationEntries({
        populationEntries,
        naturalFoodSourceMode:
          configuration.naturalFoodSourceMode
      })
    );

  const naturalFoodSourceMode =
    resolveNaturalFoodSourceModeForPopulationEntries({
      populationEntries,
      naturalFoodSourceMode:
        configuration.naturalFoodSourceMode
    });

  const scenePresetControl =
    await createScenePresetControl({
      scene
    });

  const liveFormState =
    Object.freeze({
      naturalFoodSourceMode:
        naturalFoodSourceMode,

      populations:
        populationEntries
    });

  const editable =
    application?.isEditable !==
      false;

  return deepFreeze({
    controlIdPrefix:
      `ambient-critters-scene-${nextSceneControlId++}`,

    configuration,

    fieldNames:
      SCENE_CONFIG_FIELD_NAMES,

    fieldLabels:
      SCENE_CONFIG_FIELD_LABELS,

    fieldDescriptions:
      SCENE_CONFIG_FIELD_DESCRIPTIONS,

    densityControl:
      Object.freeze({
        label:
          SCENE_CONFIG_FIELD_LABELS.intensity,

        description:
          SCENE_CONFIG_FIELD_DESCRIPTIONS.intensity
      }),

    presetOptions,

    intensityOptions,

    wallPolicyOptions,

    naturalFoodSourceModeOptions,

    naturalFoodSourceMode,

    scenePresetControl,

    populationsControl:
      createPopulationsControl({
        configuration,
        populationEntries,
        scene,
        configuredLevelProviderMode,
        showLevelControls,
        effectiveLevelProvider
      }),

    detectedLevelProvider:
      displayLevelProvider,

    levelProviderDisplay:
      createLevelProviderDisplay(
        displayLevelProvider
      ),

    showLevelControls,

    liveFormState,

    scaleControl:
      Object.freeze({
        minimum:
          MINIMUM_SCENE_CRITTER_SCALE,

        maximum:
          MAXIMUM_SCENE_CRITTER_SCALE,

        step:
          SCENE_CRITTER_SCALE_STEP
      }),

    editable,

    dependentControlsDisabled:
      !editable
  });
}

/**
 * Resolve the population entries that should be shown in Scene Configuration.
 *
 * An empty population list remains empty. A separate inert template card is
 * supplied to the renderer so the first population can still be added.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @returns {readonly object[]} Population entries.
 */
function resolveTemplatePopulationEntries(
  configuration
) {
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
    Array.from(
      entries
    )
  );
}

/**
 * Create the complete population editor context consumed by the template.
 *
 * @param {object} options - Population context values.
 * @returns {Readonly<object>} Population editor context.
 */
function createPopulationsControl({
  configuration,
  populationEntries,
  scene,
  configuredLevelProviderMode,
  showLevelControls,
  effectiveLevelProvider
}) {
  const entries =
    populationEntries.map(
      (
        entry,
        index
      ) =>
        createPopulationEntryTemplateContext({
          entry,
          index,
          scene,
          configuredLevelProviderMode,
          showLevelControls
        })
    );

  const templateEntry =
    createPopulationEntryTemplateContext({
      entry:
        createDefaultPopulationTemplateEntry(
          configuration,
          populationEntries.length
        ),
      index:
        populationEntries.length,
      scene,
      configuredLevelProviderMode,
      showLevelControls,
      isTemplate:
        true
    });

  return Object.freeze({
    label:
      SCENE_CONFIG_FIELD_LABELS.populations,

    description:
      SCENE_CONFIG_FIELD_DESCRIPTIONS.populations,

    addLabel:
      "Add Population",

    removeLabel:
      "Remove",

    entries,

    renderEntries:
      Object.freeze([
        ...entries,
        templateEntry
      ]),

    formValue:
      JSON.stringify(
        entries.map(
          (
            entry
          ) =>
            entry.serialisedValue
        )
      ),

    showLevelControls,

    effectiveLevelProvider,

    defaultIntensity:
      "moderate",

    defaultScale:
      1,

    defaultSchoolingIntensity:
      0,

    defaultFishOpacity:
      DEFAULT_SCENE_CRITTER_FISH_OPACITY,

    fishOpacityMinimum:
      MINIMUM_SCENE_CRITTER_FISH_OPACITY,

    fishOpacityMaximum:
      MAXIMUM_SCENE_CRITTER_FISH_OPACITY,

    fishOpacityStep:
      SCENE_CRITTER_FISH_OPACITY_STEP,

    defaultFishDarkness:
      DEFAULT_SCENE_CRITTER_FISH_DARKNESS,

    fishDarknessMinimum:
      MINIMUM_SCENE_CRITTER_FISH_DARKNESS,

    fishDarknessMaximum:
      MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,

    fishDarknessStep:
      SCENE_CRITTER_FISH_DARKNESS_STEP,

    defaultFishTintColor:
      DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,

    defaultFishTintStrength:
      DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,

    fishTintStrengthMinimum:
      MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,

    fishTintStrengthMaximum:
      MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,

    fishTintStrengthStep:
      SCENE_CRITTER_FISH_TINT_STRENGTH_STEP,

    schoolingIntensityMinimum:
      MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,

    schoolingIntensityMaximum:
      MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,

    schoolingIntensityStep:
      SCENE_CRITTER_SCHOOLING_INTENSITY_STEP,

    defaultWallPolicy:
      resolveSceneWallPolicyValue(
        "RESPECT",
        "respect"
      ),

    defaultCritterElevation:
      0
  });
}

/**
 * Create the inert card values used to add the first or next population.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @param {number} index - Suggested population index.
 * @returns {Readonly<object>} Default template entry.
 */
function createDefaultPopulationTemplateEntry(
  configuration,
  index
) {
  return Object.freeze({
    id:
      `${configuration.presetId}-${index + 1}`,
    populationId:
      `${configuration.presetId}-${index + 1}`,
    presetId:
      configuration.presetId,
    intensity:
      configuration.intensity,
    scale:
      configuration.scale,
    schoolingIntensity:
      configuration.schoolingIntensity,
    fishOpacity:
      configuration.fishOpacity,
    fishDarkness:
      configuration.fishDarkness,
    fishTintColor:
      configuration.fishTintColor,
    fishTintStrength:
      configuration.fishTintStrength,
    wallPolicy:
      configuration.wallPolicy,
    renderOverrideMode:
      configuration.renderOverrideMode,
    renderLayerMode:
      configuration.renderLayerMode,
    renderDepthBand:
      configuration.renderDepthBand,
    renderZIndex:
      configuration.renderZIndex,
    levelProviderMode:
      configuration.levelProviderMode,
    levelSelectionMode:
      configuration.levelSelectionMode,
    levelId:
      configuration.levelId,
    critterElevation:
      configuration.critterElevation,
    confineRegionTags:
      configuration.confineRegionTags,
    spawnRegionTags:
      configuration.spawnRegionTags,
    excludeRegionTags:
      configuration.excludeRegionTags,
    occludedRegionTags:
      configuration.occludedRegionTags
  });
}

/**
 * Create one population card context.
 *
 * @param {object} options - Entry values.
 * @returns {Readonly<object>} Population card context.
 */
function createPopulationEntryTemplateContext({
  entry,
  index,
  scene,
  configuredLevelProviderMode,
  showLevelControls,
  isTemplate = false
}) {
  const normalisedConfineRegionTags =
    normaliseRegionRoleTags(
      entry.confineRegionTags
    );

  const normalisedSpawnRegionTags =
    normaliseRegionRoleTags(
      entry.spawnRegionTags
    );

  const normalisedExcludeRegionTags =
    normaliseRegionRoleTags(
      entry.excludeRegionTags
    );

  const normalisedOccludedRegionTags =
    normaliseRegionRoleTags(
      entry.occludedRegionTags
    );

  const serialisedValue =
    Object.freeze({
      id:
        entry.id ??
        entry.populationId,
      populationId:
        entry.populationId ??
        entry.id,
      presetId:
        entry.presetId,
      intensity:
        entry.intensity,
      scale:
        entry.scale,
      schoolingIntensity:
        entry.schoolingIntensity,
      websEnabled:
        entry.websEnabled === true,
      webSize:
        entry.webSize ?? 1,
      webDensity:
        entry.webDensity ?? 0.25,
      spiderHunting:
        entry.spiderHunting ?? 1,
      fishOpacity:
        entry.fishOpacity,
      fishDarkness:
        entry.fishDarkness,
      fishTintColor:
        entry.fishTintColor,
      fishTintStrength:
        entry.fishTintStrength,
      wallPolicy:
        entry.wallPolicy,
      renderOverrideMode:
        entry.renderOverrideMode,
      renderLayerMode:
        entry.renderLayerMode,
      renderDepthBand:
        entry.renderDepthBand,
      renderZIndex:
        entry.renderZIndex,
      levelProviderMode:
        entry.levelProviderMode ??
        configuredLevelProviderMode,
      levelSelectionMode:
        showLevelControls
          ? CRITTER_LEVEL_SELECTION_MODES.EXPLICIT
          : CRITTER_LEVEL_SELECTION_MODES.BASE,
      levelId:
        entry.levelId ??
        BASE_CRITTER_LEVEL_ID,
      critterElevation:
        entry.critterElevation,
      confineRegionTags:
        normalisedConfineRegionTags,
      spawnRegionTags:
        normalisedSpawnRegionTags,
      excludeRegionTags:
        normalisedExcludeRegionTags,
      occludedRegionTags:
        normalisedOccludedRegionTags
    });

  const selectedPreset =
    resolvePresetById(
      serialisedValue.presetId
    );

  const selectedTypeId =
    selectedPreset?.typeId ??
    resolveFirstRegisteredCritterTypeId();

  return Object.freeze({
    isTemplate:
      isTemplate ===
        true,
    index,
    number:
      index + 1,
    title:
      `Population ${index + 1}`,
    summary:
      createPopulationEntrySummary({
        entry:
          serialisedValue,
        index
      }),
    expanded:
      false,
    serialisedValue,
    id:
      serialisedValue.id,
    presetId:
      serialisedValue.presetId,
    typeId:
      selectedTypeId,
    supportsLocalWebs:
      selectedTypeId === "spider",
    supportsSpiderHunting:
      selectedTypeId === "spider",
    spiderHunting:
      serialisedValue.spiderHunting,
    websEnabled:
      serialisedValue.websEnabled,
    webSize:
      serialisedValue.webSize,
    webDensity:
      serialisedValue.webDensity,
    supportsNaturalFoodSources:
      doesPresetSupportNaturalFoodSources(
        serialisedValue.presetId
      ),
    supportsSchooling:
      doesPresetSupportSchooling(
        serialisedValue.presetId
      ),
    intensity:
      serialisedValue.intensity,
    scale:
      serialisedValue.scale,
    schoolingIntensity:
      serialisedValue.schoolingIntensity,
    fishOpacity:
      serialisedValue.fishOpacity,
    fishDarkness:
      serialisedValue.fishDarkness,
    fishTintColor:
      serialisedValue.fishTintColor,
    fishTintStrength:
      serialisedValue.fishTintStrength,
    wallPolicy:
      serialisedValue.wallPolicy,
    wallBehaviourSummary:
      createWallBehaviourSummary({
        wallPolicy:
          serialisedValue.wallPolicy
      }),
    renderOverrideMode:
      serialisedValue.renderOverrideMode,
    renderLayerMode:
      serialisedValue.renderLayerMode,
    renderDepthBand:
      serialisedValue.renderDepthBand,
    renderZIndex:
      serialisedValue.renderZIndex,
    levelProviderMode:
      serialisedValue.levelProviderMode,
    levelSelectionMode:
      serialisedValue.levelSelectionMode,
    levelId:
      serialisedValue.levelId,
    critterElevation:
      serialisedValue.critterElevation,
    levelOptions:
      createCritterLevelOptions({
        scene,
        providerMode:
          configuredLevelProviderMode,
        selectedElevation:
          serialisedValue.critterElevation
      }),
    confineRegionTags:
      serialisedValue.confineRegionTags,
    spawnRegionTags:
      serialisedValue.spawnRegionTags,
    excludeRegionTags:
      serialisedValue.excludeRegionTags,
    occludedRegionTags:
      serialisedValue.occludedRegionTags,
    regionRestrictionSummary:
      createRegionRestrictionSummary({
        confineTags:
          normalisedConfineRegionTags,
        spawnTags:
          normalisedSpawnRegionTags,
        excludeTags:
          normalisedExcludeRegionTags,
        occludedTags:
          normalisedOccludedRegionTags
      }),
    confineRegionTagsInputValue:
      formatRegionRoleTagsForInput(
        normalisedConfineRegionTags
      ),
    spawnRegionTagsInputValue:
      formatRegionRoleTagsForInput(
        normalisedSpawnRegionTags
      ),
    excludeRegionTagsInputValue:
      formatRegionRoleTagsForInput(
        normalisedExcludeRegionTags
      ),
    occludedRegionTagsInputValue:
      formatRegionRoleTagsForInput(
        normalisedOccludedRegionTags
      ),
    typeOptions:
      createCritterTypeOptions(
        selectedTypeId
      ),
    typeOptionSections:
      createCritterTypeOptionSections(
        selectedTypeId
      ),
    subsetOptions:
      createCritterSubsetOptions({
        selectedPresetId:
          serialisedValue.presetId,
        selectedTypeId
      }),
    intensityOptions:
      createIntensityOptions(
        serialisedValue.intensity
      ),
    wallPolicyOptions:
      createWallPolicyOptions(
        serialisedValue.wallPolicy
      ),
    showLevelControls
  });
}

/**
 * Deeply freeze arrays and plain objects used as template context.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Frozen value.
 */
function deepFreeze(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const child of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      child
    );
  }

  return Object.freeze(
    value
  );
}

