// scripts/ui/sceneConfigApplication.js

import {
  BASE_CRITTER_LEVEL_ID,
  CRITTER_LEVEL_SELECTION_MODES,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  DEFAULT_SCENE_CRITTER_FISH_DARKNESS,
  DEFAULT_SCENE_CRITTER_FISH_OPACITY,
  DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
  DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,
  NEUTRAL_SCENE_CRITTER_FISH_DARKNESS,
  NEUTRAL_SCENE_CRITTER_FISH_OPACITY,
  NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH
} from "../config/sceneCritterConfiguration.js";

import {
  formatRegionRoleTagsForInput
} from "../config/regionTagConfiguration.js";

import "./sceneConfigConstants.js";

import {
  resolveSceneWallPolicyValue
} from "./sceneConfigDisplayMetadata.js";

import {
  normaliseOptionalText,
  resolveFirstRegisteredCritterTypeId,
  resolvePresetById
} from "./sceneConfigCritterOptions.js";

import {
  createFieldNameSelector,
  isCheckboxInput,
  isHiddenInput
} from "./sceneConfigDomControls.js";

import {
  createSceneConfigHookRegistration
} from "./sceneConfigHookRegistration.js";

import {
  SCENE_CONFIG_FIELD_NAMES
} from "./sceneConfigFieldNames.js";

import {
  createSceneConfigTemplateContext
} from "./sceneConfigTemplateContext.js";

import {
  getPopulationNaturalFoodSourceControls,
  syncNaturalFoodSourceConfiguration
} from "./sceneConfigNaturalFoodControls.js";

import {
  readSelectedSceneConfigurationPresetPayload,
  updateScenePresetRegionWarning
} from "./sceneConfigPresetControls.js";

import {
  sampleFishTintColour,
  updatePopulationSchoolingSections
} from "./sceneConfigFishControls.js";

import {
  syncPopulationPresetControls,
  syncPopulationPresetControlsForCard
} from "./sceneConfigPopulationPresetControls.js";

import {
  createPopulationIdFromPreset,
  createUniquePopulationId
} from "./sceneConfigPopulationIds.js";

import {
  createDuplicatePopulationEntryFromCard,
  createPopulationIdSetFromCards,
  readPopulationEntriesFromPart
} from "./sceneConfigPopulationSerialization.js";

import {
  createPopulationCardSummaryFromCard,
  createPopulationRegionSummaryFromCard,
  createPopulationWallBehaviourSummaryFromCard
} from "./sceneConfigPopulationSummaries.js";

import {
  findPopulationFieldControl,
  isPopulationControlEvent,
  readPopulationStringValue,
  setPopulationStringControlValue
} from "./sceneConfigPopulationFields.js";

import {
  resolveSceneConfigLevelProviderMode,
  setPopulationElevationControlValue,
  synchronisePopulationLevelMetadata
} from "./sceneConfigLevelControls.js";

import {
  registerSceneConfigLevelRefreshHooks,
  trackSceneConfigPart
} from "./sceneConfigLevelRefresh.js";

import {
  setRenderedRegionTagRoleValidity
} from "./sceneConfigRegionTagControls.js";

const sceneConfigPartControlListeners = new WeakMap();
const populationControlIds = new WeakMap();
let nextPopulationControlId = 1;

export {
  SCENE_CONFIG_PART_ID,
  SCENE_CONFIG_TEMPLATE_PATH
} from "./sceneConfigConstants.js";

export {
  SCENE_CONFIG_FIELD_NAMES
} from "./sceneConfigFieldNames.js";

export const registerSceneConfigHooks =
  createSceneConfigHookRegistration({
    createTemplateContext:
      createSceneConfigTemplateContext,

    activateControls:
      activateSceneConfigControls,

    registerLevelRefreshHooks:
      registerSceneConfigLevelRefreshHooks
  });

/** Replace one part's module listeners after every new listener binds successfully. */
function replaceSceneConfigPartControlListeners(partElement, listeners) {
  const attemptedListeners = [];

  try {
    for (const entry of listeners) {
      attemptedListeners.push(entry);
      const [target, type, listener] = entry;
      target.addEventListener(type, listener);
    }
  } catch (error) {
    for (const [target, type, listener] of attemptedListeners) {
      target.removeEventListener(type, listener);
    }
    throw error;
  }

  for (const [target, type, listener] of sceneConfigPartControlListeners.get(partElement) ?? []) {
    target.removeEventListener(type, listener);
  }
  sceneConfigPartControlListeners.set(partElement, listeners);
}

