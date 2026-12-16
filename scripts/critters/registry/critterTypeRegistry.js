// scripts/critters/registry/critterTypeRegistry.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  CritterType
} from "../base/CritterType.js";

/**
 * Internal registry of available critter-type instances.
 *
 * Keys are stable critter-type identifiers. Values are concrete CritterType
 * instances.
 *
 * The Map is intentionally private. Callers receive individual registered
 * instances or defensive array snapshots rather than direct access to the
 * registry itself.
 *
 * This module contains no built-in species registration. Concrete types are
 * registered explicitly during Ambient Critters initialisation so the
 * registry remains generic and does not depend on ants or any other species.
 */
const CRITTER_TYPES =
  new Map();

const DEFAULT_CRITTER_CLASSIFICATION_ORDER =
  1000;

/**
 * Register one concrete critter-type instance.
 *
 * A registered value must:
 *
 * - Inherit from CritterType.
 * - Expose a non-empty stable typeId.
 * - Implement the generic CritterType contract.
 * - Not reuse an existing registered typeId.
 *
 * Critter types are intended to be registered once during module
 * initialisation. Presets reference these stable type IDs rather than
 * importing species-specific behaviour directly.
 *
 * @param {CritterType} critterType - Concrete critter-type instance.
 * @returns {CritterType} The registered instance.
 */
export function registerCritterType(
  critterType
) {
  validateCritterTypeInstance(
    critterType
  );

  const typeId =
    normaliseTypeId(
      critterType.typeId
    );

  if (
    CRITTER_TYPES.has(
      typeId
    )
  ) {
    const existingType =
      CRITTER_TYPES.get(
        typeId
      );

    throw new Error(
      [
        `${MODULE_TITLE} | Critter type ID "${typeId}" is already registered.`,
        `Existing type: ${existingType.constructor.name}.`,
        `Rejected type: ${critterType.constructor.name}.`
      ].join(" ")
    );
  }

  CRITTER_TYPES.set(
    typeId,
    critterType
  );

  return critterType;
}

/**
 * Return one registered critter type by stable identifier.
 *
 * This function throws for unknown IDs because requesting an unregistered
 * critter type generally indicates an invalid preset, missing registration,
 * or module initialisation error.
 *
 * Use hasCritterType() when absence is an expected condition.
 *
 * @param {string} typeId - Stable critter-type identifier.
 * @returns {CritterType} Registered critter-type instance.
 */
export function getCritterType(
  typeId
) {
  const normalisedTypeId =
    normaliseTypeId(
      typeId
    );

  const critterType =
    CRITTER_TYPES.get(
      normalisedTypeId
    );

  if (!critterType) {
    const registeredIds =
      getRegisteredCritterTypeIds();

    const registeredSummary =
      registeredIds.length > 0
        ? registeredIds.join(", ")
        : "none";

    throw new Error(
      `${MODULE_TITLE} | Unknown critter type "${normalisedTypeId}". Registered types: ${registeredSummary}.`
    );
  }

  return critterType;
}

/**
 * Determine whether a stable critter-type identifier is registered.
 *
 * Invalid or empty identifiers return false rather than throwing. This makes
 * the function suitable for conditional checks and external API consumers.
 *
 * @param {unknown} typeId - Candidate critter-type identifier.
 * @returns {boolean} True when the type is registered.
 */
export function hasCritterType(
  typeId
) {
  const normalisedTypeId =
    tryNormaliseTypeId(
      typeId
    );

  if (!normalisedTypeId) {
    return false;
  }

  return CRITTER_TYPES.has(
    normalisedTypeId
  );
}

/**
 * Return all registered critter-type instances.
 *
 * A new frozen array is returned on every call so callers cannot add, remove,
 * or reorder entries in the internal registry.
 *
 * Registration order is preserved.
 *
 * @returns {readonly CritterType[]} Registered critter types.
 */
