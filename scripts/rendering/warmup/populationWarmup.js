// scripts/rendering/warmup/populationWarmup.js
// Purpose: Simulate hidden population warm-up and rebase state to the live clock.

import { drainWarmupWork } from "./warmupScheduler.js";

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  AmbientCrittersFrame,
  createEmptyFrameTokenMovementContext
} from "../../runtime/frame/AmbientCrittersFrame.js";

import {
  createCritterTypeUpdateContext,
  createCritterTypeUpdateContextBase
} from "../animation/critterTypeContext.js";

import {
  enforceCritterRegionRestrictionContainment
} from "../../critters/base/CritterType.js";

import {
  updateCritterMotivationState
} from "../../critterState/critterMotivation.js";

import {
  createCritterMotivationDecisionSnapshot
} from "../../critterState/critterMotivationDecisions.js";

import {
  shouldSkipCritterBehaviourForTimeSensitivity
} from "../../time/timeSensitivityRuntime.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../runtime/runtimeReferences.js";

/**
 * Purpose
 *
 * This module owns hidden pre-simulation for newly created local critter
 * populations. It lets movement and behaviour settle before sprites become
 * visible, using the same structured frame shape as live animation. It does
 * not animate sprites, apply death visuals, process squashing, mutate Foundry
 * documents, or persist Scene data.
 */

/**
 * Default render-only warm-up configuration.
 *
 * Warm-up is deliberately disabled by default at the generic layer. Individual
 * critter presets can opt in with warmupEnabled, warmupDurationSeconds,
 * warmupStepMs, and warmupMaximumSteps.
 */
export const DEFAULT_WARMUP_CONFIGURATION =
  Object.freeze({
    enabled:
      false,

    durationSeconds:
      0,

    stepMs:
      250,

    maximumSteps:
      120,

    maximumUpdates:
      0
  });

/**
 * Run fixed-step pre-simulation for a freshly created critter population.
 *
 * This helper exists to let harbourage, loitering, wall blocking,
 * and ordinary movement settle before the critter container becomes visible.
 * It updates plain critter runtime state only. It intentionally does not animate
 * sprites, assign textures, run death visuals, run squashing, post chat, update
 * statistics, draw debug overlays, mutate Foundry documents, or persist Scene
 * data.
 *
 * The intended renderer flow is:
 *
 * 1. Create critter states and sprites.
 * 2. Run this warm-up helper while the population is hidden or unattached.
 * 3. Apply final render state to sprites once.
 * 4. Attach/show the container and start the normal ticker.
 *
 * @param {object} [options={}] - Warm-up options.
 * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
 * @param {object|null} [options.population=null] - Active population.
 * @param {object|null} [options.environment=null] - Population environment.
 * @param {object|null} [options.services=null] - Population services.
 * @param {object|null} [options.critterType=null] - Active CritterType.
 * @param {object|null} [options.preset=null] - Active preset.
 * @param {object[]} [options.critters=[]] - Mutable critter states.
 * @param {object|null} [options.sceneRect=null] - Scene rectangle.
 * @param {object[]|null} [options.lightSources=null]
 *   Scene light source candidates visible to warm-up behaviour.
 * @param {object|null} [options.sharedPopulationState=null]
 *   Critter-type shared population state.
 * @param {object|null} [options.warmupConfiguration=null]
 *   Explicit warm-up configuration override.
 * @param {number|null} [options.currentTime=null] - Start time in ms.
 * @returns {Readonly<object>} Warm-up result summary.
 */
export function runCritterWarmup(
  options = {}
) {
  const work = createWarmupWork(options);
  let next = work.next();
  while (!next.done) next = work.next();
  return next.value;
}

/** Run the same ordered simulation with bounded browser-task slices. */
export function runCritterWarmupAsync(options = {}, scheduling = {}) {
  return drainWarmupWork(createWarmupWork(options), scheduling);
}