/**
 * Activate population editor behaviour for the module-owned part.
 *
 * This changes only local form-control disabled states. Scene persistence
 * remains owned by Foundry's ordinary SceneConfig form submission.
 *
 * @param {object} application - SceneConfig application.
 * @param {HTMLElement} partElement - Rendered module part.
 */
function activateSceneConfigControls(
  application,
  partElement
) {
  if (
    !partElement ||
    typeof partElement.querySelector !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene Configuration part did not render an HTMLElement.`
    );
  }

  const populationsInput =
    partElement.querySelector(
      createFieldNameSelector(
        SCENE_CONFIG_FIELD_NAMES.populations
      )
    );

  const naturalFoodSourceModeInput =
    partElement.querySelector(
      "[data-ambient-critters-natural-food-source-mode]"
    );

  const populationList =
    partElement.querySelector(
      "[data-ambient-critters-population-list]"
    );

  const scenePresetSelect =
    partElement.querySelector(
      "[data-ambient-critters-scene-preset-select]"
    );

  const scenePresetApplyButton =
    partElement.querySelector(
      "[data-ambient-critters-apply-scene-preset]"
    );

  const scenePresetRegionWarning =
    partElement.querySelector(
      "[data-ambient-critters-scene-preset-region-warning]"
    );

  if (
    !isHiddenInput(
      populationsInput
    ) ||
    !isHiddenInput(
      naturalFoodSourceModeInput
    ) ||
    !populationList
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene Configuration population fields could not be resolved.`
    );
  }

  const editable =
    application?.isEditable !==
      false;

  const syncPopulationConfiguration =
    () => {
      syncPopulationPresetControls(
        partElement
      );

      updatePopulationSchoolingSections(
        partElement
      );

      const populationEntries =
        readPopulationEntriesFromPart(
          partElement
        );

      populationsInput.value =
        JSON.stringify(
          populationEntries
        );

      syncNaturalFoodSourceConfiguration({
        partElement,
        naturalFoodSourceModeInput
      });
    };

  const updateDependentControls =
    () => {
      const disabled =
        !editable;

      for (
        const control of
        partElement.querySelectorAll(
          "[data-ambient-critters-population-control]"
        )
      ) {
        control.disabled =
          disabled;
      }

      for (
        const button of
        partElement.querySelectorAll(
          "[data-ambient-critters-add-population], [data-ambient-critters-duplicate-population], [data-ambient-critters-remove-population]"
        )
      ) {
        button.disabled =
          disabled;
      }

      updatePopulationRemoveButtonStates(
        partElement
      );
    };

  const listeners = [];

  listeners.push([
    partElement,
    "input",
    (
      event
    ) => {
      if (
        isPopulationControlEvent(
          event
        )
      ) {
        syncPopulationConfiguration();
        updatePopulationCardSummaries(
          partElement
        );
      }
    }
  ]);

  listeners.push([
    partElement,
    "change",
    (
      event
    ) => {
      const elevationSelect =
        event.target?.closest?.(
          "[data-ambient-critters-elevation-select]"
        );

      if (elevationSelect) {
        synchronisePopulationLevelMetadata(
          elevationSelect.closest(
            "[data-ambient-critters-population]"
          ),
          elevationSelect
        );
      }

      if (
        isPopulationControlEvent(
          event
        )
      ) {
        syncPopulationConfiguration();
        updatePopulationCardSummaries(
          partElement
        );
      }
    }
  ]);

  listeners.push([
    partElement,
    "click",
    (
      event
    ) => {
      const target =
        event.target;

      const summary =
        target?.closest?.(
          "[data-ambient-critters-population-summary]"
        );

      if (summary) {
        const card =
          summary.closest(
            "[data-ambient-critters-population]"
          );

        globalThis.setTimeout?.(
          () => {
            if (
              card?.open ===
                true
            ) {
              collapseOtherPopulationCards({
                partElement,
                activeCard:
                  card
              });
            }
          },
          0
        );

        return;
      }

      const applyScenePresetButton =
        target?.closest?.(
          "[data-ambient-critters-apply-scene-preset]"
        );

      if (applyScenePresetButton) {
        event.preventDefault();

        if (
          applySelectedSceneConfigurationPreset({
            partElement,
            presetSelect:
              scenePresetSelect,
            naturalFoodSourceModeInput
          })
        ) {
          syncPopulationConfiguration();
          updatePopulationCardIndexes(
            partElement
          );
          updatePopulationCardSummaries(
            partElement
          );
          ensureOnePopulationCardExpanded(
            partElement
          );
          updateDependentControls();
        }

        return;
      }

      const tintSamplerButton =
        target?.closest?.(
          "[data-ambient-critters-fish-tint-sampler]"
        );

      if (tintSamplerButton) {
        event.preventDefault();

        sampleFishTintColour({
          button:
            tintSamplerButton,
          partElement,
          syncPopulationConfiguration,
          updatePopulationCardSummaries,
          isCurrent: () =>
            sceneConfigPartControlListeners.get(partElement) === listeners &&
            application?.isEditable !== false
        });

        return;
      }

      const addButton =
        target?.closest?.(
          "[data-ambient-critters-add-population]"
        );

      if (addButton) {
        event.preventDefault();

        const addedCard =
          appendPopulationCard(
            partElement
          );

        if (addedCard) {
          expandPopulationCard({
            partElement,
            card:
              addedCard
          });
        }

        syncPopulationConfiguration();
        updateDependentControls();

        return;
      }

      const duplicateButton =
        target?.closest?.(
          "[data-ambient-critters-duplicate-population]"
        );

      if (duplicateButton) {
        event.preventDefault();

        const duplicatedCard =
          duplicatePopulationCard(
            partElement,
            duplicateButton
          );

        if (duplicatedCard) {
          expandPopulationCard({
            partElement,
            card:
              duplicatedCard
          });
        }

        syncPopulationConfiguration();
        updateDependentControls();

        return;
      }

      const removeButton =
        target?.closest?.(
          "[data-ambient-critters-remove-population]"
        );

      if (removeButton) {
        event.preventDefault();

        removePopulationCard(
          partElement,
          removeButton
        );

        syncPopulationConfiguration();
        updateDependentControls();
      }
    }
  ]);

  if (
    scenePresetSelect &&
    scenePresetApplyButton
  ) {
    listeners.push([
      scenePresetSelect,
      "change",
      () => {
        scenePresetApplyButton.disabled =
          !editable ||
          !scenePresetSelect.value;

        updateScenePresetRegionWarning({
          presetSelect:
            scenePresetSelect,
          warningElement:
            scenePresetRegionWarning
        });
      }
    ]);

    scenePresetApplyButton.disabled =
      !editable ||
      !scenePresetSelect.value;

    updateScenePresetRegionWarning({
      presetSelect:
        scenePresetSelect,
      warningElement:
        scenePresetRegionWarning
    });
  }

  for (
    const elevationSelect of
    partElement.querySelectorAll(
      "[data-ambient-critters-elevation-select]"
    )
  ) {
    synchronisePopulationLevelMetadata(
      elevationSelect.closest(
        "[data-ambient-critters-population]"
      ),
      elevationSelect
    );
  }

  syncPopulationConfiguration();
  updatePopulationCardIndexes(
    partElement
  );
  updatePopulationCardSummaries(
    partElement
  );
  updateDependentControls();

  replaceSceneConfigPartControlListeners(partElement, listeners);
  trackSceneConfigPart(
    application,
    partElement,
    syncPopulationConfiguration
  );
}

