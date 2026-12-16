// scripts/rendering/renderer/population/sharedPopulationStateResolution.js
import {finishIterator} from "../../../util/finishIterator.js";
import {createPopulationRegionRoleSignature} from "../../../runtime/population/PopulationEnvironment.js";

/**
 * Purpose
 *
 * This renderer helper asks the active CritterType to create any shared state
 * needed by one rendered population, then normalises the result into the
 * generic shared-population contract. It exists so renderer construction does
 * not need ant- or cockroach-specific knowledge of trails or future
 * population-wide movement state.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  createRegionRestrictionDiagnostics,
  isPointAllowedByRegionRestriction,
  samplePointAllowedByRegionRestriction
} from "../../../spatial/regionRestrictionIndex.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  recordTrailCacheMetadata
} from "../trails/trailEcologyCacheMetadata.js";

import {
  normaliseSharedPopulationState
} from "./sharedPopulationStateNormalisation.js";

import {
  createPopulationWallContextSnapshot
} from "./wallContextSnapshot.js";

import {
  resolveRenderedPopulationId
} from "../support/rendererValidation.js";

/**
 * Create generic shared population state through the active CritterType.
 *
 * Renderer-owned population construction must not know whether a critter type
 * uses trails, flocking, burrows, nests, shoals, or no shared movement state at
 * all. It supplies the generic construction context and normalises the returned
 * value into the generic shared-population contract:
 *
 * {
 *   trails,
 *   movement,
 *   metadata
 * }
 *
 * Trail cache metadata is still recorded by the renderer for diagnostics and
 * debug overlay compatibility. Actual trail generation now belongs to the
 * registered CritterType implementation.
 *
 * @param {object} options - Shared-state values.
 * @returns {Readonly<object>} Normalised shared population state.
 */
export function createSharedPopulationState(options) {
  return finishIterator(createSharedPopulationStateSteps(options));
}

