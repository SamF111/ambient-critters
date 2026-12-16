// scripts/time/timeSensitivityRuntime.js

import "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  TIME_SENSITIVITY_WARMUP_REQUESTED_HOOK,
  getTimeSensitivityWarmupJumpSeconds
} from "../config/moduleSettings.js";

import {
  ACTIVITY_BY_HOUR_PROPERTY,
  INACTIVE_BEHAVIOR_PROPERTY,
  INACTIVE_FADE_OUT_DURATION_MS_PROPERTY,
  TIME_SENSITIVITY_INACTIVE_BEHAVIOURS,
  resolveActivePopulationCount,
  resolveActivityMultiplierAtHour,
  resolveInactiveBehavior
} from "./activitySchedule.js";

import {
  resolveCurrentTimeSensitivitySource
} from "./timeSource.js";

const DEFAULT_INACTIVE_FADE_OUT_DURATION_MS =
  0;

/**
 * Refresh time sensitivity for every runtime population.
 *
 * @param {object} options - Refresh values.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @param {number} [options.currentTime=Date.now()] - Timestamp in ms.
 * @param {boolean} [options.requestWarmupOnLargeJump=true] - Emit rebuild hook.
 * @returns {Readonly<object>} Runtime time sensitivity state.
 */
export function refreshRuntimeTimeSensitivityState({
  runtime,
  currentTime = Date.now(),
  requestWarmupOnLargeJump = true
}) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return createEmptyRuntimeState();
  }

  const previousState =
    runtime.timeSensitivityState &&
    typeof runtime.timeSensitivityState ===
      "object"
      ? runtime.timeSensitivityState
      : null;

  const source =
    resolveCurrentTimeSensitivitySource();

  const sceneIgnore =
    resolveSceneIgnoreTimeSensitivity(
      runtime
    );

  const enabled =
    source.available === true &&
    sceneIgnore !== true;

  const warmupRequest =
    detectWarmupRebuildRequest({
      previousState,
      source,
      enabled
    });

  const populations =
    collectRuntimePopulations(
      runtime
    );

  const summary =
    createEmptySummary();

  for (const population of populations) {
    const populationState =
      applyPopulationTimeSensitivityState({
        population,
        source,
        enabled,
        currentTime
      });

    summary.populationCount += 1;
    summary.activeCritterCount +=
      populationState.activeCritterCount;
    summary.inactiveCritterCount +=
      populationState.inactiveCritterCount;
    summary.fadingCritterCount +=
      populationState.fadingCritterCount;
  }

  const nextState =
    Object.freeze({
      enabled,
      sceneIgnore,
      source,
      hour24:
        enabled
          ? source.hour24
          : null,
      lastEffectiveWorldTimeSeconds:
        source.effectiveWorldTimeSeconds,
      warmupRequested:
        warmupRequest,
      summary:
        Object.freeze(
          summary
        )
    });

  runtime.timeSensitivityState =
    nextState;

  if (
    warmupRequest === true &&
    requestWarmupOnLargeJump === true
  ) {
    requestTimeSensitivityWarmup({
      runtime,
      state:
        nextState
    });
  }

  return nextState;
}

/**
 * Apply time sensitivity to one freshly created population.
 *
 * @param {object} options - Refresh values.
 * @returns {Readonly<object>} Population state.
 */
export function refreshPopulationTimeSensitivityState({
  runtime,
  population,
  currentTime = Date.now()
}) {
  const source =
    resolveCurrentTimeSensitivitySource();

  const sceneIgnore =
    resolveSceneIgnoreTimeSensitivity(
      runtime
    );

  const enabled =
    source.available === true &&
    sceneIgnore !== true;

  return applyPopulationTimeSensitivityState({
    population,
    source,
    enabled,
    currentTime
  });
}

/**
 * Preview time sensitivity for a population before critter slots are created.
 *
 * Scene load uses this to avoid constructing and warming populations that the
 * active time schedule would immediately suppress. Runtime refresh still owns
 * live fade/active-slot updates after a population exists.
 *
 * @param {object} options - Preview values.
 * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
 * @param {object|null} [options.population=null] - Existing population-like object.
 * @param {object|null} [options.preset=null] - Population preset.
 * @param {object|null} [options.critterType=null] - Critter type instance.
 * @param {number} [options.renderedPopulation=0] - Candidate slot count.
 * @returns {Readonly<object>} Time sensitivity preview.
 */