export function getRegisteredCritterTypes() {
  return Object.freeze(
    Array.from(
      CRITTER_TYPES.values()
    )
  );
}

/**
 * Return all registered stable critter-type identifiers.
 *
 * A new frozen array is returned on every call.
 *
 * @returns {readonly string[]} Registered type IDs.
 */
export function getRegisteredCritterTypeIds() {
  return Object.freeze(
    Array.from(
      CRITTER_TYPES.keys()
    )
  );
}

/**
 * Return the number of registered critter types.
 *
 * This is primarily useful for diagnostics and module initialisation checks.
 *
 * @returns {number} Registered critter-type count.
 */
export function getRegisteredCritterTypeCount() {
  return CRITTER_TYPES.size;
}

/**
 * Return a readable label for one registered critter type.
 *
 * Resolution order:
 *
 * 1. configuration.typeLabel
 * 2. configuration.label
 * 3. critterType.label
 * 4. Humanised typeId
 *
 * The registry returns plain text only. Scene Configuration and other UI
 * modules remain responsible for creating select elements or other markup.
 *
 * @param {string} typeId - Registered critter-type identifier.
 * @returns {string} Readable critter-type label.
 */
export function getCritterTypeLabel(
  typeId
) {
  return resolveCritterTypeLabel(
    getCritterType(
      typeId
    )
  );
}

/**
 * Return the immutable display classification for one registered critter type.
 *
 * Built-in types provide classification in type JSON. External types without
 * classification remain supported as standalone entries sorted after the
 * built-in categories.
 *
 * @param {string} typeId - Registered critter-type identifier.
 * @returns {Readonly<object>} Normalised classification metadata.
 */
export function getCritterTypeClassification(
  typeId
) {
  return resolveCritterTypeClassification(
    getCritterType(
      typeId
    )
  );
}

/**
 * Return immutable generic options suitable for a Scene Configuration
 * dropdown.
 *
 * Every option contains:
 *
 * - value: Stable type ID for form values.
 * - label: Readable display label.
 * - typeId: Explicit stable type ID for non-form consumers.
 *
 * Results are sorted by configured category and type order without changing
 * registry order internally. This module returns data only and contains no UI
 * or HTML code.
 *
 * @returns {readonly Readonly<object>[]} Frozen dropdown option data.
 */
export function getRegisteredCritterTypeOptions() {
  const options =
    Array.from(
      CRITTER_TYPES.values(),
      (
        critterType
      ) => {
        const classification =
          resolveCritterTypeClassification(
            critterType
          );

        return Object.freeze({
          value:
            critterType.typeId,

          label:
            resolveCritterTypeLabel(
              critterType
            ),

          typeId:
            critterType.typeId,

          categoryId:
            classification.categoryId,

          categoryLabel:
            classification.categoryLabel,

          grouped:
            classification.grouped,

          categoryOrder:
            classification.categoryOrder,

          typeOrder:
            classification.typeOrder
        });
      }
    );

  options.sort(
    compareCritterTypeOptions
  );

  return Object.freeze(
    options
  );
}

/**
 * Return ordered immutable sections for rendering critter-type choices.
 *
 * Grouped classifications become one section suitable for an HTML optgroup.
 * Standalone classifications remain ungrouped top-level options.
 *
 * @returns {readonly Readonly<object>[]} Ordered option sections.
 */
