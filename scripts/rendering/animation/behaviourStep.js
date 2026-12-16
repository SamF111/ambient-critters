// scripts/rendering/animation/behaviourStep.js

import {beginLiveCritterQueries} from "../../spatial/liveCritterQueries.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {createBackgroundWorkBudget, MAXIMUM_BACKGROUND_CATCHUP_MS} from "./backgroundWorkBudget.js";
import {resetCritterMovementDebtLimit, HIDDEN_MOVEMENT_DEBT_MS, MINIMUM_VISIBLE_MOVEMENT_DEBT_MS} from "./movementDebt.js";

import {
  getCritterTypeForPreset
} from "../../critters/registry/critterPresetRegistry.js";

import {
  enforceCritterRegionRestrictionContainment
} from "../../critters/base/CritterType.js";

import {
  resolveAmbientCrittersFrame
} from "../../runtime/frame/AmbientCrittersFrame.js";

import {
  normaliseElapsedTime
} from "./numberUtils.js";

import {
  createCritterTypeUpdateContext,
  createCritterTypeUpdateContextBase
} from "./critterTypeContext.js";

import {
  isCritterAliveForSimulation
} from "./lifecycleState.js";

import {
  updateCritterMotivationState
} from "../../critterState/critterMotivation.js";

import {
  createCritterMotivationDecisionSnapshot
} from "../../critterState/critterMotivationDecisions.js";

import {
  resolveCritterPreset
} from "../renderer/critter/presetFrames.js";

import {
  isUsableCritter
} from "./validation.js";

import {
  resolveCritterSimulationSchedule
} from "./viewportState.js";

import {
  captureCritterAuthoritativePose,
  recordCritterRenderPoseTransition,
  resetCritterRenderPoseState
} from "./renderPoseState.js";

import {
  shouldSkipCritterBehaviourForTimeSensitivity
} from "../../time/timeSensitivityRuntime.js";

import {
  getCritterWebCaptureService
} from "../../integrations/dynamicWebs/CritterWebCaptureService.js";

import {
  readRuntimeProfilerTime,
  recordRuntimeProfilerMovementCritterUpdate,
  recordRuntimeProfilerMovementPopulation,
  recordRuntimeProfilerMovementSharedCost
} from "../../diagnostics/runtimeProfiler.js";

/**
 * Purpose
 *
 * This module owns fixed-step delegation from the animation loop into the
 * registered CritterType.updateState() hook. It applies lifecycle, viewed-level,
 * and generic simulation-LOD scheduling before species behaviour. Population-
 * owned frame and context facts are resolved once per distinct fixed-step delta
 * and preset, then reused across every matching critter.
 */

const OFFSCREEN_UPDATE_FPS = 2;
const OFFSCREEN_STEP_MS = 1000 / OFFSCREEN_UPDATE_FPS;
const BACKGROUND_STEP_EPSILON_MS = 0.001;

const NULL_PRESET_CACHE_KEY =
  Object.freeze({});

const critterSimulationScheduleByReference =
  new WeakMap();

/**
 * Advance one fixed living simulation step for the complete runtime.
 *
 * DEAD_HOLD and FADING critters do not call movement, trail, critter-type
 * behaviour, or hit-reaction logic. Level-hidden populations, XY-offscreen
 * living critters, and critters hidden by the current user's vision are
 * throttled by accumulating elapsed time and then running a larger fixed
 * behaviour step.
 *
 * @param {object} options - Behaviour step values.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @param {object} options.frame - Fixed-step frame context.
 */