export function previewPopulationTimeSensitivityState({
  runtime = null,
  population = null,
  preset = null,
  critterType = null,
  renderedPopulation = 0
} = {}) {
  const source =
    resolveCurrentTimeSensitivitySource();

  const sceneIgnore =
    resolveSceneIgnoreTimeSensitivity(
      runtime
    );

  const enabled =
    source.available === true &&
    sceneIgnore !== true;

  const populationLike =
    createPopulationLikeForTimePreview({
      population,
      preset,
      critterType
    });

  const schedule =
    resolvePopulationActivitySchedule(
      populationLike
    );

  const hasSchedule =
    schedule !== null;

  const multiplier =
    enabled === true &&
    hasSchedule === true
      ? resolveActivityMultiplierAtHour(
          schedule,
          source.hour24
        )
      : 1;

  const activeCritterCap =
    resolveActivePopulationCount({
      renderedPopulation,
      multiplier
    });

  const inactiveBehavior =
    resolvePopulationInactiveBehavior(
      populationLike
    );

  const suppressed =
    hasSchedule === true &&
    enabled === true &&
    activeCritterCap <=
      0;

  return Object.freeze({
    enabled:
      enabled === true &&
      hasSchedule === true,
    sceneIgnore,
    source,
    hour24:
      enabled
        ? source.hour24
        : null,
    activityMultiplier:
      multiplier,
    activeCritterCap,
    renderedPopulation:
      resolvePreviewPopulationCount(
        renderedPopulation
      ),
    inactiveBehavior,
    suppressed,
    initiallyRenderable:
      suppressed !==
        true ||
      inactiveBehavior ===
        TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.ROOST
  });
}

/**
 * Determine whether a generic inactive critter should skip species behaviour.
 *
 * Bats and future roosting critters keep updating so they can return to their
 * perch/roost. Other inactive critters stop simulation entirely.
 *
 * @param {object|null} critter - Critter state.
 * @returns {boolean} True when species behaviour should be skipped.
 */
export function shouldSkipCritterBehaviourForTimeSensitivity(
  critter
) {
  return Boolean(
    critter?.timeSensitivityActive === false &&
    critter?.timeSensitivityInactiveBehavior !==
      TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.ROOST
  );
}

/**
 * @param {object} options - Population values.
 * @returns {Readonly<object>} Population time state.
 */
function applyPopulationTimeSensitivityState({
  population,
  source,
  enabled,
  currentTime
}) {
  if (
    !population ||
    typeof population !==
      "object"
  ) {
    return createEmptyPopulationState();
  }

  const critters =
    Array.isArray(
      population.critters
    )
      ? population.critters
      : [];

  const schedule =
    resolvePopulationActivitySchedule(
      population
    );

  const hasSchedule =
    schedule !== null;

  const multiplier =
    enabled === true &&
    hasSchedule === true
      ? resolveActivityMultiplierAtHour(
          schedule,
          source.hour24
        )
      : 1;

  const activeCritterCap =
    resolveActivePopulationCount({
      renderedPopulation:
        critters.length,
      multiplier
    });

  const inactiveBehavior =
    resolvePopulationInactiveBehavior(
      population
    );

  const fadeOutDurationMs =
    resolvePopulationInactiveFadeOutDurationMs(
      population
    );

  const state =
    {
      enabled:
        enabled === true &&
        hasSchedule === true,
      source:
        source.source,
      sourceMode:
        source.sourceMode,
      hour24:
        source.hour24,
      activityMultiplier:
        multiplier,
      activeCritterCap,
      renderedPopulation:
        critters.length,
      inactiveBehavior,
      inactiveFadeOutDurationMs:
        fadeOutDurationMs,
      suppressed:
        hasSchedule === true &&
        enabled === true &&
        activeCritterCap <=
          0,
      activeCritterCount:
        0,
      inactiveCritterCount:
        0,
      fadingCritterCount:
        0
    };

  storePopulationTimeSensitivityState(
    population,
    state
  );

  critters.forEach(
    (
      critter,
      index
    ) => {
      const active =
        enabled !== true ||
        hasSchedule !== true ||
        index < activeCritterCap;

      const critterState =
        applyCritterTimeSensitivityState({
          critter,
          active,
          activityMultiplier:
            multiplier,
          activeCritterCap,
          inactiveBehavior,
          fadeOutDurationMs,
          currentTime
        });

      if (critterState.active) {
        state.activeCritterCount += 1;
      } else {
        state.inactiveCritterCount += 1;
      }

      if (critterState.fading) {
        state.fadingCritterCount += 1;
      }
    }
  );

  return Object.freeze({
    ...state
  });
}

