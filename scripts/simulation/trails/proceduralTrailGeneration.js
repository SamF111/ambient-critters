// scripts/simulation/trails/proceduralTrailGeneration.js

import {
  finishIterator
} from "../../util/finishIterator.js";

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import "../../spatial/regionRestrictionIndex.js";

import {
  createValidProceduralTrail,
  createValidProceduralTrailSteps
} from "./proceduralTrailCurves.js";

import {
  areTrailSamplesValidForWalls,
  normaliseWallSegments
} from "./proceduralTrailWalls.js";

import {
  createTrailRegionConstraint
} from "./proceduralTrailRegionContext.js";

import {
  areTrailSamplesValidForRegion
} from "./proceduralTrailRegionSampling.js";

import {
  createTrailEndpointGenerationContext,
  createTrailEcologyOptions,
  resolveTrailMargin,
  resolveCurveVariation
} from "./proceduralTrailEndpoints.js";

import {
  isDirectTrailGenerationOptions,
  isPresetTrailGenerationOptions,
  createDeterministicTrailRandom,
  validateTrailGenerationRuntime,
  reportInvalidTrailBounds,
  validateTrailPreset,
  resolvePopulationAwareTrailCount,
  normaliseOptionalPopulation
} from "./proceduralTrailConfiguration.js";

import {
  normaliseBounds,
  resolvePositiveInteger,
  resolveIntegerAtLeast
} from "./proceduralTrailValues.js";

import {
  repairExistingTrailSteps
} from "./proceduralTrailRepair.js";

