// scripts/ui/sceneConfigCritterOptions.js

import {
  normaliseOptionalText
} from "./sceneConfigPopulationFields.js";

export {
  normaliseOptionalText
} from "./sceneConfigPopulationFields.js";

import {
  getRegisteredCritterPresets
} from "../critters/registry/critterPresetRegistry.js";

import {
  getCritterTypeLabel,
  getRegisteredCritterTypeOptions,
  getRegisteredCritterTypeOptionSections
} from "../critters/registry/critterTypeRegistry.js";

const NATURAL_FOOD_SOURCE_CRITTER_TYPE_IDS =
  Object.freeze([
    "ant"
  ]);

const SCHOOLING_CRITTER_TYPE_IDS =
  Object.freeze([
    "fish"
  ]);

/**
 * Resolve a registered preset by ID.
 *
 * @param {string|null} presetId - Preset identifier.
 * @returns {object|null} Registered preset or null.
 */
export function resolvePresetById(
  presetId
) {
  const id =
    normaliseOptionalText(
      presetId
    );

  if (!id) {
    return null;
  }

  return getRegisteredCritterPresets()
    .find(
      (
        candidate
      ) =>
        candidate?.id === id
    ) ?? null;
}

/**
 * Resolve a registered preset's type label from its id.
 *
 * @param {string|null} presetId - Preset identifier.
 * @returns {string|null} Type label or null.
 */
export function resolvePresetTypeLabelById(
  presetId
) {
  const preset =
    resolvePresetById(
      presetId
    );

  return preset
    ? resolveCritterTypeLabel(
        preset.typeId
      )
    : null;
}

/**
 * Resolve a registered preset's subset label from its id.
 *
 * @param {string|null} presetId - Preset identifier.
 * @returns {string|null} Subset label or null.
 */
export function resolvePresetSubsetLabelById(
  presetId
) {
  const preset =
    resolvePresetById(
      presetId
    );

  return preset
    ? resolvePresetSubsetLabel(
        preset
      )
    : null;
}

/**
 * Create registered preset options.
 *
 * @param {string} selectedPresetId - Selected preset id.
 * @returns {readonly Readonly<object>[]} Preset options.
 */
export function createPresetOptions(
  selectedPresetId
) {
  return Object.freeze(
    getRegisteredCritterPresets()
      .map(
        (
          preset
        ) =>
          Object.freeze({
            value:
              preset.id,

            label:
              resolvePresetLabel(
                preset
              ),

            typeId:
              preset.typeId,

            supportsNaturalFoodSources:
              doesCritterTypeSupportNaturalFoodSources(
                preset.typeId
              ),

            selected:
              preset.id ===
              selectedPresetId
          })
      )
  );
}

/**
 * Create registered critter-type options.
 *
 * @param {string} selectedTypeId - Selected critter type id.
 * @returns {readonly Readonly<object>[]} Type options.
 */
export function createCritterTypeOptions(
  selectedTypeId
) {
  return Object.freeze(
    getRegisteredCritterTypeOptions()
      .map(
        (
          option
        ) =>
          Object.freeze({
            value:
              option.value,

            label:
              option.label,

            categoryId:
              option.categoryId,

            categoryLabel:
              option.categoryLabel,

            grouped:
              option.grouped,

            selected:
              option.value ===
              selectedTypeId
          })
      )
  );
}

/**
 * Create ordered type-option sections for the Scene Configuration template.
 *
 * Shared classifications become grouped sections. Standalone classifications
 * remain ordinary top-level options.
 *
 * @param {string} selectedTypeId - Selected critter type id.
 * @returns {readonly Readonly<object>[]} Type option sections.
 */
export function createCritterTypeOptionSections(
  selectedTypeId
) {
  return Object.freeze(
    getRegisteredCritterTypeOptionSections()
      .map(
        (
          section
        ) =>
          Object.freeze({
            id:
              section.id,

            label:
              section.label,

            grouped:
              section.grouped,

            options:
              Object.freeze(
                section.options.map(
                  (
                    option
                  ) =>
                    Object.freeze({
                      value:
                        option.value,

                      label:
                        option.label,

                      selected:
                        option.value ===
                        selectedTypeId
                    })
                )
              )
          })
      )
  );
}

/**
 * Create subset options backed by registered presets.
 *
 * @param {object} options - Selection values.
 * @returns {readonly Readonly<object>[]} Subset options.
 */
