// scripts/critters/base/CritterType.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  CRITTER_LIFECYCLE_STATES
} from "../../critterState/critterLifecycle.js";

import {
  clonePlainValue,
  deepFreeze,
  isPlainObject,
  mergePlainObjects,
  normaliseNonNegativeInteger,
  normalisePositiveInteger,
  normaliseRequiredIdentifier
} from "./critterType/critterTypeValueUtils.js";

import {
  normaliseSpriteRotationOffsetFields
} from "../../data/spriteRotationOffsetData.js";

import {
  createEmptySharedPopulationState,
  normaliseSharedPopulationState
} from "./critterType/critterTypeSharedPopulationState.js";

import {
  normaliseRenderingConfigurationContract
} from "./critterType/critterTypeRenderingConfiguration.js";

import {
  normaliseAnimationConfigurationContract
} from "./critterType/critterTypeAnimationConfiguration.js";

import {
  normaliseMovementConfigurationContract
} from "./critterType/critterTypeMovementConfiguration.js";

import {
  normaliseWarmupConfigurationContract,
  validateWarmupConfigurationContract
} from "./critterType/critterTypeWarmupConfiguration.js";

import {
  normaliseMotivationConfigurationContract
} from "./critterType/critterTypeMotivationConfiguration.js";

import {
  normaliseTimeActivityConfigurationContract,
  resolveActivityMultiplierAtHour
} from "../../time/activitySchedule.js";

import {
  isPointAllowedByRegionExclusion,
  isPointAllowedByRegionRestriction
} from "../../spatial/regionRestrictionIndex.js";

import {
  describePopulationConfiguration,
  normalisePopulationResolutionContext,
  resolvePopulationConfiguration,
  resolvePopulationForIntensity,
  validatePopulationSourceType
} from "./critterType/critterTypePopulationConfiguration.js";

import {
  normaliseSquishProgress,
  resolveSquashingConfiguration,
  validateCommonCritterConfiguration,
  validateCritterRuntimeIdentity,
  validateDeathConfiguration
} from "./critterType/critterTypeValidation.js";

import {
  CRITTER_POPULATION_INTENSITY_ORDER,
  DEATH_FRAME_MODES,
  DEFAULT_ANIMATION_CONFIGURATION,
  DEFAULT_MOTIVATION_CONFIGURATION,
  DEFAULT_MOVEMENT_CONFIGURATION,
  DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION,
  DEFAULT_RENDERING_CONFIGURATION,
  DEFAULT_SQUASHING_CONFIGURATION,
  DEFAULT_WARMUP_CONFIGURATION,
  DEFAULT_WEB_CAPTURE_ELIGIBLE
} from "./critterType/critterTypeDefaults.js";

export {
  CRITTER_POPULATION_INTENSITY_ORDER,
  CRITTER_RUNTIME_IDENTITY_FIELDS,
  DEATH_FRAME_MODES,
  DEFAULT_ANIMATION_CONFIGURATION,
  DEFAULT_ANIMATION_FRAME_SET_ID,
  DEFAULT_MOTIVATION_CONFIGURATION,
  DEFAULT_LOCAL_NAVIGATION_CONFIGURATION,
  DEFAULT_MOVEMENT_CONFIGURATION,
  DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION,
  DEFAULT_RENDERING_CONFIGURATION,
  DEFAULT_SHARED_POPULATION_STATE,
  DEFAULT_SQUASHING_CONFIGURATION,
  DEFAULT_WARMUP_CONFIGURATION,
  DEFAULT_WEB_CAPTURE_ELIGIBLE,
  createCritterPopulationIdentity
} from "./critterType/critterTypeDefaults.js";

/**
 * Purpose
 *
 * This module defines the generic contract that every critter type implements:
 * immutable preset creation, shared population state normalisation, runtime
 * identity validation, squashing defaults, movement defaults, and lifecycle
 * hooks. It does not create renderer containers, register concrete critter
 * types, build Scene environments, or mutate Foundry documents.
 */

/**
 * Methods that every concrete critter type must implement.
 */
const REQUIRED_SUBCLASS_METHODS =
  Object.freeze([
    "createState",
    "updateState",
    "resetForRespawn"
  ]);

/**
 * Abstract base class for every Ambient Critters critter type.
 *
 * A CritterType represents shared behaviour and immutable configuration for
 * one category of critter, such as ants, cockroaches, mice, or maggots.
 *
 * It does not represent one rendered critter. Individual critters remain
 * lightweight mutable runtime objects containing position, animation,
 * lifecycle, durability progress, and sprite state.
 *
 * Generic runtime contract:
 *
 * - createState(options) creates one mutable critter slot state.
 * - updateState(critter, context) owns all type-specific living behaviour.
 * - resetForRespawn(critter, context) refreshes an existing stable slot.
 * - createSharedPopulationState(context) may create type-owned shared state.
 *
 * Core renderer and animation code should not import ant, cockroach, rat, fish,
 * or other species modules directly. They should resolve the active registered
 * CritterType and use this contract.
 */