/** One generator serves both synchronous diagnostics and live async loading. */
function* createWarmupWork(options) {
  const safeOptions =
    normaliseWarmupOptions(
      options
    );

  const configuration =
    resolveWarmupConfiguration(
      safeOptions.warmupConfiguration,
      safeOptions.preset,
      safeOptions.critterType?.configuration,
      DEFAULT_WARMUP_CONFIGURATION
    );

  if (
    configuration.enabled !==
      true ||
    configuration.durationMs <=
      0 ||
    configuration.stepMs <=
      0 ||
    configuration.maximumSteps <=
      0
  ) {
    return createWarmupResult({
      enabled:
        configuration.enabled ===
        true,
      skipped:
        true,
      reason:
        "disabled-or-empty",
      configuration
    });
  }

  const critterType =
    safeOptions.critterType ??
    safeOptions.preset?.critterType ??
    null;

  if (
    !critterType ||
    typeof critterType.updateState !==
      "function"
  ) {
    return createWarmupResult({
      enabled:
        true,
      skipped:
        true,
      reason:
        "missing-critter-type-update-state",
      configuration
    });
  }

  const critters =
    safeOptions.critters;

  if (
    critters.length ===
      0
  ) {
    return createWarmupResult({
      enabled:
        true,
      skipped:
        true,
      reason:
        "empty-population",
      configuration
    });
  }

  const startTime =
    normaliseCurrentTime(
      safeOptions.currentTime
    );

  const maximumStepCount =
    resolveWarmupMaximumStepCount({
      configuration,
      critterCount:
        critters.length
    });

  let simulatedMs =
    0;

  let stepCount =
    0;

  let finalWarmupContext =
    null;

  const resolveCritterObservation = createWarmupCritterObservationResolver(critters);

  while (
    simulatedMs <
      configuration.durationMs &&
    stepCount <
      maximumStepCount
  ) {
    const remainingMs =
      configuration.durationMs -
      simulatedMs;

    const deltaMS =
      Math.min(
        configuration.stepMs,
        remainingMs
      );

    if (
      deltaMS <=
        0
    ) {
      break;
    }

    const currentTime =
      startTime +
      simulatedMs +
      deltaMS;

    const perceptionCritters = yield* resolveWarmupPerceptionCrittersSteps({
      options: {...safeOptions, resolveCritterObservation},
      population: safeOptions.population
    });

    const warmupContext =
      createWarmupUpdateContext({
        ...safeOptions,
        resolveCritterObservation,
        perceptionCritters,
        deltaMS,
        currentTime
      });

    finalWarmupContext =
      warmupContext;

    yield* updateWarmupCritters({
      critterType,
      critters,
      warmupContext
    });

    simulatedMs +=
      deltaMS;

    stepCount +=
      1;
  }

  yield* finaliseWarmupCritters({
    critterType,
    critters,
    warmupContext:
      finalWarmupContext,
    startTime,
    simulatedMs,
    stepCount,
    resumeTime:
      safeOptions.resumeTime
  });

  return createWarmupResult({
    enabled:
      true,
    skipped:
      false,
    reason:
      "completed",
    configuration,
    simulatedMs,
    stepCount
  });
}

/**
 * Resolve a generic warm-up configuration from ordered configuration sources.
 *
 * The first source containing a valid warm-up field wins for that field. This
 * lets renderer-specific overrides win over preset fields, while keeping the
 * CritterType configuration and generic defaults as fallbacks.
 *
 * Supported input field names are:
 *
 * - warmupEnabled
 * - warmupDurationSeconds
 * - warmupStepMs
 * - warmupMaximumSteps
 * - warmupMaximumUpdates
 *
 * @param {...object|null} sources - Ordered configuration sources.
 * @returns {Readonly<object>} Normalised warm-up configuration.
 */
