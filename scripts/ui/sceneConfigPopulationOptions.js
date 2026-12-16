// scripts/ui/sceneConfigPopulationOptions.js

import {
  CRITTER_NATURAL_FOOD_SOURCE_MODES,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
} from "../module/moduleConstants.js";

import {
  CRITTER_INTENSITY_OPTIONS
} from "../config/sceneCritterConfiguration.js";

import {
  doPopulationEntriesSupportNaturalFoodSources
} from "./sceneConfigCritterOptions.js";

import {
  resolveDensityIntensityDescription,
  resolveDensityIntensityLabel,
  resolveWallPolicyLabel
} from "./sceneConfigDisplayMetadata.js";

/**
 * Summarise one population's wall behaviour for a collapsed subsection.
 *
 * @param {object} options - Wall values.
 * @returns {string} Wall behaviour summary.
 */
export function createWallBehaviourSummary({
  wallPolicy
}) {
  return resolveWallPolicyLabel(
    wallPolicy
  );
}

/**
 * Create density/intensity options.
 *
 * @param {string} selectedIntensity - Selected intensity id.
 * @returns {readonly Readonly<object>[]} Intensity options.
 */
export function createIntensityOptions(
  selectedIntensity
) {
  return Object.freeze(
    CRITTER_INTENSITY_OPTIONS
      .map(
        (
          option
        ) =>
          Object.freeze({
            value:
              option.id,

            label:
              resolveDensityIntensityLabel(
                option
              ),

            description:
              resolveDensityIntensityDescription(
                option
              ),

            densityLabel:
              resolveDensityIntensityLabel(
                option
              ),

            selected:
              option.id ===
              selectedIntensity
          })
      )
  );
}

/**
 * Resolve the submitted Natural Food mode for the currently configured
 * population set.
 *
 * @param {object} options - Resolution values.
 * @returns {string} Natural Food mode.
 */
export function resolveNaturalFoodSourceModeForPopulationEntries({
  populationEntries,
  naturalFoodSourceMode
}) {
  return doPopulationEntriesSupportNaturalFoodSources(
    populationEntries
  )
    ? (
        naturalFoodSourceMode ??
        DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
      )
    : CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF;
}