export class CritterType {
  /**
   * Construct one concrete critter-type definition.
   *
   * Generic movement and squashing defaults are merged before validation.
   * Explicit preset or type values, including damagePerInteraction: 0, are
   * preserved.
   *
   * @param {object} configuration - Shared critter-type configuration.
   */
  constructor(configuration) {
    if (
      new.target ===
      CritterType
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | CritterType is abstract and cannot be instantiated directly.`
      );
    }

    if (!isPlainObject(configuration)) {
      throw new TypeError(
        `${MODULE_TITLE} | ${new.target.name} requires a plain configuration object.`
      );
    }

    const configurationWithDefaults =
      mergePlainObjects(
        {
          scaleSpeed:
            DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION,

          movement:
            DEFAULT_MOVEMENT_CONFIGURATION,

          warmup:
            DEFAULT_WARMUP_CONFIGURATION,

          defaultRendering:
            DEFAULT_RENDERING_CONFIGURATION,

          animation:
            DEFAULT_ANIMATION_CONFIGURATION,

          squashing:
            DEFAULT_SQUASHING_CONFIGURATION,

          webCaptureEligible:
            DEFAULT_WEB_CAPTURE_ELIGIBLE
        },
        configuration
      );

    if (
      configurationWithDefaults.motivation ===
        undefined ||
      configurationWithDefaults.motivation ===
        null
    ) {
      configurationWithDefaults.motivation =
        DEFAULT_MOTIVATION_CONFIGURATION;
    }

    const clonedConfiguration =
      clonePlainValue(
        configurationWithDefaults,
        "configuration"
      );

    normaliseSpriteRotationOffsetFields({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`,

      allowMissing:
        true
    });

    normaliseRenderingConfigurationContract({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`,

      propertyName:
        "defaultRendering"
    });

    normaliseAnimationConfigurationContract({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`,

      requireTexture:
        false
    });

    normaliseMovementConfigurationContract({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`
    });

    normaliseWarmupConfigurationContract({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`
    });

    normaliseMotivationConfigurationContract({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`
    });

    normaliseTimeActivityConfigurationContract({
      values:
        clonedConfiguration,

      contextLabel:
        `${new.target.name}.configuration`
    });

    Object.defineProperty(
      this,
      "configuration",
      {
        value:
          clonedConfiguration,

        enumerable: true,
        configurable: false,
        writable: false
      }
    );

    Object.defineProperty(
      this,
      "typeId",
      {
        value:
          normaliseRequiredIdentifier(
            clonedConfiguration.typeId,
            "typeId"
          ),

        enumerable: true,
        configurable: false,
        writable: false
      }
    );

    /**
     * Call the base implementation directly so an overridden subclass method
     * is not invoked before the subclass constructor has completed.
     */
    CritterType.prototype
      .validateConfiguration
      .call(this);

    /**
     * Expose the type-level stable-population ceiling as a read-only numeric
     * property for rendering code. Preset-specific callers should use
     * getMaximumStablePopulation(preset).
     */
    Object.defineProperty(
      this,
      "maximumStablePopulation",
      {
        value:
          CritterType.prototype
            .getMaximumStablePopulation
            .call(
              this,
              clonedConfiguration
            ),

        enumerable: true,
        configurable: false,
        writable: false
      }
    );

    assertConcreteSubclassContract(
      new.target
    );

    deepFreeze(
      clonedConfiguration
    );
  }

  /**
   * Create one immutable preset derived from this critter type.
   *
   * Nested plain objects are merged recursively. Arrays are replaced rather
   * than merged. Explicit zero values are preserved.
   *
   * @param {object} overrides - Preset-specific configuration values.
   * @returns {object} Validated immutable preset.
   */
  createPreset(overrides = {}) {
    if (!isPlainObject(overrides)) {
      throw new TypeError(
        `${MODULE_TITLE} | Critter preset overrides must be a plain object.`
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(
        overrides,
        "typeId"
      ) &&
      overrides.typeId !==
        this.typeId
    ) {
      throw new Error(
        `${MODULE_TITLE} | Preset typeId "${String(overrides.typeId)}" does not match critter type "${this.typeId}".`
      );
    }

    const preset =
      mergePlainObjects(
        this.configuration,
        overrides
      );

    if (
      Object.prototype.hasOwnProperty.call(
        overrides,
        "motivation"
      )
    ) {
      preset.motivation =
        clonePlainValue(
          overrides.motivation,
          "overrides.motivation"
        );
    }

    preset.typeId =
      this.typeId;

    normaliseSpriteRotationOffsetFields({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`,

      allowMissing:
        true
    });

    normaliseRenderingConfigurationContract({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`,

      propertyName:
        "rendering"
    });

    normaliseAnimationConfigurationContract({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`,

      requireTexture:
        true
    });

    normaliseMovementConfigurationContract({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`
    });

    normaliseWarmupConfigurationContract({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`
    });

