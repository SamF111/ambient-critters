// scripts/rendering/renderer/critter/stateCreation.js

/**
 * Purpose
 *
 * This renderer helper creates mutable critter states for stable population
 * slots. It owns per-slot lifecycle, respawn seed, squish progress, population
 * identity, and generic finalisation wiring so population construction does
 * not need to pass those details through its orchestration flow.
 */

import {
  finaliseCreatedCritterState
} from "./stateFinalisation.js";

import {
  applyLocalLifecycleToCreatedCritter
} from "./deathState.js";

import {
  resolveCurrentSquishProgress
} from "./squishProgress.js";

import {destroyPartiallyCreatedPopulation} from '../population/disposal.js';

import {
  createCritterId,
  resolvePresetPopulationId
} from "../support/rendererValidation.js";

/**
 * Create all rendered critter states for one stable population.
 *
 * @param {object} options - Stable-slot creation values.
 * @param {string|number|null} [options.initialEntropySeed=null]
 *   Local client-PC-time entropy used only for initial lifecycle zero.
 * @returns {object[]} Mutable rendered critter states.
 */
export function createRenderedCritterStateSlots({
  runtime,
  sceneId,
  preset,
  critterType,
  frames,
  sceneRect,
  renderedPopulation,
  sharedPopulationState,
  population = null,
  populationEntry = null,
  environment,
  populationLevel = null,
  renderPolicy = null,
  trails,
  sceneScale,
  gridSizeScale,
  initialEntropySeed = null,
  currentTime,
  critters = []
}) {

  const populationId =
    sharedPopulationState
      ?.metadata
      ?.populationId ??
    resolvePresetPopulationId(
      preset
    );

  for (
    let index = 0;
    index < renderedPopulation;
    index += 1
  ) {
    critters.push(
      createRenderedCritterStateSlot({
        runtime,
        sceneId,
        preset,
        critterType,
        frames,
        sceneRect,
        index,
        renderedPopulation,
        populationId,
        sharedPopulationState,
        population,
        populationEntry,
        environment,
        populationLevel,
        renderPolicy,
        trails,
        sceneScale,
        gridSizeScale,
        initialEntropySeed,
        currentTime
      })
    );
  }

  return critters;
}

/**
 * Create one rendered critter state for a stable population slot.
 *
 * @param {object} options - Stable-slot creation values.
 * @returns {object} Mutable rendered critter state.
 */
function createRenderedCritterStateSlot({
  runtime,
  sceneId,
  preset,
  critterType,
  frames,
  sceneRect,
  index,
  renderedPopulation,
  populationId,
  sharedPopulationState,
  population = null,
  populationEntry = null,
  environment,
  populationLevel = null,
  renderPolicy = null,
  trails,
  sceneScale,
  gridSizeScale,
  initialEntropySeed = null,
  currentTime
}) {
  const critterId =
    createCritterId(
      preset,
      index
    );

  const squashingStateService =
    requireRuntimeSquashingStateService(
      runtime
    );

  const lifecycle =
    squashingStateService
      .getLocalCritterLifecycle(
        sceneId,
        critterId
      );

  const respawnSeed =
    squashingStateService
      .getLocalCritterRespawnSeed(
        sceneId,
        critterId
      );

  const squishProgress =
    resolveCurrentSquishProgress({
      progressRecord:
        squashingStateService
          .getLocalCritterSquishProgressRecord(
            sceneId,
            critterId
          ),
      lifecycle,
      critterType,
      preset,
      critterId
    });

  const critter =
    critterType.createState({
      runtime,
      sceneId,
      preset,
      frames,
      sceneRect,
      index,
      renderedPopulation,
      lifecycle,
      respawnSeed,
      critterId,
      populationId,
      population:
        population ??
        populationEntry,
      squishProgress,
      sharedPopulationState,
      environment,
      populationLevel,
      renderPolicy,
      trails,
      initialEntropySeed
    });

  try {
    finaliseCreatedCritterState({
      critter,
      critterId,
      index,
      critterType,
      preset,
      frames,
      lifecycle,
      respawnSeed,
      squishProgress,
      sceneScale,
      gridSizeScale,
      initialEntropySeed,
      populationId,
      renderPolicy,
      populationLevel,
      currentTime
    });

    applyLocalLifecycleToCreatedCritter({
      sceneId,
      critter,
      frames,
      currentTime
    });

    return critter;
  } catch (error) {
    destroyPartiallyCreatedPopulation(null, [critter], {preserveContainer: true});
    throw error;
  }
}

/**
 * Resolve the runtime-owned squashing state service required during renderer
 * slot creation.
 *
 * Renderer creation is allowed to read locally synchronised lifecycle,
 * respawn-seed, and durability-progress state so newly created sprites match
 * the current squashing state. SquashingRuntimeStateService owns access to
 * those records; renderer creation must not mutate authoritative state.
 *
 * @param {object} runtime - Ambient Critters runtime owner.
 * @returns {object} Runtime-owned SquashingRuntimeStateService.
 */
function requireRuntimeSquashingStateService(
  runtime
) {
  const service =
    typeof runtime?.getSquashingStateService ===
      "function"
      ? runtime.getSquashingStateService()
      : null;

  if (
    !service ||
    typeof service.getLocalCritterLifecycle !==
      "function" ||
    typeof service.getLocalCritterRespawnSeed !==
      "function" ||
    typeof service.getLocalCritterSquishProgressRecord !==
      "function"
  ) {
    throw new Error(
      "Ambient Critters | Renderer critter creation requires the runtime squashing state service."
    );
  }

  return service;
}
