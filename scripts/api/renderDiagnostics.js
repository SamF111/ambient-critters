// scripts/api/renderDiagnostics.js
// Purpose: expose plain, on-demand render placement and visibility diagnostics.

import {
  normaliseNonNegativeInteger,
  normaliseOptionalFiniteNumber,
  normaliseOptionalIdentifier
} from "./publicData.js";

import {
  resolvePopulationEnvironmentReference
} from "../runtime/runtimeReferences.js";

import {
  getRuntimeProfilerStatus
} from "../diagnostics/runtimeProfiler.js";
import {getAdaptiveCadenceDiagnostics} from "../rendering/animation/adaptiveCadence.js";

/**
 * Create public render diagnostics from runtime-owned plain state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Plain render diagnostic snapshot.
 */
export function createPublicRenderingDiagnostics(
  runtime
) {
  const environment =
    resolvePopulationEnvironmentReference(
      runtime
    );

  const renderPolicy =
    runtime.renderPolicy ??
    environment?.renderPolicy ??
    null;

  return {
    cadence: getAdaptiveCadenceDiagnostics(runtime),
    renderLayerMode:
      normaliseOptionalIdentifier(
        runtime.renderLayerMode ??
        environment?.renderLayerMode ??
        renderPolicy?.renderLayerMode ??
        renderPolicy?.layerMode
      ),

    renderDepthBand:
      normaliseOptionalIdentifier(
        runtime.renderDepthBand ??
        environment?.renderDepthBand ??
        renderPolicy?.renderDepthBand ??
        renderPolicy?.depthBand
      ),

    baseZIndex:
      normaliseOptionalFiniteNumber(
        runtime.baseZIndex ??
        environment?.baseZIndex ??
        renderPolicy?.baseZIndex ??
        renderPolicy?.zIndex
      ),

    depthOffset:
      normaliseOptionalFiniteNumber(
        runtime.renderDepthOffset ??
        environment?.renderDepthOffset ??
        renderPolicy?.depthOffset
      ),

    containers:
      createPublicRenderContainerSnapshots(
        runtime
      ),

    simulation:
      createPublicPopulationSimulationDiagnostics(
        runtime
      ),

    profiler:
      getRuntimeProfilerStatus(
        runtime
      )
  };
}

/**
 * Create plain render-container diagnostics.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Container snapshots.
 */
function createPublicRenderContainerSnapshots(
  runtime
) {
  const rawContainers =
    runtime.renderLayerContainers ??
    null;

  if (
    rawContainers instanceof
      Map
  ) {
    return Array.from(
      rawContainers.entries(),
      ([layerMode, container]) =>
        createPublicRenderContainerSnapshot(
          layerMode,
          container
        )
    );
  }

  if (
    rawContainers &&
    typeof rawContainers ===
      "object" &&
    !Array.isArray(
      rawContainers
    )
  ) {
    return Object.entries(
      rawContainers
    ).map(
      ([layerMode, container]) =>
        createPublicRenderContainerSnapshot(
          layerMode,
          container
        )
    );
  }

  return [];
}

/**
 * Create one render-container diagnostic snapshot.
 *
 * @param {string} layerMode - Render layer mode key.
 * @param {object|null} container - PIXI container or plain container summary.
 * @returns {object} Container snapshot.
 */
function createPublicRenderContainerSnapshot(
  layerMode,
  container
) {
  return {
    layerMode:
      normaliseOptionalIdentifier(
        layerMode
      ),

    name:
      normaliseOptionalIdentifier(
        container?.name
      ),

    elevation: normaliseOptionalFiniteNumber(container?.elevation),
    sortLayer: normaliseOptionalFiniteNumber(container?.sortLayer),
    visible: container?.visible !== false,
    renderable: container?.renderable !== false,
    worldAlpha: normaliseOptionalFiniteNumber(container?.worldAlpha),
    parentName: normaliseOptionalIdentifier(container?.parent?.name ?? container?.parent?.constructor?.name),
    parentIndex: container?.parent?.children?.indexOf(container) ?? null,
    childCount:
      normaliseNonNegativeInteger(
        container?.children?.length ??
        container?.childCount
      ),

    zIndex:
      normaliseOptionalFiniteNumber(
        container?.zIndex
      ),

    sortableChildren:
      container?.sortableChildren ===
        true,

    destroyed:
      container?.destroyed ===
        true
  };
}