    normaliseMotivationConfigurationContract({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`
    });

    normaliseTimeActivityConfigurationContract({
      values:
        preset,

      contextLabel:
        `Preset override for critter type "${this.typeId}"`
    });

    this.validatePreset(
      preset
    );

    return deepFreeze(
      preset
    );
  }

  /**
   * Create shared state for one rendered population.
   *
   * This hook is optional. The base implementation returns a normalised empty
   * shared-population object. Concrete critter types may override it when a
   * population needs shared movement or ecology state, such as ant trail
   * networks, cockroach hiding zones, fish school anchors, or future resources.
   *
   * The returned value must be nullish or a plain object. Plain objects may
   * contain:
   *
   * - trails: shared trail or route data.
   * - movement: shared movement, flocking, clustering, or steering data.
   * - metadata: plain diagnostic or type-owned metadata.
   *
   * Core renderer code should normalise the return value through
   * normaliseSharedPopulationState() before storing it on runtime state.
   *
   * @param {object} [context={}] - Population creation context.
   * @returns {Readonly<object>} Normalised shared-population state.
   */
  createSharedPopulationState(context = {}) {
    void context;

    return createEmptySharedPopulationState();
  }

  /**
   * Normalise one shared-population state returned by this CritterType.
   *
   * Renderer code can use this helper after invoking an overridden
   * createSharedPopulationState() hook. Keeping the validation here makes the
   * base class the single source of truth for the generic shared-state shape.
   *
   * @param {unknown} sharedPopulationState - Candidate shared state.
   * @param {string|null} [contextLabel=null] - Optional error context.
   * @returns {Readonly<object>} Normalised shared-population state.
   */
  normaliseSharedPopulationState(
    sharedPopulationState,
    contextLabel = null
  ) {
    return normaliseSharedPopulationState(
      sharedPopulationState,
      contextLabel ??
        `Critter type "${this.typeId}" shared population state`
    );
  }

  /**
   * Validate one mutable runtime critter state's generic identity fields.
   *
   * This helper does not freeze or clone the critter. It only verifies the
   * renderer-facing identity contract that every type implementation must
   * preserve once a critter enters the live population.
   *
   * Required fields:
   *
   * - critter.typeId: registered CritterType ID.
   * - critter.populationId: logical population or cohort ID.
   * - critter.id: stable per-slot critter ID.
   * - critter.index: non-negative stable slot index.
   *
   * @param {object} critter - Candidate mutable critter state.
   * @param {string|null} [contextLabel=null] - Optional error context.
   * @returns {true} True when the identity contract is valid.
   */
  validateRuntimeIdentity(
    critter,
    contextLabel = null
  ) {
    validateCritterRuntimeIdentity({
      critter,
      expectedTypeId:
        this.typeId,
      contextLabel:
        contextLabel ??
        `Critter type "${this.typeId}" runtime state`
    });

    return true;
  }

  /**
   * Create one lightweight mutable runtime state object.
   *
   * Concrete critter types must override this method. The returned object is
   * intentionally mutable and renderer-owned. It should contain the stable
   * identity fields documented by CRITTER_RUNTIME_IDENTITY_FIELDS either
   * directly from the type implementation or immediately after renderer
   * finalisation.
   *
   * @param {object} options - Runtime creation context.
   * @returns {object} Mutable critter runtime state.
   */
  createState(options) {
    void options;

    throw new Error(
      `${MODULE_TITLE} | ${this.constructor.name} must implement createState().`
    );
  }

  /**
   * Update one living critter's type-specific behaviour.
   *
   * Concrete critter types must override this method. Shared lifecycle code
   * should avoid calling it for dead, fading, hidden, or otherwise
   * visually inactive critters unless the type explicitly supports such updates.
   *
   * animation.js should treat this as the single type-owned behaviour hook. The
   * context should be a plain object carrying stable runtime owners plus the
   * current frame object, such as:
 *
 * - runtime: current Ambient Critters runtime.
 * - population: active CritterPopulation.
 * - environment: active PopulationEnvironment.
 * - services: active PopulationServices.
 * - frame: current AmbientCrittersFrame.
 * - preset: active immutable preset.
 * - sharedPopulationState: type-owned shared state for this population.
 *
   * This method must mutate only local runtime/render state. It must not update
   * Foundry documents, Scene data, TokenDocuments, Actors, Walls, Tiles,
   * Drawings, Regions, or settings.
   *
   * @param {object} critter - Mutable critter runtime state.
   * @param {object} context - Current animation and Scene context.
   */
  updateState(
    critter,
    context
  ) {
    void critter;
    void context;

    throw new Error(
      `${MODULE_TITLE} | ${this.constructor.name} must implement updateState().`
    );
  }

  /**
   * Prepare type-specific initial population state before hidden warm-up.
   *
   * The renderer calls this hook once after all stable state slots exist and
   * before warm-up begins. Concrete types may adjust local mutable state or
   * initial placement using already-created population context, but must not
   * mutate Foundry documents or persistent Scene configuration.
   *
   * @param {object} context - Initial population context.
   * @returns {unknown} Optional type-owned preparation result.
   */
  prepareInitialPopulationState(
    context
  ) {
    void context;

    return null;
  }

  /**
   * Clear type-specific hidden warm-up state before the population is rendered.
   *
   * Warm-up uses ordinary updateState() calls so type movement can settle while
   * sprites are hidden. Some type-owned transient state is useful during that
   * hidden simulation but should not leak into the first visible frame as an
   * immediate velocity or panic response.
   *
   * Concrete critter types may override this method when they need that final
   * cleanup. The default implementation intentionally does nothing.
   *
   * @param {object} critter - Mutable critter runtime state.
   * @param {object} context - Final warm-up context.
   * @param {object} details - Warm-up summary details.
   * @returns {void}
   */
  finaliseWarmupState(
    critter,
    context,
    details
  ) {
    void critter;
    void context;
    void details;
  }

  /**
   * Enforce shared Region containment after type-specific movement.
   *
   * Species hooks own their movement intent, but active Confine/Exclude Region
   * containment is a critter-wide invariant. This post-update guard catches
   * direct x/y assignments as well as movement-service paths.
   *
   * @param {object} critter - Mutable critter runtime state.
   * @param {object} context - Current animation and Scene context.
   * @param {object} [options={}] - Containment options.
   * @param {{x:number,y:number}|null} [options.previousPosition=null]
   *   Valid position captured before the species update.
   * @returns {boolean} True when the final position is allowed.
   */
  enforceRegionRestrictionContainment(
    critter,
    context,
    options = {}
  ) {
    return enforceCritterRegionRestrictionContainment({
      critter,
      context,
      previousPosition:
        options?.previousPosition ??
        null
    });
  }

  /**
   * Reset an existing stable critter slot for a fresh lifecycle.
   *
   * Concrete critter types must override this method. The reset state must
   * preserve or restore the same generic identity fields as createState().
   *
   * @param {object} critter - Existing mutable critter runtime state.
   * @param {object} context - Authoritative respawn context.
   * @returns {object} Reset critter runtime state.
   */
  resetForRespawn(
    critter,
    context
  ) {
    void critter;
    void context;

    throw new Error(
      `${MODULE_TITLE} | ${this.constructor.name} must implement resetForRespawn().`
    );
  }

  /**
   * Resolve the spritesheet frame displayed while a critter is dead.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {number} Valid populated spritesheet frame index.
   */
  resolveDeathFrame(critter) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | ${this.typeId} cannot resolve a death frame without a critter state.`
      );
    }

