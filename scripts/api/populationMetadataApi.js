// scripts/api/populationMetadataApi.js

import {
  normaliseElevationBandSnapshot,
  normaliseNonNegativeInteger,
  normaliseOptionalFiniteNumber,
  normaliseOptionalIdentifier,
  resolvePresetPopulationId
} from "./publicData.js";

import {
  resolveEcologyNodesForPublicApi
} from "./ecologyStateApi.js";

import {
  resolveCritterPopulationId
} from "./runtimeCritterSnapshots.js";

import {
  resolvePopulationEnvironmentReference
} from "../runtime/runtimeReferences.js";

/**
 * Create public active-population render and level diagnostics.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object|null} [population=null] - Optional population object.
 * @returns {object} Plain population diagnostic snapshot.
 */
export function createPublicPopulationMetadataSnapshot(
  runtime,
  population = null
) {
  population =
    population ??
    resolveRuntimeActivePopulation(
      runtime
    );

  const environment =
    population
      ? resolvePopulationEnvironmentReference(
          {
            population,
            environment:
              population.environment ??
              population.populationEnvironment ??
              null
          },
          population,
          {
            environment:
              runtime?.environment
          }
        )
      : resolvePopulationEnvironmentReference(
          {
            environment:
              runtime?.environment
          }
        );

  const diagnostics =
    population?.diagnostics ??
    population?.populationDiagnostics ??
    runtime.populationDiagnostics ??
    environment?.diagnostics ??
    null;

  const populationId =
    resolvePopulationObjectId(
      population
    ) ??
    resolvePopulationObjectId(
      environment
    ) ??
    resolveRuntimeActivePopulationId(
      runtime,
      runtime.activePreset
    );

  return {
    id:
      populationId,

    populationId,

    presetId:
      normaliseOptionalIdentifier(
        population?.presetId ??
        population?.preset?.id ??
        environment?.presetId ??
        environment?.preset?.id ??
        runtime.activePreset?.id
      ),

    typeId:
      normaliseOptionalIdentifier(
        population?.typeId ??
        population?.preset?.typeId ??
        environment?.typeId ??
        environment?.preset?.typeId ??
        runtime.activePreset?.typeId
      ),

    enabled:
      population?.enabled !==
        false,

    requestedPopulation:
      normaliseNonNegativeInteger(
        population?.requestedPopulation ??
        diagnostics?.requestedPopulation ??
        runtime.requestedPopulation
      ),

    renderedPopulation:
      normaliseNonNegativeInteger(
        population?.renderedPopulation ??
        population?.critters?.length ??
        diagnostics?.renderedPopulation ??
        countRuntimeCrittersForPopulation(
          runtime,
          populationId
        )
      ),

    critterCount:
      countRuntimeCrittersForPopulation(
        runtime,
        populationId
      ),

    renderLayerMode:
      normaliseOptionalIdentifier(
        population?.renderLayerMode ??
        population?.renderPolicy?.renderLayerMode ??
        population?.renderPolicy?.layerMode ??
        runtime.renderLayerMode ??
        environment?.renderLayerMode ??
        diagnostics?.renderLayerMode
      ),

    renderDepthBand:
      normaliseOptionalIdentifier(
        population?.renderDepthBand ??
        population?.renderPolicy?.renderDepthBand ??
        population?.renderPolicy?.depthBand ??
        runtime.renderDepthBand ??
        environment?.renderDepthBand ??
        diagnostics?.renderDepthBand
      ),

    baseZIndex:
      normaliseOptionalFiniteNumber(
        population?.baseZIndex ??
        population?.renderPolicy?.baseZIndex ??
        population?.renderPolicy?.zIndex ??
        runtime.baseZIndex ??
        environment?.baseZIndex ??
        diagnostics?.baseZIndex
      ),

    levelProvider:
      normaliseOptionalIdentifier(
        population?.levelProvider ??
        population?.populationLevel?.provider ??
        population?.populationLevel?.levelProvider ??
        runtime.levelProvider ??
        environment?.levelProvider ??
        diagnostics?.levelProvider
      ),

    levelId:
      normaliseOptionalIdentifier(
        population?.levelId ??
        population?.populationLevel?.levelId ??
        runtime.levelId ??
        environment?.levelId ??
        diagnostics?.levelId
      ),

    levelLabel:
      normaliseOptionalIdentifier(
        population?.levelLabel ??
        population?.populationLevel?.levelLabel ??
        runtime.levelLabel ??
        environment?.levelLabel ??
        diagnostics?.levelLabel
      ),

    elevationBand:
      normaliseElevationBandSnapshot(
        population?.elevationBand ??
        population?.populationLevel?.elevationBand ??
        runtime.elevationBand ??
        environment?.elevationBand ??
        diagnostics?.elevationBand
      ),

    visibleByLevel:
      (
        population?.visibleByLevel ??
        diagnostics?.visibleByLevel ??
        diagnostics?.scheduling?.visibleByLevel ??
        true
      ) !== false,

    simulationForeground:
      (
        population?.simulationForeground ??
        diagnostics?.simulationForeground ??
        diagnostics?.scheduling?.simulationForeground ??
        true
      ) !== false,

    simulationSuppressionReason:
      normaliseOptionalIdentifier(
        population?.simulationSuppressionReason ??
        diagnostics?.simulationSuppressionReason ??
        diagnostics?.scheduling?.simulationSuppressionReason
      ),

    levelVisibilityRelation:
      normaliseOptionalIdentifier(
        population?.levelVisibilityRelation ??
        diagnostics?.levelVisibilityRelation ??
        diagnostics?.scheduling?.levelVisibilityRelation
      ),

    backgroundSimulationElapsedMs:
      normaliseOptionalFiniteNumber(
        population?.backgroundSimulationElapsedMs ??
        diagnostics?.backgroundSimulationElapsedMs ??
        diagnostics?.scheduling?.backgroundSimulationElapsedMs
      ) ??
      0,

    tokenMovementSegmentCount:
      normaliseNonNegativeInteger(
        population?.tokenMovementContext?.segmentCount ??
        diagnostics?.tokenMovementSegmentCount ??
        diagnostics?.scheduling?.tokenMovementSegmentCount
      ),

    ecologyNodeCount:
      resolveEcologyNodesForPublicApi(
        runtime,
        environment
      ).length
  };
}

