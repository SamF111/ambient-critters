// scripts/ui/sceneConfigDisplayMetadata.js

import {
  CRITTER_NATURAL_FOOD_SOURCE_MODES,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
} from "../module/moduleConstants.js";

import {
  SCENE_WALL_POLICIES
} from "../config/wallBehaviourConfiguration.js";

/**
 * Human-readable labels for population wall policy choices.
 *
 * The UI exposes the simplified public model only.
 */
const SCENE_WALL_POLICY_LABELS =
  Object.freeze({
    [resolveSceneWallPolicyValue(
      "IGNORE",
      "ignore"
    )]:
      "Ignore walls",

    [resolveSceneWallPolicyValue(
      "RESPECT",
      "respect"
    )]:
      "Respect walls"
  });

const SCENE_WALL_POLICY_DESCRIPTIONS =
  Object.freeze({
    [resolveSceneWallPolicyValue(
      "IGNORE",
      "ignore"
    )]:
      "Critters move without checking Scene walls.",

    [resolveSceneWallPolicyValue(
      "RESPECT",
      "respect"
    )]:
      "Critters use wall-aware movement where their behaviour supports it."
  });

/**
 * Human-readable labels for natural ant food-source generation.
 */
const SCENE_NATURAL_FOOD_SOURCE_MODE_LABELS =
  Object.freeze({
    [CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF]:
      "Off",

    [CRITTER_NATURAL_FOOD_SOURCE_MODES.SUBTLE]:
      "Subtle",

    [CRITTER_NATURAL_FOOD_SOURCE_MODES.ACTIVE]:
      "Active"
  });

const SCENE_NATURAL_FOOD_SOURCE_MODE_DESCRIPTIONS =
  Object.freeze({
    [CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF]:
      "Do not create temporary natural food sources.",

    [CRITTER_NATURAL_FOOD_SOURCE_MODES.SUBTLE]:
      "Create occasional subtle food sources for supported critters.",

    [CRITTER_NATURAL_FOOD_SOURCE_MODES.ACTIVE]:
      "Create more frequent food sources for supported critters to investigate."
  });

/**
 * Human-readable labels for density-scaled Scene intensity choices.
 */
const SCENE_CRITTER_DENSITY_LABELS =
  Object.freeze({
    sparse:
      "Sparse",

    light:
      "Light",

    moderate:
      "Moderate",

    heavy:
      "Heavy",

    swarming:
      "Swarming",

    infested:
      "Infested"
  });

/**
 * Human-readable descriptions for density-scaled Scene intensity choices.
 */
const SCENE_CRITTER_DENSITY_DESCRIPTIONS =
  Object.freeze({
    sparse:
      "Sparse average critter density.",

    light:
      "Light average critter density.",

    moderate:
      "Moderate average critter density.",

    heavy:
      "Heavy average critter density.",

    swarming:
      "Swarming average critter density.",

    infested:
      "Infested average critter density."
  });

/**
 * Shared field labels for the Ambient Critters Scene Configuration tab.
 */
export const SCENE_CONFIG_FIELD_LABELS =
  Object.freeze({
    enabled:
      "Enable Ambient Critters",

    presetId:
      "Critter Subset",

    critterTypeId:
      "Critter Type",

    critterSubsetId:
      "Critter Subset",

    intensity:
      "Critter Density",

    scale:
      "Critter Scale",

    schoolingIntensity:
      "Schooling",

    fishOpacity:
      "Fish Opacity",

    fishDarkness:
      "Underwater Darkness",

    fishTintColor:
      "Water Tint",

    fishTintStrength:
      "Tint Strength",

    wallPolicy:
      "Wall Behaviour",

    critterElevation:
      "Critter Elevation",

    confineRegionTags:
      "Confine",

    spawnRegionTags:
      "Spawn",

    excludeRegionTags:
      "Exclude",

    occludedRegionTags:
      "Occluded",

    naturalFoodSourceMode:
      "Natural Food Sources",

    ignoreTimeSensitivity:
      "Ignore Time Sensitivity",

    scenePreset:
      "Premade Settings",

    populations:
      "Critter Populations",

    populationId:
      "Population ID"
  });