    const preset =
      isPlainObject(
        critter.preset
      )
        ? critter.preset
        : this.configuration;

    const frameCount =
      normalisePositiveInteger(
        preset.frameCount,
        `${this.typeId}.frameCount`
      );

    const death =
      preset.death;

    validateDeathConfiguration({
      death,
      frameCount,
      animation:
        preset.animation,
      contextLabel:
        `Critter type "${this.typeId}"`
    });

    if (
      death.frameMode ===
      DEATH_FRAME_MODES.FIXED
    ) {
      if (
        typeof death.frameSetId ===
          "string" &&
        death.frameSetId.trim().length >
          0
      ) {
        critter.deathFrameSetId =
          death.frameSetId.trim();

        critter.activeFrameSetId =
          critter.deathFrameSetId;
      }

      return death.frameIndex;
    }

    if (
      death.frameMode ===
      DEATH_FRAME_MODES.FRAME_SET
    ) {
      const deathFrameSetId =
        normaliseRequiredIdentifier(
          death.frameSetId,
          `${this.typeId}.death.frameSetId`
        );

      critter.deathFrameSetId =
        deathFrameSetId;

      critter.activeFrameSetId =
        deathFrameSetId;

      return Number.isInteger(
        death.frameIndex
      )
        ? death.frameIndex
        : 0;
    }

    const displayedFrameIndex =
      Number(
        critter.displayedFrameIndex
      );

    if (
      !Number.isInteger(
        displayedFrameIndex
      ) ||
      displayedFrameIndex < 0 ||
      displayedFrameIndex >=
        frameCount
    ) {
      throw new Error(
        `${MODULE_TITLE} | Critter "${String(critter.id)}" does not have a valid displayed frame for current-frame death behaviour.`
      );
    }

