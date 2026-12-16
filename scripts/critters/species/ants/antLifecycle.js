// scripts/critters/species/ants/antLifecycle.js
// Purpose: Construct, update, and reset ant slots through their owning CritterType instance.

import {
  isPopulationMovementContext
} from "../../../simulation/movement/populationMovementContext.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  resolveAmbientCrittersFrame
} from "../../../runtime/frame/AmbientCrittersFrame.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  createAntBehaviourState,
  resetAntBehaviourState,
  updateAntBehaviourState
} from "./antBehaviour.js";

import {
  CRITTER_LIFECYCLE_STATES
} from "../../../critterState/critterLifecycle.js";

import {
  resolveAntPlacementEnvironment,
  resolveAntPlacementServices,
  resolveAntPlacementRestriction
} from "./antPlacement.js";

import {
  resolveSharedPopulationTrails
} from "./antSharedPopulation.js";

import {
  createGeneratedAntState
} from "./antStateGeneration.js";

import {
  applyAntSpriteState,
  configureAntSprite,
  validateFrames,
  requirePixi
} from "./antSpriteState.js";

import {
  resolvePopulationId,
  normaliseSceneRectangle,
  normaliseRequiredIdentifier,
  normaliseNonNegativeInteger,
  normaliseSquishProgress,
  normaliseOptionalSeed
} from "./antTypeValues.js";

/** Delegate createState through the owning CritterType instance. */
export function createAntState(
  type,
  {
    runtime = null,
    sceneId = null,
    preset,
    frames,
    sceneRect,
    index,
    lifecycle = 0,
    respawnSeed = null,
    critterId = null,
    populationId = null,
    squishProgress = 0,
    population = null,
    environment = null,
    services = null,
    sharedPopulationState = null,
    initialEntropySeed = null
  }
) {
  type.validatePreset(
    preset
  );

  const validFrames =
    validateFrames(
      frames,
      preset
    );

  const validSceneRect =
    normaliseSceneRectangle(
      sceneRect
    );

  const validIndex =
    normaliseNonNegativeInteger(
      index,
      "index"
    );

  const validLifecycle =
    normaliseNonNegativeInteger(
      lifecycle,
      "lifecycle"
    );

  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId ??
      runtime?.sceneId,
      "sceneId"
    );

  const validRespawnSeed =
    normaliseOptionalSeed(
      respawnSeed
    );

  const validSquishProgress =
    normaliseSquishProgress({
      value:
        squishProgress,

      threshold:
        type.getSquishThreshold(
          preset
        ),

      contextLabel:
        "squishProgress"
    });

  const stableCritterId =
    critterId === null ||
    critterId === undefined
      ? `${preset.id}-${validIndex}`
      : normaliseRequiredIdentifier(
          critterId,
          "critterId"
        );

  const validPopulationId =
    resolvePopulationId({
      populationId:
        populationId ??
        population?.id ??
        population?.populationId ??
        population?.configuration?.id ??
        population?.configuration?.populationId ??
        preset.populationId ??
        preset.id,

      preset
    });

  const sharedTrails =
    resolveSharedPopulationTrails(
      sharedPopulationState
    );

  const placementEnvironment =
    resolveAntPlacementEnvironment({
      runtime,
      population,
      environment
    });

  const placementRestriction =
    resolveAntPlacementRestriction({
      environment:
        placementEnvironment,
      services:
        resolveAntPlacementServices({
          runtime,
          population,
          services
        }),
      population
    });

  const generatedState =
    createGeneratedAntState({
      sceneId:
        validSceneId,

      preset,

      frames:
        validFrames,

      sceneRect:
        validSceneRect,

      index:
        validIndex,

      lifecycle:
        validLifecycle,

      respawnSeed:
        validRespawnSeed,

      initialEntropySeed,

      trails:
        sharedTrails,

      placementRestriction,

      placementStrategy:
        "initial"
    });

  const pixi =
    requirePixi();

  const sprite =
    new pixi.Sprite(
      validFrames[
        generatedState.animationFrame
      ]
    );

  configureAntSprite(
    sprite
  );

  const critter = {
    id:
      stableCritterId,

    index:
      validIndex,

    typeId:
      type.typeId,

    behaviorProfile:
      preset.behaviorProfile,

    populationId:
      validPopulationId,

    variant:
      preset.variant,

    renderVariant:
      preset.renderVariant,

    critterType:
      type,

    preset,

    /**
     * Loaded PIXI textures are retained only in local runtime state.
     *
     * They are references to the shared frame array, not copied textures.
     */
    frames:
      validFrames,

    sprite,

    lifecycle:
      validLifecycle,

    lifecycleState:
      CRITTER_LIFECYCLE_STATES.ALIVE,

    respawnSeed:
      validRespawnSeed,

    deathRecord: null,
    squashPending: false,
    squashable:
      preset.squishable !==
      false,

    squishProgress:
      validSquishProgress,

    viewportVisible: true,
    offscreenElapsedMs: 0,

    ...generatedState
  };

  applyAntSpriteState(
    critter
  );

  createAntBehaviourState(
    critter,
    preset
  );

  return critter;
}


