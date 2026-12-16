// scripts/config/scenePresetCapabilities.js

/**
 * Purpose
 *
 * This module answers capability questions for Scene population presets. It
 * reads registered preset metadata only; it does not normalise Scene flags,
 * resolve population counts, or validate critter type definitions.
 */

import {
  getCritterPreset
} from "../critters/registry/critterPresetRegistry.js";

const NATURAL_FOOD_SOURCE_CRITTER_TYPE_IDS =
  Object.freeze([
    "ant"
  ]);

/**
 * Determine whether any normalised population entry supports Natural Food.
 *
 * @param {readonly object[]} populationEntries - Normalised entries.
 * @returns {boolean} True when the Scene can use Natural Food.
 */
export function doScenePopulationEntriesSupportNaturalFoodSources(
  populationEntries
) {
  return Array.isArray(
    populationEntries
  ) &&
    populationEntries.some(
      (
        entry
      ) =>
        doesScenePresetSupportNaturalFoodSources(
          entry?.presetId
        )
    );
}

/**
 * Determine whether a preset's critter type supports Natural Food.
 *
 * @param {string|null} presetId - Preset id.
 * @returns {boolean} True when supported.
 */
export function doesScenePresetSupportNaturalFoodSources(
  presetId
) {
  const id =
    typeof presetId ===
      "string"
      ? presetId.trim()
      : "";

  if (
    id.length ===
      0
  ) {
    return false;
  }

  try {
    return NATURAL_FOOD_SOURCE_CRITTER_TYPE_IDS.includes(
      getCritterPreset(
        id
      )?.typeId
    );
  } catch (_error) {
    return false;
  }
}

/**
 * Determine whether one preset should receive fish appearance defaults.
 *
 * @param {string|null} presetId - Preset identifier.
 * @returns {boolean} True when the preset belongs to the fish critter type.
 */
export function doesScenePresetSupportFishAppearance(
  presetId
) {
  const id =
    typeof presetId ===
      "string"
      ? presetId.trim()
      : "";

  if (
    id.length ===
      0
  ) {
    return false;
  }

  try {
    return getCritterPreset(
      id
    )?.typeId ===
      "fish";
  } catch (_error) {
    return false;
  }
}