/**
 * Apply one selected JSON-backed Scene preset to the rendered form.
 *
 * @param {object} options - Apply context.
 * @param {HTMLElement} options.partElement - SceneConfig part.
 * @param {HTMLSelectElement|null} options.presetSelect - Preset select.
 * @param {HTMLInputElement} options.naturalFoodSourceModeInput - Hidden natural-food field.
 * @returns {boolean} True when a preset was applied.
 */
function applySelectedSceneConfigurationPreset({
  partElement,
  presetSelect,
  naturalFoodSourceModeInput
}) {
  const presetPayload =
    readSelectedSceneConfigurationPresetPayload(
      presetSelect
    );

  if (!presetPayload || !Array.isArray(presetPayload.populations)) {
    return false;
  }

  if (!replacePopulationCardsFromPreset({
    partElement,
    populationEntries:
      presetPayload.populations
  })) {
    return false;
  }

  setBooleanInputValue({
    partElement,
    name:
      SCENE_CONFIG_FIELD_NAMES.ignoreTimeSensitivity,
    checked:
      presetPayload.ignoreTimeSensitivity ===
        true
  });

  naturalFoodSourceModeInput.value =
    String(
      presetPayload.naturalFoodSourceMode ??
      DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
    );

  for (
    const control of
    getPopulationNaturalFoodSourceControls(
      partElement
    )
  ) {
    control.value =
      naturalFoodSourceModeInput.value;
  }

  return true;
}

