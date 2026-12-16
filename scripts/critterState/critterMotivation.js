// scripts/critterState/critterMotivation.js

/**
 * Purpose
 *
 * This module owns the generic per-critter motivation scaffold used by future
 * ecology and predator/prey behaviour. It deliberately does not decide what a
 * species should do with hunger, fear, or fatigue. Species behaviour may read
 * these values later, while existing ants and cockroaches remain behaviourally
 * unchanged because the default motivation configuration is disabled and has a
 * zero hunger-growth rate.
 */

import {
  CRITTER_MOTIVATION_PROFILE_IDS,
  CRITTER_MOTIVATION_PROFILES,
  DEFAULT_CRITTER_MOTIVATION_CONFIGURATION,
  DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS,
  DEFAULT_CRITTER_MOTIVATION_FATIGUE_STIMULUS,
  DEFAULT_CRITTER_MOTIVATION_FEAR_STIMULUS,
  DEFAULT_CRITTER_MOTIVATION_PROFILE_ID,
  DEFAULT_CRITTER_MOTIVATION_SATIATED_DURATION_MS,
  MODULE_TITLE
} from "../module/moduleConstants.js";

// Only outputs owned by these normalisers are trusted. They contain frozen
// primitive fields and owned frozen thresholds. Arbitrary frozen inputs may
// still contain mutable nested objects or getters, and must be read afresh.
const normalisedConfigurations = new WeakSet();
const normalisedDecisionThresholds = new WeakSet();

/**
 * Create a fresh mutable motivation state for one critter lifecycle.
 *
 * @param {object} [options={}] - Motivation creation values.
 * @param {object|null} [options.configuration=null] - Motivation config.
 * @param {number|null} [options.currentTime=null] - Current timestamp.
 * @param {number|null} [options.initialHunger=null]
 *   Explicit lifecycle-start hunger override.
 * @param {Function|null} [options.random=null]
 *   Optional random source used when randomInitialHunger is true.
 * @param {boolean} [options.randomInitialHunger=false]
 *   True to draw flat lifecycle-start hunger in the range 0..1.
 * @returns {object} Mutable motivation state.
 */
export function createCritterMotivationState(
  options = {}
) {
  const configuration =
    normaliseCritterMotivationConfiguration(
      options?.configuration
    );

  const currentTime =
    normaliseNullableFiniteNumber(
      options?.currentTime
    );

  const initialHunger =
    resolveInitialMotivationHunger({
      configuration,
      initialHunger:
        options?.initialHunger,
      random:
        options?.random,
      randomInitialHunger:
        options?.randomInitialHunger
    });

  return {
    profileId:
      configuration.profileId,

    enabled:
      configuration.enabled,

    hunger:
      initialHunger,

    fear:
      configuration.initialFear,

    fatigue:
      configuration.initialFatigue,

    satiatedUntil:
      null,

    lastFedAt:
      null,

    lastUpdatedAt:
      currentTime,

    maximumHunger:
      configuration.maximumHunger,

    maximumFear:
      configuration.maximumFear,

    maximumFatigue:
      configuration.maximumFatigue
  };
}

/**
 * Ensure a critter has a valid mutable motivation state.
 *
 * @param {object} options - Initialisation values.
 * @param {object} options.critter - Mutable critter state.
 * @param {object|null} [options.configuration=null] - Motivation config.
 * @param {number|null} [options.currentTime=null] - Current timestamp.
 * @param {Function|null} [options.random=null]
 *   Optional random source used when randomInitialHunger is true.
 * @param {boolean} [options.randomInitialHunger=false]
 *   True to draw flat lifecycle-start hunger in the range 0..1.
 * @param {boolean} [options.reset=false] - Reset to initial lifecycle values.
 * @returns {object} Mutable motivation state.
 */
export function initialiseCritterMotivationState({
  critter,
  configuration = null,
  currentTime = null,
  random = null,
  randomInitialHunger = false,
  reset = false
}) {
  requireMutableCritterState(
    critter
  );

  const normalisedConfiguration =
    normaliseCritterMotivationConfiguration(
      configuration
    );

  critter.motivationConfiguration =
    normalisedConfiguration;

  if (
    reset === true ||
    !isPlainObject(
      critter.motivation
    )
  ) {
    critter.motivation =
      createCritterMotivationState({
        configuration:
          normalisedConfiguration,
        currentTime,
        random,
        randomInitialHunger
      });

    return critter.motivation;
  }

  critter.motivation =
    normaliseMutableMotivationState({
      value:
        critter.motivation,
      configuration:
        normalisedConfiguration,
      currentTime
    });

  return critter.motivation;
}