/**
 * @param {object} options - Critter values.
 * @returns {Readonly<object>} Critter state summary.
 */
function applyCritterTimeSensitivityState({
  critter,
  active,
  activityMultiplier,
  activeCritterCap,
  inactiveBehavior,
  fadeOutDurationMs,
  currentTime
}) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return Object.freeze({
      active:
        true,
      fading:
        false
    });
  }

  critter.timeSensitivityActive =
    active === true;
  critter.timeSensitivitySuppressed =
    active !== true;
  critter.timeSensitivityActivityMultiplier =
    activityMultiplier;
  critter.timeSensitivityActiveCap =
    activeCritterCap;
  critter.timeSensitivityInactiveBehavior =
    inactiveBehavior;

  if (
    active === true ||
    inactiveBehavior ===
      TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.ROOST
  ) {
    clearCritterTimeFadeState(
      critter
    );

    return Object.freeze({
      active:
        active === true,
      fading:
        false
    });
  }

  const fadeState =
    updateCritterTimeFadeState({
      critter,
      fadeOutDurationMs,
      currentTime
    });

  return Object.freeze({
    active:
      false,
    fading:
      fadeState.fading
  });
}

/**
 * @param {object} options - Fade values.
 * @returns {Readonly<object>} Fade state.
 */
function updateCritterTimeFadeState({
  critter,
  fadeOutDurationMs,
  currentTime
}) {
  const durationMs =
    Math.max(
      0,
      Number(
        fadeOutDurationMs
      ) || 0
    );

  if (
    durationMs <=
      0
  ) {
    critter.timeSensitivityFadeStartedAt =
      null;
    critter.timeSensitivityFadeDurationMs =
      0;
    critter.timeSensitivityAlphaMultiplier =
      0;

    return Object.freeze({
      fading:
        false
    });
  }

  const now =
    normaliseTimestamp(
      currentTime
    );

  if (
    Number.isFinite(
      Number(
        critter.timeSensitivityFadeStartedAt
      )
    ) !== true ||
    critter.timeSensitivityFadeDurationMs !==
      durationMs
  ) {
    critter.timeSensitivityFadeStartedAt =
      now;
    critter.timeSensitivityFadeDurationMs =
      durationMs;
  }

  const elapsedMs =
    Math.max(
      0,
      now -
        critter.timeSensitivityFadeStartedAt
    );

  const progress =
    Math.min(
      1,
      elapsedMs /
        durationMs
    );

  critter.timeSensitivityAlphaMultiplier =
    1 -
    progress;

  return Object.freeze({
    fading:
      progress < 1
  });
}

/**
 * @param {object} critter - Critter state.
 */
function clearCritterTimeFadeState(
  critter
) {
  critter.timeSensitivityFadeStartedAt =
    null;
  critter.timeSensitivityFadeDurationMs =
    0;
  critter.timeSensitivityAlphaMultiplier =
    1;
}

/**
 * @param {object} population - Population.
 * @returns {readonly (readonly [number, number])[]|null} Schedule.
 */
function resolvePopulationActivitySchedule(
  population
) {
  return (
    population?.preset?.[ACTIVITY_BY_HOUR_PROPERTY] ??
    population?.type?.configuration?.[ACTIVITY_BY_HOUR_PROPERTY] ??
    null
  );
}

/**
 * @param {object} options - Preview values.
 * @returns {object} Population-like object for pure schedule resolution.
 */
function createPopulationLikeForTimePreview({
  population,
  preset,
  critterType
}) {
  if (
    population &&
    typeof population ===
      "object"
  ) {
    return population;
  }

  return {
    preset:
      preset ?? null,
    type:
      critterType
        ? {
            typeId:
              critterType.typeId,
            configuration:
              critterType.configuration
          }
        : null,
    critterType:
      critterType ?? null
  };
}

