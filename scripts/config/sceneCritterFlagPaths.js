// scripts/config/sceneCritterFlagPaths.js

/**
 * Purpose
 *
 * This module owns Ambient Critters' persisted Scene flag keys, complete flag
 * paths, and updateScene path matching. It does not normalise Scene values or
 * resolve critter populations.
 */

import {
  MODULE_ID
} from "../module/moduleConstants.js";

/**
 * Scene flag namespace used by Ambient Critters.
 *
 * Scene documents store configuration at:
 *
 *     flags.ambient-critters
 */
export const SCENE_CRITTER_FLAG_NAMESPACE =
  MODULE_ID;

/**
 * Stable Scene flag keys.
 *
 * These values are persisted in Scene documents and should not be renamed
 * without an explicit migration.
 */
export const SCENE_CRITTER_FLAG_KEYS =
  Object.freeze({
    PRESET_ID:
      "presetId",

    INTENSITY:
      "intensity",

    SCALE:
      "scale",

    SCHOOLING_INTENSITY:
      "schoolingIntensity",

    FISH_OPACITY:
      "fishOpacity",

    FISH_DARKNESS:
      "fishDarkness",

    FISH_TINT_COLOR:
      "fishTintColor",

    FISH_TINT_STRENGTH:
      "fishTintStrength",

    WALL_POLICY:
      "wallPolicy",

    RENDER_OVERRIDE_MODE:
      "renderOverrideMode",

    RENDER_LAYER_MODE:
      "renderLayerMode",

    RENDER_DEPTH_BAND:
      "renderDepthBand",

    RENDER_Z_INDEX:
      "renderZIndex",

    LEVEL_PROVIDER_MODE:
      "levelProviderMode",

    LEVEL_SELECTION_MODE:
      "levelSelectionMode",

    LEVEL_ID:
      "levelId",

    CRITTER_ELEVATION:
      "critterElevation",

    CONFINE_REGION_TAGS:
      "confineRegionTags",

    SPAWN_REGION_TAGS:
      "spawnRegionTags",

    EXCLUDE_REGION_TAGS:
      "excludeRegionTags",

    OCCLUDED_REGION_TAGS:
      "occludedRegionTags",

    NATURAL_FOOD_SOURCE_MODE:
      "naturalFoodSourceMode",

    IGNORE_TIME_SENSITIVITY:
      "ignoreTimeSensitivity",

    POPULATIONS:
      "populations"
  });

/**
 * Lowercase Scene configuration keys for UI and generic configuration code.
 */
export const SCENE_CONFIGURATION_KEYS =
  Object.freeze({
    naturalFoodSourceMode:
      SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE,

    ignoreTimeSensitivity:
      SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY,

    populations:
      SCENE_CRITTER_FLAG_KEYS.POPULATIONS
  });

/**
 * Form field names used by Scene Configuration UI consumers.
 */
export const SCENE_CONFIGURATION_FIELD_NAMES =
  Object.freeze({
    naturalFoodSourceMode:
      SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE,

    ignoreTimeSensitivity:
      SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY,

    populations:
      SCENE_CRITTER_FLAG_KEYS.POPULATIONS
  });

/**
 * Complete dot-path to the module-owned Scene flag object.
 */
export const SCENE_CRITTER_FLAG_PATH =
  `flags.${SCENE_CRITTER_FLAG_NAMESPACE}`;

/**
 * Determine whether an updateScene change object affects Ambient Critters.
 *
 * Foundry and other modules may supply either expanded nested changes:
 *
 *     { flags: { "ambient-critters": { populations: [] } } }
 *
 * or flattened dot-path changes:
 *
 *     { "flags.ambient-critters.populations": [] }
 *     { "flags.ambient-critters.naturalFoodSourceMode": "active" }
 *     { "flags.ambient-critters.populations.0.wallPolicy": "respect" }
 *
 * Every property beneath the module-owned namespace is relevant. Module flag
 * deletion syntax is also recognised.
 *
 * @param {unknown} changed - updateScene differential data.
 * @returns {boolean} True when Ambient Critters Scene flags changed.
 */
export function doesSceneUpdateAffectAmbientCritters(
  changed
) {
  if (
    !changed ||
    typeof changed !==
      "object" ||
    Array.isArray(
      changed
    )
  ) {
    return false;
  }

  return objectContainsAmbientCrittersFlagPath(
    changed
  );
}

/**
 * Determine whether an updateScene change object can affect configured wall
 * policies. Wall policy now lives on population entries, so the persisted
 * populations flag is the rebuild boundary.
 *
 * @param {unknown} changed - updateScene differential data.
 * @returns {boolean} True when the wall policy changed.
 */
export function doesSceneUpdateAffectWallPolicy(
  changed
) {
  if (
    !changed ||
    typeof changed !==
      "object" ||
    Array.isArray(
      changed
    )
  ) {
    return false;
  }

  return objectContainsSpecificAmbientCrittersFlagPath(
    changed,
    SCENE_CRITTER_FLAG_KEYS.POPULATIONS
  );
}