/**
 * Create compact population-level simulation scheduling diagnostics.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {Readonly<object>} Scheduling diagnostics.
 */
function createPublicPopulationSimulationDiagnostics(
  runtime
) {
  const populations =
    collectRuntimePopulationObjects(
      runtime
    );

  const populationSnapshots =
    populations.map(
      createPublicPopulationSimulationSnapshot
    );

  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  return Object.freeze({
    populationCount:
      populationSnapshots.length,

    foregroundPopulationCount:
      populationSnapshots.filter(
        (population) =>
          population.simulationForeground ===
            true
      ).length,

    backgroundPopulationCount:
      populationSnapshots.filter(
        (population) =>
          population.simulationForeground ===
            false
      ).length,

    levelVisibleCritterCount:
      critters.filter(
        (critter) =>
          critter?.visibleByLevel !==
            false
      ).length,

    levelHiddenCritterCount:
      critters.filter(
        (critter) =>
          critter?.visibleByLevel ===
            false
      ).length,

    populations:
      Object.freeze(
        populationSnapshots
      )
  });
}

/**
 * Create one population scheduling snapshot.
 *
 * @param {object} population - Population object.
 * @returns {Readonly<object>} Scheduling snapshot.
 */
function createPublicPopulationSimulationSnapshot(
  population
) {
  const diagnostics =
    typeof population?.getFrameSchedulingState ===
      "function"
      ? population.getFrameSchedulingState()
      : population?.scheduling ??
        null;

  return Object.freeze({
    populationId:
      normaliseOptionalIdentifier(
        population?.id ??
        population?.populationId ??
        population?.configuration?.id ??
        population?.configuration?.populationId
      ),

    visibleByLevel:
      (
        population?.visibleByLevel ??
        diagnostics?.visibleByLevel ??
        true
      ) !== false,

    simulationForeground:
      (
        population?.simulationForeground ??
        diagnostics?.simulationForeground ??
        true
      ) !== false,

    simulationSuppressionReason:
      normaliseOptionalIdentifier(
        population?.simulationSuppressionReason ??
        diagnostics?.simulationSuppressionReason
      ),

    levelVisibilityRelation:
      normaliseOptionalIdentifier(
        population?.levelVisibilityRelation ??
        diagnostics?.levelVisibilityRelation
      ),

    critterCount:
      normaliseNonNegativeInteger(
        population?.critters?.length ??
        population?.renderedPopulation
      ),

    tokenMovementSegmentCount:
      normaliseNonNegativeInteger(
        population?.tokenMovementContext?.segmentCount ??
        diagnostics?.tokenMovementSegmentCount
      )
  });
}

/**
 * Collect runtime population objects from supported storage shapes.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {object[]} Population objects.
 */
function collectRuntimePopulationObjects(
  runtime
) {
  const collection =
    runtime?.populations ??
    null;

  if (collection instanceof Map) {
    return Array.from(
      collection.values()
    ).filter(
      isPopulationObject
    );
  }

  if (Array.isArray(
    collection
  )) {
    return collection.filter(
      isPopulationObject
    );
  }

  if (
    collection &&
    typeof collection.values ===
      "function"
  ) {
    try {
      return Array.from(
        collection.values()
      ).filter(
        isPopulationObject
      );
    } catch (_error) {
      // Fall through to object-value handling.
    }
  }

  if (
    collection &&
    typeof collection ===
      "object"
  ) {
    return Object.values(
      collection
    ).filter(
      isPopulationObject
    );
  }

  return [];
}

/** @returns {boolean} True when the candidate is a population object. */
function isPopulationObject(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  );
}