export function resolveWarmupConfiguration(
  ...sources
) {
  const enabled =
    resolveBooleanField({
      sources,
      propertyName:
        "warmupEnabled",
      fallback:
        DEFAULT_WARMUP_CONFIGURATION.enabled
    });

  const durationSeconds =
    resolveNonNegativeNumberField({
      sources,
      propertyName:
        "warmupDurationSeconds",
      fallback:
        DEFAULT_WARMUP_CONFIGURATION.durationSeconds
    });

  const stepMs =
    resolvePositiveNumberField({
      sources,
      propertyName:
        "warmupStepMs",
      fallback:
        DEFAULT_WARMUP_CONFIGURATION.stepMs
    });

  const maximumSteps =
    Math.max(
      0,
      Math.floor(
        resolveNonNegativeNumberField({
          sources,
          propertyName:
            "warmupMaximumSteps",
          fallback:
            DEFAULT_WARMUP_CONFIGURATION.maximumSteps
        })
      )
    );

  const maximumUpdates =
    Math.max(
      0,
      Math.floor(
        resolveNonNegativeNumberField({
          sources,
          propertyName:
            "warmupMaximumUpdates",
          fallback:
            DEFAULT_WARMUP_CONFIGURATION.maximumUpdates
        })
      )
    );

  const durationMs =
    durationSeconds *
    1000;

  const requiredStepCount =
    stepMs >
      0
      ? Math.ceil(
          durationMs /
          stepMs
        )
      : 0;

  const stepCount =
    Math.min(
      requiredStepCount,
      maximumSteps
    );

  return Object.freeze({
    enabled,
    durationSeconds,
    durationMs,
    stepMs,
    maximumSteps,
    maximumUpdates,
    stepCount
  });
}

/**
 * Resolve the number of fixed warm-up steps allowed for this population.
 *
 * warmupMaximumUpdates is a soft total budget across one population. A positive
 * budget lower than the population size still allows one step, so every eligible
 * critter can settle at least once.
 *
 * @param {object} options - Step limit options.
 * @returns {number} Maximum permitted warm-up steps.
 */
function resolveWarmupMaximumStepCount({
  configuration,
  critterCount
}) {
  const configuredStepCount =
    Math.max(
      0,
      Math.floor(
        normaliseNonNegativeNumber(
          configuration?.stepCount,
          0
        )
      )
    );

  if (
    configuredStepCount <=
      0
  ) {
    return 0;
  }

  const maximumUpdates =
    Math.max(
      0,
      Math.floor(
        normaliseNonNegativeNumber(
          configuration?.maximumUpdates,
          0
        )
      )
    );

  if (
    maximumUpdates <=
      0
  ) {
    return configuredStepCount;
  }

  const populationCount =
    Math.max(
      1,
      Math.floor(
        normaliseNonNegativeNumber(
          critterCount,
          0
        )
      )
    );

  const budgetedStepCount =
    Math.max(
      1,
      Math.floor(
        maximumUpdates /
          populationCount
      )
    );

  return Math.min(
    configuredStepCount,
    budgetedStepCount
  );
}

/**
 * Create an empty token movement context for warm-up ticks.
 *
 * Warm-up is intended to settle ambient critters before players see the scene.
 * It should not react to live Token movement, because no token has actually
 * moved during the hidden pre-simulation pass. The returned shape matches the
 * current renderer token movement context closely enough for species behaviour
 * to consume it without special-casing missing fields.
 *
 * @param {number|null} [currentTime=null] - Current timestamp in milliseconds.
 * @returns {Readonly<object>} Empty token movement context.
 */
export function createEmptyWarmupTokenMovementContext(
  currentTime = null
) {
  return createEmptyFrameTokenMovementContext(
    currentTime
  );
}

/**
 * Create the per-step update context supplied to CritterType.updateState().
 *
 * The context intentionally resembles the normal animation update context, but
 * includes warmup/render flags so species behaviour can opt out of live-only
 * behaviour later. The context is plain data only. It does not contain Foundry
 * documents or PIXI display objects.
 *
 * @param {object} options - Normalised warm-up options plus step values.
 * @returns {Readonly<object>} Warm-up update context.
 */