/**
 * Reset a critter's motivation for a new lifecycle.
 *
 * @param {object} options - Reset values.
 * @returns {object} Mutable motivation state.
 */
export function resetCritterMotivationState({
  critter,
  configuration = null,
  currentTime = null,
  random = null,
  randomInitialHunger = false
}) {
  return initialiseCritterMotivationState({
    critter,
    configuration,
    currentTime,
    random,
    randomInitialHunger,
    reset:
      true
  });
}

/**
 * Advance the generic motivation values for one living simulation step.
 *
 * The default configuration is disabled and has zero hunger growth, so this is
 * behaviour-neutral for existing critters. Future species can opt in by adding
 * a motivation block to their type or preset configuration.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} [options={}] - Update values.
 * @returns {object} Mutable motivation state.
 */
export function updateCritterMotivationState(
  critter,
  options = {}
) {
  const configuration =
    normaliseCritterMotivationConfiguration(
      options?.configuration ??
      critter?.motivationConfiguration
    );

  const currentTime =
    normaliseNullableFiniteNumber(
      options?.currentTime
    );

  const deltaSeconds =
    normaliseNonNegativeFiniteNumber(
      options?.deltaSeconds,
      0
    );

  const motivation =
    initialiseCritterMotivationState({
      critter,
      configuration,
      currentTime,
      reset:
        false
    });

  motivation.profileId =
    configuration.profileId;

  motivation.enabled =
    configuration.enabled;

  motivation.maximumHunger =
    configuration.maximumHunger;

  motivation.maximumFear =
    configuration.maximumFear;

  motivation.maximumFatigue =
    configuration.maximumFatigue;

  if (
    motivation.enabled !==
      true
  ) {
    motivation.lastUpdatedAt =
      currentTime;

    return motivation;
  }

  const satiatedUntil =
    normaliseNullableFiniteNumber(
      motivation.satiatedUntil
    );

  if (
    satiatedUntil !==
      null &&
    currentTime !==
      null &&
    currentTime <
      satiatedUntil
  ) {
    motivation.hunger =
      0;
  } else {
    motivation.hunger =
      clampNumber(
        motivation.hunger +
          configuration.hungerIncreasePerSecond *
            deltaSeconds,
        0,
        configuration.maximumHunger
      );
  }

  motivation.fear =
    clampNumber(
      motivation.fear -
        configuration.fearDecayPerSecond *
          deltaSeconds,
      0,
      configuration.maximumFear
    );

  motivation.fatigue =
    clampNumber(
      motivation.fatigue -
        configuration.fatigueRecoveryPerSecond *
          deltaSeconds,
      0,
      configuration.maximumFatigue
    );

  motivation.lastUpdatedAt =
    currentTime;

  return motivation;
}

/**
 * Create a plain diagnostic snapshot for public API and debug consumers.
 *
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @returns {Readonly<object>} Plain immutable motivation snapshot.
 */
export function createCritterMotivationSnapshot(
  critterOrMotivation
) {
  const motivation =
    isPlainObject(
      critterOrMotivation?.motivation
    )
      ? critterOrMotivation.motivation
      : critterOrMotivation;

  const configuration =
    normaliseCritterMotivationConfiguration(
      critterOrMotivation?.motivationConfiguration
    );

  const state =
    isPlainObject(
      motivation
    )
      ? normaliseMutableMotivationState({
          value:
            motivation,
          configuration,
          currentTime:
            null
        })
      : createCritterMotivationState({
          configuration,
          currentTime:
            null
        });

  return Object.freeze({
    profileId:
      state.profileId,

    enabled:
      state.enabled === true,

    hunger:
      state.hunger,

    fear:
      state.fear,

    fatigue:
      state.fatigue,

    satiatedUntil:
      normaliseNullableFiniteNumber(
        state.satiatedUntil
      ),

    lastFedAt:
      normaliseNullableFiniteNumber(
        state.lastFedAt
      ),

    lastUpdatedAt:
      normaliseNullableFiniteNumber(
        state.lastUpdatedAt
      ),

    maximumHunger:
      state.maximumHunger,

    maximumFear:
      state.maximumFear,

    maximumFatigue:
      state.maximumFatigue,

    decisionThresholds:
      normaliseCritterMotivationDecisionThresholds(
        configuration.decisionThresholds
      )
  });
}

