// scripts/rendering/renderer/population/sharedStateBinding.js

/**
 * Purpose
 *
 * This renderer helper binds CritterType-created shared population state to
 * the runtime. It owns the runtime shared-state, trail collection, trail
 * ecology initialisation, and shared-state cleanup boundary so population
 * construction does not manually tunnel those fields through its flow.
 */

import {
  createSharedPopulationState
} from "./sharedPopulationStateResolution.js";

import {
  clearRuntimeTrailEcologyCache,
  installRuntimeTrailEcologyState,
  refreshRuntimeDebugTrailSnapshot
} from "../trails/trailEcologyInitialisation.js";

/**
 * Create and bind shared population state for one rendered population.
 *
 * @param {object} options - Shared-state binding values.
 * @returns {Readonly<object>} Bound shared state and trail collection.
 */
export function bindRenderedPopulationSharedState({
  runtime,
  preset,
  critterType,
  sceneRect,
  renderedPopulation,
  environment,
  population = null,
  services = null,
  regionRestrictionIndex = null,
  regionRestrictionDiagnostics = null
}) {
  const sharedPopulationState =
    createSharedPopulationState({
      runtime,
      preset,
      critterType,
      sceneRect,
      renderedPopulation,
      environment,
      population,
      services,
      regionRestrictionIndex,
      regionRestrictionDiagnostics
    });

  const trails =
    Array.isArray(
      sharedPopulationState.trails
    )
      ? sharedPopulationState.trails
      : [];

  runtime.sharedPopulationState =
    sharedPopulationState;

  runtime.trails =
    trails;

  installRuntimeTrailEcologyState({
    runtime,
    preset,
    sharedPopulationState
  });

  refreshRuntimeDebugTrailSnapshot(
    runtime
  );

  return Object.freeze({
    sharedPopulationState,
    trails
  });
}

/**
 * Clear shared population state and runtime trail ecology binding.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} [options={}] - Cleanup options.
 * @param {boolean} [options.clearDebugSnapshot=false]
 *   Whether to clear debug trail geometry.
 */
export function clearRenderedPopulationSharedState(
  runtime,
  {
    clearDebugSnapshot = false
  } = {}
) {
  runtime.sharedPopulationState =
    null;

  runtime.trails =
    [];

  clearRuntimeTrailEcologyCache(
    runtime,
    {
      clearDebugSnapshot
    }
  );
}