function createWarmupUpdateContext(
  options
) {
  const currentTime =
    normaliseCurrentTime(
      options.currentTime
    );

  const sharedPopulationState =
    options.sharedPopulationState ??
    options.runtime?.sharedPopulationState ??
    null;

  const tokenMovementContext =
    createEmptyWarmupTokenMovementContext(
      currentTime
    );

  const population =
    options.population ??
    null;

  const environment =
    resolvePopulationEnvironmentReference(
      options,
      population
    );

  const services =
    resolvePopulationServicesReference(
      options,
      population
    );

  const frame =
    new AmbientCrittersFrame({
      runtime:
        options.runtime,

      population,
      environment,
      services,

      preset:
        options.preset,

      frames:
        null,

      sceneRect:
        options.sceneRect,

      deltaMS:
        normaliseNonNegativeNumber(
          options.deltaMS,
          0
        ),

      currentTime,
      tokenMovementContext,
      lightSources:
        options.lightSources,

      warmup:
        true,

      render:
        false,

      animateSprites:
        false
    });

  const critterTypeContextBase =
    createCritterTypeUpdateContextBase({
      runtime:
        options.runtime,
      population,
      preset:
        options.preset,
      frame,
      sharedPopulationState,
      resolveCritterObservation: options.resolveCritterObservation,
      perceptionCritters: options.perceptionCritters
    });

  return Object.freeze({
    runtime:
      options.runtime,

    population,

    environment,

    services,

    frame,

    critterTypeContextBase,

    preset:
      options.preset,

    sceneRect:
      frame.sceneRect,

    deltaMS:
      frame.deltaMS,

    deltaSeconds:
      frame.deltaSeconds,

    tokenMovementContext:
      frame.tokenMovementContext,

    lightSources:
      frame.lightSources,

    frames:
      frame.frames,

    currentTime:
      frame.currentTime,

    sharedPopulationState,

    trails:
      Array.isArray(
        sharedPopulationState?.trails
      )
        ? sharedPopulationState.trails
        : Array.isArray(
            options.trails
          )
          ? options.trails
          : [],

    warmup:
      frame.warmup,

    render:
      frame.render,

    animateSprites:
      frame.animateSprites
  });
}

/**
 * Update every eligible critter once for one warm-up step.
 *
 * This function deliberately limits warm-up to CritterType.updateState() plus
 * shared post-update containment. It does not call render helpers, texture
 * refresh, lifecycle death visuals, hit reaction, viewport visibility,
 * squashing, statistics, or debug overlay code.
 *
 * @param {object} options - Update options.
 */
function* updateWarmupCritters({
  critterType,
  critters,
  warmupContext
}) {
  for (const critter of critters) {
    yield;
    if (
      isWarmupCritterEligible(
        critter
      ) !==
      true
    ) {
      continue;
    }

    if (
      shouldSkipCritterBehaviourForTimeSensitivity(
        critter
      )
    ) {
      continue;
    }

    if (
      critter.timeSensitivityActive !==
        false
    ) {
      updateWarmupCritterMotivation({
        critter,
        critterType,
        warmupContext
      });
    }

    const updateContext =
      createCritterTypeUpdateContext({
        critter,
        preset:
          warmupContext.preset,
        frame:
          warmupContext.frame,
        contextBase:
          warmupContext.critterTypeContextBase
      });

    const previousPosition =
      captureCritterPosition(
        critter
      );

    critterType.updateState(
      critter,
      updateContext
    );

    if (
      typeof critterType.enforceRegionRestrictionContainment ===
        "function"
    ) {
      critterType.enforceRegionRestrictionContainment(
        critter,
        updateContext,
        {
          previousPosition
        }
      );
    } else {
      enforceCritterRegionRestrictionContainment({
        critter,
        context:
          updateContext,
        previousPosition
      });
    }
  }
}

