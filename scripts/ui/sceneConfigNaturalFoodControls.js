// scripts/ui/sceneConfigNaturalFoodControls.js

import {
  CRITTER_NATURAL_FOOD_SOURCE_MODES,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
} from "../module/moduleConstants.js";

import {
  doesPopulationCardSupportNaturalFoodSources
} from "./sceneConfigPopulationSupport.js";

/**
 * Sync the hidden Scene-level Natural Food flag from visible Ant controls.
 *
 * Natural Food is currently an Ant-specific feature, but the persisted setting
 * is still one Scene flag. Multiple visible ant sections therefore mirror the
 * same value.
 *
 * @param {object} options - Sync values.
 */
export function syncNaturalFoodSourceConfiguration({
  partElement,
  naturalFoodSourceModeInput
}) {
  updatePopulationNaturalFoodSourceSections(
    partElement
  );

  const allControls =
    getPopulationNaturalFoodSourceControls(
      partElement
    );

  const visibleControls =
    allControls.filter(
      isNaturalFoodSourceControlVisible
    );

  const mode =
    visibleControls.length > 0
      ? resolveRenderedNaturalFoodSourceMode({
          partElement,
          visibleControls,
          fallback:
            naturalFoodSourceModeInput.value
        })
      : CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF;

  naturalFoodSourceModeInput.value =
    mode;

  for (
    const control of
    allControls
  ) {
    if (
      control.value !==
        mode
    ) {
      control.value =
        mode;
    }
  }
}

/**
 * Show Natural Food controls only on population cards backed by Ant presets.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
export function updatePopulationNaturalFoodSourceSections(
  partElement
) {
  for (
    const card of
    partElement.querySelectorAll(
      "[data-ambient-critters-population]"
    )
  ) {
    const details =
      card.querySelector(
        "[data-ambient-critters-population-natural-food-source-details]"
      );

    if (!details) {
      continue;
    }

    details.hidden =
      !doesPopulationCardSupportNaturalFoodSources(
        card
      );
  }
}

/**
 * Collect Natural Food controls from population sections.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 * @returns {HTMLElement[]} Select controls.
 */
export function getPopulationNaturalFoodSourceControls(
  partElement
) {
  return Array.from(
    partElement.querySelectorAll(
      "[data-ambient-critters-population-natural-food-source-mode]"
    )
  );
}

/**
 * Determine whether one Natural Food control is currently visible.
 *
 * @param {HTMLElement} control - Natural Food select.
 * @returns {boolean} True when visible.
 */
export function isNaturalFoodSourceControlVisible(
  control
) {
  return !control.closest(
    "[data-ambient-critters-population-natural-food-source-details][hidden]"
  );
}

/**
 * Resolve the Natural Food mode currently chosen in the rendered UI.
 *
 * @param {object} options - Resolution values.
 * @returns {string} Selected mode.
 */
export function resolveRenderedNaturalFoodSourceMode({
  partElement,
  visibleControls,
  fallback
}) {
  const activeElement =
    partElement.ownerDocument?.activeElement;

  const activeControl =
    visibleControls.find(
      (
        control
      ) =>
        control ===
        activeElement
    );

  return String(
    activeControl?.value ??
    visibleControls[0]?.value ??
    fallback ??
    DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
  );
}