/**
 * Set a named checkbox in the Scene config form when present.
 *
 * @param {object} options - Checkbox values.
 * @param {HTMLElement} options.partElement - SceneConfig part.
 * @param {string} options.name - Field name.
 * @param {boolean} options.checked - Checked state.
 */
function setBooleanInputValue({
  partElement,
  name,
  checked
}) {
  const input =
    partElement.querySelector(
      createFieldNameSelector(
        name
      )
    );

  if (
    isCheckboxInput(
      input
    )
  ) {
    input.checked =
      checked;
  }
}

/**
 * Replace rendered population cards with entries from a Scene preset.
 *
 * @param {object} options - Replacement values.
 * @param {HTMLElement} options.partElement - SceneConfig part.
 * @param {readonly object[]} options.populationEntries - Preset entries.
 * @returns {boolean} True when all requested cards were available and applied.
 */
function replacePopulationCardsFromPreset({
  partElement,
  populationEntries
}) {
  const list =
    partElement.querySelector(
      "[data-ambient-critters-population-list]"
    );

  if (!list) {
    return false;
  }

  const requestedEntries =
    populationEntries;

  const cards =
    Array.from(
      list.querySelectorAll(
        "[data-ambient-critters-population]"
      )
    );

  const originalCards = new Set(cards);
  let growthComplete = false;

  try {
    while (cards.length < requestedEntries.length) {
      const card = appendPopulationCard(partElement);
      if (!card || card.parentElement !== list) return false;
      cards.push(card);
    }
    growthComplete = true;
  } finally {
    if (!growthComplete) {
      for (const card of list.querySelectorAll("[data-ambient-critters-population]")) {
        if (!originalCards.has(card)) card.remove();
      }
      updatePopulationCardIndexes(partElement);
    }
  }

  while (
    cards.length >
    requestedEntries.length
  ) {
    cards.pop()?.remove();
  }

  requestedEntries.forEach(
    (
      entry,
      index
    ) => {
      const card =
        cards[index];

      if (card) {
        applyPopulationEntryToCard({
          card,
          entry,
          index
        });
      }
    }
  );

  return true;
}

/**
 * Apply one serialisable population entry to an existing card.
 *
 * @param {object} options - Card values.
 * @param {HTMLElement} options.card - Population card.
 * @param {object} options.entry - Population entry.
 * @param {number} options.index - Zero-based card index.
 */