/**
 * Normalise one motivation configuration block.
 *
 * @param {unknown} value - Candidate configuration.
 * @returns {Readonly<object>} Normalised configuration.
 */
export function normaliseCritterMotivationConfiguration(
  value
) {
  if (normalisedConfigurations.has(value)) return value;

  const candidate =
    isPlainObject(
      value
    )
      ? value
      : {};

  const profileId =
    normaliseMotivationProfileId(
      candidate.profileId ??
      candidate.profile ??
      candidate.mode,
      DEFAULT_CRITTER_MOTIVATION_PROFILE_ID
    );

  const profileDefaults =
    CRITTER_MOTIVATION_PROFILES[
      profileId
    ] ??
    CRITTER_MOTIVATION_PROFILES[
      DEFAULT_CRITTER_MOTIVATION_PROFILE_ID
    ] ??
    DEFAULT_CRITTER_MOTIVATION_CONFIGURATION;

  const maximumHunger =
    normalisePositiveFiniteNumber(
      candidate.maximumHunger ??
      profileDefaults.maximumHunger,
      DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.maximumHunger
    );

  const maximumFear =
    normalisePositiveFiniteNumber(
      candidate.maximumFear ??
      profileDefaults.maximumFear,
      DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.maximumFear
    );

  const maximumFatigue =
    normalisePositiveFiniteNumber(
      candidate.maximumFatigue ??
      profileDefaults.maximumFatigue,
      DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.maximumFatigue
    );

  const configuration = Object.freeze({
    profileId,

    enabled:
      typeof candidate.enabled ===
        "boolean"
        ? candidate.enabled
        : profileDefaults.enabled ===
          true,

    initialHunger:
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.initialHunger ??
          profileDefaults.initialHunger,
          DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.initialHunger
        ),
        0,
        maximumHunger
      ),

    initialFear:
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.initialFear ??
          profileDefaults.initialFear,
          DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.initialFear
        ),
        0,
        maximumFear
      ),

    initialFatigue:
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.initialFatigue ??
          profileDefaults.initialFatigue,
          DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.initialFatigue
        ),
        0,
        maximumFatigue
      ),

    maximumHunger,

    maximumFear,

    maximumFatigue,

    hungerIncreasePerSecond:
      normaliseNonNegativeFiniteNumber(
        candidate.hungerIncreasePerSecond ??
        profileDefaults.hungerIncreasePerSecond,
        DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.hungerIncreasePerSecond
      ),

    fearDecayPerSecond:
      normaliseNonNegativeFiniteNumber(
        candidate.fearDecayPerSecond ??
        profileDefaults.fearDecayPerSecond,
        DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.fearDecayPerSecond
      ),

    fatigueRecoveryPerSecond:
      normaliseNonNegativeFiniteNumber(
        candidate.fatigueRecoveryPerSecond ??
        profileDefaults.fatigueRecoveryPerSecond,
        DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.fatigueRecoveryPerSecond
      ),

    decisionThresholds:
      normaliseCritterMotivationDecisionThresholds(
        candidate.decisionThresholds ??
        profileDefaults.decisionThresholds ??
        DEFAULT_CRITTER_MOTIVATION_CONFIGURATION.decisionThresholds
      )
  });
  normalisedConfigurations.add(configuration);
  return configuration;
}

/**
 * Normalise motivation decision thresholds.
 *
 * Thresholds are ratios in the inclusive range 0-1. Unknown keys are ignored
 * so future configuration blocks can add species-specific fields without
 * changing the generic motivation scaffold.
 *
 * @param {unknown} value - Candidate threshold block.
 * @returns {Readonly<object>} Normalised threshold block.
 */
