// scripts/rendering/renderer/critter/respawnRendering.js

/**
 * Purpose
 *
 * This module applies confirmed authoritative respawns to existing rendered
 * critter slots. It coordinates type reset, restored scale/movement state,
 * lifecycle fields, and sprite refresh while leaving respawn authority,
 * socket delivery, behaviour simulation, and population construction to other
 * modules.
 */

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  normaliseCritterRespawnRecord,
  prepareCritterForRespawn,
  prepareCritterForSnapshot
} from "../../../critterState/critterLifecycle.js";

import {
  applyCritterSpriteState
} from "./spriteApplication.js";

import {
  finaliseCreatedCritterState
} from "./stateFinalisation.js";

import {
  clearRenderedDeathState
} from "./deathState.js";

import {
  prepareCritterScaleForTypeReset
} from "./scaleComposition.js";

import {
  createRenderedCritterRespawnContext
} from "./respawnContext.js";

import {
  restoreRenderedCritterRespawnState,
  snapshotRenderedCritterRespawnState
} from "./respawnRollback.js";

import {
  validateRuntime
} from "../support/rendererValidation.js";

/**
 * Apply one confirmed authoritative respawn to an existing rendered slot.
 *
 * The stable critter ID and existing sprite are retained. Generic lifecycle
 * validation is performed first, then the registered CritterType regenerates
 * type-specific position, rotation, animation phase, unscaled species size,
 * opacity, random state, movement state, and behaviour state. The renderer
 * reapplies the active Scene multiplier afterwards.
 *
 * This helper is intended to become the local rendering operation called by
 * respawn.js. It does not broadcast or originate respawn records.
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @param {object} respawnRecord - Confirmed authoritative respawn payload.
 * @param {object} [options] - Internal full-snapshot recovery options.
 * @param {boolean} [options.fromSnapshot=false] - Allow skipped local lifecycles.
 * @returns {boolean} True when a rendered local slot was reset.
 */
export function resetRenderedCritterForRespawn(
  runtime,
  respawnRecord,
  {fromSnapshot = false} = {}
) {
  validateRuntime(
    runtime
  );

  const validRespawnRecord =
    normaliseCritterRespawnRecord(
      respawnRecord
    );

  if (
    runtime.sceneId !==
    validRespawnRecord.sceneId
  ) {
    return false;
  }

  const critter =
    runtime.critters.find(
      (candidate) =>
        candidate?.id ===
        validRespawnRecord.critterId
    );

  if (!critter) {
    return false;
  }

  const respawnContext =
    createRenderedCritterRespawnContext({
      runtime,
      critter,
      respawnRecord:
        validRespawnRecord
    });

  const previousState =
    snapshotRenderedCritterRespawnState(
      respawnContext
    );

  const prepared =
    (fromSnapshot ? prepareCritterForSnapshot : prepareCritterForRespawn)(
      critter,
      validRespawnRecord
    );

  if (!prepared) {
    return false;
  }

  try {
    prepareCritterScaleForTypeReset(
      critter
    );

    respawnContext.critterType.resetForRespawn(
      critter,
      {
        runtime,

        sceneId:
          validRespawnRecord.sceneId,

        preset:
          respawnContext.preset,

        frames:
          respawnContext.frames,

        sceneRect:
          respawnContext.sceneRect,

        renderedPopulation:
          respawnContext.renderedPopulation,

        lifecycle:
          validRespawnRecord.lifecycle,

        respawnSeed:
          validRespawnRecord.respawnSeed,

        respawnAt:
          validRespawnRecord.respawnAt,

        populationId:
          respawnContext.populationId,

        sharedPopulationState:
          respawnContext.sharedPopulationState,

        population:
          respawnContext.population,

        environment:
          respawnContext.environment,

        renderPolicy:
          respawnContext.renderPolicy,

        populationLevel:
          respawnContext.populationLevel,

        services:
          respawnContext.services,

        trails:
          respawnContext.trails
      }
    );

    resetRespawnAnimationFrameSetState(
      critter,
      respawnContext.preset
    );

    finaliseCreatedCritterState({
      critter,

      critterId:
        validRespawnRecord.critterId,

      index:
        critter.index,

      critterType:
        respawnContext.critterType,

      preset:
        respawnContext.preset,

      frames:
        respawnContext.frames,

      lifecycle:
        validRespawnRecord.lifecycle,

      respawnSeed:
        validRespawnRecord.respawnSeed,

      squishProgress:
        0,

      sceneScale:
        respawnContext.sceneScale,

      gridSizeScale:
        respawnContext.gridSizeScale,

      populationId:
        respawnContext.populationId,

      renderPolicy:
        respawnContext.renderPolicy,

      populationLevel:
        respawnContext.populationLevel,

      currentTime:
        validRespawnRecord.respawnAt,

      resetMotivation:
        true
    });

    clearRenderedDeathState(
      critter
    );

    applyCritterSpriteState(
      critter,
      respawnContext.frames,
      runtime
    );

    runtime.textureRefreshRequested =
      true;

    return true;
  } catch (error) {
    restoreRenderedCritterRespawnState({
      critter,
      previousState
    });

    try {
      applyCritterSpriteState(
        critter,
        respawnContext.frames,
        runtime
      );
    } catch (renderError) {
      reportDiagnostic({
        code:
          "rendering.respawn.previous-render-state-restore-failed",
        severity:
          "warn",
        message:
          "The previous critter render state could not be restored after a failed respawn.",
        context: {
          sceneId:
            validRespawnRecord.sceneId,
          critterId:
            validRespawnRecord.critterId,
          lifecycle:
            validRespawnRecord.lifecycle
        },
        nextAction:
          "Reload the Scene if the failed respawn leaves the local sprite visually inconsistent.",
        error:
          renderError
      });
    }

    throw error;
  }
}


/**
 * Reset transient death/one-shot animation fields before renderer finalisation.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} preset - Active preset.
 */
function resetRespawnAnimationFrameSetState(
  critter,
  preset
) {
  const defaultFrameSetId =
    typeof preset?.animation?.defaultFrameSetId ===
      "string" &&
    preset.animation.defaultFrameSetId.trim().length >
      0
      ? preset.animation.defaultFrameSetId.trim()
      : "walk";

  critter.activeFrameSetId =
    defaultFrameSetId;

  critter.animationFrameSetId =
    defaultFrameSetId;

  critter.previousFrameSetId =
    null;

  critter.resolvedFrameSetId =
    null;

  critter.deathFrameSetId =
    null;

  critter.animationElapsedMs =
    0;

  critter.animationFinished =
    false;

  critter.animationLoopCount =
    0;
}
