// scripts/lifecycle/sceneLifecycle/sceneLifecycleConfigurationComparison.js

import {
  normaliseOptionalIdentifier
} from "./sceneLifecycleValues.js";

import {
  arePopulationEntryArraysEqual
} from "../../config/scenePopulationConfiguration.js";

/**
 * Compare two normalised Scene configurations after asynchronous loading.
 *
 * @param {object} currentConfiguration - Current Scene configuration.
 * @param {object} originalConfiguration - Configuration captured before await.
 * @returns {boolean} True when the render operation is still current.
 */
export function doSceneConfigurationsStillMatch(
  currentConfiguration,
  originalConfiguration
) {
  return (
    currentConfiguration?.presetId ===
      originalConfiguration?.presetId &&
    currentConfiguration.ignoreTimeSensitivity ===
      originalConfiguration?.ignoreTimeSensitivity &&
    currentConfiguration.naturalFoodSourceMode ===
      originalConfiguration?.naturalFoodSourceMode &&
    currentConfiguration.levelProviderMode ===
      originalConfiguration?.levelProviderMode &&
    currentConfiguration.intensity ===
      originalConfiguration?.intensity &&
    Number(
      currentConfiguration.scale
    ) ===
      Number(
        originalConfiguration?.scale
      ) &&
    normaliseOptionalIdentifier(
      currentConfiguration.wallPolicy
    ) ===
      normaliseOptionalIdentifier(
        originalConfiguration?.wallPolicy
      ) &&
    areStringArraysEqual(
      currentConfiguration.confineRegionTags,
      originalConfiguration?.confineRegionTags
    ) &&
    areStringArraysEqual(
      currentConfiguration.spawnRegionTags,
      originalConfiguration?.spawnRegionTags
    ) &&
    areStringArraysEqual(
      currentConfiguration.excludeRegionTags,
      originalConfiguration?.excludeRegionTags
    ) &&
    areStringArraysEqual(
      currentConfiguration.occludedRegionTags,
      originalConfiguration?.occludedRegionTags
    ) &&
    normaliseOptionalIdentifier(
      currentConfiguration.levelSelectionMode
    ) ===
      normaliseOptionalIdentifier(
        originalConfiguration?.levelSelectionMode
      ) &&
    normaliseOptionalIdentifier(
      currentConfiguration.levelId
    ) ===
      normaliseOptionalIdentifier(
        originalConfiguration?.levelId
      ) &&
    Number(
      currentConfiguration.critterElevation
    ) ===
      Number(
        originalConfiguration?.critterElevation
      ) &&
    arePopulationEntryArraysEqual(
      currentConfiguration.populationEntries ??
        currentConfiguration.populations ??
        [],
      originalConfiguration?.populationEntries ??
        originalConfiguration?.populations ??
        []
    )
  );
}

/**
 * Compare two string arrays by value and order.
 *
 * @param {unknown} first - First value.
 * @param {unknown} second - Second value.
 * @returns {boolean} True when both arrays contain the same strings.
 */
function areStringArraysEqual(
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
      value,
      index
    ) =>
      value ===
      second[
        index
      ]
  );
}