/**
 * Determine whether an updateScene change object affects critter configuration.
 *
 * Every remaining Ambient Critters Scene flag belongs to critter configuration.
 *
 * @param {unknown} changed - updateScene differential data.
 * @returns {boolean} True when Ambient Critters Scene flags changed.
 */
export function doesSceneUpdateAffectCritterConfiguration(
  changed
) {
  if (
    !changed ||
    typeof changed !==
      "object" ||
    Array.isArray(
      changed
    )
  ) {
    return false;
  }

  return objectContainsKnownCritterFlagPath(
    changed
  );
}

/**
 * Determine whether one update path targets the module-owned Scene flags.
 *
 * @param {string} path - Candidate change path.
 * @returns {boolean} True when relevant.
 */
export function isAmbientCrittersFlagPath(
  path
) {
  const normalisedPath =
    String(
      path
    ).trim();

  const namespacePath =
    SCENE_CRITTER_FLAG_PATH;

  const deleteNamespacePath =
    `flags.-=${SCENE_CRITTER_FLAG_NAMESPACE}`;

  return (
    normalisedPath ===
      namespacePath ||
    normalisedPath.startsWith(
      `${namespacePath}.`
    ) ||
    normalisedPath ===
      deleteNamespacePath ||
    normalisedPath.startsWith(
      `${deleteNamespacePath}.`
    )
  );
}

/**
 * Determine whether one update path targets one exact module-owned Scene flag.
 *
 * @param {string} path - Candidate change path.
 * @param {string} flagKey - Module-owned Scene flag key.
 * @returns {boolean} True when the exact flag path is relevant.
 */
export function isSpecificAmbientCrittersFlagPath(
  path,
  flagKey
) {
  const normalisedPath =
    String(
      path
    ).trim();

  const namespacePath =
    SCENE_CRITTER_FLAG_PATH;

  const exactFlagPath =
    `${namespacePath}.${flagKey}`;

  const expandedFlagPath =
    `flags.${SCENE_CRITTER_FLAG_NAMESPACE}.${flagKey}`;

  const deleteExactFlagPath =
    `flags.${SCENE_CRITTER_FLAG_NAMESPACE}.-=${flagKey}`;

  return (
    normalisedPath ===
      exactFlagPath ||
    normalisedPath.startsWith(
      `${exactFlagPath}.`
    ) ||
    normalisedPath ===
      expandedFlagPath ||
    normalisedPath.startsWith(
      `${expandedFlagPath}.`
    ) ||
    normalisedPath ===
      deleteExactFlagPath
  );
}

/**
 * Recursively inspect expanded and flattened update paths.
 *
 * @param {object} value - Current change object.
 * @param {string} [parentPath=""] - Accumulated path.
 * @returns {boolean} True when a relevant path is present.
 */
function objectContainsAmbientCrittersFlagPath(
  value,
  parentPath = ""
) {
  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      isAmbientCrittersFlagPath(
        path
      )
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      !Array.isArray(
        child
      ) &&
      objectContainsAmbientCrittersFlagPath(
        child,
        path
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Recursively inspect expanded and flattened update paths for one exact
 * module-owned flag key.
 *
 * @param {object} value - Current change object.
 * @param {string} flagKey - Module-owned Scene flag key.
 * @param {string} [parentPath=""] - Accumulated path.
 * @returns {boolean} True when the exact flag path is present.
 */
function objectContainsSpecificAmbientCrittersFlagPath(
  value,
  flagKey,
  parentPath = ""
) {
  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      isSpecificAmbientCrittersFlagPath(
        path,
        flagKey
      )
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      !Array.isArray(
        child
      ) &&
      objectContainsSpecificAmbientCrittersFlagPath(
        child,
        flagKey,
        path
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Recursively inspect update paths for currently supported critter flags.
 *
 * Legacy or foreign values under the Ambient Critters namespace are ignored.
 * In particular, the retired webDensity flag no longer triggers population
 * lifecycle work.
 *
 * @param {object} value - Current change object.
 * @param {string} [parentPath=""] - Accumulated path.
 * @returns {boolean} True when a supported critter flag path is present.
 */
function objectContainsKnownCritterFlagPath(
  value,
  parentPath = ""
) {
  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      path ===
        `flags.-=${SCENE_CRITTER_FLAG_NAMESPACE}`
    ) {
      return true;
    }

    if (
      path ===
        SCENE_CRITTER_FLAG_PATH &&
      (
        !child ||
        typeof child !==
          "object" ||
        Array.isArray(
          child
        )
      )
    ) {
      return true;
    }

    if (
      Object.values(
        SCENE_CRITTER_FLAG_KEYS
      ).some(
        (
          flagKey
        ) =>
          isSpecificAmbientCrittersFlagPath(
            path,
            flagKey
          )
      )
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      !Array.isArray(
        child
      ) &&
      objectContainsKnownCritterFlagPath(
        child,
        path
      )
    ) {
      return true;
    }
  }

  return false;
}