export function* createSharedPopulationStateSteps({
  repairExistingTrails = false,
  wallChanges = null,
  runtime,
  preset,
  critterType,
  sceneRect,
  renderedPopulation,
  environment = null,
  population = null,
  services = null,
  previousSharedState = null,
  regionRestrictionIndex = null,
  regionRestrictionDiagnostics = null
}) {
  const activePopulation =
    population ??
    null;

  const activeEnvironment =
    resolvePopulationEnvironmentReference(
      {
        environment
      },
      activePopulation
    );

  const activeServices =
    resolvePopulationServicesReference(
      {
        services
      },
      activePopulation
    );

  const activeRegionRestrictionIndex =
    resolveSharedStateRegionRestrictionIndex({
      explicitIndex:
        regionRestrictionIndex,
      environment:
        activeEnvironment,
      services:
        activeServices,
      population:
        activePopulation,
      runtime
    });

  const activeRegionRestrictionDiagnostics =
    resolveSharedStateRegionRestrictionDiagnostics({
      explicitDiagnostics:
        regionRestrictionDiagnostics,
      index:
        activeRegionRestrictionIndex,
      environment:
        activeEnvironment,
      services:
        activeServices,
      population:
        activePopulation,
      runtime
    });

  const wallContextSnapshot =
    createResolvedWallContextSnapshot({
      runtime,
      environment:
        activeEnvironment,
      population:
        activePopulation
    });

  const populationId =
    resolveRenderedPopulationId({
      preset,
      population:
        activePopulation,
      environment:
        activeEnvironment
    });

  const populationWallContextSnapshot =
    Object.freeze({
      ...wallContextSnapshot,
      populationId
    });

  const activeLevelAwareEnvironment =
    createLevelAwareEnvironment({
      environment:
        activeEnvironment,
      wallContextSnapshot:
        populationWallContextSnapshot,
      runtime,
      regionRestrictionIndex:
        activeRegionRestrictionIndex,
      regionRestrictionDiagnostics:
        activeRegionRestrictionDiagnostics
    });

  const activeLevelAwareServices =
    createLevelAwareServices({
      services:
        activeServices
    });

  if (
    !critterType ||
    typeof critterType
      .createSharedPopulationState !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Critter type "${String(preset?.typeId)}" does not expose createSharedPopulationState().`
    );
  }

  const nativeRoleSignature = createPopulationRegionRoleSignature(activeEnvironment, activeRegionRestrictionIndex);
  const spawnPredicate = activeLevelAwareEnvironment.isSpawnPointAllowed;
  const creationContext = {
          repairExistingTrails,
          wallChanges,
          existingTrails: previousSharedState?.trails,
          runtime,
          preset,
          sceneRect,
          renderedPopulation,
          population:
            activePopulation,

          environment:
            activeLevelAwareEnvironment,

          services:
            activeLevelAwareServices,

          regionRestrictionIndex:
            activeRegionRestrictionIndex,

          resolveRegionRoleSignature: nativeRoleSignature ? (environment, index, predicate) =>
            environment === activeLevelAwareEnvironment && index === activeRegionRestrictionIndex && predicate === spawnPredicate
              ? createPopulationRegionRoleSignature(activeEnvironment, activeRegionRestrictionIndex) : null : null,

          regionRestrictionDiagnostics:
            activeRegionRestrictionDiagnostics,

          wallContext:
            populationWallContextSnapshot,

          wallContextSnapshot:
            populationWallContextSnapshot,

          populationLevel:
            populationWallContextSnapshot.populationLevel,

          levelProvider:
            populationWallContextSnapshot.populationLevel?.provider ??
            populationWallContextSnapshot.populationLevel?.levelProvider ??
            null,

          levelId:
            populationWallContextSnapshot.populationLevel?.levelId ??
            null,

          levelLabel:
            populationWallContextSnapshot.populationLevel?.levelLabel ??
            null,

          elevationBand:
            populationWallContextSnapshot.populationLevel?.elevationBand ??
            null,

          levelRevision:
            populationWallContextSnapshot.levelRevision,

          wallSegments:
            populationWallContextSnapshot.wallSegments,

          visionWallSegments:
            populationWallContextSnapshot.visionWallSegments,

          wallGeometryRevision:
            populationWallContextSnapshot.wallGeometryRevision,

          populationId
        };
  const rawSharedPopulationState =
    typeof critterType.createSharedPopulationStateSteps === "function"
      ? yield* critterType.createSharedPopulationStateSteps(creationContext)
      : critterType.createSharedPopulationState(creationContext);

  const sharedPopulationState =
    enrichSharedPopulationState({
      state:
        normaliseSharedPopulationState({
          value:
            rawSharedPopulationState,
          preset,
          critterType
        }),
      wallContextSnapshot:
        populationWallContextSnapshot
    });

  if (
    sharedPopulationState.trails.length >
      0
  ) {
    recordTrailCacheMetadata({
      runtime,
      preset,
      sceneRect,
      populationId,
      environment:
        activeLevelAwareEnvironment
    });
  }

  return sharedPopulationState;
}


/**
 * Add generic level metadata to a normalised shared state.
 *
 * @param {object} options - Shared state values.
 * @returns {Readonly<object>} Enriched shared state.
 */
function enrichSharedPopulationState({
  state,
  wallContextSnapshot
}) {
  const metadata =
    Object.freeze({
      ...(state?.metadata ?? {}),

      populationId:
        wallContextSnapshot.populationId ??
        null,

      populationLevel:
        wallContextSnapshot.populationLevel,

      levelProvider:
        wallContextSnapshot.populationLevel?.provider ??
        wallContextSnapshot.populationLevel?.levelProvider ??
        null,

      levelId:
        wallContextSnapshot.populationLevel?.levelId ??
        null,

      levelLabel:
        wallContextSnapshot.populationLevel?.levelLabel ??
        null,

      elevationBand:
        wallContextSnapshot.populationLevel?.elevationBand ??
        null,

      levelRevision:
        wallContextSnapshot.levelRevision,

      wallGeometryRevision:
        wallContextSnapshot.wallGeometryRevision
    });

  return Object.freeze({
    ...state,
    metadata,
    populationId:
      wallContextSnapshot.populationId ??
      state?.populationId ??
      null,
    populationLevel:
      wallContextSnapshot.populationLevel
  });
}

/**
 * Build the population-specific wall context used by shared-state creation.
 *
 * @param {object} options - Wall context options.
 * @returns {Readonly<object>} Population wall context snapshot.
 */
function createResolvedWallContextSnapshot({
  runtime,
  environment = null,
  population = null
}) {
  const levelAwareness =
    runtime?.levelAwareness ??
    {};

  const populationLevel =
    normalisePopulationLevel(
      environment?.populationLevel ??
      population?.level ??
      population?.populationLevel ??
      levelAwareness?.populationLevel ??
      levelAwareness
    );

  return createPopulationWallContextSnapshot({
    wallGeometry:
      runtime?.wallGeometry ??
      null,
    populationLevel,
    levelRevision:
      levelAwareness?.revision ??
      null,
    wallGeometryRevision:
      runtime?.wallGeometry?.revision ??
      environment?.wallGeometryRevision ??
      null
  });
}

/**
 * Resolve the active Region restriction index for shared-state creation.
 *
 * @param {object} options - Region owners.
 * @returns {object|null} Region restriction index or null.
 */
function resolveSharedStateRegionRestrictionIndex({
  explicitIndex = null,
  environment = null,
  services = null,
  population = null,
  runtime = null
}) {
  const regionRestrictions =
    services?.regionRestrictions ??
    null;

  return explicitIndex ??
    environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictions?.getRegionRestrictionIndex?.() ??
    regionRestrictions?.regionRestrictionIndex ??
    regionRestrictions?.index ??
    services?.getRegionRestrictionIndex?.() ??
    services?.regionRestrictionIndex ??
    population?.regionRestrictionIndex ??
    population?.environment?.getRegionRestrictionIndex?.() ??
    population?.environment?.regionRestrictionIndex ??
    runtime?.populationRegionRestrictionIndex ??
    runtime?.regionRestrictions?.index ??
    runtime?.regionRestrictionIndex ??
    null;
}

/**
 * Resolve Region restriction diagnostics for shared-state creation.
 *
 * @param {object} options - Region owners.
 * @returns {object|null} Diagnostics or null.
 */
function resolveSharedStateRegionRestrictionDiagnostics({
  explicitDiagnostics = null,
  index = null,
  environment = null,
  services = null,
  population = null,
  runtime = null
}) {
  const regionRestrictions =
    services?.regionRestrictions ??
    null;

  const diagnostics =
    explicitDiagnostics ??
    environment?.getRegionRestrictionDiagnostics?.() ??
    environment?.regionRestrictionDiagnostics ??
    regionRestrictions?.getDiagnostics?.() ??
    regionRestrictions?.diagnostics ??
    services?.getRegionRestrictionDiagnostics?.() ??
    services?.regionRestrictionDiagnostics ??
    population?.regionRestrictionDiagnostics ??
    population?.environment?.getRegionRestrictionDiagnostics?.() ??
    population?.environment?.regionRestrictionDiagnostics ??
    runtime?.populationRegionRestrictionDiagnostics ??
    runtime?.regionRestrictions?.diagnostics ??
    null;

  if (diagnostics) {
    return diagnostics;
  }

  return index
    ? createRegionRestrictionDiagnostics(
        index
      )
    : null;
}

/**
 * Create an environment facade that exposes level-filtered wall data.
 *
 * @param {object} options - Environment values.
 * @returns {object|null} Level-aware environment facade.
 */
function createLevelAwareEnvironment({
  environment,
  wallContextSnapshot,
  runtime,
  regionRestrictionIndex = null,
  regionRestrictionDiagnostics = null
}) {
  const source =
    environment &&
    typeof environment ===
      "object"
      ? environment
      : {};

  const resolvedRegionRestrictionIndex =
    regionRestrictionIndex ??
    source.regionRestrictionIndex ??
    null;

  const resolvedRegionRestrictionDiagnostics =
    regionRestrictionDiagnostics ??
    source.regionRestrictionDiagnostics ??
    (
      resolvedRegionRestrictionIndex
        ? createRegionRestrictionDiagnostics(
            resolvedRegionRestrictionIndex
          )
        : null
    );

  return Object.freeze({
    ...source,

    populationLevel:
      wallContextSnapshot.populationLevel,

    levelProvider:
      wallContextSnapshot.populationLevel?.provider ??
      wallContextSnapshot.populationLevel?.levelProvider ??
      null,

    levelId:
      wallContextSnapshot.populationLevel?.levelId ??
      null,

    levelLabel:
      wallContextSnapshot.populationLevel?.levelLabel ??
      null,

    elevationBand:
      wallContextSnapshot.populationLevel?.elevationBand ??
      null,

    wallGeometryRevision:
      wallContextSnapshot.wallGeometryRevision,

    levelRevision:
      wallContextSnapshot.levelRevision,

    wallContextSnapshot,

    regionRestrictionIndex:
      resolvedRegionRestrictionIndex,

    regionRestrictionDiagnostics:
      resolvedRegionRestrictionDiagnostics,

    getMovementWalls() {
      return wallContextSnapshot.wallSegments;
    },

    getVisionWalls() {
      return wallContextSnapshot.visionWallSegments;
    },

    getThreatOcclusionWalls() {
      return wallContextSnapshot.threatOcclusionWallSegments;
    },

    getRegionRestrictionIndex() {
      return source.getRegionRestrictionIndex?.call(
        source
      ) ??
        resolvedRegionRestrictionIndex;
    },

    getRegionRestrictionDiagnostics() {
      return source.getRegionRestrictionDiagnostics?.call(
        source
      ) ??
        resolvedRegionRestrictionDiagnostics;
    },

    isRegionRestrictionActive() {
      if (
        typeof source.isRegionRestrictionActive ===
          "function"
      ) {
        return source.isRegionRestrictionActive.call(
          source
        ) ===
          true;
      }

      return resolvedRegionRestrictionDiagnostics?.active ===
        true ||
        resolvedRegionRestrictionIndex?.active ===
          true;
    },

    isPointAllowedByRegionRestriction(
      xOrPoint,
      yValue
    ) {
      if (
        typeof source.isPointAllowedByRegionRestriction ===
          "function"
      ) {
        return source.isPointAllowedByRegionRestriction.call(
          source,
          xOrPoint,
          yValue
        );
      }

      const point =
        normaliseRegionRestrictionPointArguments(
          xOrPoint,
          yValue
        );

      if (!point) {
        return false;
      }

      return resolvedRegionRestrictionIndex
        ? isPointAllowedByRegionRestriction(
            resolvedRegionRestrictionIndex,
            point.x,
            point.y
          )
        : true;
    },

    isMovementPointAllowed(
      xOrPoint,
      yValue
    ) {
      if (
        typeof source.isMovementPointAllowed ===
          "function"
      ) {
        return source.isMovementPointAllowed.call(
          source,
          xOrPoint,
          yValue
        );
      }

      return this.isPointAllowedByRegionRestriction(
        xOrPoint,
        yValue
      );
    },

    isSpawnPointAllowed(xOrPoint, yValue) {
      if (typeof source.isSpawnPointAllowed === "function") {
        return source.isSpawnPointAllowed.call(source, xOrPoint, yValue);
      }
      return this.isMovementPointAllowed(xOrPoint, yValue);
    },

    sampleAllowedRegionPoint(
      options = {}
    ) {
      if (
        typeof source.sampleAllowedRegionPoint ===
          "function"
      ) {
        return source.sampleAllowedRegionPoint.call(
          source,
          options
        );
      }

      if (!resolvedRegionRestrictionIndex) {
        return null;
      }

      const safeOptions =
        options &&
        typeof options ===
          "object" &&
        !Array.isArray(
          options
        )
          ? options
          : {};

      return samplePointAllowedByRegionRestriction({
        index:
          resolvedRegionRestrictionIndex,

        random:
          typeof safeOptions.random ===
            "function"
            ? safeOptions.random
            : Math.random,

        sceneRect:
          safeOptions.sceneRect ??
          safeOptions.bounds ??
          source.bounds ??
          source.sceneRect ??
          null,

        maximumAttempts:
          Number.isInteger(
            safeOptions.maximumAttempts
          ) &&
          safeOptions.maximumAttempts >
            0
            ? safeOptions.maximumAttempts
            : undefined
      });
    },

    runtime:
      source.runtime ??
      runtime ??
      null
  });
}

/**
 * Create an immutable service facade for shared-state creation.
 *
 * @param {object} options - Service values.
 * @returns {object} Service facade.
 */
function createLevelAwareServices({
  services
}) {
  return Object.freeze({
    ...(
      services &&
      typeof services ===
        "object"
        ? services
        : {}
    )
  });
}

/**
 * Normalise supported Region point-check call shapes.
 *
 * @param {number|object} xOrPoint - X coordinate or point-like object.
 * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
 * @returns {{x:number,y:number}|null} Normalised point or null.
 */
function normaliseRegionRestrictionPointArguments(
  xOrPoint,
  yValue
) {
  const source =
    xOrPoint &&
    typeof xOrPoint ===
      "object"
      ? xOrPoint
      : null;

  const x =
    Number(
      source
        ? source.x
        : xOrPoint
    );

  const y =
    Number(
      source
        ? source.y
        : yValue
    );

  return Number.isFinite(
    x
  ) &&
    Number.isFinite(
      y
    )
    ? {
        x,
        y
      }
    : null;
}

/**
 * Normalise a population-level candidate for wall filtering.
 *
 * @param {unknown} value - Candidate level or runtime level state.
 * @returns {object|null} Normalised level descriptor or null.
 */
function normalisePopulationLevel(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  if (
    value.populationLevel &&
    typeof value.populationLevel ===
      "object"
  ) {
    return value.populationLevel;
  }

  return Object.freeze({
    provider:
      value.provider ??
      value.levelProvider ??
      "base",
    levelProvider:
      value.levelProvider ??
      value.provider ??
      "base",
    levelId:
      value.levelId ??
      "base",
    levelLabel:
      value.levelLabel ??
      "Base Level",
    elevationBand:
      value.elevationBand ??
      Object.freeze({
        bottom:
          -Infinity,
        top:
          Infinity
      })
  });
}
