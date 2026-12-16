// scripts/config/scenePopulationConfiguration.js

/** Normalise, validate and compare persisted Scene population entries. */

import {
  DEFAULT_WEB_SIZE,
  DEFAULT_WEB_DENSITY,
  normaliseWebConfiguration,
  validateWebConfiguration
} from "../webs/webConfiguration.js";
import {DEFAULT_SPIDER_HUNTING, normaliseSpiderHunting, validateSpiderHunting} from "./spiderHuntingConfiguration.js";

import {
  CRITTER_LEVEL_SELECTION_MODES,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  normaliseSceneCritterFishDarkness,
  normaliseSceneCritterFishOpacity,
  normaliseSceneCritterFishTintColor,
  normaliseSceneCritterFishTintStrength,
  normaliseSceneCritterScale,
  normaliseSceneCritterSchoolingIntensity,
  validateSceneCritterScale,
  validateSceneCritterSchoolingIntensity
} from "./sceneAppearanceConfiguration.js";

import {
  getCritterPreset,
  getCritterTypeForPreset,
  hasCritterPreset
} from "../critters/registry/critterPresetRegistry.js";

import {
  DEFAULT_SCENE_WALL_POLICY,
  normaliseSceneWallPolicy
} from "./wallBehaviourConfiguration.js";

import {
  normaliseSceneUserRegionRoleTags,
  validateRegionTagListsAreUnique,
  validateSceneUserRegionRoleTags
} from "./sceneRegionRoleConfiguration.js";

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "./sceneCritterFlagPaths.js";

import {
  createPopulationIdFromPreset,
  createUniquePopulationId as createSharedUniquePopulationId
} from "./scenePopulationIds.js";

import {
  doesScenePresetSupportFishAppearance
} from "./scenePresetCapabilities.js";

import {
  DEFAULT_SCENE_CRITTER_FISH_DARKNESS,
  DEFAULT_SCENE_CRITTER_FISH_OPACITY,
  DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,
  NEUTRAL_SCENE_CRITTER_FISH_DARKNESS,
  NEUTRAL_SCENE_CRITTER_FISH_OPACITY,
  NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH
} from "./sceneConfigurationDefaults.js";

import {
  normaliseOptionalIdentifier,
  normaliseRequiredIdentifier,
  parseJsonArrayStringIfPresent,
  requirePlainObject,
  areStringArraysEqual
} from "./sceneConfigurationValues.js";

import {
  normaliseIntensityId
} from "./sceneIntensityConfiguration.js";

import {
  normaliseSceneRenderOverrideMode,
  validateSceneRenderOverrideMode,
  normaliseSceneRenderLayerMode,
  validateSceneRenderLayerMode,
  normaliseSceneRenderDepthBand,
  validateSceneRenderDepthBand,
  normaliseSceneRenderZIndex,
  validateSceneRenderZIndex
} from "./sceneRenderConfiguration.js";

import {
  normaliseSceneLevelProviderMode,
  validateSceneLevelProviderMode,
  normaliseSceneLevelSelectionMode,
  validateSceneLevelSelectionMode,
  normaliseSceneLevelId,
  validateSceneLevelId,
  resolveRawSceneCritterElevation,
  normaliseSceneCritterElevation,
  validateSceneCritterElevation
} from "./sceneLevelConfiguration.js";

/**
 * Normalise one persisted population wall policy.
 *
 * Missing and empty values use the default wall policy.
 *
 * Public values are:
 *
 * - "ignore": Ambient Critters ignore movement walls.
 * - "respect": Ambient Critters respect movement walls, with each critter type
 *   deciding how to respond.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate wall policy.
 * @param {string} options.fallback - Default wall policy.
 * @returns {string} Supported normalised wall policy identifier.
 */
function normaliseSceneCritterWallPolicy({
  value,
  fallback
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  try {
    return normaliseSceneWallPolicy(
      candidate
    );
  } catch (error) {
    throw new Error(
      `${MODULE_TITLE} | ${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.WALL_POLICY} is not a supported wall policy.`,
      {
        cause:
          error
      }
    );
  }
}

/**
 * Validate one normalised population wall policy.
 *
 * @param {unknown} value - Candidate wall policy.
 * @returns {true} True when valid and already normalised.
 */
export function validateSceneCritterWallPolicy(
  value
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene critter wall policy must be a non-empty string.`
    );
  }

  const normalisedValue =
    normaliseSceneCritterWallPolicy({
      value,
      fallback:
        DEFAULT_SCENE_WALL_POLICY
    });

  if (
    normalisedValue !==
      value
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene critter wall policy must be normalised before validation. Older wall policies should be normalised through normaliseSceneCritterConfiguration() before validation.`
    );
  }

  return true;
}