function captureCritterPosition(
  critter
) {
  const x =
    Number(
      critter?.x
    );

  const y =
    Number(
      critter?.y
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

/**
 * Let critter types clear hidden-simulation-only transient state once warm-up
 * has finished but before sprites are attached.
 *
 * @param {object} options - Finalisation options.
 */
function* finaliseWarmupCritters({
  critterType,
  critters,
  warmupContext,
  startTime,
  simulatedMs,
  stepCount,
  resumeTime
}) {
  if (
    !warmupContext ||
    typeof critterType?.finaliseWarmupState !==
      "function"
  ) {
    return;
  }

  for (const critter of critters) {
    yield;
    if (
      isWarmupCritterEligible(
        critter
      ) !==
      true
    ) {
      continue;
    }

    if (
      shouldSkipCritterBehaviourForTimeSensitivity(
        critter
      )
    ) {
      continue;
    }

    const updateContext =
      createCritterTypeUpdateContext({
        critter,
        preset:
          warmupContext.preset,
        frame:
          warmupContext.frame,
        contextBase:
          warmupContext.critterTypeContextBase
      });

    critterType.finaliseWarmupState(
      critter,
      updateContext,
      Object.freeze({
        startTime,
        simulatedMs,
        stepCount,
        finalTime:
          warmupContext.currentTime,
        resumeTime: normaliseWarmupResumeTime(resumeTime)
      })
    );
  }
}

/**
 * Keep hidden warm-up behaviour aligned with the live animation step.
 *
 * @param {object} options - Motivation update options.
 */
function updateWarmupCritterMotivation({
  critter,
  critterType,
  warmupContext
}) {
  const frame =
    warmupContext.frame;

  const motivationConfiguration =
    critter?.motivationConfiguration ??
    warmupContext.preset?.motivation ??
    critterType?.configuration?.motivation;

  updateCritterMotivationState(
    critter,
    {
      configuration:
        motivationConfiguration,

      deltaSeconds:
        frame.deltaSeconds,

      currentTime:
        frame.currentTime
    }
  );

  critter.motivationDecisions =
    createCritterMotivationDecisionSnapshot(
      critter,
      {
        configuration:
          motivationConfiguration,

        currentTime:
          frame.currentTime
      }
    );
}

/**
 * Collect warm-up perception cooperatively before building a complete frame.
 *
 * Runtime creation normally inserts the fresh population into runtime.critters
 * before warm-up begins. The explicit warm-up batch is still included here so
 * pre-simulation remains useful for tests, diagnostics, and transitional
 * creation flows that build critters before publishing the runtime array.
 *
 * @param {object} options - Warm-up perception sources.
 * @yields {undefined} A scheduling boundary before each source candidate.
 * @returns {Generator<undefined, object[], unknown>} Deduplicated observations.
 */
function* resolveWarmupPerceptionCrittersSteps({
  options,
  population
}) {
  const out = [];
  const seenObjects = new Set();
  const seenIds = new Set();

  yield* appendWarmupPerceptionCrittersSteps(
    out,
    seenObjects,
    seenIds,
    options.runtime?.critters,
    options.resolveCritterObservation
  );

  yield* appendWarmupPerceptionCrittersSteps(
    out,
    seenObjects,
    seenIds,
    population?.critters,
    options.resolveCritterObservation
  );

  yield* appendWarmupPerceptionCrittersSteps(
    out,
    seenObjects,
    seenIds,
    options.critters,
    options.resolveCritterObservation
  );

  return out;
}

/** Keep observations stable across hidden steps without mutating committed prey. */
function createWarmupCritterObservationResolver(critters) {
  const owned = new Set(critters), ownedIds = new Set(critters.map(critter => critter?.id));
  const observations = new WeakMap();
  return critter => {
    if (!critter || typeof critter !== "object" || Array.isArray(critter)) return null;
    if (owned.has(critter)) return critter;
    // A replaced slot may still be retained for rollback under the same ID.
    if (typeof critter.id === "string" && ownedIds.has(critter.id)) return null;
    let observation = observations.get(critter);
    if (!observation) {
      observation = {...critter};
      if (critter.sprite) observation.sprite = {visible: critter.sprite.visible, alpha: critter.sprite.alpha,
        width: critter.sprite.width, height: critter.sprite.height};
      observations.set(critter, observation);
    }
    return observation;
  };
}

/**
 * Append usable critter objects while preserving stable first-seen order.
 *
 * @param {object[]} out - Output collection.
 * @param {Set<object>} seenObjects - Seen object references.
 * @param {Set<string>} seenIds - Seen stable ids.
 * @param {unknown} candidates - Candidate critter array.
 * @param {Function} resolveCritterObservation - Private warmup observation resolver.
 * @yields {undefined} A scheduling boundary before each atomic observation copy.
 */
function* appendWarmupPerceptionCrittersSteps(
  out,
  seenObjects,
  seenIds,
  candidates,
  resolveCritterObservation
) {
  if (
    !Array.isArray(
      candidates
    )
  ) {
    return;
  }

  for (const candidate of candidates) {
    // Copying a foreign observation is atomic; collection preparation is not.
    yield;
    const critter = resolveCritterObservation ? resolveCritterObservation(candidate) : candidate;
    if (
      !critter ||
      typeof critter !==
        "object" ||
      Array.isArray(
        critter
      )
    ) {
      continue;
    }

    if (
      seenObjects.has(
        critter
      )
    ) {
      continue;
    }

    const id =
      typeof critter.id ===
        "string" &&
      critter.id.trim().length >
        0
        ? critter.id.trim()
        : null;

    if (
      id &&
      seenIds.has(
        id
      )
    ) {
      continue;
    }

    seenObjects.add(
      critter
    );

    if (id) {
      seenIds.add(
        id
      );
    }

    out.push(
      critter
    );
  }
}

/**
 * Determine whether one critter should be updated during warm-up.
 *
 * Dead, squashing-pending, or malformed critters are skipped. This mirrors the
 * idea that warm-up is only for settling living ambient movement and should not
 * progress visual death or squashing systems.
 *
 * @param {unknown} critter - Candidate critter state.
 * @returns {boolean} True when warm-up should update it.
 */
function isWarmupCritterEligible(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return false;
  }

  if (
    critter.squashPending ===
      true ||
    critter.deathRecord
  ) {
    return false;
  }

  const lifecycleState =
    typeof critter.lifecycleState ===
      "string"
      ? critter.lifecycleState
      : null;

  if (
    lifecycleState &&
    lifecycleState !==
      "alive"
  ) {
    return false;
  }

  return Number.isFinite(
    Number(
      critter.x
    )
  ) &&
    Number.isFinite(
      Number(
        critter.y
      )
    ) &&
    Number.isFinite(
      Number(
        critter.rotation
      )
    );
}

/**
 * Normalise user-supplied warm-up options to predictable plain values.
 *
 * @param {object} options - Candidate warm-up options.
 * @returns {Readonly<object>} Normalised options.
 */
function normaliseWarmupOptions(
  options
) {
  if (
    !options ||
    typeof options !==
      "object" ||
    Array.isArray(
      options
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Warm-up options must be an object.`
    );
  }

  const runtime =
    options.runtime ??
    null;

  const preset =
    options.preset ??
    runtime?.activePreset ??
    null;

  const critterType =
    options.critterType ??
    preset?.critterType ??
    null;

  const critters =
    Array.isArray(
      options.critters
    )
      ? options.critters
      : Array.isArray(
          runtime?.critters
        )
        ? runtime.critters
        : [];

  const population =
    options.population ??
    null;

  return Object.freeze({
    runtime,
    preset,
    critterType,
    critters,
    population,
    environment:
      resolvePopulationEnvironmentReference(
        options,
        population
      ),
    services:
      resolvePopulationServicesReference(
        options,
        population
      ),
    sceneRect:
      options.sceneRect ??
      options.bounds ??
      options.sceneBounds ??
      runtime?.sceneRect ??
      null,
    sharedPopulationState:
      options.sharedPopulationState ??
      runtime?.sharedPopulationState ??
      null,
    trails:
      options.trails ??
      runtime?.trails ??
      null,
    lightSources:
      options.lightSources ??
      options.lights ??
      null,
    warmupConfiguration:
      options.warmupConfiguration ??
      null,
    currentTime:
      options.currentTime ??
      null,
    resumeTime:
      options.resumeTime ??
      null
  });
}


/**
 * Resolve the real timestamp at which live simulation resumes after
 * hidden warm-up. Simulated warm-up time can be minutes ahead of wall-clock
 * time, so species must not carry those future absolute timestamps into the
 * first visible frame.
 *
 * @param {unknown} value - Optional explicit resume timestamp for tests.
 * @returns {number} Live resume timestamp in milliseconds.
 */
function normaliseWarmupResumeTime(
  value
) {
  if (value === null || value === undefined) return Date.now();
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
 * Create an immutable result summary for diagnostics.
 *
 * @param {object} values - Result values.
 * @returns {Readonly<object>} Warm-up result.
 */
function createWarmupResult({
  enabled,
  skipped,
  reason,
  configuration,
  simulatedMs = 0,
  stepCount = 0
}) {
  return Object.freeze({
    enabled:
      Boolean(
        enabled
      ),

    skipped:
      Boolean(
        skipped
      ),

    reason:
      typeof reason ===
        "string"
        ? reason
        : "unknown",

    simulatedMs:
      normaliseNonNegativeNumber(
        simulatedMs,
        0
      ),

    simulatedSeconds:
      normaliseNonNegativeNumber(
        simulatedMs,
        0
      ) /
      1000,

    stepCount:
      Math.max(
        0,
        Math.floor(
          normaliseNonNegativeNumber(
            stepCount,
            0
          )
        )
      ),

    configuration
  });
}

/**
 * Resolve the first boolean field from ordered sources.
 *
 * @param {object} options - Field options.
 * @returns {boolean} Boolean value.
 */
function resolveBooleanField({
  sources,
  propertyName,
  fallback
}) {
  for (const source of sources) {
    if (
      !source ||
      typeof source !==
        "object"
    ) {
      continue;
    }

    if (
      typeof source[propertyName] ===
        "boolean"
    ) {
      return source[propertyName];
    }
  }

  return Boolean(
    fallback
  );
}

/**
 * Resolve the first positive finite number field from ordered sources.
 *
 * @param {object} options - Field options.
 * @returns {number} Positive finite value.
 */
function resolvePositiveNumberField({
  sources,
  propertyName,
  fallback
}) {
  for (const source of sources) {
    if (
      !source ||
      typeof source !==
        "object"
    ) {
      continue;
    }

    const numericValue =
      Number(
        source[propertyName]
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >
        0
    ) {
      return numericValue;
    }
  }

  return Math.max(
    Number(
      fallback
    ) ||
      1,
    Number.MIN_VALUE
  );
}

/**
 * Resolve the first non-negative finite number field from ordered sources.
 *
 * @param {object} options - Field options.
 * @returns {number} Non-negative finite value.
 */
function resolveNonNegativeNumberField({
  sources,
  propertyName,
  fallback
}) {
  for (const source of sources) {
    if (
      !source ||
      typeof source !==
        "object"
    ) {
      continue;
    }

    const numericValue =
      Number(
        source[propertyName]
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >=
        0
    ) {
      return numericValue;
    }
  }

  return Math.max(
    Number(
      fallback
    ) ||
      0,
    0
  );
}

/**
 * Normalise elapsed time or timestamps.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Resolve a safe current timestamp in milliseconds.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Timestamp.
 */
function normaliseCurrentTime(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    )
  ) {
    return numericValue;
  }

  const performanceNow =
    Number(
      globalThis.performance?.now?.()
    );

  if (
    Number.isFinite(
      performanceNow
    )
  ) {
    return performanceNow;
  }

  return Date.now();
}