/**
 * Shared field help text for the Ambient Critters Scene Configuration tab.
 */
export const SCENE_CONFIG_FIELD_DESCRIPTIONS =
  Object.freeze({
    enabled:
      "Enables or disables local ambient critters for this Scene.",

    presetId:
      "Stores the selected critter subset for this Scene.",

    critterTypeId:
      "Selects the critter type used by this population.",

    critterSubsetId:
      "Selects the visual subset for the chosen critter type.",

    intensity:
      "Controls average critter density based on Scene size.",

    scale:
      "Changes the rendered size of the critters on this Scene.",

    schoolingIntensity:
      "Controls how strongly fish align with nearby fish. 0 keeps them independent; 1 gives the strongest loose schooling.",

    fishOpacity:
      "Multiplies fish sprite opacity after preset variation. Lower values make fish more transparent.",

    fishDarkness:
      "Darkens fish sprites to make them read as underwater rather than on top of the water surface.",

    fishTintColor:
      "Sets the water colour used to tint fish. Use the sampler button when supported by your browser.",

    fishTintStrength:
      "Controls how strongly the selected water colour affects fish sprites.",

    wallPolicy:
      "Controls whether critters ignore Scene walls or respect them. Each critter type decides how it behaves when respecting walls.",

    critterElevation:
      "Enter the elevation Ambient Critters occupy on this Scene. In Foundry v14 and later this uses native Scene elevation. For theripper93's Levels in v13, enter any value inside the desired level range, for example 0 for 0-9 or 20 for 20-29.",

    confineRegionTags:
      "Critters must remain inside Regions with these user tags. Use * as a wildcard, such as cave-* or *nest.",

    spawnRegionTags:
      "Optional entry/source Regions. They may sit outside Confine Regions but still yield to Exclude Regions. Use * as a wildcard, such as cave-* or *nest.",

    excludeRegionTags:
      "Critters cannot enter Regions with these user tags. Use * as a wildcard, such as cave-* or *nest. Do not reuse a tag across Confine, Spawn, Exclude, and Occluded.",

    occludedRegionTags:
      "Critters can move through Regions with these user tags, but their sprites are hidden while inside. Use * as a wildcard, such as cave-* or *nest.",

    naturalFoodSourceMode:
      "Occasionally creates small temporary food sources in this Scene for critters to investigate.",

    ignoreTimeSensitivity:
      "Allows this Scene to render and simulate configured critters without applying type activity schedules.",

    scenePreset:
      "Apply a JSON-backed Ambient Critters preset to this form. The Scene is not saved until you update the Scene.",

    populations:
      "Configure one or more independent critter populations for this Scene. Open one population at a time to edit its type, subset, density, scale, elevation, Region restriction, and wall behaviour.",

    populationId:
      "Stable internal ID for this configured population. Keep this stable once critters have been squashed or respawned, because lifecycle and diagnostics use it to distinguish populations that share the same preset."
  });

/**
 * Resolve a density-focused label for one intensity option.
 *
 * @param {object} option - Intensity option from Scene configuration.
 * @returns {string} Density-focused label.
 */
export function resolveDensityIntensityLabel(
  option
) {
  const id =
    typeof option?.id ===
      "string"
      ? option.id.trim()
      : "";

  return SCENE_CRITTER_DENSITY_LABELS[
    id
  ] ??
    option?.label ??
    "Unknown Density";
}

/**
 * Resolve a density-focused description for one intensity option.
 *
 * @param {object} option - Intensity option from Scene configuration.
 * @returns {string} Density-focused description.
 */
export function resolveDensityIntensityDescription(
  option
) {
  const id =
    typeof option?.id ===
      "string"
      ? option.id.trim()
      : "";

  return SCENE_CRITTER_DENSITY_DESCRIPTIONS[
    id
  ] ??
    SCENE_CONFIG_FIELD_DESCRIPTIONS.intensity;
}

