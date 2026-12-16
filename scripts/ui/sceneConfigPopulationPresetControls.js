// scripts/ui/sceneConfigPopulationPresetControls.js

import {
  normaliseOptionalText,
  resolveFirstRegisteredCritterTypeId
} from "./sceneConfigCritterOptions.js";

import {
  isSelectElement
} from "./sceneConfigDomControls.js";

import {
  findPopulationFieldControl
} from "./sceneConfigPopulationFields.js";

/**
 * Keep visible type/subset controls consistent with the persisted preset ID.
 *
 * Scene data still stores only presetId. The type select exists to filter the
 * subset select and make the user-facing model clearer.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
export function syncPopulationPresetControls(
  partElement
) {
  for (
    const card of
    partElement.querySelectorAll(
      "[data-ambient-critters-population]"
    )
  ) {
    syncPopulationPresetControlsForCard(
      card
    );
  }
}

/**
 * Keep one population card's type/subset controls in agreement.
 *
 * @param {HTMLElement} card - Population card.
 */
export function syncPopulationPresetControlsForCard(
  card
) {
  const typeControl =
    findPopulationFieldControl({
      card,
      fieldName:
        "typeId"
    });

  const subsetControl =
    findPopulationFieldControl({
      card,
      fieldName:
        "presetId"
    });

  if (
    !isSelectElement(
      typeControl
    ) ||
    !isSelectElement(
      subsetControl
    )
  ) {
    return;
  }

  let selectedTypeId =
    normaliseOptionalText(
      typeControl.value
    ) ??
    resolveSelectedSubsetTypeId(
      subsetControl
    ) ??
    resolveFirstRegisteredCritterTypeId();

  let matchingSubsetOptions =
    findSubsetOptionsForType({
      subsetControl,
      typeId:
        selectedTypeId
    });

  if (
    matchingSubsetOptions.length ===
      0
  ) {
    selectedTypeId =
      resolveSelectedSubsetTypeId(
        subsetControl
      ) ??
      selectedTypeId;

    matchingSubsetOptions =
      findSubsetOptionsForType({
        subsetControl,
        typeId:
          selectedTypeId
      });
  }

  if (
    typeControl.value !==
    selectedTypeId
  ) {
    typeControl.value =
      selectedTypeId;
  }

  const selectedSubsetTypeId =
    resolveSelectedSubsetTypeId(
      subsetControl
    );

  if (
    selectedSubsetTypeId !==
      selectedTypeId &&
    matchingSubsetOptions[0]
  ) {
    subsetControl.value =
      matchingSubsetOptions[0].value;
  }

  for (
    const option of
    Array.from(
      subsetControl.options ?? []
    )
  ) {
    const visible =
      option.dataset
        ?.ambientCrittersPresetTypeId ===
      selectedTypeId;

    option.hidden =
      !visible;
    option.disabled =
      !visible;
  }

  const websSection = card.querySelector("[data-ambient-critters-population-web-details]");
  if (websSection) websSection.hidden = selectedTypeId !== "spider";
  const huntingSection = card.querySelector("[data-ambient-critters-population-hunting]");
  if (huntingSection) huntingSection.hidden = selectedTypeId !== "spider";
  if (selectedTypeId !== "spider") {
    const enabled = findPopulationFieldControl({card, fieldName: "websEnabled"});
    if (enabled) enabled.checked = false;
  }
}

/**
 * @param {object} options - Filter values.
 * @returns {HTMLOptionElement[]} Matching subset options.
 */
export function findSubsetOptionsForType({
  subsetControl,
  typeId
}) {
  return Array.from(
    subsetControl.options ?? []
  ).filter(
    (
      option
    ) =>
      option.dataset
        ?.ambientCrittersPresetTypeId ===
      typeId
  );
}

/**
 * @param {HTMLSelectElement} subsetControl - Subset select.
 * @returns {string|null} Selected option type id.
 */
export function resolveSelectedSubsetTypeId(
  subsetControl
) {
  return normaliseOptionalText(
    (
      subsetControl.selectedOptions?.[0] ??
      subsetControl.options?.[
        subsetControl.selectedIndex
      ]
    )?.dataset
      ?.ambientCrittersPresetTypeId
  );
}
