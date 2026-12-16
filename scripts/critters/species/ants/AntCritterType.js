// scripts/critters/species/ants/AntCritterType.js

import {
  finishIterator
} from "../../../util/finishIterator.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  CritterType,
  DEATH_FRAME_MODES
} from "../../base/CritterType.js";

import {
  ANT_CONFIG
} from "./antDefinition.js";

import {
  validateAntConfiguration,
  createAntRenderVariant,
  humaniseAntVariantId,
  validateAntPresetRenderVariant,
  ANT_CRITTER_TYPE_ID
} from "./antTypeConfiguration.js";

import {
  validateAntPopulationConfiguration,
  getAntPopulationForIntensity
} from "./antPopulationDensity.js";

import {
  normaliseOptionalIdentifier
} from "./antTypeValues.js";

import {
  createAntState,
  resetAntForRespawn,
  updateAntState
} from "./antLifecycle.js";

import {
  createAntSharedPopulationStateSteps,
  rebindAntSharedPopulationTrails
} from "./antSharedPopulation.js";

/**
 * Purpose
 *
 * This module exposes the ant implementation of the generic CritterType
 * contract. Focused sibling modules own validation, density scaling, shared
 * trails, placement, deterministic state generation, lifecycle operations,
 * and sprite setup. Ant behaviour remains behind antBehaviour.js.
 */

/**
 * Ant-specific implementation of the shared CritterType contract.
 *
 * One AntCritterType instance represents the shared configuration and
 * behaviour used by every ant preset.
 *
 * It does not represent one rendered ant. Individual ants remain lightweight
 * mutable runtime objects created through createState().
 *
 * Movement behaviour remains behind antBehaviour.js. Shared procedural trail
 * generation is owned here through the generic CritterType shared-population
 * hook, so renderer.js does not need an ant-specific trail fallback.
 */