/**
 * Normalise the Scene's population-entry array.
 *
 * The populations array is the authoritative population configuration. Missing
 * values resolve to an empty population list.
 *
 * @param {object} options - Normalisation options.
 * @returns {readonly Readonly<object>[]} Normalised entries.
 */
export function normaliseScenePopulationEntries({
  value,
  inheritedConfiguration
}) {
  const rawEntries =
    value === null ||
    value === undefined ||
    value === ""
      ? null
      : parseJsonArrayStringIfPresent(
          value
        );

  if (rawEntries === null) {
    return Object.freeze([]);
  }

  if (
    !Array.isArray(
      rawEntries
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.POPULATIONS} must be an array.`
    );
  }

  const usedIds =
    new Set();

  return Object.freeze(
    rawEntries.map(
      (
        entry,
        index
      ) => {
        const normalisedEntry =
          normaliseScenePopulationEntry({
            value:
              entry,
            inheritedConfiguration,
            index
          });

        const id =
          createUniquePopulationEntryId({
            preferredId:
              normalisedEntry.id,
            presetId:
              normalisedEntry.presetId,
            index,
            usedIds
          });

        usedIds.add(
          id
        );

        if (
          id ===
          normalisedEntry.id
        ) {
          return normalisedEntry;
        }

        return Object.freeze({
          ...normalisedEntry,
          id,
          populationId:
            id
        });
      }
    )
  );
}

/**
 * Normalise one Scene population entry.
 *
 * @param {object} options - Normalisation options.
 * @returns {Readonly<object>} Normalised population entry.
 */
function normaliseScenePopulationEntry({
  value,
  inheritedConfiguration,
  index
}) {
  const source =
    requirePlainObject(
      value,
      `Scene population entry ${index + 1}`
    );

  const presetId =
    normaliseOptionalIdentifier({
      value:
        source.presetId,
      fallback:
        inheritedConfiguration.presetId,
      contextLabel:
        `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.POPULATIONS}.${index}.presetId`
    });

  const id =
    createPopulationIdFromPreset({
      presetId,
      index
    });

  const enabled =
    true;

  const intensity =
    normaliseIntensityId({
      value:
        source.intensity,
      fallback:
        inheritedConfiguration.intensity
    });

  const scale =
    normaliseSceneCritterScale({
      value:
        source.scale,
      fallback:
        inheritedConfiguration.scale
    });

  const schoolingIntensity =
    normaliseSceneCritterSchoolingIntensity({
      value:
        source.schoolingIntensity,
      fallback:
        inheritedConfiguration.schoolingIntensity
    });

  const supportsFishAppearance =
    doesScenePresetSupportFishAppearance(
      presetId
    );

  const fishOpacity =
    normaliseSceneCritterFishOpacity({
      value:
        source.fishOpacity,
      fallback:
        supportsFishAppearance
          ? DEFAULT_SCENE_CRITTER_FISH_OPACITY
          : NEUTRAL_SCENE_CRITTER_FISH_OPACITY
    });

  const fishDarkness =
    normaliseSceneCritterFishDarkness({
      value:
        source.fishDarkness,
      fallback:
        supportsFishAppearance
          ? DEFAULT_SCENE_CRITTER_FISH_DARKNESS
          : NEUTRAL_SCENE_CRITTER_FISH_DARKNESS
    });

  const fishTintColor =
    normaliseSceneCritterFishTintColor({
      value:
        source.fishTintColor,
      fallback:
        inheritedConfiguration.fishTintColor
    });

  const fishTintStrength =
    normaliseSceneCritterFishTintStrength({
      value:
        source.fishTintStrength,
      fallback:
        supportsFishAppearance
          ? DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH
          : NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH
    });

  const wallPolicy =
    normaliseSceneCritterWallPolicy({
      value:
        source.wallPolicy,
      fallback:
        inheritedConfiguration.wallPolicy
    });

  const renderOverrideMode =
    normaliseSceneRenderOverrideMode({
      value:
        source.renderOverrideMode,
      fallback:
        inheritedConfiguration.renderOverrideMode
    });

  const renderLayerMode =
    normaliseSceneRenderLayerMode({
      value:
        source.renderLayerMode,
      fallback:
        inheritedConfiguration.renderLayerMode
    });

  const renderDepthBand =
    normaliseSceneRenderDepthBand({
      value:
        source.renderDepthBand,
      fallback:
        inheritedConfiguration.renderDepthBand
    });

  const renderZIndex =
    normaliseSceneRenderZIndex({
      value:
        source.renderZIndex,
      fallback:
        inheritedConfiguration.renderZIndex
    });

  const levelProviderMode =
    normaliseSceneLevelProviderMode({
      value:
        source.levelProviderMode ??
        inheritedConfiguration.levelProviderMode,
      fallback:
        inheritedConfiguration.levelProviderMode
    });

  const rawCritterElevation =
    resolveRawSceneCritterElevation(
      source
    );

  const critterElevation =
    normaliseSceneCritterElevation({
      value:
        rawCritterElevation,
      fallback:
        inheritedConfiguration.critterElevation
    });

  const levelSelectionMode =
    normaliseSceneLevelSelectionMode({
      value:
        source.levelSelectionMode ??
        (
          rawCritterElevation !== undefined
            ? CRITTER_LEVEL_SELECTION_MODES.EXPLICIT
            : undefined
        ),
      fallback:
        inheritedConfiguration.levelSelectionMode
    });

  const levelId =
    normaliseSceneLevelId({
      value:
        source.levelId,
      fallback:
        inheritedConfiguration.levelId
    });

  const confineRegionTags =
    normaliseSceneUserRegionRoleTags({
      value:
        source.confineRegionTags,
      fallback:
        inheritedConfiguration.confineRegionTags
    });

  const spawnRegionTags =
    normaliseSceneUserRegionRoleTags({
      value:
        source.spawnRegionTags,
      fallback:
        inheritedConfiguration.spawnRegionTags
    });

  const excludeRegionTags =
    normaliseSceneUserRegionRoleTags({
      value:
        source.excludeRegionTags,
      fallback:
        inheritedConfiguration.excludeRegionTags
    });

  const occludedRegionTags =
    normaliseSceneUserRegionRoleTags({
      value:
        source.occludedRegionTags,
      fallback:
        inheritedConfiguration.occludedRegionTags
    });

  validateRegionTagListsAreUnique({
    confine:
      confineRegionTags,
    spawn:
      spawnRegionTags,
    exclude:
      excludeRegionTags,
    occluded:
      occludedRegionTags
  });

  return Object.freeze({
    id,
    populationId:
      id,
    enabled,
    presetId,
    intensity,
    scale,
    schoolingIntensity,
    spiderHunting: hasCritterPreset(presetId) && getCritterPreset(presetId).typeId === "spider"
      ? normaliseSpiderHunting(source.spiderHunting) : DEFAULT_SPIDER_HUNTING,
    ...normaliseWebConfiguration(source, hasCritterPreset(presetId) ? getCritterPreset(presetId).typeId : null),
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
    source:
      "scene-population-entry"
  });
}

/**
 * Validate population-entry snapshots.
 *
 * @param {unknown} value - Candidate entry array.
 * @param {object} configuration - Parent Scene configuration.
 * @returns {true} True when valid.
 */
export function validateScenePopulationEntries(
  value,
  configuration
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene population entries must be an array.`
    );
  }

  const usedIds =
    new Set();

  for (
    const [
      index,
      entry
    ] of value.entries()
  ) {
    validateScenePopulationEntry(
      entry,
      index,
      usedIds,
      configuration
    );
  }

  return true;
}