    return displayedFrameIndex;
  }

  /**
   * Determine whether one runtime critter may receive a squish interaction.
   *
   * A zero-damage critter remains eligible. Squish immunity changes the
   * durability result, not collision or interaction eligibility.
   *
   * @param {object|null} critter - Candidate critter runtime state.
   * @returns {boolean} True when this lifecycle may receive an interaction.
   */
  canBeSquashed(critter) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      return false;
    }

    if (
      critter.squashable ===
        false
    ) {
      return false;
    }

    if (
      critter.timeSensitivityActive ===
        false
    ) {
      return false;
    }

    if (
      critter.squashPending ===
        true
    ) {
      return false;
    }

    if (critter.deathRecord) {
      return false;
    }

    return this.isAlive(
      critter
    );
  }

  /**
   * Return this type or preset's activity schedule, if any.
   *
   * @param {object} [preset=this.configuration] - Preset or type config.
   * @returns {readonly (readonly [number, number])[]|null} Schedule or null.
   */
  getActivityByHour(
    preset = this.configuration
  ) {
    return Array.isArray(
      preset?.activityByHour
    )
      ? preset.activityByHour
      : null;
  }

  /**
   * Resolve this type or preset's activity multiplier for one hour.
   *
   * Missing schedules are intentionally neutral.
   *
   * @param {number} hour24 - Fractional 24-hour clock hour.
   * @param {object} [preset=this.configuration] - Preset or type config.
   * @returns {number} Activity multiplier.
   */
  getActivityMultiplierAtHour(
    hour24,
    preset = this.configuration
  ) {
    return resolveActivityMultiplierAtHour(
      this.getActivityByHour(
        preset
      ),
      hour24
    );
  }

  /**
   * Return the requested population for one semantic intensity.
   *
   * The supplied preset must be a complete preset created by this CritterType.
   * createPreset() recursively clones and merges nested overrides before this
   * method sees them, so a preset may override one or more intensity values
   * without mutating the type configuration.
   *
   * The optional population context carries Scene-size data from Scene
   * Configuration so intensity can be interpreted as average density.
   *
   * @param {string} intensityId - Supported semantic intensity identifier.
   * @param {object} [preset=this.configuration] - Complete critter preset.
   * @param {object|null} [populationContext=null] - Optional Scene-size context.
   * @returns {number} Positive requested population.
   */
  getPopulationForIntensity(
    intensityId,
    preset = this.configuration,
    populationContext = null
  ) {
    const validIntensityId =
      normaliseRequiredIdentifier(
        intensityId,
        "intensityId"
      );

    if (
      !CRITTER_POPULATION_INTENSITY_ORDER.includes(
        validIntensityId
      )
    ) {
      throw new Error(
        `${MODULE_TITLE} | Critter type "${this.typeId}" does not support population intensity "${validIntensityId}". Supported intensities: ${CRITTER_POPULATION_INTENSITY_ORDER.join(", ")}.`
      );
    }

    validatePopulationSourceType({
      values:
        preset,

      expectedTypeId:
        this.typeId,

      contextLabel:
        `Population source for critter type "${this.typeId}"`
    });

    const populationConfiguration =
      resolvePopulationConfiguration({
        values:
          preset,

        fallbackValues:
          this.configuration,

        contextLabel:
          describePopulationConfiguration(
            preset,
            this.typeId
          )
      });

    return resolvePopulationForIntensity({
      intensityId:
        validIntensityId,

      populationConfiguration,

      populationContext:
        normalisePopulationResolutionContext(
          populationContext
        ),

      contextLabel:
        describePopulationConfiguration(
          preset,
          this.typeId
        )
    });
  }

  /**
   * Return the maximum stable population supported by this type or preset.
   *
   * The type-level value is also exposed as the read-only
   * maximumStablePopulation property. Passing a preset allows a preset to
   * declare a stricter ceiling, but never a ceiling above the type maximum.
   *
   * @param {object} [preset=this.configuration] - Complete critter preset.
   * @returns {number} Positive stable-population ceiling.
   */
  getMaximumStablePopulation(
    preset = this.configuration
  ) {
    validatePopulationSourceType({
      values:
        preset,

      expectedTypeId:
        this.typeId,

      contextLabel:
        `Population source for critter type "${this.typeId}"`
    });

    return resolvePopulationConfiguration({
      values:
        preset,

      fallbackValues:
        this.configuration,

      contextLabel:
        describePopulationConfiguration(
          preset,
          this.typeId
        )
    }).maximumStablePopulation;
  }

  /**
   * Return the normalised fixed-step warm-up configuration for this type or
   * preset.
   *
   * The returned object uses the compact generic shape consumed by warm-up
   * systems:
   *
   * - enabled
   * - durationSeconds
   * - stepMs
   * - maximumSteps
   * - maximumUpdates
   *
   * @param {object} [preset=this.configuration] - Complete critter preset.
   * @returns {Readonly<object>} Normalised warm-up configuration.
   */
  getWarmupConfiguration(
    preset = this.configuration
  ) {
    validatePopulationSourceType({
      values:
        preset,

      expectedTypeId:
        this.typeId,

      contextLabel:
        `Warm-up source for critter type "${this.typeId}"`
    });

    return validateWarmupConfigurationContract({
      values:
        preset,

      contextLabel:
        describePopulationConfiguration(
          preset,
          this.typeId
        )
    });
  }

  /**
   * Return the configured progress required for a fatal squish.
   *
   * @param {object} [preset=this.configuration] - Complete critter preset.
   * @returns {number} Positive integer threshold.
   */
  getSquishThreshold(
    preset = this.configuration
  ) {
    return resolveSquashingConfiguration({
      values:
        preset,

      fallbackValues:
        this.configuration,

      contextLabel:
        `Critter type "${this.typeId}"`
    }).threshold;
  }

  /**
   * Return the progress applied by one confirmed squish interaction.
   *
   * Zero is valid and represents squish immunity.
   *
   * @param {object} [preset=this.configuration] - Complete critter preset.
   * @returns {number} Non-negative integer damage.
   */
  getSquishDamagePerInteraction(
    preset = this.configuration
  ) {
    return resolveSquashingConfiguration({
      values:
        preset,

      fallbackValues:
        this.configuration,

      contextLabel:
        `Critter type "${this.typeId}"`
    }).damagePerInteraction;
  }

  /**
   * Determine whether ordinary squish interactions apply zero damage.
   *
   * @param {object} [preset=this.configuration] - Complete critter preset.
   * @returns {boolean} True when the critter is squish-immune.
   */
  isSquishImmune(
    preset = this.configuration
  ) {
    return (
      this.getSquishDamagePerInteraction(
        preset
      ) === 0
    );
  }

  /**
   * Resolve one durability interaction without mutating runtime state.
   *
   * A fatal result is produced only when this interaction crosses the
   * threshold. Calling this method with progress already at the threshold does
   * not generate a second fatal event.
   *
   * @param {object} options - Interaction values.
   * @param {object} [options.preset=this.configuration] - Complete preset.
   * @param {number} [options.currentProgress=0] - Current lifecycle progress.
   * @returns {object} Immutable interaction result.
   */
  resolveSquishInteraction({
    preset = this.configuration,
    currentProgress = 0
  } = {}) {
    const {
      threshold,
      damagePerInteraction
    } = resolveSquashingConfiguration({
      values:
        preset,

      fallbackValues:
        this.configuration,

      contextLabel:
        `Critter type "${this.typeId}"`
    });

    const previousProgress =
      normaliseSquishProgress(
        currentProgress,
        threshold,
        `${this.typeId}.currentProgress`
      );

    const progress =
      Math.min(
        threshold,
        previousProgress +
          damagePerInteraction
      );

    const progressChanged =
      progress !==
      previousProgress;

    const fatal =
      damagePerInteraction > 0 &&
      previousProgress <
        threshold &&
      progress >=
        threshold;

    return Object.freeze({
      previousProgress,
      progress,
      threshold,

      damage:
        damagePerInteraction,

      progressChanged,
      fatal
    });
  }

  /**
   * Validate this type's shared configuration.
   *
   * Subclasses may override this method to add type-specific validation and
   * must call super.validateConfiguration().
   */
  validateConfiguration() {
    const configuration =
      this.configuration;

    validateCommonCritterConfiguration({
      values:
        configuration,

      contextLabel:
        `Critter type "${this.typeId}"`,

      requireTexture:
        false
    });

    if (
      configuration.typeId !==
      this.typeId
    ) {
      throw new Error(
        `${MODULE_TITLE} | Critter type configuration contains an invalid typeId.`
      );
    }
  }

  /**
   * Validate one complete preset created by this type.
   *
   * @param {object} preset - Candidate complete preset.
   */
  validatePreset(preset) {
    if (!isPlainObject(preset)) {
      throw new TypeError(
        `${MODULE_TITLE} | ${this.typeId} presets must be plain objects.`
      );
    }

    const presetId =
      normaliseRequiredIdentifier(
        preset.id,
        "preset.id"
      );

    normaliseRequiredIdentifier(
      preset.label,
      `${presetId}.label`
    );

    normaliseRequiredIdentifier(
      preset.texture,
      `${presetId}.texture`
    );

    const presetTypeId =
      normaliseRequiredIdentifier(
        preset.typeId,
        `${presetId}.typeId`
      );

    if (
      presetTypeId !==
      this.typeId
    ) {
      throw new Error(
        `${MODULE_TITLE} | Preset "${presetId}" belongs to type "${presetTypeId}", not "${this.typeId}".`
      );
    }

    validateCommonCritterConfiguration({
      values:
        preset,

      contextLabel:
        `Preset "${presetId}"`,

      requireTexture:
        true
    });

    const presetMaximumStablePopulation =
      this.getMaximumStablePopulation(
        preset
      );

    const typeMaximumStablePopulation =
      this.getMaximumStablePopulation(
        this.configuration
      );

    if (
      presetMaximumStablePopulation >
      typeMaximumStablePopulation
    ) {
      throw new Error(
        `${MODULE_TITLE} | Preset "${presetId}" maximumStablePopulation ${presetMaximumStablePopulation} exceeds critter type "${this.typeId}" maximum ${typeMaximumStablePopulation}.`
      );
    }
  }

  /**
   * Return the current lifecycle state of one critter.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {string} Supported lifecycle state.
   */
  getLifecycleState(critter) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | A critter lifecycle state requires a critter object.`
      );
    }

    const lifecycleState =
      critter.lifecycleState ??
      CRITTER_LIFECYCLE_STATES.ALIVE;

    if (
      !Object.values(
        CRITTER_LIFECYCLE_STATES
      ).includes(
        lifecycleState
      )
    ) {
      throw new Error(
        `${MODULE_TITLE} | Critter "${String(critter.id)}" has an unsupported lifecycle state: ${String(lifecycleState)}`
      );
    }

    return lifecycleState;
  }

  /**
   * Return the current non-negative lifecycle number.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {number} Current lifecycle number.
   */
  getLifecycleNumber(critter) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | A critter lifecycle number requires a critter object.`
      );
    }

    return normaliseNonNegativeInteger(
      critter.lifecycle ?? 0,
      `Critter "${String(critter.id)}" lifecycle`
    );
  }

  /**
   * Determine whether one critter is currently alive.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {boolean} True when alive.
   */
  isAlive(critter) {
    return (
      this.getLifecycleState(
        critter
      ) ===
      CRITTER_LIFECYCLE_STATES.ALIVE
    );
  }

  /**
   * Determine whether one critter is holding its death frame.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {boolean} True during death hold.
   */
  isHoldingDeathFrame(critter) {
    return (
      this.getLifecycleState(
        critter
      ) ===
      CRITTER_LIFECYCLE_STATES.DEAD_HOLD
    );
  }

  /**
   * Determine whether one critter is fading.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {boolean} True during fading.
   */
  isFading(critter) {
    return (
      this.getLifecycleState(
        critter
      ) ===
      CRITTER_LIFECYCLE_STATES.FADING
    );
  }

  /**
   * Determine whether one critter is in any non-living lifecycle state.
   *
   * @param {object} critter - Critter runtime state.
   * @returns {boolean} True when not alive.
   */
  isDead(critter) {
    return !this.isAlive(
      critter
    );
  }
}

