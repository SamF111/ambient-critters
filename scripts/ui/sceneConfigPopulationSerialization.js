// scripts/ui/sceneConfigPopulationSerialization.js

/**
 * Purpose
 *
 * This module serialises rendered Scene Configuration population cards back
 * into plain Scene flag entries. It owns reading card controls, normalising
 * Region role tag textareas, and keeping generated population IDs unique. It
 * does not create, remove, expand, or summarise population cards.
 */

import {
  BASE_CRITTER_LEVEL_ID,
  CRITTER_LEVEL_SELECTION_MODES
} from "../module/moduleConstants.js";

import {
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

import {
  resolveSceneWallPolicyValue
} from "./sceneConfigDisplayMetadata.js";

import {
  createUniquePopulationId,
  normalisePopulationIdValue
} from "./sceneConfigPopulationIds.js";

import {
  readPopulationFishDarknessValue,
  readPopulationFishOpacityValue,
  readPopulationFishTintColorValue,
  readPopulationFishTintStrengthValue,
  readPopulationSchoolingIntensityValue
} from "./sceneConfigFishControls.js";

import {
  findPopulationFieldControl,
  readPopulationNumberValue,
  readPopulationStringValue,
  setPopulationStringControlValue
} from "./sceneConfigPopulationFields.js";

import {
  resolveSceneConfigLevelProviderMode
} from "./sceneConfigLevelControls.js";

import {
  setRenderedRegionTagRoleValidity
} from "./sceneConfigRegionTagControls.js";

/**
 * Read every rendered population card.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 * @returns {object[]} Serialisable population entries.
 */
export function readPopulationEntriesFromPart(
  partElement
) {
  const usedIds =
    new Set();

  return Array.from(
    partElement.querySelectorAll(
      "[data-ambient-critters-population]"
    )
  ).map(
    (
      card,
      index
    ) => {
      const entry =
        readPopulationEntryFromCard(
          card,
          index
        );

      const id =
        createUniquePopulationId({
          preferredId:
            entry.id,
          presetId:
            entry.presetId,
          index,
          usedIds
        });

      usedIds.add(
        id
      );

      if (
        id ===
        entry.id
      ) {
        return entry;
      }

      setPopulationStringControlValue({
        card,
        fieldName:
          "id",
        value:
          id
      });

      return {
        ...entry,
        id,
        populationId:
          id
      };
    }
  );
}

/**
 * Read one card's complete live population state and assign a new unique ID.
 *
 * This deliberately serialises the current controls instead of relying on
 * cloneNode(), which can retain the originally rendered select/textarea state
 * rather than unsaved edits made by the GM.
 *
 * @param {object} options - Duplicate values.
 * @param {HTMLElement} options.card - Source population card.
 * @param {number} options.index - New card index.
 * @param {Set<string>} options.usedIds - Existing rendered population IDs.
 * @returns {object} Complete serialisable duplicate population entry.
 */
export function createDuplicatePopulationEntryFromCard({
  card,
  index,
  usedIds
}) {
  const entry =
    readPopulationEntryFromCard(
      card,
      index
    );

  const id =
    createUniquePopulationId({
      preferredId:
        `${entry.id}-copy`,
      presetId:
        entry.presetId,
      index,
      usedIds:
        usedIds ??
        new Set()
    });

  return {
    ...entry,
    id,
    populationId:
      id
  };
}

/**
 * Collect currently rendered population ids.
 *
 * @param {readonly HTMLElement[]} cards - Rendered population cards.
 * @returns {Set<string>} Used ids.
 */
export function createPopulationIdSetFromCards(
  cards
) {
  const usedIds =
    new Set();

  cards.forEach(
    (
      card,
      index
    ) => {
      const presetId =
        readPopulationStringValue({
          card,
          fieldName:
            "presetId",
          fallback:
            "population"
        });

      const id =
        normalisePopulationIdValue({
          value:
            readPopulationStringValue({
              card,
              fieldName:
                "id",
              fallback:
                ""
            }),
          presetId,
          index
        });

      usedIds.add(
        id
      );
    }
  );

  return usedIds;
}

/**
 * Read one rendered population card.
 *
 * @param {HTMLElement} card - Population card.
 * @param {number} index - Entry index.
 * @returns {object} Serialisable entry.
 */
function readPopulationEntryFromCard(
  card,
  index
) {
  const presetId =
    readPopulationStringValue({
      card,
      fieldName:
        "presetId",
      fallback:
        "ant-black"
    });

  const id =
    normalisePopulationIdValue({
      value:
        readPopulationStringValue({
          card,
          fieldName:
            "id",
          fallback:
            ""
        }),
      presetId,
      index
    });

  const confineRegionTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-confine-region-tags-input]"
    );

  const confineRegionTags =
    normaliseRegionRoleTags(
      confineRegionTagsInput?.value ??
      ""
    );

  const spawnRegionTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-spawn-region-tags-input]"
    );

  const spawnRegionTags =
    normaliseRegionRoleTags(
      spawnRegionTagsInput?.value ??
      ""
    );

  const excludeRegionTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-exclude-region-tags-input]"
    );

  const excludeRegionTags =
    normaliseRegionRoleTags(
      excludeRegionTagsInput?.value ??
      ""
    );

  const occludedRegionTagsInput =
    card.querySelector(
      "[data-ambient-critters-population-occluded-region-tags-input]"
    );

  const occludedRegionTags =
    normaliseRegionRoleTags(
      occludedRegionTagsInput?.value ??
      ""
    );

  setRenderedRegionTagRoleValidity({
    card,
    confineRegionTags,
    spawnRegionTags,
    excludeRegionTags,
    occludedRegionTags
  });

  return {
    id,
    populationId:
      id,
    presetId,
    intensity:
      readPopulationStringValue({
        card,
        fieldName:
          "intensity",
        fallback:
          "moderate"
      }),
    scale:
      readPopulationNumberValue({
        card,
        fieldName:
          "scale",
        fallback:
          1
      }),
    schoolingIntensity:
      readPopulationSchoolingIntensityValue({
        card
      }),
    websEnabled:
      findPopulationFieldControl({card, fieldName: "websEnabled"})?.checked === true,
    webSize:
      readPopulationNumberValue({card, fieldName: "webSize", fallback: 1}),
    webDensity:
      readPopulationNumberValue({card, fieldName: "webDensity", fallback: 0.25}),
    spiderHunting:
      readPopulationNumberValue({card, fieldName: "spiderHunting", fallback: 1}),
    fishOpacity:
      readPopulationFishOpacityValue({
        card
      }),
    fishDarkness:
      readPopulationFishDarknessValue({
        card
      }),
    fishTintColor:
      readPopulationFishTintColorValue({
        card
      }),
    fishTintStrength:
      readPopulationFishTintStrengthValue({
        card
      }),
    wallPolicy:
      readPopulationStringValue({
        card,
        fieldName:
          "wallPolicy",
        fallback:
          resolveSceneWallPolicyValue(
            "IGNORE",
            "ignore"
          )
      }),
    renderOverrideMode:
      readPopulationStringValue({
        card,
        fieldName:
          "renderOverrideMode",
        fallback:
          "preset"
      }),
    renderLayerMode:
      readPopulationStringValue({
        card,
        fieldName:
          "renderLayerMode",
        fallback:
          "under-tokens"
      }),
    renderDepthBand:
      readPopulationStringValue({
        card,
        fieldName:
          "renderDepthBand",
        fallback:
          "floor-crawler"
      }),
    renderZIndex:
      readPopulationNumberValue({
        card,
        fieldName:
          "renderZIndex",
        fallback:
          0
      }),
    levelProviderMode:
      readPopulationStringValue({
        card,
        fieldName:
          "levelProviderMode",
        fallback:
          resolveSceneConfigLevelProviderMode()
      }),
    levelSelectionMode:
      readPopulationStringValue({
        card,
        fieldName:
          "levelSelectionMode",
        fallback:
          CRITTER_LEVEL_SELECTION_MODES.BASE
      }),
    levelId:
      readPopulationStringValue({
        card,
        fieldName:
          "levelId",
        fallback:
          BASE_CRITTER_LEVEL_ID
      }),
    critterElevation:
      readPopulationNumberValue({
        card,
        fieldName:
          "critterElevation",
        fallback:
          0
      }),
    confineRegionTags,
    spawnRegionTags,
    excludeRegionTags,
    occludedRegionTags
  };
}

