// scripts/critters/species/ants/antPopulationDensity.js
// Purpose: Resolve and validate Scene-area density scaling through the CritterType population API.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  CRITTER_POPULATION_INTENSITY_ORDER
} from "../../base/CritterType.js";

import {
  resolvePositiveFiniteNumber,
  normaliseRequiredIdentifier
} from "./antTypeValues.js";

import {
  ANT_CRITTER_TYPE_ID
} from "./antTypeConfiguration.js";

/** Delegate getPopulationForIntensity through the owning CritterType instance. */
export function getAntPopulationForIntensity(
  type,
  intensityId,
  preset = type.configuration,
  populationContext = null
) {
  const validIntensityId =
    normaliseRequiredIdentifier(
      intensityId,
      "intensityId"
    );

  if (
    !CRITTER_POPULATION_INTENSITY_ORDER.includes(
      validIntensityId
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ants do not support population intensity "${validIntensityId}". Supported intensities: ${CRITTER_POPULATION_INTENSITY_ORDER.join(", ")}.`
    );
  }

  const densityMap =
    resolveAntPopulationDensityMap({
      values:
        preset,

      fallbackValues:
        type.configuration
    });

  if (
    !densityMap
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ant populationDensityByIntensity is required.`
    );
  }

  const contextLabel =
    describeAntPopulationContext(
      preset
    );

  const referencePopulation =
    resolvePositiveFiniteNumber(
      densityMap[
        validIntensityId
      ],
      `${contextLabel}.populationDensityByIntensity.${validIntensityId}`
    );

  const referenceAreaPx =
    resolveAntPopulationDensityReferenceAreaPx({
      values:
        preset,

      fallbackValues:
        type.configuration,

      contextLabel
    });

  const sceneAreaPx =
    resolveAntPopulationSceneAreaPx(
      populationContext
    );

  const scaledPopulation =
    sceneAreaPx ===
      null
      ? referencePopulation
      : referencePopulation *
        sceneAreaPx /
        referenceAreaPx;

  return clampAntPopulationToStableMaximum({
    population:
      scaledPopulation,

    maximumStablePopulation:
      type.getMaximumStablePopulation(
        preset
      ),

    contextLabel
  });
}


/**
 * Resolve an optional ant density map from type configuration or a preset.
 *
 * Ant density defaults are intentionally resolved from fallbackValues first.
 * Built-in ant presets are immutable snapshots created during module bootstrap;
 * if preset-level density is preferred here, those baked snapshot values can
 * mask later changes to antConfig.js and make density tuning look ignored.
 *
 * @param {object} options - Resolution values.
 * @param {object} options.values - Preset or configuration values.
 * @param {object} options.fallbackValues - Fallback type configuration.
 * @returns {object|null} Density map or null.
 */