export function updateCritterBehaviourStep({
  runtime,
  frame,
  profilerFrame = null,
  backgroundClock,
  carryCadenceAllowance = false
}) {
  const baseFrame =
    resolveAmbientCrittersFrame(
      frame
    );

  if (!baseFrame) {
    return;
  }

  const populations =
    collectRuntimePopulations(
      runtime
    );

  const webCaptureService =
    getCritterWebCaptureService(
      runtime
    );

  const webBeginStepStartedAt =
    profilerFrame
      ? readRuntimeProfilerTime()
      : 0;

  webCaptureService?.beginStep({
    currentTime:
      baseFrame.currentTime,
    populations
  });

  if (profilerFrame) {
    recordRuntimeProfilerMovementSharedCost(
      profilerFrame,
      "webBeginStep",
      readRuntimeProfilerTime() -
        webBeginStepStartedAt
    );
  }

  const backgroundBudget = createBackgroundWorkBudget(runtime, backgroundClock, {carryCadenceAllowance});
  const populationOffset = backgroundBudget.state.populationOffset % Math.max(1, populations.length);
  const steps = [];
  for (let index = 0; index < populations.length; index++) {
    const population = populations[(populationOffset + index) % populations.length];
    const critters = Array.isArray(population?.critters) ? population.critters : [];
    if (!critters.length) continue;
    steps.push(preparePopulationBehaviourStep({population, critters, profilerFrame, backgroundBudget}));
  }
  backgroundBudget.reserveHiddenWork = steps.some(step => step.hasHiddenWork);
  const critterQueries = beginLiveCritterQueries([
    runtime?.critters, ...populations.map(population => population?.critters)
  ]);
  try {
    // All visible populations receive their pass before hidden work anywhere.
    // High Density retains its original single-pass ordering and allowance.
    for (const phase of backgroundBudget.unrestricted ? ["all"] : ["visible", "hidden"]) {
      backgroundBudget.visiblePass = phase === "visible";
      for (const step of steps) updatePopulationBehaviourStep({
        runtime, baseFrame, step, phase, webCaptureService, profilerFrame, backgroundBudget, critterQueries
      });
    }

  } finally {
    critterQueries.close();
    for (const step of steps) if (profilerFrame && step.populationProfile) {
      recordRuntimeProfilerMovementPopulation(profilerFrame, step.populationProfile);
    }
  }

  if (backgroundBudget.deferred > 0) {
    backgroundBudget.state.populationOffset = (populationOffset + 1) % populations.length;
  }
  runtime.backgroundSimulationBudget = {
    budgetMs: backgroundBudget.budgetMs,
    unrestricted: backgroundBudget.unrestricted,
    spentMs: backgroundBudget.spentMs,
    completed: backgroundBudget.completed,
    deferred: backgroundBudget.deferred,
    visibleCompleted: backgroundBudget.visibleCompleted,
    hiddenCompleted: backgroundBudget.hiddenCompleted,
    visibleDeferred: backgroundBudget.visibleDeferred,
    hiddenDeferred: backgroundBudget.hiddenDeferred,
    maxVisibleServiceAgeMs: backgroundBudget.maxVisibleServiceAgeMs,
    maxHiddenServiceAgeMs: backgroundBudget.maxHiddenServiceAgeMs,
    maxVisiblePendingSimulationMs: backgroundBudget.maxVisiblePendingSimulationMs,
    maxHiddenPendingSimulationMs: backgroundBudget.maxHiddenPendingSimulationMs,
    pendingCritterCount: backgroundBudget.pendingCritterCount,
    maxPendingSimulationMs: backgroundBudget.maxPendingSimulationMs,
    totalPendingSimulationMs: backgroundBudget.totalPendingSimulationMs,
    incomingSimulationMs: backgroundBudget.incomingSimulationMs,
    processedSimulationMs: backgroundBudget.processedSimulationMs,
    discardedSimulationMs: backgroundBudget.discardedSimulationMs,
    discardedCritterCount: backgroundBudget.discardedCritterCount,
    cumulativeIncomingSimulationMs: backgroundBudget.state.incomingSimulationMs,
    cumulativeProcessedSimulationMs: backgroundBudget.state.processedSimulationMs,
    cumulativeDiscardedSimulationMs: backgroundBudget.state.discardedSimulationMs,
    workPasses: backgroundBudget.state.workPasses,
    observedAt: Date.now()
  };
}

/**
 * Advance one population using foreground or background scheduling.
 *
 * @param {object} options - Population update values.
 */
function preparePopulationBehaviourStep({
  population,
  critters,
  profilerFrame = null,
  backgroundBudget
}) {
  const simulationForeground =
    population?.simulationForeground !==
      false &&
    !critters.every(
      (critter) =>
        critter?.populationSimulationForeground ===
          false
    );

  const populationProfile =
    profilerFrame
      ? createMovementPopulationProfile({
          population,
          critters,
          simulationForeground
        })
      : null;

  const visible = [], hidden = [];
  let hasHiddenWork = false;
  if (!backgroundBudget.unrestricted) {
    for (let index = 0; index < critters.length; index++) {
      const critter = critters[index];
      const isVisible = simulationForeground && isCritterForegroundSimulationVisible(critter) &&
        resolveCritterSimulationSchedule(critter)?.tier !== "background";
      (isVisible ? visible : hidden).push(index);
      if (!isVisible && !hasHiddenWork && isCritterAliveForSimulation(critter) &&
          !shouldSkipCritterBehaviourForTimeSensitivity(critter) && isUsableCritter(critter)) hasHiddenWork = true;
    }
  }
  return {population, critters, simulationForeground, populationProfile, resourceCache: new Map(), visible, hidden, hasHiddenWork};
}