/**
 * Validate one population entry.
 *
 * @param {object} entry - Population entry.
 * @param {number} index - Entry index.
 * @param {Set<string>} usedIds - Already seen ids.
 * @param {object} configuration - Parent configuration.
 * @returns {true} True when valid.
 */
function validateScenePopulationEntry(
  entry,
  index,
  usedIds,
  configuration
) {
  const values =
    requirePlainObject(
      entry,
      `Scene population entry ${index + 1}`
    );

  const id =
    normaliseRequiredIdentifier(
      values.id ??
      values.populationId,
      `Scene population entry ${index + 1} id`
    );

  if (
    usedIds.has(
      id
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Duplicate Scene population id "${id}".`
    );
  }

  usedIds.add(
    id
  );

  if (
    values.enabled !==
      true
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene population entry "${id}" enabled state must be true.`
    );
  }

  const preset =
    getCritterPreset(
      normaliseRequiredIdentifier(
        values.presetId,
        `Scene population entry "${id}" presetId`
      )
    );

  const critterType =
    getCritterTypeForPreset(
      preset
    );

  critterType.validatePreset(
    preset
  );

  validateWebConfiguration(values, preset.typeId);
  validateSpiderHunting(values.spiderHunting ?? DEFAULT_SPIDER_HUNTING);

  normaliseIntensityId({
    value:
      values.intensity,
    fallback:
      configuration.intensity
  });

  validateSceneCritterScale(
    values.scale
  );

  validateSceneCritterSchoolingIntensity(
    values.schoolingIntensity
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

  return true;
}

/**
 * Compare population entry arrays.
 *
 * @param {unknown} first - First array.
 * @param {unknown} second - Second array.
 * @returns {boolean} True when equivalent.
 */
export function arePopulationEntryArraysEqual(
  first,
  second
) {
  if (
    !Array.isArray(
      first
    ) ||
    !Array.isArray(
      second
    ) ||
    first.length !==
      second.length
  ) {
    return false;
  }

  return first.every(
    (
      entry,
      index
    ) =>
      arePopulationEntriesEqual(
        entry,
        second[index]
      )
  );
}

/**
 * Compare two normalised population entries.
 *
 * @param {object} first - First entry.
 * @param {object} second - Second entry.
 * @returns {boolean} True when equivalent.
 */
function arePopulationEntriesEqual(
  first,
  second
) {
  return Boolean(
    first &&
      second &&
      first.id === second.id &&
      first.presetId === second.presetId &&
      first.intensity === second.intensity &&
      Number(first.scale) === Number(second.scale) &&
      Number(first.schoolingIntensity) === Number(second.schoolingIntensity) &&
      (first.spiderHunting ?? DEFAULT_SPIDER_HUNTING) === (second.spiderHunting ?? DEFAULT_SPIDER_HUNTING) &&
      (first.websEnabled === true) === (second.websEnabled === true) &&
      Number(first.webSize ?? DEFAULT_WEB_SIZE) === Number(second.webSize ?? DEFAULT_WEB_SIZE) &&
      Number(first.webDensity ?? DEFAULT_WEB_DENSITY) === Number(second.webDensity ?? DEFAULT_WEB_DENSITY) &&
      Number(first.fishOpacity) === Number(second.fishOpacity) &&
      Number(first.fishDarkness) === Number(second.fishDarkness) &&
      first.fishTintColor === second.fishTintColor &&
      Number(first.fishTintStrength) === Number(second.fishTintStrength) &&
      first.wallPolicy === second.wallPolicy &&
      first.renderOverrideMode === second.renderOverrideMode &&
      first.renderLayerMode === second.renderLayerMode &&
      first.renderDepthBand === second.renderDepthBand &&
      Number(first.renderZIndex) === Number(second.renderZIndex) &&
      first.levelProviderMode === second.levelProviderMode &&
      first.levelSelectionMode === second.levelSelectionMode &&
      first.levelId === second.levelId &&
      Number(first.critterElevation) === Number(second.critterElevation) &&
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
      )
  );
}

/**
 * Resolve an id that is unique within one Scene population list.
 *
 * The first occurrence of an existing id is preserved so lifecycle records and
 * diagnostics remain attached where possible. Later duplicates are repaired
 * during normalisation so one bad saved flag cannot prevent Scene Config from
 * opening.
 *
 * @param {object} options - Id values.
 * @returns {string} Unique population id.
 */
function createUniquePopulationEntryId({
  preferredId,
  presetId,
  index,
  usedIds
}) {
  const id =
    createSharedUniquePopulationId({
      preferredId,
      presetId,
      index,
      usedIds,
      fallbackIdFactory:
        null
    });

  if (id) {
    return id;
  }

  throw new Error(
    `${MODULE_TITLE} | Unable to create a unique Scene population id for "${String(
      preferredId ??
        presetId ??
        "population"
    ).trim()}".`
  );
}