/**
 * Enforce Region confinement/exclusion for one critter after behaviour update.
 *
 * @param {object} [options={}] - Guard options.
 * @param {object} options.critter - Mutable critter runtime state.
 * @param {object} options.context - Current CritterType update context.
 * @param {{x:number,y:number}|null} [options.previousPosition=null]
 *   Valid position captured before the species update.
 * @returns {boolean} True when the final position is allowed.
 */
export function enforceCritterRegionRestrictionContainment(
  options = {}
) {
  const critter =
    options?.critter ?? null;

  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return true;
  }

  const containment =
    resolveRegionRestrictionContainment(
      options?.context ?? null
    );

  if (
    containment.active !==
      true
  ) {
    return true;
  }

  const finalPosition =
    normaliseCritterPosition(
      critter
    );

  if (
    isContainmentPointAllowed({
      point:
        finalPosition,
      containment,
      critter
    })
  ) {
    rememberCritterAllowedRegionPosition(
      critter,
      finalPosition
    );

    setCritterRuntimeField(
      critter,
      "regionRestrictionContainmentRejected",
      false
    );

    return true;
  }

  const restorePosition =
    resolveRegionRestrictionRestorePosition({
      critter,
      containment,
      previousPosition:
        options?.previousPosition ??
        null
    });

  if (restorePosition) {
    applyCritterPosition(
      critter,
      restorePosition
    );

    recordRegionContainmentRejection({
      critter,
      attemptedPosition:
        finalPosition,
      restoredPosition:
        restorePosition,
      reason:
        finalPosition
          ? "outside-region-restriction"
          : "invalid-final-position"
    });

    return false;
  }

  recordRegionContainmentRejection({
    critter,
    attemptedPosition:
      finalPosition,
    restoredPosition:
      null,
    reason:
      "outside-region-restriction"
  });

  return false;
}

