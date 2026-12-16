// scripts/rendering/renderer/population/runtimeBinding.js
import {getRuntimeNavigationGraph} from "../../../runtime/walls/navigationGraphRuntime.js";

/**
 * Purpose
 *
 * This renderer helper binds a completed rendered critter collection to the
 * runtime-level CritterPopulation object. It exists so population construction
 * can create critter state while this module owns the runtime population map,
 * population services, and cleanup of the current population binding.
 *
 * Active Scene population metadata is stored through ActiveSceneRuntimeService.
 * This keeps renderer binding code away from the lower-level
 * activeSceneState.js mutation helpers.
 */

import {
  CritterPopulation
} from "../../../runtime/population/CritterPopulation.js";

import {
  PopulationServices
} from "../../../runtime/population/PopulationServices.js";

import {
  resolvePresetPopulationId
} from "../support/rendererValidation.js";

/**
 * Install the completed rendered population on runtime.
 *
 * @param {object} options - Population binding values.
 * @returns {CritterPopulation} Bound population object.
 */
export function bindRenderedPopulationRuntime({
  runtime,
  preset,
  critterType,
  critters,
  sharedPopulationState,
  environment,
  populationEntry = null,
  populationLevel = null,
  renderPolicy = null,
  wallContextSnapshot = null,
  replaceExisting = true,
  deferRetirement = false,
  requestedPopulation,
  renderedPopulation
}) {
  const populationId =
    populationEntry?.id ??
    populationEntry?.populationId ??
    sharedPopulationState
      ?.metadata
      ?.populationId ??
    resolvePresetPopulationId(
      preset
    );

  const critterPopulation =
    new CritterPopulation({
      id:
        populationId,

      type:
        critterType,

      preset,
      critters,

      sharedState:
        sharedPopulationState,

      environment,
      populationEntry,
      configuration:
        populationEntry,
      populationLevel,
      renderPolicy,
      wallContextSnapshot,
      requestedPopulation,
      renderedPopulation
    });

  critterPopulation.setServices(
    new PopulationServices({
      runtime,
      population:
        critterPopulation,
      environment,
      sharedState:
        sharedPopulationState
    })
  );

  const populations =
    ensureRuntimePopulationMap(
      runtime
    );

  const previousPopulations = replaceExisting ? Array.from(populations.values()) : [populations.get(critterPopulation.id)].filter(Boolean);

  if (replaceExisting) {
    populations.clear();
  }

  populations.set(
    critterPopulation.id,
    critterPopulation
  );
  for (const previous of deferRetirement ? [] : previousPopulations) {
    if (previous !== critterPopulation) runtime.getTrailEcologyService?.()?.releasePopulationState?.(previous.sharedState);
  }

  bindRuntimeActivePopulation({
    runtime,
    population:
      critterPopulation,
    replaceExisting
  });

  getRuntimeNavigationGraph({runtime,population:critterPopulation,environment,populationLevel})?.requestPoints({
    portalMinimumGapPx:preset.navigationRoutePortalMinimumGapPx,
    portalMaximumGapPx:preset.navigationRoutePortalMaximumGapPx
  });
  return critterPopulation;
}

/**
 * Store the number of critters currently rendered by this client.
 *
 * Rendering owns when this count changes. ActiveSceneRuntimeService owns the
 * canonical normalisation and storage rules for the count itself. Keeping this
 * small wrapper in the renderer population-binding helper lets rollback and
 * creation code update the rendered-population count without importing raw
 * active Scene runtime-state helpers.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {number} renderedPopulation - Local rendered population count.
 * @returns {number} Stored rendered population count.
 */
export function setRenderedPopulationRuntimeBinding(
  runtime,
  renderedPopulation
) {
  const activeSceneService =
    resolveActiveSceneRuntimeService(
      runtime
    );

  return activeSceneService.setRenderedPopulation(
    renderedPopulation
  );
}

/**
 * Remove the current population object from runtime.
 *
 * @param {object} runtime - Ambient Critters runtime.
 */
export function clearRenderedPopulationRuntimeBinding(
  runtime
) {
  bindRuntimeActivePopulation({
    runtime,
    population:
      null,
    replaceExisting:
      true
  });

  if (typeof runtime.clearPopulations === 'function') runtime.clearPopulations();
  else ensureRuntimePopulationMap(runtime).clear();
}

/**
 * Store the current active population through the runtime-owner boundary.
 *
 * @param {object} options - Active population values.
 * @param {object} options.runtime - Runtime owner.
 * @param {object|null} options.population - Active population or null.
 * @param {boolean} options.replaceExisting - Replace current active population.
 * @returns {object|null} Stored active population.
 */
function bindRuntimeActivePopulation({
  runtime,
  population,
  replaceExisting
}) {
  const existingPopulation =
    resolveRuntimeActivePopulation(
      runtime
    );

  if (
    !replaceExisting &&
    existingPopulation
  ) {
    return existingPopulation;
  }

  if (
    typeof runtime?.setActivePopulation ===
      "function"
  ) {
    return runtime.setActivePopulation(
      population
    );
  }

  runtime.activePopulation =
    population ?? null;

  return runtime.activePopulation;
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
        "object"
      ? population
      : null;
  }

  return runtime?.activePopulation &&
    typeof runtime.activePopulation ===
      "object"
    ? runtime.activePopulation
    : null;
}

/**
 * Resolve the active Scene runtime service from the runtime owner.
 *
 * The renderer should not import activeSceneState.js directly. The
 * service is the runtime-owned boundary for active Scene metadata, while this
 * module remains responsible only for population binding.
 *
 * @param {object} runtime - Ambient Critters runtime owner.
 * @returns {object} Active Scene runtime service.
 */
function resolveActiveSceneRuntimeService(
  runtime
) {
  if (
    runtime &&
    typeof runtime.getActiveSceneRuntimeService ===
      "function"
  ) {
    const service =
      runtime.getActiveSceneRuntimeService();

    if (
      isActiveSceneRuntimeServiceCandidate(
        service
      )
    ) {
      return service;
    }
  }

  throw new TypeError(
    "Ambient Critters | Rendered population binding requires an active Scene runtime service."
  );
}

/**
 * Determine whether one value exposes the active Scene service surface needed
 * by this renderer helper.
 *
 * @param {unknown} value - Candidate service.
 * @returns {boolean} True when the service can store rendered population.
 */
function isActiveSceneRuntimeServiceCandidate(
  value
) {
  return Boolean(
    value &&
      typeof value.setRenderedPopulation ===
        "function"
  );
}

/**
 * Return the runtime population map, creating it if needed.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Map<string, CritterPopulation>} Runtime population map.
 */
function ensureRuntimePopulationMap(
  runtime
) {
  if (
    runtime.populations instanceof
      Map
  ) {
    return runtime.populations;
  }

  runtime.populations =
    new Map();

  return runtime.populations;
}