function updatePopulationBehaviourStep({
  runtime, baseFrame, step, phase, webCaptureService = null, profilerFrame = null, backgroundBudget, critterQueries
}) {
  const {population, critters, simulationForeground, populationProfile, resourceCache} = step;
  /*
   * Use one per-critter staggered cadence for every background mode.
   *
   * The former level-background path accumulated 500 ms once per
   * population and then released every living critter in one batch. Large
   * populations therefore produced regular movement spikes even though
   * viewport- and vision-hidden critters were already spread across the
   * same interval. Keeping the schedule on each critter preserves elapsed
   * simulation time while removing that population-sized wake-up.
   */
  if (
    Object.prototype.hasOwnProperty.call(
      population,
      "backgroundSimulationElapsedMs"
    )
  ) {
    population.backgroundSimulationElapsedMs =
      0;
  }

  const cursors = phase === "visible" ? backgroundBudget.state.visibleCritterOffsets : backgroundBudget.state.critterOffsets;
  const offset = (cursors.get(population) ?? 0) % critters.length;
  const indices = phase === "all" ? null : step[phase];
  const count = indices ? indices.length : critters.length;
  const start = indices ? Math.max(0, indices.findIndex(index => index >= offset)) : offset;
  let cursorAdvanced = false;
  for (let index = 0; index < count; index++) {
    const critterIndex = indices ? indices[(start + index) % count] : (offset + index) % count;
    const critter =
      critters[
        critterIndex
      ];

    let completedBackgroundUpdate;
    try {
      completedBackgroundUpdate = updateScheduledCritterBehaviour({
        runtime,
        baseFrame,
        population,
        critter,
        critterIndex,
        populationCritterCount:
          critters.length,
        forceBackground:
          !simulationForeground,
        backgroundScheduleMode:
          simulationForeground
            ? "background-critter"
            : "background-population",
        resourceCache,
        webCaptureService,
        profilerFrame,
        populationProfile,
        backgroundBudget
      });
    } finally {
      critterQueries.refresh(critter);
    }

    if (completedBackgroundUpdate && backgroundBudget.exhausted && !cursorAdvanced) {
      cursors.set(population, (critterIndex + 1) % critters.length);
      cursorAdvanced = true;
    }
  }
}

/**
 * Advance one critter in a level-visible population using XY viewport and
 * vision throttling.
 *
 * @param {object} options - Critter update values.
 */