export function getRegisteredCritterTypeOptionSections() {
  const sectionsByCategoryId =
    new Map();

  for (
    const option of
    getRegisteredCritterTypeOptions()
  ) {
    let section =
      sectionsByCategoryId.get(
        option.categoryId
      );

    if (!section) {
      section = {
        id:
          option.categoryId,

        label:
          option.categoryLabel,

        grouped:
          option.grouped,

        categoryOrder:
          option.categoryOrder,

        options:
          []
      };

      sectionsByCategoryId.set(
        option.categoryId,
        section
      );
    }

    if (
      section.label !==
        option.categoryLabel ||
      section.grouped !==
        option.grouped ||
      section.categoryOrder !==
        option.categoryOrder
    ) {
      throw new Error(
        `${MODULE_TITLE} | Critter classification category "${option.categoryId}" has inconsistent metadata.`
      );
    }

    section.options.push(
      option
    );
  }

  return Object.freeze(
    Array.from(
      sectionsByCategoryId.values(),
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

          categoryOrder:
            section.categoryOrder,

          options:
            Object.freeze(
              Array.from(
                section.options
              )
            )
        })
    )
  );
}

/**
 * Validate one candidate registry entry.
 *
 * CritterType already validates subclass contracts during construction. This
 * registry check ensures that only actual constructed CritterType instances
 * implementing the current generic contract can enter the central registry.
 *
 * @param {unknown} critterType - Candidate registry value.
 */
function validateCritterTypeInstance(
  critterType
) {
  if (
    !(
      critterType instanceof
      CritterType
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Only CritterType instances can be registered.`
    );
  }

  const typeId =
    normaliseTypeId(
      critterType.typeId
    );

  validateRequiredMethod(
    critterType,
    "createPreset",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "createState",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "updateState",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "resetForRespawn",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "resolveDeathFrame",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "canBeSquashed",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "getPopulationForIntensity",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "getMaximumStablePopulation",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "validateConfiguration",
    typeId
  );

  validateRequiredMethod(
    critterType,
    "validatePreset",
    typeId
  );

  /**
   * Resolve the label during registration so malformed configured labels fail
   * early rather than when a Scene Configuration dropdown is opened.
   */
  resolveCritterTypeLabel(
    critterType
  );

  resolveCritterTypeClassification(
    critterType
  );
}

/**
 * Validate one required critter-type method.
 *
 * @param {CritterType} critterType - Candidate critter type.
 * @param {string} methodName - Required method name.
 * @param {string} typeId - Normalised type identifier.
 */
function validateRequiredMethod(
  critterType,
  methodName,
  typeId
) {
  if (
    typeof critterType[
      methodName
    ] !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Critter type "${typeId}" does not implement ${methodName}().`
    );
  }
}

/**
 * Resolve immutable classification metadata for one critter type.
 *
 * @param {CritterType} critterType - Registered critter type.
 * @returns {Readonly<object>} Classification metadata.
 */
function resolveCritterTypeClassification(
  critterType
) {
  const typeId =
    normaliseTypeId(
      critterType?.typeId
    );

  const typeLabel =
    resolveCritterTypeLabel(
      critterType
    );

  const classification =
    critterType
      ?.configuration
      ?.classification;

  if (
    !classification ||
    typeof classification !==
      "object" ||
    Array.isArray(
      classification
    )
  ) {
    return Object.freeze({
      categoryId:
        `standalone-${typeId}`,

      categoryLabel:
        typeLabel,

      grouped:
        false,

      categoryOrder:
        DEFAULT_CRITTER_CLASSIFICATION_ORDER,

      typeOrder:
        DEFAULT_CRITTER_CLASSIFICATION_ORDER
    });
  }

  return Object.freeze({
    categoryId:
      normaliseRequiredClassificationText(
        classification.categoryId,
        `${typeId}.classification.categoryId`
      ),

    categoryLabel:
      normaliseRequiredClassificationText(
        classification.categoryLabel,
        `${typeId}.classification.categoryLabel`
      ),

    grouped:
      normaliseClassificationBoolean(
        classification.grouped,
        `${typeId}.classification.grouped`
      ),

    categoryOrder:
      normaliseClassificationOrder(
        classification.categoryOrder,
        `${typeId}.classification.categoryOrder`
      ),

    typeOrder:
      normaliseClassificationOrder(
        classification.typeOrder,
        `${typeId}.classification.typeOrder`
      )
  });
}