function applyPopulationEntryToCard({
  card,
  entry,
  index
}) {
  const presetId =
    normaliseOptionalText(
      entry?.presetId
    ) ??
    "ant-black";

  const typeId =
    resolvePresetById(
      presetId
    )?.typeId ??
    resolveFirstRegisteredCritterTypeId();

  setPopulationStringControlValue({
    card,
    fieldName:
      "typeId",
    value:
      typeId
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "presetId",
    value:
      presetId
  });

  syncPopulationPresetControlsForCard(
    card
  );

  const id =
    normaliseOptionalText(
      entry?.id ??
      entry?.populationId
    ) ??
    createPopulationIdFromPreset({
      presetId,
      index
    });

  for (
    const [
      fieldName,
      fallback
    ] of
    [
      [
        "id",
        id
      ],
      [
        "intensity",
        "moderate"
      ],
      [
        "scale",
        "1"
      ],
      ["webSize", 1],
      ["webDensity", 0.25],
      ["spiderHunting", 1],
      [
        "schoolingIntensity",
        "0"
      ],
      [
        "fishOpacity",
        DEFAULT_SCENE_CRITTER_FISH_OPACITY
      ],
      [
        "fishDarkness",
        DEFAULT_SCENE_CRITTER_FISH_DARKNESS
      ],
      [
        "fishTintColor",
        DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
      ],
      [
        "fishTintStrength",
        DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH
      ],
      [
        "wallPolicy",
        resolveSceneWallPolicyValue(
          "RESPECT",
          "respect"
        )
      ],
      [
        "renderOverrideMode",
        "preset"
      ],
      [
        "renderLayerMode",
        "under-tokens"
      ],
      [
        "renderDepthBand",
        "floor-crawler"
      ],
      [
        "renderZIndex",
        "0"
      ],
      [
        "levelProviderMode",
        resolveSceneConfigLevelProviderMode()
      ],
      [
        "levelSelectionMode",
        CRITTER_LEVEL_SELECTION_MODES.BASE
      ],
      [
        "levelId",
        BASE_CRITTER_LEVEL_ID
      ]
    ]
  ) {
    setPopulationStringControlValue({
      card,
      fieldName,
      value:
        entry?.[fieldName] ??
        fallback
    });
  }

  const webEnabledControl = findPopulationFieldControl({card, fieldName: "websEnabled"});
  if (webEnabledControl) webEnabledControl.checked = typeId === "spider" && entry?.websEnabled === true;

  setPopulationElevationControlValue({
    card,
    value:
      entry?.critterElevation ??
      0,
    levelId:
      entry?.levelId ??
      BASE_CRITTER_LEVEL_ID
  });

  setPopulationRegionTextareaValue({
    card,
    selector:
      "[data-ambient-critters-population-confine-region-tags-input]",
    tags:
      entry?.confineRegionTags
  });

  setPopulationRegionTextareaValue({
    card,
    selector:
      "[data-ambient-critters-population-spawn-region-tags-input]",
    tags:
      entry?.spawnRegionTags
  });

  setPopulationRegionTextareaValue({
    card,
    selector:
      "[data-ambient-critters-population-exclude-region-tags-input]",
    tags:
      entry?.excludeRegionTags
  });

  setPopulationRegionTextareaValue({
    card,
    selector:
      "[data-ambient-critters-population-occluded-region-tags-input]",
    tags:
      entry?.occludedRegionTags
  });

  if (
    "open" in card
  ) {
    card.open =
      index ===
      0;
  }
}

/**
 * Set one Region role textarea from a tag collection.
 *
 * @param {object} options - Textarea values.
 * @param {HTMLElement} options.card - Population card.
 * @param {string} options.selector - Textarea selector.
 * @param {unknown} options.tags - Candidate tags.
 */
function setPopulationRegionTextareaValue({
  card,
  selector,
  tags
}) {
  const textarea =
    card.querySelector(
      selector
    );

  if (textarea) {
    textarea.value =
      formatRegionRoleTagsForInput(
        tags
      );
  }
}

/**
 * Append a new editable population card.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 * @returns {HTMLElement|null} Added population card or null.
 */
function appendPopulationCard(
  partElement
) {
  const list =
    partElement.querySelector(
      "[data-ambient-critters-population-list]"
    );

  const cards =
    Array.from(
      list?.querySelectorAll(
        "[data-ambient-critters-population]"
      ) ??
      []
    );

  const templateElement =
    list?.querySelector(
      "[data-ambient-critters-population-template]"
    ) ??
    null;

  const templateCard =
    cards[cards.length - 1] ??
    templateElement
      ?.content
      ?.querySelector(
        "[data-ambient-critters-population]"
      ) ??
    null;

  if (
    !list ||
    !templateCard
  ) {
    return null;
  }

  const newCard =
    templateCard.cloneNode(
      true
    );

  const usedIds =
    createPopulationIdSetFromCards(
      cards
    );

  resetPopulationCardForAppend({
    card:
      newCard,
    index:
      cards.length,
    usedIds
  });

  list.appendChild(
    newCard
  );

  updatePopulationCardIndexes(
    partElement
  );

  return newCard;
}

/**
 * Duplicate one population card while assigning a new stable population ID.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 * @param {HTMLElement} duplicateButton - Clicked duplicate button.
 * @returns {HTMLElement|null} Added duplicate card or null.
 */