export function normaliseCritterMotivationDecisionThresholds(
  value
) {
  if (normalisedDecisionThresholds.has(value)) return value;

  const candidate =
    isPlainObject(
      value
    )
      ? value
      : {};

  const defaults =
    DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS;

  const thresholds = Object.freeze({
    hungry:
      normaliseRatioFiniteNumber(
        candidate.hungry,
        defaults.hungry
      ),

    veryHungry:
      normaliseRatioFiniteNumber(
        candidate.veryHungry,
        defaults.veryHungry
      ),

    satiatedHunger:
      normaliseRatioFiniteNumber(
        candidate.satiatedHunger,
        defaults.satiatedHunger
      ),

    afraid:
      normaliseRatioFiniteNumber(
        candidate.afraid,
        defaults.afraid
      ),

    panicked:
      normaliseRatioFiniteNumber(
        candidate.panicked,
        defaults.panicked
      ),

    fatigued:
      normaliseRatioFiniteNumber(
        candidate.fatigued,
        defaults.fatigued
      ),

    exhausted:
      normaliseRatioFiniteNumber(
        candidate.exhausted,
        defaults.exhausted
      ),

    forageHunger:
      normaliseRatioFiniteNumber(
        candidate.forageHunger,
        defaults.forageHunger
      ),

    huntHunger:
      normaliseRatioFiniteNumber(
        candidate.huntHunger,
        defaults.huntHunger
      ),

    fleeFear:
      normaliseRatioFiniteNumber(
        candidate.fleeFear,
        defaults.fleeFear
      ),

    restFatigue:
      normaliseRatioFiniteNumber(
        candidate.restFatigue,
        defaults.restFatigue
      )
  });
  normalisedDecisionThresholds.add(thresholds);
  return thresholds;
}

/**
 * Mark a critter as fed and optionally satiated for a duration.
 *
 * This is not used by ants yet. It is provided as a generic future-facing hook
 * for predators, grazers, and other critters that consume resources.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} [options={}] - Feeding values.
 * @returns {object} Mutable motivation state.
 */
export function markCritterFed(
  critter,
  options = {}
) {
  const currentTime =
    normaliseNullableFiniteNumber(
      options?.currentTime
    ) ??
    Date.now();

  const satiatedDurationMs =
    normaliseNonNegativeFiniteNumber(
      options?.satiatedDurationMs,
      DEFAULT_CRITTER_MOTIVATION_SATIATED_DURATION_MS
    );

  const motivation =
    initialiseCritterMotivationState({
      critter,
      configuration:
        options?.configuration ??
        critter?.motivationConfiguration,
      currentTime
    });

  motivation.hunger =
    0;

  motivation.lastFedAt =
    currentTime;

  motivation.satiatedUntil =
    satiatedDurationMs >
      0
      ? currentTime +
        satiatedDurationMs
      : null;

  motivation.lastUpdatedAt =
    currentTime;

  return motivation;
}


/**
 * Set one or more motivation values directly.
 *
 * This is a generic debugging and future-behaviour hook. It can update the
 * mutable state only, or persist a per-critter motivation configuration patch
 * when profile, enabled, maximum, or rate fields are supplied. Existing ants
 * and cockroaches do not call this helper during ordinary behaviour.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} [options={}] - Motivation values or configuration patch.
 * @returns {object} Mutable motivation state.
 */