/**
 * Confirm that a concrete subclass implements every abstract method.
 *
 * @param {Function} subclassConstructor - Concrete subclass constructor.
 */
function assertConcreteSubclassContract(
  subclassConstructor
) {
  for (
    const methodName of
    REQUIRED_SUBCLASS_METHODS
  ) {
    const implementation =
      subclassConstructor
        ?.prototype
        ?.[methodName];

    const baseImplementation =
      CritterType.prototype[methodName];

    if (
      typeof implementation !==
        "function" ||
      implementation ===
        baseImplementation
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | ${subclassConstructor.name} must implement ${methodName}().`
      );
    }
  }
}

function resolveRegionRestrictionContainment(
  context
) {
  const environment =
    context?.environment ?? null;

  const services =
    context?.services ?? null;

  const regionRestrictions =
    services?.regionRestrictions ?? null;

  const index =
    resolveRegionRestrictionIndexReference({
      context,
      environment,
      regionRestrictions
    });

  const diagnostics =
    resolveRegionRestrictionDiagnosticsReference({
      context,
      environment,
      regionRestrictions
    });

  const restrictionActive =
    context?.regionRestrictionActive ===
      true ||
    environment?.isRegionRestrictionActive?.() ===
      true ||
    regionRestrictions?.isActive?.() ===
      true ||
    diagnostics?.active ===
      true ||
    index?.active ===
      true;

  return Object.freeze({
    active:
      isMovementRegionRestrictionActive({
        restrictionActive,
        index,
        diagnostics
      }),

    index,
    diagnostics,
    isMovementPointAllowed:
      resolveRegionRestrictionPointChecker({
        context,
        environment,
        services,
        regionRestrictions
      })
  });
}

function resolveRegionRestrictionIndexReference({
  context,
  environment,
  regionRestrictions
}) {
  return context?.regionRestrictionIndex ??
    context?.frame?.regionRestrictionIndex ??
    environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictions?.getRegionRestrictionIndex?.() ??
    regionRestrictions?.regionRestrictionIndex ??
    context?.population?.regionRestrictionIndex ??
    context?.population?.environment?.getRegionRestrictionIndex?.() ??
    context?.population?.environment?.regionRestrictionIndex ??
    context?.runtime?.populationRegionRestrictionIndex ??
    context?.runtime?.regionRestrictions?.index ??
    context?.runtime?.regionRestrictionIndex ??
    null;
}

function resolveRegionRestrictionDiagnosticsReference({
  context,
  environment,
  regionRestrictions
}) {
  return context?.regionRestrictionDiagnostics ??
    context?.frame?.regionRestrictionDiagnostics ??
    environment?.getRegionRestrictionDiagnostics?.() ??
    environment?.regionRestrictionDiagnostics ??
    regionRestrictions?.getDiagnostics?.() ??
    regionRestrictions?.diagnostics ??
    context?.runtime?.populationRegionRestrictionDiagnostics ??
    context?.runtime?.regionRestrictions?.diagnostics ??
    null;
}

function resolveRegionRestrictionPointChecker({
  context,
  environment,
  services,
  regionRestrictions
}) {
  if (
    typeof context?.isMovementPointAllowed ===
      "function"
  ) {
    return context.isMovementPointAllowed;
  }

  if (
    typeof context?.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return context.isPointAllowedByRegionRestriction;
  }

  if (
    typeof environment?.isMovementPointAllowed ===
      "function"
  ) {
    return environment.isMovementPointAllowed.bind(
      environment
    );
  }

  if (
    typeof environment?.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return environment.isPointAllowedByRegionRestriction.bind(
      environment
    );
  }

  if (
    typeof regionRestrictions?.isMovementPointAllowed ===
      "function"
  ) {
    return regionRestrictions.isMovementPointAllowed.bind(
      regionRestrictions
    );
  }

  if (
    typeof regionRestrictions?.isPointAllowed ===
      "function"
  ) {
    return regionRestrictions.isPointAllowed.bind(
      regionRestrictions
    );
  }

  if (
    typeof services?.isMovementPointAllowed ===
      "function"
  ) {
    return services.isMovementPointAllowed.bind(
      services
    );
  }

  return null;
}

function isMovementRegionRestrictionActive({
  restrictionActive,
  index,
  diagnostics
}) {
  if (
    hasMovementRegionRestriction(
      index
    ) ||
    hasMovementRegionRestriction(
      diagnostics
    )
  ) {
    return true;
  }

  return (
    restrictionActive ===
      true &&
    !index &&
    !diagnostics
  );
}

function hasMovementRegionRestriction(
  value
) {
  return (
    hasNonEmptyArrayField(
      value,
      "confineTags"
    ) ||
    hasNonEmptyArrayField(
      value,
      "excludeTags"
    ) ||
    hasNonEmptyArrayField(
      value,
      "hardExcludeTags"
    )
  );
}

function hasRequiredRegionRestriction(
  containment
) {
  return hasNonEmptyArrayField(
    containment?.index,
    "confineTags"
  ) ||
    hasNonEmptyArrayField(
      containment?.diagnostics,
      "confineTags"
    );
}

function hasExcludeRegionRestriction(
  containment
) {
  return hasNonEmptyArrayField(
    containment?.index,
    "excludeTags"
  ) ||
    hasNonEmptyArrayField(
      containment?.index,
      "hardExcludeTags"
    ) ||
    hasNonEmptyArrayField(
      containment?.diagnostics,
      "excludeTags"
    ) ||
    hasNonEmptyArrayField(
      containment?.diagnostics,
      "hardExcludeTags"
    );
}

function hasNonEmptyArrayField(
  value,
  fieldName
) {
  return Array.isArray(
    value?.[fieldName]
  ) &&
    value[fieldName].length >
      0;
}

function isContainmentPointAllowed({
  point,
  containment,
  critter
}) {
  if (
    !isPointLike(
      point
    )
  ) {
    return false;
  }

  if (
    containment?.active !==
      true
  ) {
    return true;
  }

  if (
    shouldIgnoreRequiredRegionRestriction(
      critter,
      containment
    )
  ) {
    if (
      hasExcludeRegionRestriction(
        containment
      ) !==
        true
    ) {
      return true;
    }

    if (!containment.index) {
      return false;
    }

    return isPointAllowedByRegionExclusion(
      containment.index,
      point.x,
      point.y
    ) ===
      true;
  }

  if (
    typeof containment.isMovementPointAllowed ===
      "function"
  ) {
    return containment.isMovementPointAllowed(
      point.x,
      point.y
    ) ===
      true;
  }

  if (containment.index) {
    return isPointAllowedByRegionRestriction(
      containment.index,
      point.x,
      point.y
    ) ===
      true;
  }

  return false;
}

function shouldIgnoreRequiredRegionRestriction(
  critter,
  containment
) {
  if (
    critter?.regionRestrictionFree !==
      true &&
    critter?.spawnRegionFree !==
      true
  ) {
    return false;
  }

  return hasRequiredRegionRestriction(
    containment
  );
}

function resolveRegionRestrictionRestorePosition({
  critter,
  containment,
  previousPosition
}) {
  const previous =
    normalisePoint(
      previousPosition
    );

  if (
    previous &&
    (
      isContainmentPointAllowed({
        point:
          previous,
        containment,
        critter
      }) ||
      typeof containment?.isMovementPointAllowed !==
        "function" &&
        !containment?.index
    )
  ) {
    return previous;
  }

  const lastAllowed =
    normalisePoint({
      x:
        critter?.regionRestrictionLastAllowedX,
      y:
        critter?.regionRestrictionLastAllowedY
    });

  if (
    lastAllowed &&
    isContainmentPointAllowed({
      point:
        lastAllowed,
      containment,
      critter
    })
  ) {
    return lastAllowed;
  }

  return null;
}

function rememberCritterAllowedRegionPosition(
  critter,
  point
) {
  if (
    !isPointLike(
      point
    )
  ) {
    return;
  }

  setCritterRuntimeField(
    critter,
    "regionRestrictionLastAllowedX",
    point.x
  );

  setCritterRuntimeField(
    critter,
    "regionRestrictionLastAllowedY",
    point.y
  );
}

function recordRegionContainmentRejection({
  critter,
  attemptedPosition,
  restoredPosition,
  reason
}) {
  setCritterRuntimeField(
    critter,
    "regionRestrictionContainmentRejected",
    true
  );

  setCritterRuntimeField(
    critter,
    "regionRestrictionContainmentReason",
    reason
  );

  setCritterRuntimeField(
    critter,
    "regionRestrictionContainmentAttemptedX",
    attemptedPosition?.x ?? null
  );

  setCritterRuntimeField(
    critter,
    "regionRestrictionContainmentAttemptedY",
    attemptedPosition?.y ?? null
  );

  setCritterRuntimeField(
    critter,
    "regionRestrictionContainmentRestoredX",
    restoredPosition?.x ?? null
  );

  setCritterRuntimeField(
    critter,
    "regionRestrictionContainmentRestoredY",
    restoredPosition?.y ?? null
  );
}

function normaliseCritterPosition(
  critter
) {
  return normalisePoint({
    x:
      critter?.x,
    y:
      critter?.y
  });
}

function normalisePoint(
  point
) {
  const x =
    Number(
      point?.x
    );

  const y =
    Number(
      point?.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return {
    x,
    y
  };
}

function isPointLike(
  point
) {
  return Boolean(
    point &&
    Number.isFinite(
      point.x
    ) &&
    Number.isFinite(
      point.y
    )
  );
}

function applyCritterPosition(
  critter,
  point
) {
  if (
    !isPointLike(
      point
    )
  ) {
    return;
  }

  critter.x =
    point.x;

  critter.y =
    point.y;

  applyCritterSpritePosition(
    critter,
    point
  );
}

function applyCritterSpritePosition(
  critter,
  point
) {
  const sprite =
    critter?.sprite ?? null;

  if (
    !sprite ||
    sprite.destroyed ===
      true
  ) {
    return;
  }

  if (
    typeof sprite.position?.set ===
      "function"
  ) {
    sprite.position.set(
      point.x,
      point.y
    );
  } else {
    sprite.x =
      point.x;

    sprite.y =
      point.y;
  }

  if ("x" in sprite) {
    sprite.x =
      point.x;
  }

  if ("y" in sprite) {
    sprite.y =
      point.y;
  }
}

function setCritterRuntimeField(
  critter,
  fieldName,
  value
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  if (
    Object.isExtensible(
      critter
    ) ||
    Object.prototype.hasOwnProperty.call(
      critter,
      fieldName
    )
  ) {
    critter[fieldName] =
      value;
  }
}