function duplicatePopulationCard(
  partElement,
  duplicateButton
) {
  const sourceCard =
    duplicateButton.closest(
      "[data-ambient-critters-population]"
    );

  const list =
    partElement.querySelector(
      "[data-ambient-critters-population-list]"
    );

  if (
    !sourceCard ||
    !list
  ) {
    return null;
  }

  const cards =
    Array.from(
      list.querySelectorAll(
        "[data-ambient-critters-population]"
      )
    );

  const duplicateEntry =
    createDuplicatePopulationEntryFromCard({
      card:
        sourceCard,
      index:
        cards.length,
      usedIds:
        createPopulationIdSetFromCards(
          cards
        )
    });

  const newCard =
    sourceCard.cloneNode(
      true
    );

  applyPopulationEntryToCard({
    card:
      newCard,
    entry:
      duplicateEntry,
    index:
      cards.length
  });

  if (
    "open" in newCard
  ) {
    newCard.open =
      true;
  }

  list.appendChild(
    newCard
  );

  updatePopulationCardIndexes(
    partElement
  );

  return newCard;
}

/**
 * Remove one population card. Removing the final card disables Ambient
 * Critters for the Scene.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 * @param {HTMLElement} removeButton - Clicked remove button.
 */
function removePopulationCard(
  partElement,
  removeButton
) {
  const card =
    removeButton.closest(
      "[data-ambient-critters-population]"
    );

  if (!card) {
    return;
  }

  card.remove();

  updatePopulationCardIndexes(
    partElement
  );
}

/**
 * Reset a cloned card to safe default values.
 *
 * @param {object} options - Reset values.
 */
function resetPopulationCardForAppend({
  card,
  index,
  usedIds
}) {
  const webEnabledControl = findPopulationFieldControl({card, fieldName: "websEnabled"});
  if (webEnabledControl) webEnabledControl.checked = false;
  setPopulationStringControlValue({card, fieldName: "webSize", value: 1});
  setPopulationStringControlValue({card, fieldName: "webDensity", value: 0.25});
  setPopulationStringControlValue({card, fieldName: "spiderHunting", value: 1});

  setPopulationStringControlValue({
    card,
    fieldName:
      "intensity",
    value:
      "moderate"
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "scale",
    value:
      "1"
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "wallPolicy",
    value:
      resolveSceneWallPolicyValue(
        "RESPECT",
        "respect"
      )
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "schoolingIntensity",
    value:
      "0"
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "fishOpacity",
    value:
      String(
        NEUTRAL_SCENE_CRITTER_FISH_OPACITY
      )
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "fishDarkness",
    value:
      String(
        NEUTRAL_SCENE_CRITTER_FISH_DARKNESS
      )
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "fishTintColor",
    value:
      DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "fishTintStrength",
    value:
      String(
        NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH
      )
  });

  setPopulationElevationControlValue({
    card,
    value:
      0,
    levelId:
      BASE_CRITTER_LEVEL_ID
  });

  const confineTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-confine-region-tags-input]"
    );

  if (confineTagsInput) {
    confineTagsInput.value =
      "";
  }

  const spawnTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-spawn-region-tags-input]"
    );

  if (spawnTagsInput) {
    spawnTagsInput.value =
      "";
  }

  const excludeTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-exclude-region-tags-input]"
    );

  if (excludeTagsInput) {
    excludeTagsInput.value =
      "";
  }

  const occludedTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-occluded-region-tags-input]"
    );

  if (occludedTagsInput) {
    occludedTagsInput.value =
      "";
  }

  setRenderedRegionTagRoleValidity({
    card,
    confineRegionTags:
      [],
    spawnRegionTags:
      [],
    excludeRegionTags:
      [],
    occludedRegionTags:
      []
  });

  const presetId =
    readPopulationStringValue({
      card,
      fieldName:
        "presetId",
      fallback:
        "population"
    });

  setPopulationStringControlValue({
    card,
    fieldName:
      "id",
    value:
      createUniquePopulationId({
        preferredId:
          createPopulationIdFromPreset({
            presetId,
            index
          }),
        presetId,
        index,
        usedIds:
          usedIds ??
          new Set()
      })
  });

  if (
    "open" in card
  ) {
    card.open =
      true;
  }
}