/**
 * Resolve a readable density label from its persisted id.
 *
 * @param {string|null} intensityId - Density identifier.
 * @returns {string} Density label.
 */
export function resolveDensityLabelById(
  intensityId
) {
  const id =
    typeof intensityId ===
      "string"
      ? intensityId.trim()
      : "";

  return SCENE_CRITTER_DENSITY_LABELS[
    id
  ] ??
    id ??
    "Unknown Density";
}

/**
 * Resolve a readable wall-policy label from its persisted id.
 *
 * @param {string|null} wallPolicy - Wall policy identifier.
 * @returns {string} Wall policy label.
 */
export function resolveWallPolicyLabel(
  wallPolicy
) {
  return SCENE_WALL_POLICY_LABELS[
    wallPolicy
  ] ??
    String(
      wallPolicy ??
      ""
    );
}

/**
 * Create selectable Scene wall-policy options for the template.
 *
 * @param {string} selectedWallPolicy - Current normalised policy.
 * @returns {readonly Readonly<object>[]} Supported wall-policy options.
 */
export function createWallPolicyOptions(
  selectedWallPolicy
) {
  return Object.freeze(
    Object.entries(
      SCENE_WALL_POLICY_LABELS
    )
      .filter(
        ([
          value
        ]) =>
          typeof value ===
            "string" &&
          value.length > 0
      )
      .map(
        ([
          value,
          label
        ]) =>
          Object.freeze({
            value,
            label,
            description:
              SCENE_WALL_POLICY_DESCRIPTIONS[
                value
              ] ??
              SCENE_CONFIG_FIELD_DESCRIPTIONS.wallPolicy,

            selected:
              value ===
              selectedWallPolicy
          })
      )
  );
}

/**
 * Create selectable natural food-source options for the template.
 *
 * @param {string} selectedMode - Current natural food-source mode.
 * @returns {readonly Readonly<object>[]} Supported mode options.
 */
export function createNaturalFoodSourceModeOptions(
  selectedMode
) {
  return createLabelledOptions({
    labels:
      SCENE_NATURAL_FOOD_SOURCE_MODE_LABELS,
    descriptions:
      SCENE_NATURAL_FOOD_SOURCE_MODE_DESCRIPTIONS,
    selectedValue:
      selectedMode ??
      DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
  });
}

/**
 * Create a read-only provider display summary.
 *
 * @param {string} provider - Effective provider.
 * @returns {Readonly<object>} Provider display data.
 */
export function createLevelProviderDisplay(
  provider
) {
  const labels =
    Object.freeze({
      base:
        "Base Level",

      "levels-v13":
        "theripper93's Levels",

      "foundry-v14":
        "Scene elevation"
    });

  return Object.freeze({
    provider,
    label:
      labels[
        provider
      ] ??
      provider
  });
}

/**
 * Create select options from a value-label object.
 *
 * @param {object} options - Option values.
 * @returns {readonly Readonly<object>[]} Select options.
 */
export function createLabelledOptions({
  labels,
  descriptions = null,
  selectedValue
}) {
  return Object.freeze(
    Object.entries(
      labels
    )
    .map(
      ([
        value,
        label
      ]) =>
        Object.freeze({
          value,
          label,
          description:
            descriptions?.[
              value
            ] ??
            label,

          selected:
            value ===
            selectedValue
        })
    )
  );
}

/**
 * Resolve one wall-policy value from wallConfiguration.js with a safe fallback.
 *
 * This keeps the UI tolerant of early development builds where the constant
 * values exist but key names may have been adjusted during refactoring.
 *
 * @param {string} key - Expected SCENE_WALL_POLICIES key.
 * @param {string} fallback - Persisted policy fallback.
 * @returns {string} Policy identifier.
 */
export function resolveSceneWallPolicyValue(
  key,
  fallback
) {
  const candidate =
    SCENE_WALL_POLICIES?.[
      key
    ];

  if (
    typeof candidate ===
      "string" &&
    candidate.trim().length > 0
  ) {
    return candidate.trim();
  }

  return fallback;
}
