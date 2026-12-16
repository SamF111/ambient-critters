// scripts/critters/base/critterType/critterTypePopulationConfiguration.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  CRITTER_POPULATION_INTENSITY_ORDER
} from "./critterTypeDefaults.js";

import {
  isPlainObject,
  normaliseOptionalString,
  normalisePositiveFiniteNumber,
  normalisePositiveInteger,
  normaliseRequiredIdentifier
} from "./critterTypeValueUtils.js";
/**
 * Resolve and validate a complete population configuration.
 *
 * Nullish fallback is used deliberately. Explicit numeric zero is never
 * replaced by a fallback value. Population fields reject zero because they
 * require positive values, while unrelated zero-valid fields such as
 * squashing.damagePerInteraction remain preserved by mergePlainObjects().
 *
 * populationDensityByIntensity is a density/reference mapping. Values are
 * interpreted as the requested population for populationDensityReferenceAreaPx.
 * When a Scene area is supplied, requested population scales by:
 *
 *     density value * sceneAreaPx / populationDensityReferenceAreaPx
 *
 * @param {object} options - Resolution values.
 * @returns {{
 *   populationDensityByIntensity: Readonly<object>,
 *   populationDensityReferenceAreaPx: number,
 *   maximumStablePopulation: number
 * }} Normalised population configuration.
 */
export function resolvePopulationConfiguration({
  values,
  fallbackValues,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} requires a plain configuration or preset object.`
    );
  }

  const populationDensityByIntensity =
    values.populationDensityByIntensity ??
    fallbackValues
      ?.populationDensityByIntensity;

  const populationDensityReferenceAreaPx =
    values.populationDensityReferenceAreaPx ??
    fallbackValues
      ?.populationDensityReferenceAreaPx;

  const maximumStablePopulation =
    values.maximumStablePopulation ??
    fallbackValues
      ?.maximumStablePopulation;

  return validatePopulationConfiguration({
    values: {
      populationDensityByIntensity,
      populationDensityReferenceAreaPx,
      maximumStablePopulation
    },

    contextLabel
  });
}

/**
 * Validate the complete semantic-intensity population mapping.
 *
 * Every supported intensity must be present in the density/reference map.
 * Density/reference populations must be positive finite numbers. Values must
 * never decrease as intensity rises. Unsupported keys are rejected so
 * misspelled intensity overrides cannot be silently ignored.
 *
 * @param {object} options - Validation values.
 * @returns {{
 *   populationDensityByIntensity: Readonly<object>,
 *   populationDensityReferenceAreaPx: number,
 *   maximumStablePopulation: number
 * }} Normalised population configuration.
 */
export function validatePopulationConfiguration({
  values,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const populationDensityByIntensity =
    values.populationDensityByIntensity;

  const maximumStablePopulation =
    normalisePositiveInteger(
      values.maximumStablePopulation,
      `${contextLabel}.maximumStablePopulation`
    );

  const normalisedDensityPopulations =
    populationDensityByIntensity ===
      null ||
    populationDensityByIntensity ===
      undefined
      ? null
      : validatePopulationIntensityMap({
          value:
            populationDensityByIntensity,

          contextLabel:
            `${contextLabel}.populationDensityByIntensity`,

          maximumStablePopulation,

          integerValues:
            false
        });

  if (
    !normalisedDensityPopulations
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} requires populationDensityByIntensity.`
    );
  }

  const populationDensityReferenceAreaPx =
    normalisePositiveFiniteNumber(
      values.populationDensityReferenceAreaPx,
      `${contextLabel}.populationDensityReferenceAreaPx`
    );

  return {
    populationDensityByIntensity:
      normalisedDensityPopulations,

    populationDensityReferenceAreaPx,

    maximumStablePopulation
  };
}

/**
 * Validate one complete intensity map.
 *
 * @param {object} options - Map validation options.
 * @param {unknown} options.value - Candidate mapping.
 * @param {string} options.contextLabel - Human-readable field label.
 * @param {number} options.maximumStablePopulation - Stable population ceiling.
 * @param {boolean} options.integerValues - Whether values must be integers.
 * @returns {Readonly<object>} Frozen normalised intensity map.
 */