/**
 * @param {object|null} runtime - Runtime candidate.
 * @returns {boolean} True when scene settings ignore time sensitivity.
 */
function resolveSceneIgnoreTimeSensitivity(
  runtime
) {
  const visited =
    new Set();

  let candidate =
    runtime;

  while (
    candidate &&
    typeof candidate ===
      "object" &&
    !visited.has(
      candidate
    )
  ) {
    visited.add(
      candidate
    );

    const resolvedValue =
      resolveSceneIgnoreTimeSensitivityValue(
        candidate
      );

    if (
      resolvedValue !==
        null
    ) {
      return resolvedValue;
    }

    candidate =
      Object.getPrototypeOf(
        candidate
      );
  }

  return false;
}

/**
 * Read an explicit Scene time-sensitivity override from one runtime layer.
 *
 * Population runtime views deliberately shadow activeSceneConfiguration with
 * population-specific fields. The Scene configuration may therefore be nested
 * on that view or inherited from its parent runtime.
 *
 * @param {object} runtime - Runtime layer.
 * @returns {boolean|null} Explicit value or null when absent.
 */
function resolveSceneIgnoreTimeSensitivityValue(
  runtime
) {
  const activeConfiguration =
    runtime?.activeSceneConfiguration;

  for (
    const value of
    [
      activeConfiguration
        ?.ignoreTimeSensitivity,
      activeConfiguration
        ?.configuration
        ?.ignoreTimeSensitivity,
      runtime?.sceneConfiguration
        ?.ignoreTimeSensitivity
    ]
  ) {
    if (
      typeof value ===
        "boolean"
    ) {
      return value;
    }
  }

  return null;
}

/**
 * @param {unknown} value - Candidate population count.
 * @returns {number} Non-negative integer count.
 */
function resolvePreviewPopulationCount(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

/**
 * @param {object} population - Population.
 * @returns {string} Inactive behaviour.
 */
function resolvePopulationInactiveBehavior(
  population
) {
  const explicitBehaviour =
    population?.preset?.[INACTIVE_BEHAVIOR_PROPERTY] ??
    population?.type?.configuration?.[INACTIVE_BEHAVIOR_PROPERTY];

  if (
    explicitBehaviour !==
      null &&
    explicitBehaviour !==
      undefined &&
    explicitBehaviour !==
      ""
  ) {
    return resolveInactiveBehavior(
      explicitBehaviour
    );
  }

  return resolveInactiveBehavior(
    null,
    normaliseTypeId(
      population?.type?.typeId ??
        population?.preset?.typeId
    ) ===
      "bat"
      ? TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.ROOST
      : TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.SUPPRESS
  );
}

/**
 * @param {object} population - Population.
 * @returns {number} Fade duration in ms.
 */
function resolvePopulationInactiveFadeOutDurationMs(
  population
) {
  const value =
    population?.preset?.[INACTIVE_FADE_OUT_DURATION_MS_PROPERTY] ??
    population?.type?.configuration?.[INACTIVE_FADE_OUT_DURATION_MS_PROPERTY] ??
    DEFAULT_INACTIVE_FADE_OUT_DURATION_MS;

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
    : DEFAULT_INACTIVE_FADE_OUT_DURATION_MS;
}

/**
 * @param {object} population - Population.
 * @param {object} state - State to store.
 */
function storePopulationTimeSensitivityState(
  population,
  state
) {
  assignPopulationValue(
    population,
    "timeSensitivityEnabled",
    state.enabled
  );

  assignPopulationValue(
    population,
    "timeSensitivitySource",
    state.source
  );

  assignPopulationValue(
    population,
    "timeSensitivityHour24",
    state.hour24
  );

  assignPopulationValue(
    population,
    "activityMultiplier",
    state.activityMultiplier
  );

  assignPopulationValue(
    population,
    "activeCritterCap",
    state.activeCritterCap
  );

  assignPopulationValue(
    population,
    "timeSensitivitySuppressed",
    state.suppressed
  );

  assignPopulationValue(
    population,
    "timeSensitivityInactiveBehavior",
    state.inactiveBehavior
  );

  assignPopulationValue(
    population,
    "timeSensitivityInactiveFadeOutDurationMs",
    state.inactiveFadeOutDurationMs
  );
}

/**
 * @param {object} options - Detection values.
 * @returns {boolean} True when warmup should be requested.
 */
function detectWarmupRebuildRequest({
  previousState,
  source,
  enabled
}) {
  if (
    enabled !== true ||
    source.available !== true
  ) {
    return false;
  }

  const previousSeconds =
    Number(
      previousState?.lastEffectiveWorldTimeSeconds
    );

  const nextSeconds =
    Number(
      source.effectiveWorldTimeSeconds
    );

  if (
    !Number.isFinite(
      previousSeconds
    ) ||
    !Number.isFinite(
      nextSeconds
    )
  ) {
    return false;
  }

  const thresholdSeconds =
    getTimeSensitivityWarmupJumpSeconds();

  if (
    thresholdSeconds <=
      0
  ) {
    return false;
  }

  return Math.abs(
    nextSeconds -
      previousSeconds
  ) >=
    thresholdSeconds;
}

/**
 * @param {object} options - Hook values.
 */
function requestTimeSensitivityWarmup({
  runtime,
  state
}) {
  try {
    globalThis.Hooks?.callAll?.(
      TIME_SENSITIVITY_WARMUP_REQUESTED_HOOK,
      {
        runtime,
        state,
        source:
          state.source,
        hour24:
          state.hour24
      }
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "time.warmup-request-hook-failed",
      severity:
        "warn",
      message:
        "Time sensitivity warm-up request failed.",
      context: {
        source:
          state?.source?.source ??
          state?.source ??
          null,
        sourceMode:
          state?.source?.sourceMode ?? null,
        hour24:
          state?.hour24 ?? null,
        sceneId:
          runtime?.sceneId ?? null
      },
      nextAction:
        "Check listeners for the time sensitivity warm-up hook; inactive population state has still been updated for this refresh.",
      error
    });
  }
}