import {
  DEFAULT_TRAIL_COUNT,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_MAXIMUM_TRAIL_ATTEMPTS,
  MINIMUM_TRAIL_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Create procedural trails for one critter preset.
 *
 * This module does not decide whether a critter type uses trails. The owning
 * CritterType must call this function only when its preset requires a
 * procedural trail network.
 *
 * Trail count, sample density, margin, and curve variation are read from the
 * supplied preset. No ant constants or global critter assumptions are used.
 *
 * Population-aware scaling is optional and generic:
 *
 * - preset.trailCount defines the base trail count.
 * - preset.trailPopulationPerTrail may add trails as population increases.
 * - preset.maximumTrailCount may cap the scaled trail count.
 *
 * When trailPopulationPerTrail is absent, the preset's base trail count is
 * used unchanged. No fixed critter population is assumed.
 *
 * Each trail contains:
 *
 * - Sampled world-space points.
 * - Cumulative distances in pixels.
 * - A total pixel length.
 * - Generic ecological source and sink endpoint metadata.
 * - Generic strength, age, decay, and lifecycle fields.
 *
 * Behaviour code can therefore seek and follow trails using time-based pixel
 * movement rather than frame-rate-dependent point indices.
 *
 * No Foundry documents, Drawings, Tiles, Regions, or Scene data are created.
 *
 * @param {object} preset - Critter preset requesting procedural trails.
 * @param {object} bounds - Active Scene rectangle or equivalent bounds.
 * @param {Function|object} randomSource - Seeded random source.
 * @param {number|null} [population=null] - Actual resolved local population.
 * @param {object} [generationOptions={}] - Optional wall and retry context.
 * @returns {object[]} Generated procedural trails.
 */
export function createTrailsForPreset(...args) {
  return finishIterator(createTrailsForPresetSteps(...args));
}

// Yield between trails and failed attempts so maintenance can return to rendering.
export function* createTrailsForPresetSteps(
  preset,
  bounds,
  randomSource,
  population = null,
  generationOptions = {}
) {
  validateTrailPreset(
    preset
  );

  const sceneBounds =
    normaliseBounds(
      bounds
    );

  if (!sceneBounds) {
    reportInvalidTrailBounds({
      source:
        "preset",
      presetId:
        preset?.id ?? null,
      typeId:
        preset?.typeId ?? null
    });

    return [];
  }

  const resolvedPopulation =
    normaliseOptionalPopulation(
      population
    );

  if (
    resolvedPopulation ===
      0
  ) {
    return [];
  }

  const trailCount =
    resolvePopulationAwareTrailCount(
      preset,
      resolvedPopulation
    );

  const sampleCount =
    resolveIntegerAtLeast(
      preset.trailSampleCount,
      2,
      DEFAULT_SAMPLE_COUNT
    );

  const marginPx =
    resolveTrailMargin(
      sceneBounds,
      preset.trailMarginPx
    );

  const curveVariationPx =
    resolveCurveVariation(
      sceneBounds,
      preset.trailCurveVariationPx
    );

  const safeGenerationOptions =
    generationOptions &&
    typeof generationOptions ===
      "object"
      ? generationOptions
      : {};

  const regionConstraint =
    createTrailRegionConstraint(
      safeGenerationOptions
    );

  const offSceneEndpointContext =
    createTrailEndpointGenerationContext({
      bounds:
        sceneBounds,
      preset,
      generationOptions:
        safeGenerationOptions,
      regionConstraint
    });

  const trailEcologyOptions =
    createTrailEcologyOptions(
      preset
    );

  const wallSegments =
    normaliseWallSegments(
      safeGenerationOptions.wallSegments
    );

  const maximumTrailAttempts =
    resolveIntegerAtLeast(
      safeGenerationOptions.maximumTrailAttempts ??
        preset.trailMaximumAttempts,
      1,
      DEFAULT_MAXIMUM_TRAIL_ATTEMPTS
    );

  const trails = [];
  const existingTrails = new Map((safeGenerationOptions.existingTrails ?? []).map(trail => [trail.id, trail]));

  // Wall maintenance repairs the established paths locally. A remote crossing
  // must not randomise the still-valid stretches occupied by other critters.
  if (safeGenerationOptions.repairExistingTrails && existingTrails.size) {
    return yield* repairExistingTrailSteps([...existingTrails.values()], {
      wallSegments, regionConstraint, trailEcologyOptions, wallChanges:safeGenerationOptions.wallChanges
    });
  }

  for (
    let trailIndex = 0;
    trailIndex < trailCount;
    trailIndex += 1
  ) {
    const trailId =
      `${preset.id ?? "critter"}-trail-${trailIndex}`;

    const existing = existingTrails.get(trailId);
    if (existing && areTrailSamplesValidForWalls(existing.points, wallSegments) &&
        areTrailSamplesValidForRegion(existing.points, regionConstraint)) {
      trails.push(existing);
      yield;
      continue;
    }

    const trail =
      yield* createValidProceduralTrailSteps({
        id:
          trailId,

        bounds:
          sceneBounds,

        marginPx,
        curveVariationPx,
        sampleCount,
        randomSource,
        wallSegments,
        regionConstraint,
        maximumTrailAttempts,
        offSceneEndpointContext,
        trailEcologyOptions
      });

    if (
      trail &&
      trail.totalLengthPx >=
        MINIMUM_TRAIL_LENGTH_PX
    ) {
      trails.push(
        trail
      );
    }
    yield;
  }

  return trails;
}

/**
 * Generate deterministic procedural trails for one active population.
 *
 * Current wall-aware signature:
 *
 *     generateProceduralTrails({
 *       bounds,
 *       count,
 *       sampleCount,
 *       wallSegments
 *     });
 *
 * This signature is intentionally generic and can be used by renderer-owned
 * wall snapshots, tests, or future CritterType-specific shared-state builders.
 * randomSource, idPrefix, marginPx, curveVariationPx, and
 * maximumTrailAttempts may also be supplied.
 *
 * Preset-aware generation uses the same object-signature boundary:
 *
 *     generateProceduralTrails({
 *       runtime,
 *       preset,
 *       sceneRect,
 *       population,
 *       wallSegments
 *     });
 *
 * @param {object} options - Direct or preset-aware generation options.
 * @returns {object[]} Generated procedural trails.
 */
export function generateProceduralTrails(
  options
) {
  if (
    isDirectTrailGenerationOptions(
      options
    )
  ) {
    return createTrailsFromDirectOptions(
      options
    );
  }

  if (
    isPresetTrailGenerationOptions(
      options
    )
  ) {
    const {
      runtime,
      preset,
      sceneRect,
      bounds,
      population,
      wallSegments,
      wallPolicy,
      wallGeometryRevision,
      populationLevel,
      levelTolerance,
      levelRevision,
      wallContext,
      wallContextSnapshot,
      environment,
      services,
      regionRestrictionIndex,
      regionRestrictionDiagnostics,
      regionRestrictionActive,
      isTrailPointAllowed,
      isPointAllowed,
      isMovementPointAllowed,
      isPointAllowedByRegionRestriction:
        suppliedIsPointAllowedByRegionRestriction,
      sampleTrailRegionPoint,
      sampleAllowedRegionPoint,
      trailRegionSegmentSampleSpacingPx,
      regionSegmentSampleSpacingPx,
      maximumRegionPointSampleAttempts,
      maximumTrailAttempts
    } =
      options;

    validateTrailGenerationRuntime(
      runtime
    );

    validateTrailPreset(
      preset
    );

    const randomSource =
      createDeterministicTrailRandom(
        runtime,
        preset
      );

    return createTrailsForPreset(
      preset,
      sceneRect ?? bounds,
      randomSource,
      population,
      {
        wallSegments,
        wallPolicy,
        wallGeometryRevision,
        populationLevel,
        levelTolerance,
        levelRevision,
        wallContext,
        wallContextSnapshot,
        environment,
        services,
        regionRestrictionIndex,
        regionRestrictionDiagnostics,
        regionRestrictionActive,
        isTrailPointAllowed,
        isPointAllowed,
        isMovementPointAllowed,
        isPointAllowedByRegionRestriction:
          suppliedIsPointAllowedByRegionRestriction,
        sampleTrailRegionPoint,
        sampleAllowedRegionPoint,
        trailRegionSegmentSampleSpacingPx,
        regionSegmentSampleSpacingPx,
        maximumRegionPointSampleAttempts,
        maximumTrailAttempts
      }
    );
  }

  throw new TypeError(
    `${MODULE_ID} | Procedural trail generation requires a valid options object.`
  );
}

/**
 * Create trails from the generic wall-aware generation API.
 *
 * @param {object} options - Direct generation options.
 * @returns {object[]} Generated procedural trails.
 */
function createTrailsFromDirectOptions(
  options
) {
  const sceneBounds =
    normaliseBounds(
      options.bounds
    );

  if (!sceneBounds) {
    reportInvalidTrailBounds({
      source:
        "direct-options"
    });

    return [];
  }

  const trailCount =
    resolvePositiveInteger(
      options.count,
      DEFAULT_TRAIL_COUNT
    );

  const sampleCount =
    resolveIntegerAtLeast(
      options.sampleCount,
      2,
      DEFAULT_SAMPLE_COUNT
    );

  const marginPx =
    resolveTrailMargin(
      sceneBounds,
      options.marginPx
    );

  const curveVariationPx =
    resolveCurveVariation(
      sceneBounds,
      options.curveVariationPx
    );

  const regionConstraint =
    createTrailRegionConstraint(
      options
    );

  const offSceneEndpointContext =
    createTrailEndpointGenerationContext({
      bounds:
        sceneBounds,
      preset:
        options,
      generationOptions:
        options,
      regionConstraint
    });

  const trailEcologyOptions =
    createTrailEcologyOptions(
      options
    );

  const wallSegments =
    normaliseWallSegments(
      options.wallSegments
    );

  const randomSource =
    options.randomSource ??
    Math.random;

  const maximumTrailAttempts =
    resolveIntegerAtLeast(
      options.maximumTrailAttempts,
      1,
      DEFAULT_MAXIMUM_TRAIL_ATTEMPTS
    );

  const idPrefix =
    typeof options.idPrefix ===
      "string" &&
    options.idPrefix.trim().length > 0
      ? options.idPrefix.trim()
      : "procedural-trail";

  const trails = [];

  for (
    let trailIndex = 0;
    trailIndex < trailCount;
    trailIndex += 1
  ) {
    const trailId =
      `${idPrefix}-${trailIndex}`;

    const trail =
      createValidProceduralTrail({
        id:
          trailId,

        bounds:
          sceneBounds,

        marginPx,
        curveVariationPx,
        sampleCount,
        randomSource,
        wallSegments,
        regionConstraint,
        maximumTrailAttempts,
        offSceneEndpointContext,
        trailEcologyOptions
      });

    if (
      trail &&
      trail.totalLengthPx >=
        MINIMUM_TRAIL_LENGTH_PX
    ) {
      trails.push(
        trail
      );
    }
  }

  return trails;
}

export {
  findNearestTrailPoint,
  getTrailPosition,
  advanceAlongTrail,
  getTrailById
} from "./proceduralTrailQueries.js";