export function setCritterMotivation(
  critter,
  options = {}
) {
  requireMutableCritterState(
    critter
  );

  const candidate =
    isPlainObject(
      options
    )
      ? options
      : {};

  const currentTime =
    normaliseNullableFiniteNumber(
      candidate.currentTime
    ) ??
    Date.now();

  const configuration =
    normaliseCritterMotivationConfiguration(
      createMotivationConfigurationPatch(
        critter,
        candidate
      )
    );

  critter.motivationConfiguration =
    configuration;

  const motivation =
    initialiseCritterMotivationState({
      critter,
      configuration,
      currentTime,
      reset:
        false
    });

  motivation.profileId =
    configuration.profileId;

  motivation.enabled =
    configuration.enabled;

  motivation.maximumHunger =
    configuration.maximumHunger;

  motivation.maximumFear =
    configuration.maximumFear;

  motivation.maximumFatigue =
    configuration.maximumFatigue;

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "enabled"
    )
  ) {
    motivation.enabled =
      candidate.enabled === true;

    critter.motivationConfiguration =
      normaliseCritterMotivationConfiguration({
        ...configuration,
        enabled:
          motivation.enabled
      });
  }

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "hunger"
    )
  ) {
    motivation.hunger =
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.hunger,
          motivation.hunger
        ),
        0,
        motivation.maximumHunger
      );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "fear"
    )
  ) {
    motivation.fear =
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.fear,
          motivation.fear
        ),
        0,
        motivation.maximumFear
      );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "fatigue"
    )
  ) {
    motivation.fatigue =
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.fatigue,
          motivation.fatigue
        ),
        0,
        motivation.maximumFatigue
      );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "satiatedUntil"
    )
  ) {
    motivation.satiatedUntil =
      normaliseNullableFiniteNumber(
        candidate.satiatedUntil
      );
  }

  if (
    candidate.resetSatiation ===
      true
  ) {
    motivation.satiatedUntil =
      null;
  }

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "lastFedAt"
    )
  ) {
    motivation.lastFedAt =
      normaliseNullableFiniteNumber(
        candidate.lastFedAt
      );
  }

  motivation.lastUpdatedAt =
    currentTime;

  return motivation;
}

/**
 * Add hunger to one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Amount or options object.
 * @returns {object} Mutable motivation state.
 */
export function addCritterHunger(
  critter,
  options = {}
) {
  return applyCritterMotivationDelta(
    critter,
    options,
    {
      hungerDelta:
        normaliseStimulusAmount(
          options,
          DEFAULT_CRITTER_MOTIVATION_FATIGUE_STIMULUS
        )
    }
  );
}

/**
 * Reduce hunger on one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Amount or options object.
 * @returns {object} Mutable motivation state.
 */
export function reduceCritterHunger(
  critter,
  options = {}
) {
  return applyCritterMotivationDelta(
    critter,
    options,
    {
      hungerDelta:
        -normaliseStimulusAmount(
          options,
          DEFAULT_CRITTER_MOTIVATION_FATIGUE_STIMULUS
        )
    }
  );
}

/**
 * Add fear to one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Amount or options object.
 * @returns {object} Mutable motivation state.
 */
export function addCritterFear(
  critter,
  options = {}
) {
  return applyCritterMotivationDelta(
    critter,
    options,
    {
      fearDelta:
        normaliseStimulusAmount(
          options,
          DEFAULT_CRITTER_MOTIVATION_FEAR_STIMULUS
        )
    }
  );
}

/**
 * Reduce fear on one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Amount or options object.
 * @returns {object} Mutable motivation state.
 */
export function reduceCritterFear(
  critter,
  options = {}
) {
  return applyCritterMotivationDelta(
    critter,
    options,
    {
      fearDelta:
        -normaliseStimulusAmount(
          options,
          DEFAULT_CRITTER_MOTIVATION_FEAR_STIMULUS
        )
    }
  );
}

/**
 * Add fatigue to one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Amount or options object.
 * @returns {object} Mutable motivation state.
 */
export function addCritterFatigue(
  critter,
  options = {}
) {
  return applyCritterMotivationDelta(
    critter,
    options,
    {
      fatigueDelta:
        normaliseStimulusAmount(
          options,
          DEFAULT_CRITTER_MOTIVATION_FATIGUE_STIMULUS
        )
    }
  );
}

/**
 * Recover fatigue on one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Amount or options object.
 * @returns {object} Mutable motivation state.
 */
export function recoverCritterFatigue(
  critter,
  options = {}
) {
  return applyCritterMotivationDelta(
    critter,
    options,
    {
      fatigueDelta:
        -normaliseStimulusAmount(
          options,
          DEFAULT_CRITTER_MOTIVATION_FATIGUE_STIMULUS
        )
    }
  );
}

/**
 * Apply a generic motivation delta to one critter.
 *
 * @param {object} critter - Mutable critter state.
 * @param {number|object} [options={}] - Stimulus options.
 * @param {object} [delta={}] - Delta values.
 * @returns {object} Mutable motivation state.
 */