/**
 * @param {object|null} runtime - Runtime.
 * @returns {object[]} Populations.
 */
function collectRuntimePopulations(
  runtime
) {
  const populations =
    runtime?.populations;

  if (
    populations instanceof Map
  ) {
    return Array.from(
      populations.values()
    );
  }

  return [];
}

/**
 * @param {object|null} population - Population.
 * @param {string} propertyName - Field name.
 * @param {unknown} value - Value.
 */
function assignPopulationValue(
  population,
  propertyName,
  value
) {
  if (
    !population ||
    typeof population !==
      "object"
  ) {
    return;
  }

  if (
    Object.isExtensible(
      population
    ) ||
    Object.prototype.hasOwnProperty.call(
      population,
      propertyName
    )
  ) {
    population[propertyName] =
      value;
  }
}

/**
 * @returns {object} Mutable summary accumulator.
 */
function createEmptySummary() {
  return {
    populationCount:
      0,
    activeCritterCount:
      0,
    inactiveCritterCount:
      0,
    fadingCritterCount:
      0
  };
}

/**
 * @returns {Readonly<object>} Empty runtime state.
 */
function createEmptyRuntimeState() {
  return Object.freeze({
    enabled:
      false,
    sceneIgnore:
      false,
    source:
      null,
    hour24:
      null,
    lastEffectiveWorldTimeSeconds:
      null,
    warmupRequested:
      false,
    summary:
      Object.freeze(
        createEmptySummary()
      )
  });
}

/**
 * @returns {Readonly<object>} Empty population state.
 */
function createEmptyPopulationState() {
  return Object.freeze({
    enabled:
      false,
    source:
      null,
    sourceMode:
      null,
    hour24:
      null,
    activityMultiplier:
      1,
    activeCritterCap:
      0,
    renderedPopulation:
      0,
    inactiveBehavior:
      TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.SUPPRESS,
    inactiveFadeOutDurationMs:
      0,
    suppressed:
      false,
    activeCritterCount:
      0,
    inactiveCritterCount:
      0,
    fadingCritterCount:
      0
  });
}

/**
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Timestamp.
 */
function normaliseTimestamp(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : Date.now();
}

/**
 * @param {unknown} value - Candidate type ID.
 * @returns {string|null} Type ID.
 */
function normaliseTypeId(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed =
    value.trim();

  return trimmed.length >
    0
    ? trimmed
    : null;
}