/** Associate each population label with its primary form control without changing values. */
function associatePopulationControlLabels(card) {
  for (const group of card.querySelectorAll(".form-group")) {
    const label = group.querySelector("label");
    const control = Array.from(group.querySelectorAll("input, select, textarea")).find(
      control => control.type !== "hidden" && control.closest(".form-group") === group
    );
    if (!label || label.closest(".form-group") !== group || !control) continue;

    let id = populationControlIds.get(control);
    if (!id) {
      id = `ambient-critters-population-control-${nextPopulationControlId++}`;
      populationControlIds.set(control, id);
    }
    control.id = id;
    label.setAttribute("for", id);
  }
}

/**
 * Update visual population numbers after add/remove.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
function updatePopulationCardIndexes(
  partElement
) {
  const cards =
    Array.from(
      partElement.querySelectorAll(
        "[data-ambient-critters-population]"
      )
    );

  cards.forEach(
    (
      card,
      index
    ) => {
      card.dataset.ambientCrittersPopulationIndex =
        String(
          index
        );

      const title =
        card.querySelector(
          "[data-ambient-critters-population-title]"
        );

      if (title) {
        title.textContent =
          `Population ${index + 1}`;
      }

      associatePopulationControlLabels(card);
    }
  );

  updatePopulationRemoveButtonStates(
    partElement
  );
  updatePopulationCardSummaries(
    partElement
  );
}


/**
 * Expand one population card and collapse every sibling card.
 *
 * @param {object} options - Expansion values.
 */
function expandPopulationCard({
  partElement,
  card
}) {
  if (!card) {
    return;
  }

  collapseOtherPopulationCards({
    partElement,
    activeCard:
      card
  });

  if (
    "open" in card
  ) {
    card.open =
      true;
  }
}

/**
 * Collapse all population cards except the active card.
 *
 * @param {object} options - Collapse values.
 */
function collapseOtherPopulationCards({
  partElement,
  activeCard
}) {
  for (
    const card of
    partElement.querySelectorAll(
      "[data-ambient-critters-population]"
    )
  ) {
    if (
      card !== activeCard &&
      "open" in card
    ) {
      card.open =
        false;
    }
  }
}

/**
 * Ensure at least one population card is open when cards exist.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
function ensureOnePopulationCardExpanded(
  partElement
) {
  const cards =
    Array.from(
      partElement.querySelectorAll(
        "[data-ambient-critters-population]"
      )
    );

  if (
    cards.length === 0 ||
    cards.some(
      (
        card
      ) =>
        card.open === true
    )
  ) {
    return;
  }

  if (
    "open" in cards[0]
  ) {
    cards[0].open =
      true;
  }
}

/**
 * Update every rendered population card title and compact summary.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
function updatePopulationCardSummaries(
  partElement
) {
  const cards =
    Array.from(
      partElement.querySelectorAll(
        "[data-ambient-critters-population]"
      )
    );

  cards.forEach(
    (
      card,
      index
    ) => {
      const summaryText =
        card.querySelector(
          "[data-ambient-critters-population-summary-text]"
        );

      if (summaryText) {
        summaryText.textContent =
          createPopulationCardSummaryFromCard({
            card,
            index
          });
      }

      const regionSummaryText =
        card.querySelector(
          "[data-ambient-critters-population-region-summary-text]"
        );

      if (regionSummaryText) {
        regionSummaryText.textContent =
          createPopulationRegionSummaryFromCard(
            card
          );
      }

      const wallSummaryText =
        card.querySelector(
          "[data-ambient-critters-population-wall-summary-text]"
        );

      if (wallSummaryText) {
        wallSummaryText.textContent =
          createPopulationWallBehaviourSummaryFromCard(
            card
          );
      }
    }
  );
}

/**
 * Keep population removal available whenever the Scene form is editable.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
function updatePopulationRemoveButtonStates(
  partElement
) {
  const editable =
    partElement
      .querySelector(
        "[data-ambient-critters-add-population]"
      )
      ?.disabled !==
        true;

  for (
    const button of
    partElement.querySelectorAll(
      "[data-ambient-critters-duplicate-population], [data-ambient-critters-remove-population]"
    )
  ) {
    button.disabled =
      !editable;
  }
}