function resolveAntPopulationDensityMap({
  values,
  fallbackValues
}) {
  const densityMap =
    fallbackValues?.populationDensityByIntensity ??
    values?.populationDensityByIntensity ??
    null;

  if (
    densityMap ===
      null ||
    densityMap ===
      undefined
  ) {
    return null;
  }

  if (
    !densityMap ||
    typeof densityMap !==
      "object" ||
    Array.isArray(
      densityMap
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Ant populationDensityByIntensity must be an object when provided.`
    );
  }

  return densityMap;
}

/**
 * Resolve the reference area used by ant density scaling.
 *
 * The shared type configuration is preferred for the same reason as
 * populationDensityByIntensity: built-in presets are frozen snapshots and
 * should not mask current antConfig.js density tuning.
 *
 * @param {object} options - Resolution values.
 * @param {object} options.values - Preset or configuration values.
 * @param {object} options.fallbackValues - Fallback type configuration.
 * @param {string} options.contextLabel - Human-readable context.
 * @returns {number} Positive reference area in pixels squared.
 */
function resolveAntPopulationDensityReferenceAreaPx({
  values,
  fallbackValues,
  contextLabel
}) {
  return resolvePositiveFiniteNumber(
    fallbackValues?.populationDensityReferenceAreaPx ??
      values?.populationDensityReferenceAreaPx,
    `${contextLabel}.populationDensityReferenceAreaPx`
  );
}

/**
 * Resolve the Scene area from an optional population context.
 *
 * @param {object|null} populationContext - Scene-size population context.
 * @returns {number|null} Positive Scene area or null.
 */
function resolveAntPopulationSceneAreaPx(
  populationContext
) {
  if (
    !populationContext ||
    typeof populationContext !==
      "object"
  ) {
    return null;
  }

  const directArea =
    resolveOptionalPositiveFiniteNumber(
      populationContext.sceneAreaPx ??
        populationContext.areaPx
    );

  if (
    directArea !==
      null
  ) {
    return directArea;
  }

  const width =
    resolveOptionalPositiveFiniteNumber(
      populationContext.sceneWidthPx ??
        populationContext.width ??
        populationContext.dimensions?.sceneRect?.width ??
        populationContext.dimensions?.width
    );

  const height =
    resolveOptionalPositiveFiniteNumber(
      populationContext.sceneHeightPx ??
        populationContext.height ??
        populationContext.dimensions?.sceneRect?.height ??
        populationContext.dimensions?.height
    );

  if (
    width ===
      null ||
    height ===
      null
  ) {
    return null;
  }

  return width *
    height;
}

/**
 * Clamp one ant population to the stable population ceiling.
 *
 * @param {object} options - Clamp values.
 * @param {unknown} options.population - Candidate population.
 * @param {number} options.maximumStablePopulation - Stable population ceiling.
 * @param {string} options.contextLabel - Human-readable context.
 * @returns {number} Positive integer population.
 */
function clampAntPopulationToStableMaximum({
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
      `${MODULE_TITLE} | ${contextLabel} resolved an invalid density-scaled ant population ${String(population)}.`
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
 * Resolve an optional positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Positive finite number or null.
 */
function resolveOptionalPositiveFiniteNumber(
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

/**
 * Describe the active ant population source for error messages.
 *
 * @param {object} values - Preset or configuration values.
 * @returns {string} Human-readable label.
 */
function describeAntPopulationContext(
  values
) {
  if (
    values &&
    typeof values.id ===
      "string" &&
    values.id.trim().length >
      0
  ) {
    return `Ant preset "${values.id.trim()}"`;
  }

  return `Critter type "${ANT_CRITTER_TYPE_ID}"`;
}

/**
 * Validate ant population configuration through the ant population API.
 *
 * CritterType owns the common configuration validation. AntCritterType owns
 * the ant-specific density interpretation so that ant intensities can scale
 * with Scene area.
 *
 * Ant type configuration is preferred for density values during validation so
 * built-in immutable preset snapshots cannot mask current antConfig.js tuning.
 *
 * This boundary confirms that every canonical intensity resolves for the
 * completed ant type or preset, remains monotonic at reference density, and
 * stays within its stable-population ceiling.
 *
 * @param {object} options - Population validation values.
 * @param {AntCritterType} options.critterType - Shared ant type instance.
 * @param {object} options.values - Ant configuration or completed preset.
 * @param {string} options.contextLabel - Human-readable error context.
 */
export function validateAntPopulationConfiguration({
  critterType,
  values,
  contextLabel
}) {
  if (
    !critterType ||
    typeof critterType
      .getPopulationForIntensity !==
      "function" ||
    typeof critterType
      .getMaximumStablePopulation !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} requires the generic CritterType population API.`
    );
  }

  const maximumStablePopulation =
    critterType
      .getMaximumStablePopulation(
        values
      );

  let previousPopulation =
    null;

  for (
    const intensityId of
    CRITTER_POPULATION_INTENSITY_ORDER
  ) {
    const population =
      critterType
        .getPopulationForIntensity(
          intensityId,
          values
        );

    validateResolvedAntPopulation({
      population,
      maximumStablePopulation,
      previousPopulation,
      intensityId,
      contextLabel
    });

    previousPopulation =
      population;
  }

  const densityMap =
    resolveAntPopulationDensityMap({
      values,
      fallbackValues:
        critterType.configuration
    });

  if (
    !densityMap
  ) {
    return;
  }

  const densityReferenceAreaPx =
    resolveAntPopulationDensityReferenceAreaPx({
      values,
      fallbackValues:
        critterType.configuration,

      contextLabel
    });

  previousPopulation =
    null;

  for (
    const intensityId of
    CRITTER_POPULATION_INTENSITY_ORDER
  ) {
    const population =
      critterType
        .getPopulationForIntensity(
          intensityId,
          values,
          {
            densityBasis:
              "scene-area",

            sceneAreaPx:
              densityReferenceAreaPx * 2
          }
        );

    validateResolvedAntPopulation({
      population,
      maximumStablePopulation,
      previousPopulation,
      intensityId,
      contextLabel:
        `${contextLabel} density scaling`
    });

    previousPopulation =
      population;
  }
}

/**
 * Validate one resolved ant population.
 *
 * @param {object} options - Validation values.
 */
function validateResolvedAntPopulation({
  population,
  maximumStablePopulation,
  previousPopulation,
  intensityId,
  contextLabel
}) {
  if (
    !Number.isInteger(
      population
    ) ||
    population <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} intensity "${intensityId}" must resolve to a positive integer population.`
    );
  }

  if (
    previousPopulation !==
      null &&
    population <
      previousPopulation
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} intensity "${intensityId}" cannot resolve below the preceding ant population ${previousPopulation}.`
    );
  }

  if (
    population >
    maximumStablePopulation
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} intensity "${intensityId}" population ${population} exceeds maximumStablePopulation ${maximumStablePopulation}.`
    );
  }
}
