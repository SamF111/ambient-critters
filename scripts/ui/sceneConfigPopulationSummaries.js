// scripts/ui/sceneConfigPopulationSummaries.js

import {
  resolvePresetSubsetLabelById,
  resolvePresetTypeLabelById
} from "./sceneConfigCritterOptions.js";

import {
  resolveDensityLabelById,
  resolveSceneWallPolicyValue
} from "./sceneConfigDisplayMetadata.js";

import {
  readPopulationSelectLabel,
  readPopulationStringValue
} from "./sceneConfigPopulationFields.js";

import {
  createWallBehaviourSummary
} from "./sceneConfigPopulationOptions.js";

import {
  createRegionRestrictionSummary
} from "./sceneConfigRegionTagControls.js";

const POPULATION_SUMMARY_SEPARATOR =
  " \u00b7 ";

/**
 * Create a compact, readable summary for a collapsed population card.
 *
 * Population cards intentionally do not expose their internal stable id in the
 * normal UI. The header is instead generated from user-facing choices: critter
 * type, subset, density, elevation, and Region restriction.
 *
 * @param {object} options - Summary values.
 * @returns {string} Human-readable population summary.
 */
export function createPopulationEntrySummary({
  entry,
  index
}) {
  const parts = [];

  parts.push(
    resolvePresetTypeLabelById(
      entry?.presetId
    ) ??
    `Population ${index + 1}`
  );

  parts.push(
    resolvePresetSubsetLabelById(
      entry?.presetId
    )
  );

  parts.push(
    resolveDensityLabelById(
      entry?.intensity
    )
  );

  if (
    Number.isFinite(
      Number(
        entry?.critterElevation
      )
    )
  ) {
    parts.push(
      `Elev. ${Number(entry.critterElevation)}`
    );
  }

  parts.push(
    createRegionRestrictionSummary({
      confineTags:
        entry?.confineRegionTags,
      spawnTags:
        entry?.spawnRegionTags,
      excludeTags:
        entry?.excludeRegionTags,
      occludedTags:
        entry?.occludedRegionTags
    })
  );

  return joinPopulationSummaryParts(
    parts
  );
}

/**
 * Build the nested Region Behaviour summary from rendered control values.
 *
 * @param {HTMLElement} card - Population card.
 * @returns {string} Human-readable Region summary.
 */
export function createPopulationRegionSummaryFromCard(
  card
) {
  return createRegionRestrictionSummary({
    confineTags:
      card.querySelector(
        "[data-ambient-critters-population-confine-region-tags-input]"
      )?.value ??
      "",
    spawnTags:
      card.querySelector(
        "[data-ambient-critters-population-spawn-region-tags-input]"
      )?.value ??
      "",
    excludeTags:
      card.querySelector(
        "[data-ambient-critters-population-exclude-region-tags-input]"
      )?.value ??
      "",
    occludedTags:
      card.querySelector(
        "[data-ambient-critters-population-occluded-region-tags-input]"
      )?.value ??
      ""
  });
}

/**
 * Build the nested Wall Behaviour summary from rendered control values.
 *
 * @param {HTMLElement} card - Population card.
 * @returns {string} Human-readable wall summary.
 */
export function createPopulationWallBehaviourSummaryFromCard(
  card
) {
  return createWallBehaviourSummary({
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
      })
  });
}

/**
 * Build a compact card summary from currently rendered control values.
 *
 * @param {object} options - Summary values.
 * @returns {string} Human-readable summary.
 */
export function createPopulationCardSummaryFromCard({
  card,
  index
}) {
  const typeLabel =
    readPopulationSelectLabel({
      card,
      fieldName:
        "typeId",
      fallback:
        `Population ${index + 1}`
    });

  const subsetLabel =
    readPopulationSelectLabel({
      card,
      fieldName:
        "presetId",
      fallback:
        ""
    });

  const intensityLabel =
    readPopulationSelectLabel({
      card,
      fieldName:
        "intensity",
      fallback:
        "Unknown Density"
    });

  const elevationValue =
    readPopulationStringValue({
      card,
      fieldName:
        "critterElevation",
      fallback:
        "0"
    });

  const parts = [];

  parts.push(
    typeLabel
  );

  parts.push(
    subsetLabel
  );

  parts.push(
    intensityLabel
  );

  const elevationNumber =
    Number(
      elevationValue
    );

  if (
    Number.isFinite(
      elevationNumber
    )
  ) {
    parts.push(
      `Elev. ${elevationNumber}`
    );
  }

  parts.push(
    createPopulationRegionSummaryFromCard(
      card
    )
  );

  return joinPopulationSummaryParts(
    parts
  );
}

/**
 * @param {readonly unknown[]} parts - Candidate summary parts.
 * @returns {string} Joined summary text.
 */
function joinPopulationSummaryParts(
  parts
) {
  return parts
    .filter(
      (
        value
      ) =>
        typeof value === "string" &&
        value.trim().length > 0
    )
    .join(
      POPULATION_SUMMARY_SEPARATOR
    );
}