function updateScheduledCritterBehaviour({
runtime,
baseFrame,
population,
critter,
critterIndex = 0,
populationCritterCount = 1,
forceBackground = false,
backgroundScheduleMode =
  "background-critter",
resourceCache,
webCaptureService = null,
profilerFrame = null,
populationProfile = null,
backgroundBudget
}) {
if (!isUsableCritter(critter)) {
  backgroundBudget.state.serviceAges.delete(critter);
  resetCritterMovementDebtLimit(critter);
  resetCritterSimulationSchedule(
    critter
  );

  incrementMovementPopulationProfile(
    populationProfile,
    "skippedUnusable"
  );

  return;
}

if (
  shouldSkipCritterBehaviourForTimeSensitivity(
    critter
  )
) {
  critter.offscreenElapsedMs =
    0;
  backgroundBudget.state.serviceAges.delete(critter);
  resetCritterMovementDebtLimit(critter);

  resetCritterSimulationSchedule(
    critter
  );

  incrementMovementPopulationProfile(
    populationProfile,
    "skippedTimeSensitivity"
  );

  return;
}

if (!isCritterAliveForSimulation(critter)) {
  backgroundBudget.state.serviceAges.delete(critter);
  resetCritterMovementDebtLimit(critter);
  critter.offscreenElapsedMs =
    0;

  resetCritterSimulationSchedule(
    critter
  );

  incrementMovementPopulationProfile(
    populationProfile,
    "skippedLifecycle"
  );

  return;
}

backgroundBudget.recordIncoming(baseFrame.deltaMS, critter);

const selectedSchedule =
  forceBackground ===
    true
    ? null
    : resolveCritterSimulationSchedule(
        critter
      );

const immediateSimulation =
  forceBackground !==
    true &&
  selectedSchedule?.tier ===
    "immediate" &&
  isCritterForegroundSimulationVisible(
    critter
  );

if (immediateSimulation) {
  const critterPreset = resolveCritterPreset(critter);
  backgroundBudget.recordServiceAge(critter, true);
  backgroundBudget.limitMovementDebt(critter, baseFrame.deltaMS, 0, MINIMUM_VISIBLE_MOVEMENT_DEBT_MS);
  resetCritterSimulationSchedule(
    critter
  );

  const accumulatedOffscreenMS =
    normaliseElapsedTime(
      critter.offscreenElapsedMs
    );

  const catchupAllowance = backgroundBudget.unrestricted ? MAXIMUM_BACKGROUND_CATCHUP_MS
    : Math.max(0, MINIMUM_VISIBLE_MOVEMENT_DEBT_MS - baseFrame.deltaMS);
  const catchupMS = Math.min(accumulatedOffscreenMS, catchupAllowance);
  critter.offscreenElapsedMs = accumulatedOffscreenMS - catchupMS;
  backgroundBudget.recordPending(critter.offscreenElapsedMs, true);

  const visibleDeltaMS = baseFrame.deltaMS + catchupMS;

  incrementMovementPopulationProfile(
    populationProfile,
    "foregroundUpdates"
  );

  const resources =
    getPopulationStepResources({
      cache:
        resourceCache,
      runtime,
      population,
      baseFrame,
      preset:
        critterPreset,
      deltaMS:
        visibleDeltaMS,
      profilerFrame,
      scheduleMode:
        "foreground",
      populationProfile
    });

  updateCritterTypeState(
    critter,
    runtime,
    critterPreset,
    resources.frame,
    resources.contextBase,
    {
      profilerFrame,
      scheduleMode:
        "foreground",
      population,
      webCaptureService,
      renderPoseInterpolationEnabled:
        true,
      renderPoseDurationMs:
        visibleDeltaMS
    }
  );
  backgroundBudget.recordProcessed(visibleDeltaMS, critter);

  return;
}

const visibleBackground =
  forceBackground !==
    true &&
  selectedSchedule?.tier ===
    "visible-background" &&
  isCritterForegroundSimulationVisible(
    critter
  );

const scheduledStepMS =
  visibleBackground
    ? normaliseScheduledStepMS(
        selectedSchedule?.intervalMs,
        OFFSCREEN_STEP_MS
      )
    : OFFSCREEN_STEP_MS;
const debtLimitMS = visibleBackground ? Math.max(MINIMUM_VISIBLE_MOVEMENT_DEBT_MS, scheduledStepMS) : HIDDEN_MOVEMENT_DEBT_MS;
backgroundBudget.recordServiceAge(critter, visibleBackground);

/*
 * The existing profiler recognises foreground and background schedule modes.
 * Visible-background is a generic background cadence for profiler accounting
 * while runtime.simulationLodState exposes its distinct live tier counts.
 */
const scheduledMode =
  visibleBackground
    ? "background-critter"
    : backgroundScheduleMode;

const scheduledUpdateDue =
  advanceCritterSimulationSchedule({
    critter,
    elapsedMS:
      baseFrame.deltaMS,
    stepMS:
      scheduledStepMS,
    critterIndex,
    populationCritterCount
  });
backgroundBudget.limitMovementDebt(critter, baseFrame.deltaMS, baseFrame.deltaMS, debtLimitMS);

if (!scheduledUpdateDue) {
  incrementMovementPopulationProfile(
    populationProfile,
    "throttledCritters"
  );

  return;
}

if (backgroundBudget.exhausted) {
  // The due flag and accrued delta survive; skipping must not reset cadence.
  backgroundBudget.deferred += 1;
  backgroundBudget[visibleBackground ? "visibleDeferred" : "hiddenDeferred"] += 1;
  backgroundBudget.recordPending(normaliseElapsedTime(critter.offscreenElapsedMs), visibleBackground);
  incrementMovementPopulationProfile(populationProfile, "throttledCritters");
  return;
}
// Deferred critters need cadence/debt accounting, not behaviour resources.
const critterPreset = resolveCritterPreset(critter);
const workStartedAt = backgroundBudget.now();
const accumulatedMS = normaliseElapsedTime(critter.offscreenElapsedMs);
// Never turn a long deferral into one giant movement step or a catch-up loop.
const catchupAllowance = backgroundBudget.unrestricted ? MAXIMUM_BACKGROUND_CATCHUP_MS
  : Math.min(MAXIMUM_BACKGROUND_CATCHUP_MS, debtLimitMS + baseFrame.deltaMS);
const scheduledDeltaMS = Math.min(accumulatedMS, catchupAllowance);
critter.offscreenElapsedMs = Math.max(0, accumulatedMS - scheduledDeltaMS);
const schedule = critterSimulationScheduleByReference.get(critter);
schedule.pending = critter.offscreenElapsedMs > BACKGROUND_STEP_EPSILON_MS;
backgroundBudget.recordPending(critter.offscreenElapsedMs, visibleBackground);

incrementMovementPopulationProfile(
  populationProfile,
  visibleBackground
    ? "visibleBackgroundUpdates"
    : scheduledMode ===
        "background-population"
      ? "backgroundPopulationUpdates"
      : "backgroundCritterUpdates"
);

const resources =
  getPopulationStepResources({
    cache:
      resourceCache,
    runtime,
    population,
    baseFrame,
    preset:
      critterPreset,
    deltaMS:
      scheduledDeltaMS,
    profilerFrame,
    scheduleMode:
      scheduledMode,
    populationProfile
  });

updateCritterTypeState(
  critter,
  runtime,
  critterPreset,
  resources.frame,
  resources.contextBase,
  {
    profilerFrame,
    scheduleMode:
      scheduledMode,
    population,
    webCaptureService,
    renderPoseInterpolationEnabled:
      visibleBackground,
    renderPoseDurationMs:
      visibleBackground
        ? scheduledStepMS
        : 0
  }
);
backgroundBudget.recordProcessed(scheduledDeltaMS, critter);
backgroundBudget.record(workStartedAt, visibleBackground);
return true;
}