export function applyCritterMotivationDelta(
  critter,
  options = {},
  delta = {}
) {
  requireMutableCritterState(
    critter
  );

  const candidate =
    createStimulusOptionsObject(
      options
    );

  const currentTime =
    normaliseNullableFiniteNumber(
      candidate.currentTime
    ) ??
    Date.now();

  const configuration =
    normaliseCritterMotivationConfiguration(
      candidate.configuration ??
      critter?.motivationConfiguration
    );

  const motivation =
    initialiseCritterMotivationState({
      critter,
      configuration,
      currentTime,
      reset:
        false
    });

  const hungerDelta =
    normaliseFiniteNumber(
      delta.hungerDelta,
      0
    );

  const fearDelta =
    normaliseFiniteNumber(
      delta.fearDelta,
      0
    );

  const fatigueDelta =
    normaliseFiniteNumber(
      delta.fatigueDelta,
      0
    );

  motivation.hunger =
    clampNumber(
      motivation.hunger +
        hungerDelta,
      0,
      motivation.maximumHunger
    );

  motivation.fear =
    clampNumber(
      motivation.fear +
        fearDelta,
      0,
      motivation.maximumFear
    );

  motivation.fatigue =
    clampNumber(
      motivation.fatigue +
        fatigueDelta,
      0,
      motivation.maximumFatigue
    );

  if (
    candidate.clearSatiation ===
      true ||
    hungerDelta >
      0
  ) {
    motivation.satiatedUntil =
      null;
  }

  motivation.lastUpdatedAt =
    currentTime;

  return motivation;
}


/**
 * Create a per-critter configuration patch from direct setter options.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} candidate - Setter options.
 * @returns {object} Candidate configuration.
 */
function createMotivationConfigurationPatch(
  critter,
  candidate
) {
  const baseConfiguration =
    normaliseCritterMotivationConfiguration(
      candidate.configuration ??
      critter?.motivationConfiguration
    );

  const configurationPatch =
    {
      ...baseConfiguration
    };

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "profileId"
  );

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "profile"
    ) &&
    !Object.prototype.hasOwnProperty.call(
      candidate,
      "profileId"
    )
  ) {
    configurationPatch.profileId =
      candidate.profile;
  }

  if (
    Object.prototype.hasOwnProperty.call(
      candidate,
      "mode"
    ) &&
    !Object.prototype.hasOwnProperty.call(
      candidate,
      "profileId"
    ) &&
    !Object.prototype.hasOwnProperty.call(
      candidate,
      "profile"
    )
  ) {
    configurationPatch.profileId =
      candidate.mode;
  }

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "enabled"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "initialHunger"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "initialFear"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "initialFatigue"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "maximumHunger"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "maximumFear"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "maximumFatigue"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "hungerIncreasePerSecond"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "fearDecayPerSecond"
  );

  copyOptionalConfigurationField(
    candidate,
    configurationPatch,
    "fatigueRecoveryPerSecond"
  );

  return configurationPatch;
}

/**
 * Copy a supplied field into a configuration patch when present.
 *
 * @param {object} source - Source object.
 * @param {object} target - Target object.
 * @param {string} fieldName - Field name.
 */
function copyOptionalConfigurationField(
  source,
  target,
  fieldName
) {
  if (
    Object.prototype.hasOwnProperty.call(
      source,
      fieldName
    )
  ) {
    target[fieldName] =
      source[fieldName];
  }
}

/**
 * Convert a number shorthand into an options object.
 *
 * @param {number|object} options - Candidate options.
 * @returns {object} Plain options object.
 */
function createStimulusOptionsObject(
  options
) {
  if (
    typeof options ===
      "number"
  ) {
    return {
      amount:
        options
    };
  }

  return isPlainObject(
    options
  )
    ? options
    : {};
}

/**
 * Resolve a non-negative stimulus amount.
 *
 * @param {number|object} options - Amount shorthand or options object.
 * @param {number} fallback - Fallback amount.
 * @returns {number} Non-negative amount.
 */
function normaliseStimulusAmount(
  options,
  fallback
) {
  const candidate =
    createStimulusOptionsObject(
      options
    );

  return normaliseNonNegativeFiniteNumber(
    candidate.amount ??
      candidate.value ??
      options,
    fallback
  );
}