/** Delegate resetForRespawn through the owning CritterType instance. */
export function resetAntForRespawn(
  type,
  critter,
  context
) {
  validateExistingAntState(
    critter,
    type.typeId
  );

  if (
    !context ||
    typeof context !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Ant respawn requires a context object.`
    );
  }

  const preset =
    context.preset ??
    critter.preset;

  type.validatePreset(
    preset
  );

  const frames =
    validateFrames(
      context.frames ??
      critter.frames,
      preset
    );

  const sceneRect =
    normaliseSceneRectangle(
      context.sceneRect
    );

  const sceneId =
    normaliseRequiredIdentifier(
      context.sceneId ??
      context.runtime?.sceneId,
      "respawn.sceneId"
    );

  const lifecycle =
    normaliseNonNegativeInteger(
      context.lifecycle,
      "respawn.lifecycle"
    );

  const respawnSeed =
    normaliseOptionalSeed(
      context.respawnSeed
    );

  const populationId =
    resolvePopulationId({
      populationId:
        context.populationId ??
        context.population?.id ??
        context.population?.populationId ??
        context.population?.configuration?.id ??
        context.population?.configuration?.populationId ??
        critter.populationId ??
        preset.populationId ??
        preset.id,

      preset
    });

  const sharedTrails =
    resolveSharedPopulationTrails(
      context.sharedPopulationState
    );

  const placementEnvironment =
    resolveAntPlacementEnvironment(
      context
    );

  const placementRestriction =
    resolveAntPlacementRestriction({
      environment:
        placementEnvironment,
      services:
        resolveAntPlacementServices(
          context
        ),
      population:
        context.population
    });

  const generatedState =
    createGeneratedAntState({
      sceneId,
      preset,
      frames,
      sceneRect,

      index:
        critter.index,

      lifecycle,
      respawnSeed,

      trails:
        sharedTrails,

      placementRestriction,

      placementStrategy:
        "respawn"
    });

  critter.typeId =
    type.typeId;

  critter.populationId =
    populationId;

  critter.critterType =
    type;

  critter.preset =
    preset;

  critter.frames =
    frames;

  critter.lifecycle =
    lifecycle;

  critter.lifecycleState =
    CRITTER_LIFECYCLE_STATES.ALIVE;

  critter.respawnSeed =
    respawnSeed;

  critter.deathRecord =
    null;

  critter.squashPending =
    false;

  critter.squashable =
    preset.squishable !==
    false;

  critter.squishProgress =
    0;

  critter.viewportVisible =
    true;

  critter.offscreenElapsedMs =
    0;

  Object.assign(
    critter,
    generatedState
  );

  applyAntSpriteState(
    critter
  );

  resetAntBehaviourState(
    critter,
    preset
  );

  return critter;
}


/** Delegate updateState through the owning CritterType instance. */
export function updateAntState(
  type,
  critter,
  context
) {
  if (
    !type.isAlive(
      critter
    )
  ) {
    return;
  }

  if (
    !context ||
    typeof context !==
      "object"
  ) {
    return;
  }

  // The animation adapter already supplies canonical references and filtered
  // per-critter inputs. Preserve its identity through both ant adapters.
  if (isPopulationMovementContext(context)) {
    updateAntBehaviourState(critter, context);
    return;
  }

  const preset =
    context.preset ??
    critter.preset;

  const trails =
    resolveSharedPopulationTrails(
      context.sharedPopulationState
    );

  const frame =
    resolveAmbientCrittersFrame(
      context
    );

  updateAntBehaviourState(
    critter,
    {
      runtime:
        context.runtime ??
        null,

      population:
        context.population ??
        null,

      environment:
        resolvePopulationEnvironmentReference(
          context,
          frame
        ),

      services:
        resolvePopulationServicesReference(
          context,
          frame
        ),

      preset,
      frame,
      trails,

      speciesProfiler:
        context.speciesProfiler ??
        null,

      sharedPopulationState:
        context.sharedPopulationState ??
        null
    }
  );
}


/**
 * Validate one existing mutable ant state before it is reset.
 *
 * @param {object} critter - Candidate ant state.
 * @param {string} expectedTypeId - Required critter type ID.
 */
function validateExistingAntState(
  critter,
  expectedTypeId
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Ant respawn requires an existing critter state.`
    );
  }

  if (
    critter.typeId !==
    expectedTypeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${String(critter.id)}" is not an ant.`
    );
  }

  normaliseRequiredIdentifier(
    critter.id,
    "critter.id"
  );

  normaliseNonNegativeInteger(
    critter.index,
    "critter.index"
  );

  if (
    !critter.sprite ||
    critter.sprite.destroyed ===
      true
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${String(critter.id)}" has no usable sprite for respawn.`
    );
  }
}