export function createCritterSubsetOptions({
  selectedPresetId,
  selectedTypeId
}) {
  return Object.freeze(
    getRegisteredCritterPresets()
      .map(
        (
          preset
        ) =>
          Object.freeze({
            value:
              preset.id,

            label:
              resolvePresetSubsetLabel(
                preset
              ),

            typeId:
              preset.typeId,

            supportsNaturalFoodSources:
              doesCritterTypeSupportNaturalFoodSources(
                preset.typeId
              ),

            visible:
              preset.typeId ===
              selectedTypeId,

            selected:
              preset.id ===
              selectedPresetId
          })
      )
  );
}

/**
 * Determine whether any population entry is backed by a critter type that
 * currently supports Natural Food.
 *
 * @param {readonly object[]} populationEntries - Population entries.
 * @returns {boolean} True when Natural Food controls should be offered.
 */
export function doPopulationEntriesSupportNaturalFoodSources(
  populationEntries
) {
  return Array.isArray(
    populationEntries
  ) &&
    populationEntries.some(
      (
        entry
      ) =>
        doesPresetSupportNaturalFoodSources(
          entry?.presetId
        )
    );
}

/**
 * Determine whether one preset's critter type supports Natural Food controls.
 *
 * @param {string|null} presetId - Preset id.
 * @returns {boolean} True when supported.
 */
export function doesPresetSupportNaturalFoodSources(
  presetId
) {
  return doesCritterTypeSupportNaturalFoodSources(
    resolvePresetById(
      presetId
    )?.typeId
  );
}

/**
 * Determine whether one preset's critter type supports schooling controls.
 *
 * @param {string|null} presetId - Preset id.
 * @returns {boolean} True when supported.
 */
export function doesPresetSupportSchooling(
  presetId
) {
  return doesCritterTypeSupportSchooling(
    resolvePresetById(
      presetId
    )?.typeId
  );
}

/**
 * Determine whether one critter type supports Natural Food controls.
 *
 * @param {string|null} typeId - Critter type id.
 * @returns {boolean} True when supported.
 */
export function doesCritterTypeSupportNaturalFoodSources(
  typeId
) {
  return NATURAL_FOOD_SOURCE_CRITTER_TYPE_IDS.includes(
    String(
      typeId ?? ""
    )
  );
}

/**
 * Determine whether one critter type supports schooling controls.
 *
 * @param {string|null} typeId - Critter type id.
 * @returns {boolean} True when supported.
 */
export function doesCritterTypeSupportSchooling(
  typeId
) {
  return SCHOOLING_CRITTER_TYPE_IDS.includes(
    String(
      typeId ?? ""
    )
  );
}

/**
 * Resolve a readable type label.
 *
 * @param {string|null} typeId - Critter type id.
 * @returns {string} Type label.
 */
export function resolveCritterTypeLabel(
  typeId
) {
  const id =
    normaliseOptionalText(
      typeId
    );

  if (!id) {
    return "Critter";
  }

  try {
    return getCritterTypeLabel(
      id
    );
  } catch (_error) {
    return humaniseIdentifier(
      id
    );
  }
}

/**
 * Resolve a readable preset subset label.
 *
 * @param {object} preset - Registered preset.
 * @returns {string} Subset label.
 */
export function resolvePresetSubsetLabel(
  preset
) {
  return (
    normaliseOptionalText(
      preset?.renderVariant?.label
    ) ??
    humaniseIdentifier(
      preset?.variant
    ) ??
    resolvePresetLabel(
      preset
    )
  );
}

/**
 * Resolve the first registered critter type ID.
 *
 * @returns {string} Type id.
 */
export function resolveFirstRegisteredCritterTypeId() {
  return (
    getRegisteredCritterTypeOptions()[0]
      ?.value ??
    getRegisteredCritterPresets()[0]
      ?.typeId ??
    "ant"
  );
}

/**
 * Create a simple title-like label from an identifier.
 *
 * @param {unknown} value - Identifier.
 * @returns {string|null} Human-readable label or null.
 */
export function humaniseIdentifier(
  value
) {
  const text =
    normaliseOptionalText(
      value
    );

  if (!text) {
    return null;
  }

  return text
    .split(
      /[-_\s]+/u
    )
    .filter(
      Boolean
    )
    .map(
      (
        part
      ) =>
        `${part.charAt(0).toUpperCase()}${part.slice(1)}`
    )
    .join(
      " "
    );
}

/**
 * Resolve a readable preset label.
 *
 * @param {object} preset - Registered preset.
 * @returns {string} Human-readable label.
 */
export function resolvePresetLabel(
  preset
) {
  const labelCandidates = [
    preset?.label,
    preset?.name,
    preset?.id
  ];

  for (
    const candidate of
    labelCandidates
  ) {
    if (
      typeof candidate ===
        "string" &&
      candidate.trim().length >
        0
    ) {
      return candidate.trim();
    }
  }

  return "Unnamed Critter Subset";
}