/**
 * Advance one critter's generic scheduled-simulation countdown.
 *
 * Cadence changes retain accrued time; the caller separately bounds stale
 * movement replay in Adaptive mode without altering countdown phase.
 *
 * @param {object} options - Schedule values.
 * @returns {boolean} True when one scheduled update is due.
 */
function advanceCritterSimulationSchedule({
critter,
elapsedMS,
stepMS,
critterIndex,
populationCritterCount
}) {
const safeElapsedMS =
  normaliseElapsedTime(
    elapsedMS
  );

const safeStepMS =
  normaliseScheduledStepMS(
    stepMS,
    OFFSCREEN_STEP_MS
  );

const accumulatedBeforeMS =
  normaliseElapsedTime(
    critter?.offscreenElapsedMs
  );

critter.offscreenElapsedMs =
  accumulatedBeforeMS +
  safeElapsedMS;

let schedule =
  critterSimulationScheduleByReference.get(
    critter
  );

if (
  !schedule ||
  schedule.stepMS !==
    safeStepMS
) {
  // Initial staggering is needed only when entering or changing cadence.
  const initialDelayMS = resolveInitialCritterSimulationDelayMS({
    critterIndex, populationCritterCount, stepMS: safeStepMS
  });
  schedule = {
    pending: schedule?.pending === true,
    stepMS:
      safeStepMS,
    remainingMS:
      Math.max(
        0,
        normaliseElapsedTime(
          initialDelayMS
        ) -
        accumulatedBeforeMS
      )
  };

  critterSimulationScheduleByReference.set(
    critter,
    schedule
  );
}

const nextRemainingMS =
  normaliseElapsedTime(
    schedule.remainingMS
  ) -
  safeElapsedMS;

if (
  nextRemainingMS >
    BACKGROUND_STEP_EPSILON_MS
) {
  schedule.remainingMS =
    nextRemainingMS;

  return schedule.pending === true;
}

const overshootMS =
  Math.max(
    0,
    -nextRemainingMS
  );

const phaseRemainderMS =
  overshootMS %
  safeStepMS;

schedule.remainingMS =
  phaseRemainderMS <=
    BACKGROUND_STEP_EPSILON_MS
    ? safeStepMS
    : safeStepMS -
      phaseRemainderMS;

schedule.pending = true;

return true;
}

/** Remove one critter's current scheduled-simulation countdown. */
function resetCritterSimulationSchedule(
critter
) {
if (
  critter &&
  typeof critter ===
    "object"
) {
  critterSimulationScheduleByReference.delete(
    critter
  );
}
}

/**
 * Resolve an evenly distributed first update delay for one cadence.
 *
 * @param {object} options - Population position and cadence values.
 * @returns {number} Initial delay in milliseconds.
 */
function resolveInitialCritterSimulationDelayMS({
critterIndex,
populationCritterCount,
stepMS
}) {
const safeStepMS =
  normaliseScheduledStepMS(
    stepMS,
    OFFSCREEN_STEP_MS
  );

const count =
  Number(
    populationCritterCount
  );

if (
  !Number.isInteger(
    count
  ) ||
  count <=
    1
) {
  return safeStepMS;
}

const rawIndex =
  Number(
    critterIndex
  );

const index =
  Number.isInteger(
    rawIndex
  )
    ? Math.min(
        count -
          1,
        Math.max(
          0,
          rawIndex
        )
      )
    : 0;

return (
  index +
  0.5
) /
  count *
  safeStepMS;
}

/** @returns {number} Positive finite cadence interval. */
function normaliseScheduledStepMS(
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
  numericValue >
    0
) {
  return numericValue;
}

return fallback;
}

/**
 * Determine whether one critter is eligible for visible simulation tiers.
 *
 * Level visibility is handled at the population layer. The simulation-LOD
 * owner selects either immediate or visible-background cadence; this helper
 * retains the fail-open visibility guards used for newly created critters.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @returns {boolean} True when visible scheduling may apply.
 */
function isCritterForegroundSimulationVisible(
critter
) {
return (
  critter?.viewportVisible ===
    true &&
  critter?.renderLodVisible !==
    false &&
  critter?.visibleByVision !==
    false
);
}

/**
 * Return one frame/context pair for a population, preset, and elapsed time.
 *
 * Most visible critters share the same preset and 33.3 ms delta, so this cache
 * normally creates one AmbientCrittersFrame and one context base for the whole
 * population rather than one of each per critter.
 *
 * @param {object} options - Resource values.
 * @returns {Readonly<object>} Frame and context base.
 */