/**
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
function normaliseFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * @param {object} options - Normalisation values.
 * @returns {object} Mutable state.
 */
function normaliseMutableMotivationState({
  value,
  configuration,
  currentTime
}) {
  const candidate =
    isPlainObject(
      value
    )
      ? value
      : {};

  return {
    profileId:
      normaliseMotivationProfileId(
        candidate.profileId ??
        configuration.profileId,
        configuration.profileId
      ),

    enabled:
      candidate.enabled === true ||
      configuration.enabled === true,

    hunger:
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.hunger,
          configuration.initialHunger
        ),
        0,
        configuration.maximumHunger
      ),

    fear:
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.fear,
          configuration.initialFear
        ),
        0,
        configuration.maximumFear
      ),

    fatigue:
      clampNumber(
        normaliseNonNegativeFiniteNumber(
          candidate.fatigue,
          configuration.initialFatigue
        ),
        0,
        configuration.maximumFatigue
      ),

    satiatedUntil:
      normaliseNullableFiniteNumber(
        candidate.satiatedUntil
      ),

    lastFedAt:
      normaliseNullableFiniteNumber(
        candidate.lastFedAt
      ),

    lastUpdatedAt:
      normaliseNullableFiniteNumber(
        candidate.lastUpdatedAt
      ) ??
      normaliseNullableFiniteNumber(
        currentTime
      ),

    maximumHunger:
      configuration.maximumHunger,

    maximumFear:
      configuration.maximumFear,

    maximumFatigue:
      configuration.maximumFatigue
  };
}

/**
 * @param {object} options - Initial hunger options.
 * @returns {number} Lifecycle-start hunger.
 */
function resolveInitialMotivationHunger({
  configuration,
  initialHunger = null,
  random = null,
  randomInitialHunger = false
}) {
  const explicitInitialHunger =
    normaliseNullableFiniteNumber(
      initialHunger
    );

  if (explicitInitialHunger !== null) {
    return clampNumber(
      explicitInitialHunger,
      0,
      configuration.maximumHunger
    );
  }

  if (
    randomInitialHunger === true &&
    typeof random ===
      "function"
  ) {
    return clampNumber(
      random() *
        Math.min(
          configuration.maximumHunger,
          1
        ),
      0,
      configuration.maximumHunger
    );
  }

  return configuration.initialHunger;
}

/**
 * @param {unknown} value - Candidate critter.
 */
function requireMutableCritterState(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A mutable critter state is required for motivation.`
    );
  }
}

/**
 * @param {unknown} value - Candidate object.
 * @returns {boolean} True when plain object-like.
 */
function isPlainObject(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return false;
  }

  const prototype =
    Object.getPrototypeOf(
      value
    );

  return prototype ===
    Object.prototype ||
    prototype ===
      null;
}

/**
 * @param {unknown} value - Candidate profile id.
 * @param {string} fallback - Fallback profile id.
 * @returns {string} Supported profile id.
 */
function normaliseMotivationProfileId(
  value,
  fallback
) {
  const candidate =
    typeof value ===
      "string"
      ? value.trim()
      : "";

  if (
    candidate.length >
      0 &&
    Object.values(
      CRITTER_MOTIVATION_PROFILE_IDS
    ).includes(
      candidate
    )
  ) {
    return candidate;
  }

  const fallbackCandidate =
    typeof fallback ===
      "string"
      ? fallback.trim()
      : "";

  return Object.values(
    CRITTER_MOTIVATION_PROFILE_IDS
  ).includes(
    fallbackCandidate
  )
    ? fallbackCandidate
    : DEFAULT_CRITTER_MOTIVATION_PROFILE_ID;
}

/**
 * @param {unknown} value - Candidate ratio.
 * @param {number} fallback - Fallback ratio.
 * @returns {number} Ratio in the range 0-1.
 */
function normaliseRatioFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return fallback;
  }

  return clampNumber(
    numericValue,
    0,
    1
  );
}

/**
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback number.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback number.
 * @returns {number} Positive finite number.
 */
function normalisePositiveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
function normaliseNullableFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * @param {number} value - Candidate value.
 * @param {number} minimum - Minimum.
 * @param {number} maximum - Maximum.
 * @returns {number} Clamped value.
 */
function clampNumber(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