/**
 * Create public diagnostics for every active runtime population.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Population snapshots.
 */
export function createPublicPopulationMetadataSnapshots(
  runtime
) {
  const populations =
    resolveRuntimePopulationObjects(
      runtime
    );

  if (
    populations.length ===
      0
  ) {
    return [];
  }

  return populations.map(
    (population) =>
      createPublicPopulationMetadataSnapshot(
        runtime,
        population
      )
  );
}

/**
 * Resolve the active runtime population id.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object|null} preset - Active preset.
 * @returns {string|null} Population id or null.
 */
export function resolveRuntimeActivePopulationId(
  runtime,
  preset = null
) {
  return resolvePopulationObjectId(
    resolveRuntimeActivePopulation(
      runtime
    )
  ) ??
  resolvePopulationObjectId(
    runtime
  ) ??
  resolvePresetPopulationId(
    preset
  );
}

/**
 * Resolve the current active population from the runtime-owner surface.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object|null} Active population or null.
 */
function resolveRuntimeActivePopulation(
  runtime
) {
  if (
    typeof runtime?.getActivePopulation ===
      "function"
  ) {
    const population =
      runtime.getActivePopulation();

    return population &&
      typeof population ===
        "object" &&
      !Array.isArray(
        population
      )
      ? population
      : null;
  }

  return runtime?.activePopulation &&
    typeof runtime.activePopulation ===
      "object" &&
    !Array.isArray(
      runtime.activePopulation
    )
    ? runtime.activePopulation
    : null;
}

/**
 * Resolve runtime population objects from the canonical population store.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Runtime population objects.
 */
function resolveRuntimePopulationObjects(
  runtime
) {
  const values =
    collectPopulationObjectValues(
      runtime?.populations
    );

  const result = [];
  const seen = new Set();

  for (
    const value of
    values
  ) {
    if (
      !value ||
      typeof value !==
        "object" ||
      Array.isArray(
        value
      )
    ) {
      continue;
    }

    const id =
      resolvePopulationObjectId(
        value
      ) ??
      `population-${result.length + 1}`;

    if (
      seen.has(
        id
      )
    ) {
      continue;
    }

    seen.add(
      id
    );

    result.push(
      value
    );
  }

  return result;
}

/**
 * Collect population objects from one candidate runtime slot.
 *
 * @param {unknown} candidate - Candidate collection.
 * @returns {unknown[]} Candidate values.
 */
function collectPopulationObjectValues(
  candidate
) {
  if (
    !candidate
  ) {
    return [];
  }

  if (
    Array.isArray(
      candidate
    )
  ) {
    return candidate;
  }

  if (
    candidate instanceof
      Map
  ) {
    return Array.from(
      candidate.values()
    );
  }

  if (
    typeof candidate.values ===
      "function"
  ) {
    try {
      return Array.from(
        candidate.values()
      );
    } catch (_error) {
      // Fall through to object-value handling.
    }
  }

  if (
    typeof candidate ===
      "object"
  ) {
    return Object.values(
      candidate
    );
  }

  return [];
}

/**
 * Resolve a public population ID from runtime or environment objects.
 *
 * @param {object|null} population - Candidate population.
 * @returns {string|null} Population id or null.
 */
function resolvePopulationObjectId(
  population
) {
  return normaliseOptionalIdentifier(
    population?.populationId ??
    population?.id ??
    population?.entryId ??
    population?.configuration?.populationId ??
    population?.configuration?.id
  );
}

/**
 * Count local runtime critters for one population.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string|null} populationId - Population id.
 * @returns {number} Critter count.
 */
function countRuntimeCrittersForPopulation(
  runtime,
  populationId
) {
  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  if (
    !populationId
  ) {
    return critters.length;
  }

  return critters.filter(
    (critter) =>
      resolveCritterPopulationId(
        critter
      ) ===
        populationId
  ).length;
}
