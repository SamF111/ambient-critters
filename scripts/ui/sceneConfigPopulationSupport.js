// scripts/ui/sceneConfigPopulationSupport.js

import {
  doesCritterTypeSupportSchooling,
  doesPresetSupportNaturalFoodSources,
  doesPresetSupportSchooling,
  normaliseOptionalText
} from "./sceneConfigCritterOptions.js";

import {
  isSelectElement
} from "./sceneConfigDomControls.js";

import {
  findPopulationFieldControl
} from "./sceneConfigPopulationFields.js";

/**
 * Determine whether the selected preset on a card supports schooling controls.
 *
 * @param {HTMLElement} card - Population card.
 * @returns {boolean} True when supported.
 */
export function doesPopulationCardSupportSchooling(
  card
) {
  const presetControl =
    findPopulationFieldControl({
      card,
      fieldName:
        "presetId"
    });

  const selectedOption =
    isSelectElement(
      presetControl
    )
      ? presetControl.selectedOptions?.[0] ??
        presetControl.options?.[
          presetControl.selectedIndex
        ]
      : null;

  const typeId =
    normaliseOptionalText(
      selectedOption?.dataset
        ?.ambientCrittersPresetTypeId
    );

  if (
    typeId
  ) {
    return doesCritterTypeSupportSchooling(
      typeId
    );
  }

  return doesPresetSupportSchooling(
    presetControl?.value
  );
}

/**
 * Determine whether the selected preset on a card supports Natural Food.
 *
 * @param {HTMLElement} card - Population card.
 * @returns {boolean} True when Natural Food should be shown.
 */
export function doesPopulationCardSupportNaturalFoodSources(
  card
) {
  const presetControl =
    findPopulationFieldControl({
      card,
      fieldName:
        "presetId"
    });

  const selectedOption =
    presetControl?.selectedOptions?.[0] ??
    null;

  if (
    selectedOption?.dataset
      ?.ambientCrittersSupportsNaturalFoodSources ===
      "true"
  ) {
    return true;
  }

  return doesPresetSupportNaturalFoodSources(
    presetControl?.value
  );
}
