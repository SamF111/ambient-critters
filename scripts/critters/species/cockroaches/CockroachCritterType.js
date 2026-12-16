// Purpose: Expose the cockroach type contract and coordinate construction, behavior, warmup and respawn.

import {
  CritterType,
  DEATH_FRAME_MODES
} from "../../base/CritterType.js";

import {
  COCKROACH_CONFIG,
  COCKROACH_ANIMATION_FRAME_MODES,
  COCKROACH_VISUAL_STATES
} from "./cockroachDefinition.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  COCKROACH_CRITTER_TYPE_ID,
  validateCockroachConfiguration
} from "./cockroachTypeConfiguration.js";

import {
  normaliseOptionalNonNegativeInteger,
  validateFrames,
  normaliseSceneRectangle,
  normaliseNonNegativeInteger,
  normaliseRequiredIdentifier,
  normaliseOptionalIdentifier,
  normaliseSquishProgress,
  normaliseHitReactionDurationMs,
  resolveCockroachIdleFrameIndex,
  resolveFiniteNumber
} from "./cockroachTypeValues.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  resolveCockroachPlacementRestriction
} from "./cockroachPlacementRestriction.js";

import {
  createGeneratedCockroachState,
  resolveInitialLoiterPauseMs
} from "./cockroachStateGeneration.js";

import {
  requirePixi,
  configureCockroachSprite,
  applyCockroachSpriteState
} from "./cockroachSpriteState.js";

import {
  CRITTER_LIFECYCLE_STATES
} from "../../../critterState/critterLifecycle.js";

import {
  isPopulationMovementContext
} from "../../../simulation/movement/populationMovementContext.js";

import {
  updateCockroachBehaviourState
} from "./cockroachBehaviour.js";

import {
  resolveAmbientCrittersFrame
} from "../../../runtime/frame/AmbientCrittersFrame.js";

/**
 * Cockroach-specific implementation of the shared CritterType contract.
 *
 * This implementation deliberately has Region-based spawning but no trails.
 * Cockroaches can begin from configured spawn or harbourage Regions and retain
 * plain harbourage metadata describing their home crack, drain, vent, or hole.
 * This file only records that spawn metadata. Loitering, crowding dispersal,
 * skittering, and any weak return-to-harbourage behaviour belong in
 * cockroachBehaviour.js.
 */