function getPopulationStepResources({
cache,
runtime,
population,
baseFrame,
preset,
deltaMS,
profilerFrame = null,
scheduleMode = "foreground",
populationProfile = null
}) {
const presetKey =
  preset ??
  NULL_PRESET_CACHE_KEY;

let resourcesByDelta =
  cache.get(
    presetKey
  );

if (!resourcesByDelta) {
  resourcesByDelta =
    new Map();

  cache.set(
    presetKey,
    resourcesByDelta
  );
}

const safeDeltaMS =
  normaliseElapsedTime(
    deltaMS
  );

const cached =
  resourcesByDelta.get(
    safeDeltaMS
  );

if (cached) {
  return cached;
}

const resourcePreparationStartedAt =
  profilerFrame
    ? readRuntimeProfilerTime()
    : 0;

const frame =
  createPopulationStepFrame({
    population,
    baseFrame,
    preset,
    deltaMS:
      safeDeltaMS
  });

const contextBase =
  createCritterTypeUpdateContextBase({
    runtime,
    population,
    preset,
    frame,
    ecologyPreparationScope: cache,
    simulationPreparationScope: baseFrame
  });

if (profilerFrame) {
  incrementMovementPopulationProfile(
    populationProfile,
    "resourceBuilds"
  );

  recordRuntimeProfilerMovementSharedCost(
    profilerFrame,
    "resourcePreparation",
    readRuntimeProfilerTime() -
      resourcePreparationStartedAt,
    {
      populationId:
        resolveMovementPopulationId(
          population
        ),
      typeId:
        resolveMovementTypeId({
          preset,
          population
        }),
      scheduleMode
    }
  );
}

const resources =
  Object.freeze({
    frame,
    contextBase
  });

resourcesByDelta.set(
  safeDeltaMS,
  resources
);

return resources;
}

/**
 * Create a population-scoped fixed-step frame through the population owner.
 *
 * @param {object} options - Frame values.
 * @returns {object} Population-scoped frame.
 */
function createPopulationStepFrame({
population,
baseFrame,
preset,
deltaMS
}) {
const overrides = {
  preset:
    preset ??
    population?.preset ??
    baseFrame.preset,
  deltaMS
};

return population.createFrame(
  baseFrame,
  overrides
);
}

/**
 * Delegate one living simulation step to the registered critter type.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} preset - Critter preset.
 * @param {object} frame - Per-update frame context.
 * @param {object} contextBase - Reusable population context base.
 */