export class AntCritterType
  extends CritterType {
  /**
   * Construct the shared ant critter type.
   *
   * Ants always use current-frame death behaviour. Their displayed animation
   * frame is frozen at the moment they are squashed.
   *
   * @param {object} [configuration=ANT_CONFIG] - Ant type configuration.
   */
  constructor(
    configuration = ANT_CONFIG
  ) {
    if (
      !configuration ||
      typeof configuration !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | AntCritterType requires an ant configuration object.`
      );
    }

    super({
      ...configuration,

      typeId:
        ANT_CRITTER_TYPE_ID,

      death: {
        frameMode:
          DEATH_FRAME_MODES.CURRENT
      }
    });

    /**
     * CritterType validates common configuration during super().
     *
     * Ant-specific validation is performed after super() because JavaScript
     * subclasses cannot access this before the base constructor completes.
     */
    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  /**
   * Create one immutable ant preset.
   *
   * Black and red ants are render variants of the same ant behaviour profile.
   * Keep the existing preset IDs for saved-scene compatibility while stamping
   * a first-class renderVariant object for diagnostics and future mixed
   * populations.
   *
   * @param {object} [overrides={}] - Preset-specific configuration values.
   * @returns {object} Validated immutable preset.
   */
  createPreset(
    overrides = {}
  ) {
    if (
      !overrides ||
      typeof overrides !==
        "object" ||
      Array.isArray(
        overrides
      )
    ) {
      return super.createPreset(
        overrides
      );
    }

    const enrichedOverrides =
      {
        behaviorProfile:
          this.configuration.behaviorProfile,

        ...overrides
      };

    const variantId =
      normaliseOptionalIdentifier(
        enrichedOverrides.variant
      );

    const texture =
      normaliseOptionalIdentifier(
        enrichedOverrides.texture
      );

    if (
      !enrichedOverrides.renderVariant &&
      variantId &&
      texture
    ) {
      enrichedOverrides.renderVariant =
        createAntRenderVariant({
          id:
            variantId,

          label:
            humaniseAntVariantId(
              variantId
            ),

          texture
        });
    }

    return super.createPreset(
      enrichedOverrides
    );
  }

  /**
   * Create ant-owned shared population state for one rendered population.
   *
   * Procedural trail creation lives behind AntCritterType so renderer.js can
   * ask the active CritterType for shared movement state without knowing that
   * ants use trails. The returned value follows the generic
   * CritterType.sharedPopulationState contract:
   *
   * {
   *   trails,
   *   movement,
   *   metadata
   * }
   *
   * @param {object} [context={}] - Shared population creation context.
   * @param {object|null} [context.runtime=null] - Ambient Critters runtime.
   * @param {string|null} [context.sceneId=null] - Active Scene identifier.
   * @param {object} [context.preset=this.configuration] - Active ant preset.
   * @param {object} context.sceneRect - Active Scene rectangle.
   * @param {number|null} [context.renderedPopulation=null]
   *   Locally rendered population after client maximums are applied.
   * @param {object|null} [context.population=null] - Owning population.
   * @param {object|null} [context.environment=null] - Population environment.
   * @param {object|null} [context.services=null] - Population services.
   * @returns {Readonly<object>} Normalised shared population state.
   */
  createSharedPopulationState(context = {}) {
    return finishIterator(this.createSharedPopulationStateSteps(context));
  }

  // Detach from replaced paths without moving ants or resetting unrelated state.
  onSharedPopulationStateChanged(options) {
    rebindAntSharedPopulationTrails(options);
  }

  *createSharedPopulationStateSteps(context = {}) {
    return yield* createAntSharedPopulationStateSteps(this, context);
  }

  /**
   * Create one mutable ant runtime state and its PIXI sprite.
   *
   * Initial ant properties are deterministic for a given:
   *
   * - Scene ID
   * - Preset ID
   * - Stable ant index
   * - Lifecycle number
   * - Respawn seed
   * - Optional local initial-render entropy
   *
   * Lifecycle zero without a respawn seed and without local entropy preserves
   * the module's original deterministic ant seed.
   *
   * @param {object} options - Ant construction values.
   * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
   * @param {string|null} [options.sceneId=null] - Explicit Scene ID.
   * @param {object} options.preset - Active ant preset.
   * @param {object[]} options.frames - Loaded ant frame textures.
   * @param {object} options.sceneRect - Active Scene rectangle.
   * @param {number} options.index - Stable ant population index.
   * @param {number} [options.lifecycle=0] - Current lifecycle number.
   * @param {string|null} [options.respawnSeed=null] - Authoritative seed.
   * @param {string|null} [options.critterId=null] - Stable critter ID.
   * @param {string|null} [options.populationId=null]
   *   Stable population identifier for shared state and diagnostics.
   * @param {number} [options.squishProgress=0]
   *   Synchronised progress for the current lifecycle.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.environment=null] - Population environment.
   * @param {object|null} [options.services=null] - Population services.
   * @param {object|null} [options.sharedPopulationState=null]
   *   Shared state returned by createSharedPopulationState().
   * @param {string|number|null} [options.initialEntropySeed=null]
   *   Local client-PC-time entropy used only for initial lifecycle zero.
   * @param {object[]} [options.trails=[]]
   *   Compatibility fallback procedural trails available during placement.
   * @returns {object} Mutable local ant runtime state.
   */
  createState(options) {
    return createAntState(this, options);
  }

  /**
   * Update one living ant through the existing ant behaviour state machine.
   *
   * The shared animation engine should call this method only during the alive
   * lifecycle state. This method also checks the lifecycle defensively so a
   * dead or fading ant cannot move if called accidentally.
   *
   * Expected context:
   *
   * {
   *   runtime,
   *   population,
   *   environment,
   *   services,
   *   frame,
   *   preset,
   *   sharedPopulationState
   * }
   *
   * @param {object} critter - Mutable ant runtime state.
   * @param {object} context - Current simulation context.
   */
  updateState(critter, context) {
    return updateAntState(this, critter, context);
  }

  /**
   * Reset an existing stable ant slot for a fresh lifecycle.
   *
   * The existing sprite and stable critter ID are retained. Position,
   * direction, animation phase, scale, opacity, random source, pause state,
   * trail assignment, movement-state timing, and squish progress are reset.
   *
   * Expected context:
   *
   * {
   *   runtime,
   *   sceneId,
   *   preset,
   *   frames,
   *   sceneRect,
   *   lifecycle,
   *   respawnSeed,
   *   populationId,
   *   population,
   *   environment,
   *   services,
   *   sharedPopulationState
   * }
   *
   * @param {object} critter - Existing mutable ant runtime state.
   * @param {object} context - Authoritative respawn context.
   * @returns {object} Reset ant runtime state.
   */
  resetForRespawn(critter, context) {
    return resetAntForRespawn(this, critter, context);
  }

  /**
   * Determine whether one ant may currently be squashed.
   *
   * Ants use the shared lifecycle and pending-request checks from CritterType.
   * This override adds ant-specific render-state requirements.
   *
   * @param {object|null} critter - Candidate ant runtime state.
   * @returns {boolean} True when the ant may receive a squash request.
   */
  canBeSquashed(critter) {
    if (
      !super.canBeSquashed(
        critter
      )
    ) {
      return false;
    }

    return Boolean(
      critter.typeId ===
        this.typeId &&
      critter.sprite &&
      critter.sprite.destroyed !==
        true &&
      Number.isFinite(
        critter.x
      ) &&
      Number.isFinite(
        critter.y
      )
    );
  }

  /**
   * Return the requested ant population for one semantic intensity.
   *
   * Ant intensity is interpreted as average visual density. Ant type
   * configuration owns the current density defaults so changing ant tuning is
   * reflected in all built-in ant presets after a module reload.
   *
   * When a Scene area is available, the requested population scales with Scene
   * area. Without a Scene area, the density value is treated as the reference
   * population value.
   *
   * @param {string} intensityId - Supported semantic intensity identifier.
   * @param {object} [preset=this.configuration] - Complete ant preset.
   * @param {object|null} [populationContext=null] - Optional Scene-size context.
   * @returns {number} Positive requested population.
   */
  getPopulationForIntensity(intensityId, preset = this.configuration, populationContext = null) {
    return getAntPopulationForIntensity(this, intensityId, preset, populationContext);
  }

  /**
   * Validate the shared ant type configuration.
   *
   * This extends CritterType validation with movement, pause, and procedural
   * trail requirements.
   */
  validateConfiguration() {
    super.validateConfiguration();

    const contextLabel =
      `Critter type "${this.typeId}"`;

    validateAntConfiguration(
      this.configuration,
      contextLabel
    );

    validateAntPopulationConfiguration({
      critterType:
        this,

      values:
        this.configuration,

      contextLabel
    });
  }

  /**
   * Validate one complete ant preset.
   *
   * This is called by createPreset() and by createState() before an ant is
   * constructed.
   *
   * @param {object} preset - Candidate ant preset.
   */
  validatePreset(preset) {
    super.validatePreset(
      preset
    );

    const contextLabel =
      `Ant preset "${String(preset.id)}"`;

    validateAntConfiguration(
      preset,
      contextLabel
    );

    validateAntPresetRenderVariant({
      preset,
      contextLabel
    });

    validateAntPopulationConfiguration({
      critterType:
        this,

      values:
        preset,

      contextLabel
    });
  }
}

/**
 * Shared singleton used by all ant presets.
 *
 * Black and red ants are asset variants of the same critter type and therefore
 * share this one instance.
 */
export const ANT_CRITTER_TYPE =
  new AntCritterType();

export {
  ANT_CRITTER_TYPE_ID,
  ANT_BEHAVIOR_PROFILE_ID
} from "./antTypeConfiguration.js";