function compareCritterTypeOptions(
  firstOption,
  secondOption
) {
  const categoryOrderDifference =
    firstOption.categoryOrder -
    secondOption.categoryOrder;

  if (
    categoryOrderDifference !==
      0
  ) {
    return categoryOrderDifference;
  }

  const typeOrderDifference =
    firstOption.typeOrder -
    secondOption.typeOrder;

  if (
    typeOrderDifference !==
      0
  ) {
    return typeOrderDifference;
  }

  const labelComparison =
    firstOption.label.localeCompare(
      secondOption.label,
      undefined,
      {
        sensitivity:
          "base"
      }
    );

  if (
    labelComparison !==
      0
  ) {
    return labelComparison;
  }

  return firstOption.typeId.localeCompare(
    secondOption.typeId
  );
}

function normaliseRequiredClassificationText(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  return value.trim();
}

function normaliseClassificationBoolean(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a boolean.`
    );
  }

  return value;
}

function normaliseClassificationOrder(
  value,
  contextLabel
) {
  if (
    !Number.isInteger(
      value
    ) ||
    value < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return value;
}

/**
 * Resolve a readable label for one validated critter-type instance.
 *
 * Empty optional labels are ignored and fall through to the next source.
 * The stable type ID always provides a non-empty final fallback.
 *
 * @param {CritterType} critterType - Registered critter type.
 * @returns {string} Readable plain-text label.
 */
function resolveCritterTypeLabel(
  critterType
) {
  const candidates = [
    critterType
      ?.configuration
      ?.typeLabel,

    critterType
      ?.configuration
      ?.label,

    critterType
      ?.label
  ];

  for (
    const candidate of
    candidates
  ) {
    const label =
      normaliseOptionalLabel(
        candidate
      );

    if (label) {
      return label;
    }
  }

  return humaniseIdentifier(
    normaliseTypeId(
      critterType?.typeId
    )
  );
}

/**
 * Normalise an optional display label.
 *
 * Non-string and empty values are treated as absent so the next configured
 * label source or the humanised type ID can be used.
 *
 * @param {unknown} value - Candidate label.
 * @returns {string|null} Trimmed label or null.
 */
function normaliseOptionalLabel(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const label =
    value.trim();

  return label.length > 0
    ? label
    : null;
}

/**
 * Convert a stable identifier into a readable title-style label.
 *
 * @param {string} identifier - Stable identifier.
 * @returns {string} Human-readable label.
 */
function humaniseIdentifier(
  identifier
) {
  const words =
    identifier
      .split(
        /[-_]+/
      )
      .filter(
        Boolean
      );

  return words
    .map(
      (
        word
      ) =>
        word.charAt(
          0
        ).toLocaleUpperCase() +
        word.slice(
          1
        )
    )
    .join(
      " "
    );
}

/**
 * Normalise and validate one required critter-type identifier.
 *
 * Type IDs are trimmed but otherwise preserved. They should be stable,
 * lowercase identifiers chosen by the critter-type implementation.
 *
 * @param {unknown} typeId - Candidate identifier.
 * @returns {string} Normalised non-empty identifier.
 */
function normaliseTypeId(
  typeId
) {
  if (
    typeof typeId !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter type ID must be a string.`
    );
  }

  const normalisedTypeId =
    typeId.trim();

  if (
    normalisedTypeId.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | A critter type ID cannot be empty.`
    );
  }

  return normalisedTypeId;
}

/**
 * Attempt to normalise a critter-type identifier without throwing.
 *
 * @param {unknown} typeId - Candidate identifier.
 * @returns {string|null} Normalised identifier or null.
 */
function tryNormaliseTypeId(
  typeId
) {
  if (
    typeof typeId !==
      "string"
  ) {
    return null;
  }

  const normalisedTypeId =
    typeId.trim();

  return (
    normalisedTypeId.length > 0
      ? normalisedTypeId
      : null
  );
}