function updateCritterTypeState(
critter,
runtime,
preset,
frame,
contextBase,
options = {}
) {
const profilerFrame =
  options?.profilerFrame ??
  null;

const scheduleMode =
  options?.scheduleMode ??
  "foreground";

const renderPoseInterpolationEnabled =
  options?.renderPoseInterpolationEnabled ===
    true;

const previousRenderPose =
  renderPoseInterpolationEnabled
    ? captureCritterAuthoritativePose(
        critter
      )
    : null;

const updateStartedAt =
  profilerFrame
    ? readRuntimeProfilerTime()
    : 0;

const profilerPhases =
  profilerFrame
    ? Object.create(
        null
      )
    : null;

let speciesProfilerPhases =
  null;

let speciesProfilerDetails =
  null;

let speciesProfilerCounters =
  null;

let speciesProfilerDiagnostics =
  null;

let speciesProfiler =
  null;

let critterType =
  critter.critterType;

let resolvedTypeId =
  resolveMovementTypeId({
    critter,
    preset,
    critterType
  });

try {
  if (
    !critterType ||
    typeof critterType.updateState !==
      "function"
  ) {
    try {
      critterType =
        getCritterTypeForPreset(
          preset
        );

      critter.critterType =
        critterType;

      resolvedTypeId =
        resolveMovementTypeId({
          critter,
          preset,
          critterType
        });
    } catch (error) {
      reportDiagnostic({
        code:
          "rendering.behaviour.critter-type-resolution-failed",
        severity:
          "warn",
        message:
          `Critter type could not be resolved for "${String(critter.id)}".`,
        context: {
          critterId:
            critter?.id ?? null,
          presetId:
            preset?.id ?? null,
          typeId:
            preset?.typeId ?? null
        },
        nextAction:
          "Check the critter preset/type registry; this critter will skip behaviour updates until its type resolves.",
        error
      });

      return;
    }
  }

  // The sampled profiler is a generic optional capability, including for
  // registered custom types. Normal gameplay never constructs this facade.
  if (profilerFrame) {
    speciesProfilerPhases =
      Object.create(
        null
      );

    speciesProfilerDetails =
      Object.create(
        null
      );

    speciesProfilerCounters =
      Object.create(
        null
      );

    speciesProfilerDiagnostics =
      [];

    speciesProfiler =
      createSpeciesProfiler(
        speciesProfilerPhases,
        speciesProfilerDetails,
        speciesProfilerCounters,
        speciesProfilerDiagnostics
      );
  }

  let movementPhaseStartedAt =
    profilerFrame
      ? readRuntimeProfilerTime()
      : 0;

  const updateContext =
    createCritterTypeUpdateContext({
      runtime,
      preset,
      frame,
      critter,
      contextBase,
      speciesProfiler
    });

  movementPhaseStartedAt =
    recordMovementCritterPhase({
      profilerFrame,
      phases:
        profilerPhases,
      phaseName:
        "contextCreation",
      startedAt:
        movementPhaseStartedAt
    });

  const webCaptureService =
    options?.webCaptureService ??
    getCritterWebCaptureService(
      runtime
    );

  const webUpdateConsumed =
    webCaptureService?.beforeCritterUpdate({
      critter,
      currentTime:
        frame.currentTime
    }) ===
      true;

  movementPhaseStartedAt =
    recordMovementCritterPhase({
      profilerFrame,
      phases:
        profilerPhases,
      phaseName:
        "webBefore",
      startedAt:
        movementPhaseStartedAt
    });

  if (webUpdateConsumed) {
    return;
  }

  const motivationConfiguration =
    critter?.motivationConfiguration ??
    preset?.motivation ??
    critterType?.configuration?.motivation;

  if (
    critter.timeSensitivityActive !==
      false
  ) {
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

  movementPhaseStartedAt =
    recordMovementCritterPhase({
      profilerFrame,
      phases:
        profilerPhases,
      phaseName:
        "motivation",
      startedAt:
        movementPhaseStartedAt
    });

  const previousPosition =
    captureCritterPosition(
      critter
    );

  critterType.updateState(
    critter,
    updateContext
  );

  movementPhaseStartedAt =
    recordMovementCritterPhase({
      profilerFrame,
      phases:
        profilerPhases,
      phaseName:
        "speciesUpdate",
      startedAt:
        movementPhaseStartedAt
    });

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

  movementPhaseStartedAt =
    recordMovementCritterPhase({
      profilerFrame,
      phases:
        profilerPhases,
      phaseName:
        "containment",
      startedAt:
        movementPhaseStartedAt
    });

  webCaptureService?.afterCritterUpdate({
    critter,
    previousPosition,
    currentTime:
      frame.currentTime,
    profilerFrame,
    movementCallRecorded:
      normaliseRecordedMovementCallCount(
        speciesProfilerCounters?.movementCalls
      ) >
        0
  });

  movementPhaseStartedAt =
    recordMovementCritterPhase({
      profilerFrame,
      phases:
        profilerPhases,
      phaseName:
        "webAfter",
      startedAt:
        movementPhaseStartedAt
    });

  void movementPhaseStartedAt;
} catch (error) {
  reportDiagnostic({
    code:
      "rendering.behaviour.update-failed",
    severity:
      "warn",
    message:
      `Critter behaviour update failed for "${String(critter.id)}".`,
    context: {
      critterId:
        critter?.id ?? null,
      presetId:
        preset?.id ?? null,
      typeId:
        preset?.typeId ??
        critter?.typeId ??
        null
    },
    nextAction:
      "Inspect the critter type updateState implementation and the original error stack.",
    error
  });
} finally {
  if (renderPoseInterpolationEnabled) {
    recordCritterRenderPoseTransition({
      critter,
      previousPose:
        previousRenderPose,
      currentTime:
        frame?.currentTime,
      durationMs:
        options?.renderPoseDurationMs,
      enabled:
        true
    });
  } else {
    resetCritterRenderPoseState(
      critter
    );
  }

  if (profilerFrame) {
    recordRuntimeProfilerMovementCritterUpdate(
      profilerFrame,
      {
        critterId:
          critter?.id,
        typeId:
          resolvedTypeId,
        populationId:
          resolveMovementPopulationId(
            options?.population ??
            frame?.population ??
            contextBase?.population
          ),
        scheduleMode,
        totalMs:
          readRuntimeProfilerTime() -
          updateStartedAt,
        phases:
          profilerPhases,
        speciesPhases:
          speciesProfilerPhases,
        speciesDetails:
          speciesProfilerDetails,
        speciesCounters:
          speciesProfilerCounters,
        speciesDiagnostics:
          speciesProfilerDiagnostics
      }
    );
  }
}
}

function normaliseRecordedMovementCallCount(
value
) {
const number =
  Number(
    value
  );

return Number.isFinite(
  number
) &&
  number >
    0
  ? number
  : 0;
}

/**
 * Create one per-critter profiler facade for species-owned sub-phases.
 *
 * Species modules receive only a monotonic clock and an aggregate recorder;
 * they do not import the runtime profiler or retain per-operation samples.
 * The facade exists only for sampled profiler frames.
 *
 * @param {object} phases - Mutable phase accumulator.
 * @returns {Readonly<object>} Species profiler facade.
 */
function createSpeciesProfiler(
phases,
details,
counters,
diagnostics
) {
return Object.freeze({
  now:
    readRuntimeProfilerTime,

  record(
    phaseName,
    costMs
  ) {
    if (
      typeof phaseName !==
        "string"
    ) {
      return;
    }

    const trimmedPhaseName =
      phaseName.trim();

    const numericCostMs =
      Number(
        costMs
      );

    if (
      trimmedPhaseName.length ===
        0 ||
      !Number.isFinite(
        numericCostMs
      ) ||
      numericCostMs <
        0
    ) {
      return;
    }

    phases[
      trimmedPhaseName
    ] =
      Number(
        phases[
          trimmedPhaseName
        ] ??
        0
      ) +
      numericCostMs;
  },

  recordDetail(
    phaseName,
    costMs
  ) {
    recordSpeciesProfilerNumber({
      collection:
        details,
      key:
        phaseName,
      value:
        costMs
    });
  },

  recordCounter(
    counterName,
    amount = 1
  ) {
    recordSpeciesProfilerNumber({
      collection:
        counters,
      key:
        counterName,
      value:
        amount
    });
  },

  recordDiagnostic(
    category,
    details = {}
  ) {
    if (
      !Array.isArray(
        diagnostics
      ) ||
      diagnostics.length >=
        16 ||
      typeof category !==
        "string"
    ) {
      return;
    }

    const trimmedCategory =
      category.trim();

    if (
      trimmedCategory.length ===
        0
    ) {
      return;
    }

    diagnostics.push({
      category:
        trimmedCategory,
      details:
        details &&
        typeof details ===
          "object" &&
        !Array.isArray(
          details
        )
          ? details
          : {}
    });
  }
});
}

function recordSpeciesProfilerNumber({
collection,
key,
value
}) {
if (
  !collection ||
  typeof key !==
    "string"
) {
  return;
}

const trimmedKey =
  key.trim();

const numericValue =
  Number(
    value
  );

if (
  trimmedKey.length ===
    0 ||
  !Number.isFinite(
    numericValue
  ) ||
  numericValue <
    0
) {
  return;
}

collection[
  trimmedKey
] =
  Number(
    collection[
      trimmedKey
    ] ??
    0
  ) +
  numericValue;
}

function createMovementPopulationProfile({
population,
critters,
simulationForeground
}) {
return {
  populationId:
    resolveMovementPopulationId(
      population
    ),
  typeId:
    resolveMovementTypeId({
      population,
      preset:
        population?.preset,
      critter:
        critters?.[0]
    }),
  simulationForeground,
  backgroundBatchTriggered:
    false,
  critterCount:
    Array.isArray(
      critters
    )
      ? critters.length
      : 0,
  foregroundUpdates:
    0,
  visibleBackgroundUpdates:
    0,
  backgroundCritterUpdates:
    0,
  backgroundPopulationUpdates:
    0,
  throttledCritters:
    0,
  skippedTimeSensitivity:
    0,
  skippedLifecycle:
    0,
  skippedUnusable:
    0,
  resourceBuilds:
    0
};
}

function incrementMovementPopulationProfile(
profile,
key
) {
if (
  !profile ||
  typeof key !==
    "string" ||
  !Object.prototype.hasOwnProperty.call(
    profile,
    key
  )
) {
  return;
}

profile[
  key
] =
  Number(
    profile[
      key
    ]
  ) +
  1;
}

function recordMovementCritterPhase({
profilerFrame,
phases,
phaseName,
startedAt
}) {
if (
  !profilerFrame ||
  !phases
) {
  return startedAt;
}

const completedAt =
  readRuntimeProfilerTime();

phases[
  phaseName
] =
  completedAt -
  startedAt;

return completedAt;
}

function resolveMovementPopulationId(
population
) {
const value =
  population?.id ??
  population?.populationId ??
  population?.preset?.populationId ??
  population?.preset?.id;

return typeof value ===
  "string" &&
  value.trim().length >
    0
  ? value.trim()
  : "unknown";
}

function resolveMovementTypeId({
critter = null,
preset = null,
population = null,
critterType = null
} = {}) {
const value =
  critterType?.typeId ??
  critter?.typeId ??
  critter?.critterType?.typeId ??
  preset?.typeId ??
  population?.preset?.typeId ??
  critter?.preset?.typeId ??
  preset?.id ??
  population?.preset?.id;

return typeof value ===
  "string" &&
  value.trim().length >
    0
  ? value.trim()
  : "unknown";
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
 * Collect runtime population objects from the keyed runtime population map.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Population objects.
 */
function collectRuntimePopulations(
runtime
) {
const collection =
  runtime?.populations ??
  null;

if (collection instanceof Map) {
  return Array.from(
    collection.values()
  ).filter(
    isPopulationObject
  );
}

return [];
}

/** @returns {boolean} True when the candidate is population-like. */
function isPopulationObject(
value
) {
return Boolean(
  value &&
  typeof value ===
    "object" &&
  typeof value.createFrame ===
    "function" &&
  !Array.isArray(
    value
  )
);
}