function validatePopulationIntensityMap({
  value,
  contextLabel,
  maximumStablePopulation,
  integerValues
}) {
  if (
    !isPlainObject(
      value
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a population mapping object.`
    );
  }

  const unsupportedIntensityIds =
    Object.keys(
      value
    )
      .filter(
        (intensityId) =>
          !CRITTER_POPULATION_INTENSITY_ORDER.includes(
            intensityId
          )
      );

  if (
    unsupportedIntensityIds.length >
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} contains unsupported intensities: ${unsupportedIntensityIds.join(", ")}.`
    );
  }

  const normalisedValues =
    {};

  let previousValue =
    null;

  for (
    const intensityId of
    CRITTER_POPULATION_INTENSITY_ORDER
  ) {
    if (
      !Object.prototype.hasOwnProperty.call(
        value,
        intensityId
      )
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel} is missing required intensity "${intensityId}".`
      );
    }

    const population =
      integerValues
        ? normalisePositiveInteger(
            value[
              intensityId
            ],
            `${contextLabel}.${intensityId}`
          )
        : normalisePositiveFiniteNumber(
            value[
              intensityId
            ],
            `${contextLabel}.${intensityId}`
          );

    if (
      previousValue !==
        null &&
      population <
        previousValue
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}.${intensityId} cannot be lower than the preceding intensity value ${previousValue}.`
      );
    }

    if (
      population >
      maximumStablePopulation
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}.${intensityId} value ${population} exceeds maximumStablePopulation ${maximumStablePopulation}.`
      );
    }

    normalisedValues[
      intensityId
    ] =
      population;

    previousValue =
      population;
  }

  return Object.freeze(
    normalisedValues
  );
}

/**
 * Validate that one population source belongs to the expected CritterType.
 *
 * @param {object} options - Validation values.
 */
export function validatePopulationSourceType({
  values,
  expectedTypeId,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const sourceTypeId =
    normaliseRequiredIdentifier(
      values.typeId,
      `${contextLabel}.typeId`
    );

  if (
    sourceTypeId !==
    expectedTypeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} belongs to type "${sourceTypeId}", not "${expectedTypeId}".`
    );
  }
}

/**
 * Return a readable population-configuration label.
 *
 * @param {object} values - Type configuration or complete preset.
 * @param {string} typeId - Registered critter type ID.
 * @returns {string} Human-readable label.
 */
export function describePopulationConfiguration(
  values,
  typeId
) {
  const presetId =
    isPlainObject(
      values
    ) &&
    typeof values.id ===
      "string" &&
    values.id.trim().length >
      0
      ? values.id.trim()
      : null;

  return presetId
    ? `Preset "${presetId}"`
    : `Critter type "${typeId}"`;
}

/**
 * Resolve the requested population from a normalised population configuration.
 *
 * Density/reference mappings fall back to their reference values when no Scene
 * area is supplied.
 *
 * @param {object} options - Resolution values.
 * @returns {number} Positive requested population.
 */
export function resolvePopulationForIntensity({
  intensityId,
  populationConfiguration,
  populationContext,
  contextLabel
}) {
  const referencePopulation =
    populationConfiguration
      .populationDensityByIntensity[
        intensityId
      ];

  const sceneAreaPx =
    populationContext.sceneAreaPx;

  const referenceAreaPx =
    populationConfiguration
      .populationDensityReferenceAreaPx;

  const scaledPopulation =
    sceneAreaPx ===
      null
      ? referencePopulation
      : referencePopulation *
        sceneAreaPx /
        referenceAreaPx;

  return clampPopulationToStableCeiling({
    population:
      scaledPopulation,

    maximumStablePopulation:
      populationConfiguration.maximumStablePopulation,

    contextLabel
  });
}

/**
 * Clamp a density-scaled population to the stable population ceiling.
 *
 * @param {object} options - Clamp values.
 * @returns {number} Positive integer population.
 */
function clampPopulationToStableCeiling({
  population,
  maximumStablePopulation,
  contextLabel
}) {
  const numericPopulation =
    Number(
      population
    );

  if (
    !Number.isFinite(
      numericPopulation
    ) ||
    numericPopulation <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} resolved an invalid density-scaled population ${String(population)}.`
    );
  }

  return Math.min(
    maximumStablePopulation,
    Math.max(
      1,
      Math.round(
        numericPopulation
      )
    )
  );
}

/**
 * Normalise optional Scene-size data for population resolution.
 *
 * The context is intentionally tolerant. Bad or missing Scene dimensions simply
 * disable density scaling and allow reference or fixed population values to be
 * used. Configuration validation remains strict elsewhere.
 *
 * @param {object|null} context - Optional Scene-size context.
 * @returns {Readonly<object>} Normalised population context.
 */
export function normalisePopulationResolutionContext(
  context
) {
  if (
    !context ||
    typeof context !==
      "object"
  ) {
    return Object.freeze({
      densityBasis:
        "none",

      sceneWidthPx:
        null,

      sceneHeightPx:
        null,

      sceneAreaPx:
        null,

      hasSceneSize:
        false
    });
  }

  const sceneWidthPx =
    normaliseOptionalPositiveFiniteNumber(
      context.sceneWidthPx ??
        context.width ??
        context.dimensions?.sceneRect?.width ??
        context.dimensions?.width
    );

  const sceneHeightPx =
    normaliseOptionalPositiveFiniteNumber(
      context.sceneHeightPx ??
        context.height ??
        context.dimensions?.sceneRect?.height ??
        context.dimensions?.height
    );

  const sceneAreaPx =
    normaliseOptionalPositiveFiniteNumber(
      context.sceneAreaPx ??
        context.areaPx
    ) ??
    (
      sceneWidthPx !==
        null &&
      sceneHeightPx !==
        null
        ? sceneWidthPx *
          sceneHeightPx
        : null
    );

  return Object.freeze({
    densityBasis:
      normaliseOptionalString(
        context.densityBasis
      ) ??
      "scene-area",

    sceneWidthPx,

    sceneHeightPx,

    sceneAreaPx,

    hasSceneSize:
      sceneAreaPx !==
        null
  });
}

/**
 * Normalise an optional positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Positive finite number or null.
 */
function normaliseOptionalPositiveFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : null;
}