export class CockroachCritterType
  extends CritterType {
  /**
   * Construct the shared cockroach critter type.
   *
   * @param {object} [configuration=COCKROACH_CONFIG]
   *   Cockroach type configuration.
   */
  constructor(
    configuration = COCKROACH_CONFIG
  ) {
    if (
      !configuration ||
      typeof configuration !==
        "object" ||
      Array.isArray(
        configuration
      )
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | CockroachCritterType requires a cockroach configuration object.`
      );
    }

    super({
      ...configuration,

      typeId:
        COCKROACH_CRITTER_TYPE_ID,

      death: {
        frameMode:
          DEATH_FRAME_MODES.CURRENT
      }
    });

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  /**
   * Create shared population state.
   *
   * Cockroaches do not create procedural trails. The returned shared state
   * therefore always has an empty trails array; Region placement is resolved
   * from the population environment at spawn time.
   *
   * @param {object} [context={}] - Renderer population context.
   * @returns {Readonly<object>} Shared cockroach population state.
   */
  createSharedPopulationState(
    context = {}
  ) {
    const renderedPopulation =
      normaliseOptionalNonNegativeInteger(
        context.renderedPopulation,
        "sharedPopulation.renderedPopulation"
      );

    return this.normaliseSharedPopulationState(
      {
        trails:
          [],

        movement:
          {},

        metadata: {
          renderedPopulation,

          populationLevel:
            context.populationLevel ??
            context.level ??
            null,

          levelProvider:
            context.populationLevel?.provider ??
            context.populationLevel?.levelProvider ??
            context.levelProvider ??
            null,

          levelId:
            context.populationLevel?.levelId ??
            context.levelId ??
            null,

          levelLabel:
            context.populationLevel?.levelLabel ??
            context.levelLabel ??
            null,

          elevationBand:
            context.populationLevel?.elevationBand ??
            context.elevationBand ??
            null
        }
      },
      "Cockroach shared population state"
    );
  }

  /**
   * Create one mutable cockroach runtime state and its PIXI sprite.
   *
   * Spawn and harbourage Regions are attempted first. If no usable Region
   * exists, the cockroach falls back to a deterministic random on-scene
   * placement. Lifecycle zero may include local initial-render entropy so a
   * fresh client render varies between reloads.
   *
   * @param {object} options - Cockroach construction values.
   * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
   * @param {string|null} [options.sceneId=null] - Explicit Scene ID.
   * @param {object} options.preset - Active cockroach preset.
   * @param {object[]} options.frames - Loaded frame textures.
   * @param {object} options.sceneRect - Active Scene rectangle.
   * @param {number} options.index - Stable population index.
   * @param {number|null} [options.renderedPopulation=null]
   *   Local rendered population count for slot-aware initial spread.
   * @param {number} [options.lifecycle=0] - Current lifecycle number.
   * @param {string|null} [options.respawnSeed=null] - Authoritative seed.
   * @param {string|null} [options.critterId=null] - Stable critter ID.
   * @param {number} [options.squishProgress=0] - Current durability progress.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.environment=null] - Population environment.
   * @param {object|null} [options.services=null] - Population services.
   * @param {object|null} [options.sharedPopulationState=null]
   *   Cockroach shared state.
   * @param {string|number|null} [options.initialEntropySeed=null]
   *   Local client-PC-time entropy used only for initial lifecycle zero.
   * @returns {object} Mutable local cockroach runtime state.
   */
  createState({
    runtime = null,
    sceneId = null,
    preset,
    frames,
    sceneRect,
    index,
    renderedPopulation = null,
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
  }) {
    this.validatePreset(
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

    const validRenderedPopulation =
      normaliseOptionalNonNegativeInteger(
        renderedPopulation ??
        sharedPopulationState
          ?.metadata
          ?.renderedPopulation ??
        population?.renderedPopulation ??
        population?.diagnostics
          ?.renderedPopulation ??
        population?.populationDiagnostics
          ?.renderedPopulation ??
        runtime?.renderedPopulation,
        "renderedPopulation"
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
      normaliseOptionalIdentifier(
        respawnSeed
      );

    const resolvedPopulationId =
      normaliseRequiredIdentifier(
        populationId ??
        population?.id ??
        population?.populationId ??
        population?.configuration?.id ??
        population?.configuration?.populationId ??
        preset.populationId ??
        preset.id,
        "populationId"
      );

    const stableCritterId =
      critterId === null ||
      critterId === undefined
        ? `${resolvedPopulationId}-${validIndex}`
        : normaliseRequiredIdentifier(
            critterId,
            "critterId"
          );

    const placementEnvironment =
      resolvePopulationEnvironmentReference(
        {
          environment
        },
        population,
        runtime
      );

    const placementServices =
      resolvePopulationServicesReference(
        {
          services
        },
        population,
        runtime
      );

    const placementRestriction =
      resolveCockroachPlacementRestriction({
        environment:
          placementEnvironment,
        services:
          placementServices,
        population
      });

    const generatedState =
      createGeneratedCockroachState({
        sceneId:
          validSceneId,

        preset,

        sceneRect:
          validSceneRect,

        index:
          validIndex,

        renderedPopulation:
          validRenderedPopulation,

        lifecycle:
          validLifecycle,

        respawnSeed:
          validRespawnSeed,

        initialEntropySeed,

        placementRestriction
      });

    const pixi =
      requirePixi();

    const sprite =
      new pixi.Sprite(
        validFrames[
          generatedState.animationFrame
        ]
      );

    configureCockroachSprite(
      sprite
    );

    const critter = {
      id:
        stableCritterId,

      index:
        validIndex,

      renderedPopulation:
        validRenderedPopulation,

      typeId:
        this.typeId,

      populationId:
        resolvedPopulationId,

      critterType:
        this,

      preset,

      frames:
        validFrames,

      sprite,

      lifecycle:
        validLifecycle,

      lifecycleState:
        CRITTER_LIFECYCLE_STATES.ALIVE,

      respawnSeed:
        validRespawnSeed,

      deathRecord:
        null,

      squashPending:
        false,

      squashable:
        preset.squishable !==
        false,

      squishProgress:
        normaliseSquishProgress({
          value:
            squishProgress,

          threshold:
            this.getSquishThreshold(
              preset
            ),

          contextLabel:
            "squishProgress"
        }),

      hitReactionDurationMs:
        normaliseHitReactionDurationMs(
          preset.hitReactionDurationMs
        ),

      viewportVisible:
        true,

      offscreenElapsedMs:
        0,

      ...generatedState
    };

    applyCockroachSpriteState(
      critter
    );

    return critter;
  }

  /**
   * Update one living cockroach through cockroach-specific behaviour.
   *
   * animation.js owns lifecycle filtering, animation timing, texture refresh,
   * death fade, hit reaction, and render application. This method delegates
   * living loitering, movement-segment threat checks, skittering, and return
   * to nominal movement to cockroachBehaviour.js. Wall-aware movement remains
   * delegated from that behaviour file to the generic movement helper.
   *
   * @param {object} critter - Mutable cockroach runtime state.
   * @param {object} context - Generic structured update context.
   */
  updateState(
    critter,
    context
  ) {
    if (
      !this.isAlive(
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

    if (isPopulationMovementContext(context)) {
      updateCockroachBehaviourState(critter, context);
      return;
    }

    const frame =
      resolveAmbientCrittersFrame(
        context
      );

    updateCockroachBehaviourState(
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

        preset:
          context.preset ??
          critter.preset,

        frame,

        sharedPopulationState:
          context.sharedPopulationState ??
          null
      }
    );
  }

  /**
   * Clear hidden warm-up movement impulses before cockroaches become visible.
   *
   * Cockroaches may use warm-up to walk away from visible light and settle into
   * darker positions. The position is useful; the remembered movement burst is
   * not, because it makes a newly attached population visibly stream away from
   * the same light source on the first live frames.
   *
   * @param {object} critter - Mutable cockroach runtime state.
   * @param {object} context - Final warm-up context.
   */
  finaliseWarmupState(
    critter,
    context
  ) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      return;
    }

    if (
      !this.isAlive(
        critter
      )
    ) {
      return;
    }

    const preset =
      context?.preset ??
      critter.preset ??
      this.configuration;

    const loiterPauseMs =
      resolveInitialLoiterPauseMs(
        critter.random,
        preset
      );

    const idleFrameIndex =
      resolveCockroachIdleFrameIndex(
        preset
      );

    const warmupEndTimeMs =
      resolveFiniteNumber(
        context?.currentTime,
        context?.frame?.currentTime,
        null
      );

    critter.cockroachWarmupSettledUntilMs =
      Number.isFinite(
        warmupEndTimeMs
      )
        ? warmupEndTimeMs +
          Math.max(
            1,
            loiterPauseMs
          )
        : null;

    critter.cockroachDarknessSeekRemainingMs =
      0;

    critter.cockroachDarknessSeekDirection =
      resolveFiniteNumber(
        critter.rotation,
        0
      );

    critter.cockroachLoiterState =
      "pause";

    critter.cockroachLoiterMode =
      "pause";

    critter.cockroachLoiterRemainingMs =
      loiterPauseMs;

    critter.cockroachMoveBurstRemainingMs =
      0;

    critter.paused =
      true;

    critter.pauseRemainingMs =
      Math.max(
        1,
        loiterPauseMs
      );

    critter.steeringRate =
      0;

    critter.steeringRemainingMs =
      0;

    critter.animationFrameMode =
      COCKROACH_ANIMATION_FRAME_MODES.HOLD;

    critter.animationHeldFrameIndex =
      idleFrameIndex;

    critter.animationFrame =
      idleFrameIndex;

    critter.currentFrame =
      idleFrameIndex;

    critter.displayedFrameIndex =
      idleFrameIndex;

    critter.animationElapsedMs =
      0;

    critter.cockroachVisualState =
      COCKROACH_VISUAL_STATES.IDLE;

    critter.cockroachLastMovementDistancePx =
      0;

    critter.cockroachIdleTwitchActive =
      false;

    critter.cockroachIdleTwitchDueAtMs =
      null;

    critter.cockroachIdleTwitchUntilMs =
      null;
  }

  /**
   * Reset an existing stable cockroach slot for a fresh lifecycle.
   *
   * The existing sprite and stable ID are retained. Position, movement,
   * animation phase, lifecycle fields, and durability state are regenerated
   * deterministically from the supplied lifecycle and respawn seed.
   *
   * @param {object} critter - Existing mutable cockroach runtime state.
   * @param {object} [context={}] - Respawn context.
   * @returns {object} The same mutable critter object.
   */
  resetForRespawn(
    critter,
    context = {}
  ) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | A cockroach critter object is required for respawn.`
      );
    }

    const preset =
      context.preset ??
      critter.preset;

    this.validatePreset(
      preset
    );

    const validFrames =
      validateFrames(
        context.frames ??
        critter.frames,
        preset
      );

    const validSceneRect =
      normaliseSceneRectangle(
        context.sceneRect
      );

    const validIndex =
      normaliseNonNegativeInteger(
        critter.index,
        "critter.index"
      );

    const validRenderedPopulation =
      normaliseOptionalNonNegativeInteger(
        context.renderedPopulation ??
        context.sharedPopulationState
          ?.metadata
          ?.renderedPopulation ??
        context.population?.renderedPopulation ??
        context.population?.diagnostics
          ?.renderedPopulation ??
        context.population?.populationDiagnostics
          ?.renderedPopulation ??
        context.runtime?.renderedPopulation ??
        critter.renderedPopulation,
        "renderedPopulation"
      );

    const validLifecycle =
      normaliseNonNegativeInteger(
        context.lifecycle ??
        critter.lifecycle ??
        0,
        "lifecycle"
      );

    const validSceneId =
      normaliseRequiredIdentifier(
        context.sceneId ??
        context.runtime?.sceneId ??
        critter.sceneId,
        "sceneId"
      );

    const validRespawnSeed =
      normaliseOptionalIdentifier(
        context.respawnSeed ??
        critter.respawnSeed
      );

    const populationId =
      normaliseRequiredIdentifier(
        context.populationId ??
        context.population?.id ??
        context.population?.populationId ??
        context.population?.configuration?.id ??
        context.population?.configuration?.populationId ??
        preset.populationId ??
        critter.populationId ??
        preset.id,
        "populationId"
      );

    const placementEnvironment =
      resolvePopulationEnvironmentReference(
        context
      );

    const placementServices =
      resolvePopulationServicesReference(
        context
      );

    const placementRestriction =
      resolveCockroachPlacementRestriction({
        environment:
          placementEnvironment,
        services:
          placementServices,
        population:
          context.population
      });

    const generatedState =
      createGeneratedCockroachState({
        sceneId:
          validSceneId,

        preset,

        sceneRect:
          validSceneRect,

        index:
          validIndex,

        renderedPopulation:
          validRenderedPopulation,

        lifecycle:
          validLifecycle,

        respawnSeed:
          validRespawnSeed,

        placementRestriction
      });

    Object.assign(
      critter,
      {
        typeId:
          this.typeId,

        populationId,

        renderedPopulation:
          validRenderedPopulation,

        critterType:
          this,

        preset,

        frames:
          validFrames,

        lifecycle:
          validLifecycle,

        lifecycleState:
          CRITTER_LIFECYCLE_STATES.ALIVE,

        respawnSeed:
          validRespawnSeed,

        deathRecord:
          null,

        squashPending:
          false,

        squashable:
          preset.squishable !==
          false,

        squishProgress:
          normaliseSquishProgress({
            value:
              context.squishProgress ??
              0,

            threshold:
              this.getSquishThreshold(
                preset
              ),

            contextLabel:
              "squishProgress"
          }),

        hitReactionDurationMs:
          normaliseHitReactionDurationMs(
            preset.hitReactionDurationMs
          ),

        viewportVisible:
          true,

        offscreenElapsedMs:
          0,

        ...generatedState
      }
    );

    applyCockroachSpriteState(
      critter
    );

    return critter;
  }

  /**
   * Validate shared cockroach type configuration.
   */
  validateConfiguration() {
    super.validateConfiguration();

    validateCockroachConfiguration(
      this.configuration,
      `Critter type "${this.typeId}"`
    );
  }

  /**
   * Validate one cockroach preset.
   *
   * @param {object} preset - Candidate preset.
   */
  validatePreset(
    preset
  ) {
    super.validatePreset(
      preset
    );

    validateCockroachConfiguration(
      preset,
      `Cockroach preset "${String(preset.id)}"`
    );
  }
}

/**
 * Shared singleton used by every cockroach preset.
 */
export const COCKROACH_CRITTER_TYPE =
  new CockroachCritterType();

export {
  COCKROACH_CRITTER_TYPE_ID
} from "./cockroachTypeConfiguration.js";
