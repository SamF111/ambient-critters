// Purpose: Own capture state, bounded frame recording, public status/report composition and download.

import {
  normaliseBoundedInteger,
  normaliseRuntimeProfilerRenderTextureMode,
  normaliseRuntimeProfilerRenderVisionMode,
  normaliseRuntimeProfilerRenderAnimationMode,
  normaliseProfilerTimestamp,
  readRuntimeProfilerTime,
  normaliseNonNegativeNumber,
  emitRuntimeProfilerMeasure,
  normaliseProfilerMovementPhaseName,
  normaliseProfilerGroupingKey,
  normaliseNonNegativeInteger,
  normaliseProfilerMovementScheduleMode,
  normaliseOptionalString,
  deepFreezeProfilerValue,
  normaliseProfilerFilename,
  normaliseProfilerStopReason
} from "./runtimeProfilerValues.js";

import {
  DEFAULT_DURATION_MS,
  MINIMUM_DURATION_MS,
  MAXIMUM_DURATION_MS,
  MAXIMUM_SAMPLE_INTERVAL,
  DEFAULT_MAXIMUM_SAMPLES,
  MINIMUM_MAXIMUM_SAMPLES,
  MAXIMUM_MAXIMUM_SAMPLES,
  RUNTIME_PROFILER_RENDER_TEXTURE_MODES,
  RUNTIME_PROFILER_RENDER_VISION_MODES,
  RUNTIME_PROFILER_RENDER_ANIMATION_MODES,
  RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES,
  RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS,
  RUNTIME_PROFILER_MOVEMENT_PHASES,
  RUNTIME_PROFILER_PHASES,
  WORST_FRAME_LIMIT,
  REPORT_SCHEMA_VERSION
} from "./runtimeProfilerConstants.js";

import {
  createRuntimeProfilerContext,
  createRuntimeProfilerContextRanges
} from "./runtimeProfilerContext.js";

import {
  createRuntimeProfilerMovementFrameState,
  addRuntimeProfilerMovementGroupCost,
  getOrCreateRuntimeProfilerMovementGroup,
  copyRuntimeProfilerSpeciesPhaseCosts,
  copyRuntimeProfilerSpeciesCounters,
  copyRuntimeProfilerSpeciesDiagnostics,
  addRuntimeProfilerSpeciesDiagnostics,
  copyRuntimeProfilerMovementPhaseCosts,
  createRuntimeProfilerMovementFrameSnapshot
} from "./runtimeProfilerFrames.js";

import {
  createProfilerPhaseStatistics,
  createProfilerStatistics
} from "./profilerStatistics.js";

import {
  createRuntimeProfilerMovementReport,
  createRuntimeProfilerMovementSchedulingReport
} from "./runtimeProfilerMovementReports.js";

const profilerStateByRuntime =
  new WeakMap();

let nextRuntimeProfilerCaptureId =
  1;

/**
 * Start a fresh bounded local profiler capture.
 *
 * @param {object} runtime - Ambient Critters runtime owner.
 * @param {object} [options={}] - Capture options.
 * @returns {Readonly<object>} Public status snapshot.
 */
export function startRuntimeProfiler(
  runtime,
  options = {}
) {
  requireProfilerRuntime(
    runtime
  );

  const startedAt =
    Date.now();

  const durationMs =
    normaliseBoundedInteger(
      options?.durationMs,
      DEFAULT_DURATION_MS,
      MINIMUM_DURATION_MS,
      MAXIMUM_DURATION_MS
    );

  const state = {
    captureId:
      nextRuntimeProfilerCaptureId++,
    recording:
      true,
    startedAt,
    stoppedAt:
      null,
    stopReason:
      null,
    durationMs,
    stopAt:
      startedAt +
      durationMs,
    sampleEveryNFrames:
      normaliseBoundedInteger(
        options?.sampleEveryNFrames,
        1,
        1,
        MAXIMUM_SAMPLE_INTERVAL
      ),
    maximumSamples:
      normaliseBoundedInteger(
        options?.maximumSamples,
        DEFAULT_MAXIMUM_SAMPLES,
        MINIMUM_MAXIMUM_SAMPLES,
        MAXIMUM_MAXIMUM_SAMPLES
      ),
    userTiming:
      options?.userTiming ===
        true,
    renderTextureMode:
      normaliseRuntimeProfilerRenderTextureMode(
        options?.renderTextureMode
      ),
    renderVisionMode:
      normaliseRuntimeProfilerRenderVisionMode(
        options?.renderVisionMode
      ),
    renderAnimationMode:
      normaliseRuntimeProfilerRenderAnimationMode(
        options?.renderAnimationMode
      ),
    observedFrameCount:
      0,
    sampledFrameCount:
      0,
    nextSequence:
      1,
    samples:
      [],
    startContext:
      createRuntimeProfilerContext(
        runtime,
        {},
        true
      ),
    endContext:
      null
  };

  profilerStateByRuntime.set(
    runtime,
    state
  );

  return getRuntimeProfilerStatus(
    runtime
  );
}

/**
 * Stop the current capture and return its summary report.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} [reason="manual"] - Stop reason.
 * @returns {Readonly<object>|null} Summary report or null.
 */
export function stopRuntimeProfiler(
  runtime,
  reason = "manual"
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  if (!state) {
    return null;
  }

  stopRuntimeProfilerState(
    runtime,
    state,
    reason
  );

  return getRuntimeProfilerReport(
    runtime
  );
}

/**
 * Remove the current capture and report.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {boolean} True when profiler state existed.
 */
export function clearRuntimeProfiler(
  runtime
) {
  return profilerStateByRuntime.delete(
    runtime
  );
}

/** @returns {boolean} True while a capture is accepting samples. */
export function isRuntimeProfilerRecording(
  runtime
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  refreshRuntimeProfilerDurationState(
    runtime,
    state
  );

  return state?.recording ===
    true;
}

/**
 * Return whether the active diagnostic capture should retain displayed
 * spritesheet textures while animation clocks continue advancing.
 *
 * This is deliberately a single WeakMap lookup on the render path. Duration
 * expiry is already resolved by beginRuntimeProfilerFrame() earlier in the
 * same main-loop tick.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {boolean} True only during an active hold-texture capture.
 */
export function shouldHoldRuntimeProfilerTextureWrites(
  runtime
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  return Boolean(
    state?.recording ===
      true &&
    state.renderTextureMode ===
      RUNTIME_PROFILER_RENDER_TEXTURE_MODES.HOLD_TEXTURE
  );
}

/**
 * Return the active diagnostic capture identifier while a fixed vision set is
 * requested. Render code uses this identifier to create exactly one immutable
 * snapshot per capture and to discard stale snapshots between captures.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {number|null} Active capture identifier or null.
 */
export function getRuntimeProfilerHeldVisionSetCaptureId(
  runtime
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  return state?.recording ===
      true &&
    state.renderVisionMode ===
      RUNTIME_PROFILER_RENDER_VISION_MODES.HOLD_VISION_SET
    ? state.captureId
    : null;
}

/**
 * Return whether the active diagnostic capture should skip living
 * spritesheet state processing completely. This profiler-only mode freezes
 * both the displayed texture and the critter animation clock while leaving
 * vision, movement, transforms, alpha, and membership unchanged.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {boolean} True only during an active hold-animation-state capture.
 */
export function shouldHoldRuntimeProfilerAnimationState(
  runtime
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  return Boolean(
    state?.recording ===
      true &&
    state.renderAnimationMode ===
      RUNTIME_PROFILER_RENDER_ANIMATION_MODES.HOLD_ANIMATION_STATE
  );
}

/**
 * Begin one sampled animation frame.
 *
 * Unsampled frames increment observedFrameCount but allocate no frame token.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object} [context={}] - Frame context.
 * @returns {object|null} Mutable frame token or null.
 */
export function beginRuntimeProfilerFrame(
  runtime,
  context = {}
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  if (
    !state ||
    state.recording !==
      true
  ) {
    return null;
  }

  const currentTime =
    normaliseProfilerTimestamp(
      context?.currentTime
    );

  if (
    currentTime >=
      state.stopAt
  ) {
    stopRuntimeProfilerState(
      runtime,
      state,
      "duration"
    );

    return null;
  }

  state.observedFrameCount +=
    1;

  if (
    (
      state.observedFrameCount -
      1
    ) %
      state.sampleEveryNFrames !==
    0
  ) {
    return null;
  }

  if (
    state.samples.length >=
      state.maximumSamples
  ) {
    stopRuntimeProfilerState(
      runtime,
      state,
      "sample-limit"
    );

    return null;
  }

  const startedAt =
    readRuntimeProfilerTime();

  return {
    runtime,
    state,
    sequence:
      state.nextSequence++,
    currentTime,
    frameDeltaMs:
      normaliseNonNegativeNumber(
        context?.frameDeltaMs
      ),
    startedAt,
    phases:
      Object.create(
        null
      ),
    movement:
      createRuntimeProfilerMovementFrameState(),
    userTiming:
      state.userTiming
  };
}

/**
 * Add one measured phase cost to a sampled frame.
 *
 * Repeated phase names accumulate, allowing both pre- and post-movement
 * viewport traversals to remain one report row.
 *
 * @param {object|null} frame - Profiler frame token.
 * @param {string} phaseName - Canonical phase name.
 * @param {number} costMs - Measured cost.
 * @param {object} [options={}] - Optional timing marker data.
 */
export function recordRuntimeProfilerPhaseCost(
  frame,
  phaseName,
  costMs,
  options = {}
) {
  if (
    !frame ||
    typeof phaseName !==
      "string" ||
    phaseName.length ===
      0
  ) {
    return;
  }

  const safeCostMs =
    normaliseNonNegativeNumber(
      costMs
    );

  frame.phases[
    phaseName
  ] =
    normaliseNonNegativeNumber(
      frame.phases[
        phaseName
      ]
    ) +
    safeCostMs;

  if (
    frame.userTiming ===
      true
  ) {
    emitRuntimeProfilerMeasure({
      name:
        `Ambient Critters / ${phaseName}`,
      startedAt:
        options?.startedAt,
      durationMs:
        safeCostMs
    });
  }
}

/**
 * Record one shared movement cost that is not owned by a single critter.
 *
 * @param {object|null} frame - Profiler frame token.
 * @param {string} phaseName - Movement sub-phase name.
 * @param {number} costMs - Measured cost.
 * @param {object} [details={}] - Optional population/type attribution.
 */
export function recordRuntimeProfilerMovementSharedCost(
  frame,
  phaseName,
  costMs,
  details = {}
) {
  const movement =
    frame?.movement;

  if (!movement) {
    return;
  }

  const safePhaseName =
    normaliseProfilerMovementPhaseName(
      phaseName
    );

  if (!safePhaseName) {
    return;
  }

  const safeCostMs =
    normaliseNonNegativeNumber(
      costMs
    );

  movement.phases[
    safePhaseName
  ] =
    normaliseNonNegativeNumber(
      movement.phases[
        safePhaseName
      ]
    ) +
    safeCostMs;

  const typeId =
    normaliseProfilerGroupingKey(
      details?.typeId,
      "unknown"
    );

  const populationId =
    normaliseProfilerGroupingKey(
      details?.populationId,
      "unknown"
    );

  if (
    details?.typeId !==
      null &&
    details?.typeId !==
      undefined
  ) {
    addRuntimeProfilerMovementGroupCost({
      collection:
        movement.byType,
      key:
        typeId,
      phaseName:
        safePhaseName,
      costMs:
        safeCostMs
    });
  }

  if (
    details?.populationId !==
      null &&
    details?.populationId !==
      undefined
  ) {
    addRuntimeProfilerMovementGroupCost({
      collection:
        movement.byPopulation,
      key:
        populationId,
      phaseName:
        safePhaseName,
      costMs:
        safeCostMs
    });
  }
}

/**
 * Record one Dynamic Webs movement-query diagnostic into the current sampled
 * frame. Dynamic Webs emits one compact summary per query; this function keeps
 * only frame-level totals and never retains per-critter or per-query records.
 *
 * @param {object|null} frame - Profiler frame token.
 * @param {object} [details={}] - Dynamic Webs aggregate query timings/counters.
 */
export function recordRuntimeProfilerDynamicWebsQuery(
  frame,
  details = {}
) {
  const dynamicWebs =
    frame?.movement?.dynamicWebs;

  if (!dynamicWebs) {
    return;
  }

  const phases =
    details?.phases &&
    typeof details.phases ===
      "object" &&
    !Array.isArray(
      details.phases
    )
      ? details.phases
      : {};

  const counters =
    details?.counters &&
    typeof details.counters ===
      "object" &&
    !Array.isArray(
      details.counters
    )
      ? details.counters
      : {};

  for (
    const phaseName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES
  ) {
    dynamicWebs.phases[
      phaseName
    ] =
      normaliseNonNegativeNumber(
        dynamicWebs.phases[
          phaseName
        ]
      ) +
      normaliseNonNegativeNumber(
        phases[
          phaseName
        ]
      );
  }

  for (
    const counterName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS
  ) {
    dynamicWebs.counters[
      counterName
    ] =
      normaliseNonNegativeInteger(
        dynamicWebs.counters[
          counterName
        ]
      ) +
      normaliseNonNegativeInteger(
        counters[
          counterName
        ]
      );
  }
}

/** Record the whole synchronous API call, including diagnostic delivery. */
export function recordRuntimeProfilerDynamicWebsCall(frame, durationMs) {
  const state = frame?.movement?.dynamicWebs;
  if (!state) return;
  state.apiCallMs = normaliseNonNegativeNumber(state.apiCallMs) +
    normaliseNonNegativeNumber(durationMs);
  state.apiCallCount = normaliseNonNegativeInteger(state.apiCallCount) + 1;
}

/**
 * Record one population scheduler summary for the sampled movement frame.
 *
 * @param {object|null} frame - Profiler frame token.
 * @param {object} [details={}] - Population scheduling facts.
 */
export function recordRuntimeProfilerMovementPopulation(
  frame,
  details = {}
) {
  const movement =
    frame?.movement;

  if (!movement) {
    return;
  }

  const counters =
    movement.counters;

  counters.populationVisits +=
    1;

  const simulationForeground =
    details?.simulationForeground !==
      false;

  if (simulationForeground) {
    counters.foregroundPopulationVisits +=
      1;
  } else {
    counters.backgroundPopulationVisits +=
      1;

    if (
      details?.backgroundBatchTriggered ===
        true
    ) {
      counters.backgroundPopulationBatches +=
        1;
    }
  }

  for (const key of [
    "critterCount",
    "foregroundUpdates",
    "backgroundCritterUpdates",
    "backgroundPopulationUpdates",
    "throttledCritters",
    "skippedTimeSensitivity",
    "skippedLifecycle",
    "skippedUnusable",
    "resourceBuilds"
  ]) {
    counters[
      key
    ] +=
      normaliseNonNegativeInteger(
        details?.[
          key
        ]
      );
  }

  const populationId =
    normaliseProfilerGroupingKey(
      details?.populationId,
      "unknown"
    );

  const typeId =
    normaliseProfilerGroupingKey(
      details?.typeId,
      "unknown"
    );

  const populationEntry =
    getOrCreateRuntimeProfilerMovementGroup(
      movement.byPopulation,
      populationId
    );

  const typeEntry =
    getOrCreateRuntimeProfilerMovementGroup(
      movement.byType,
      typeId
    );

  for (const entry of [
    populationEntry,
    typeEntry
  ]) {
    entry.populationVisits +=
      1;

    entry.critterCount +=
      normaliseNonNegativeInteger(
        details?.critterCount
      );

    entry.foregroundUpdates +=
      normaliseNonNegativeInteger(
        details?.foregroundUpdates
      );

    entry.backgroundCritterUpdates +=
      normaliseNonNegativeInteger(
        details?.backgroundCritterUpdates
      );

    entry.backgroundPopulationUpdates +=
      normaliseNonNegativeInteger(
        details?.backgroundPopulationUpdates
      );

    entry.throttledCritters +=
      normaliseNonNegativeInteger(
        details?.throttledCritters
      );

    entry.skippedTimeSensitivity +=
      normaliseNonNegativeInteger(
        details?.skippedTimeSensitivity
      );

    entry.skippedLifecycle +=
      normaliseNonNegativeInteger(
        details?.skippedLifecycle
      );

    entry.skippedUnusable +=
      normaliseNonNegativeInteger(
        details?.skippedUnusable
      );

    entry.resourceBuilds +=
      normaliseNonNegativeInteger(
        details?.resourceBuilds
      );

    if (
      !simulationForeground &&
      details?.backgroundBatchTriggered ===
        true
    ) {
      entry.backgroundPopulationBatches +=
        1;
    }
  }
}

/**
 * Record one complete critter update as aggregate movement data.
 *
 * The profiler stores only per-frame aggregates by type/population plus the
 * single slowest critter update. It never stores one retained record per
 * critter.
 *
 * @param {object|null} frame - Profiler frame token.
 * @param {object} [details={}] - Critter update facts and timings.
 */
export function recordRuntimeProfilerMovementCritterUpdate(
  frame,
  details = {}
) {
  const movement =
    frame?.movement;

  if (!movement) {
    return;
  }

  const typeId =
    normaliseProfilerGroupingKey(
      details?.typeId,
      "unknown"
    );

  const populationId =
    normaliseProfilerGroupingKey(
      details?.populationId,
      "unknown"
    );

  const scheduleMode =
    normaliseProfilerMovementScheduleMode(
      details?.scheduleMode
    );

  const totalMs =
    normaliseNonNegativeNumber(
      details?.totalMs
    );

  const phaseCosts =
    details?.phases &&
    typeof details.phases ===
      "object"
      ? details.phases
      : {};

  const speciesPhaseCosts =
    copyRuntimeProfilerSpeciesPhaseCosts(
      details?.speciesPhases
    );

  const speciesDetailCosts =
    copyRuntimeProfilerSpeciesPhaseCosts(
      details?.speciesDetails
    );

  const speciesCounters =
    copyRuntimeProfilerSpeciesCounters(
      details?.speciesCounters
    );

  const speciesDiagnostics =
    copyRuntimeProfilerSpeciesDiagnostics(
      details?.speciesDiagnostics
    );

  movement.counters.updateCount +=
    1;

  movement.counters[
    scheduleMode ===
      "foreground"
      ? "foregroundUpdateCount"
      : "backgroundUpdateCount"
  ] +=
    1;

  movement.updateTotalMs +=
    totalMs;

  const typeEntry =
    getOrCreateRuntimeProfilerMovementGroup(
      movement.byType,
      typeId
    );

  const populationEntry =
    getOrCreateRuntimeProfilerMovementGroup(
      movement.byPopulation,
      populationId
    );

  for (const entry of [
    typeEntry,
    populationEntry
  ]) {
    entry.updateCount +=
      1;

    entry[
      scheduleMode ===
        "foreground"
        ? "foregroundUpdateCount"
        : "backgroundUpdateCount"
    ] +=
      1;

    entry.totalMs +=
      totalMs;

    if (
      totalMs >
        entry.maxUpdateMs
    ) {
      entry.maxUpdateMs =
        totalMs;

      entry.maxCritterId =
        normaliseOptionalString(
          details?.critterId
        );
    }
  }

  for (const phaseName of RUNTIME_PROFILER_MOVEMENT_PHASES) {
    const costMs =
      normaliseNonNegativeNumber(
        phaseCosts?.[
          phaseName
        ]
      );

    if (costMs <=
      0) {
      continue;
    }

    movement.phases[
      phaseName
    ] =
      normaliseNonNegativeNumber(
        movement.phases[
          phaseName
        ]
      ) +
      costMs;

    for (const entry of [
      typeEntry,
      populationEntry
    ]) {
      entry.phases[
        phaseName
      ] =
        normaliseNonNegativeNumber(
          entry.phases[
            phaseName
          ]
        ) +
        costMs;
    }
  }

  for (const [
    phaseName,
    costMs
  ] of Object.entries(
    speciesPhaseCosts
  )) {
    for (const entry of [
      typeEntry,
      populationEntry
    ]) {
      entry.speciesPhases[
        phaseName
      ] =
        normaliseNonNegativeNumber(
          entry.speciesPhases[
            phaseName
          ]
        ) +
        costMs;
    }
  }

  for (const [
    phaseName,
    costMs
  ] of Object.entries(
    speciesDetailCosts
  )) {
    for (const entry of [
      typeEntry,
      populationEntry
    ]) {
      entry.speciesDetails[
        phaseName
      ] =
        normaliseNonNegativeNumber(
          entry.speciesDetails[
            phaseName
          ]
        ) +
        costMs;
    }
  }

  for (const [
    counterName,
    amount
  ] of Object.entries(
    speciesCounters
  )) {
    for (const entry of [
      typeEntry,
      populationEntry
    ]) {
      entry.speciesCounters[
        counterName
      ] =
        normaliseNonNegativeNumber(
          entry.speciesCounters[
            counterName
          ]
        ) +
        amount;
    }
  }

  for (const entry of [
    typeEntry,
    populationEntry
  ]) {
    addRuntimeProfilerSpeciesDiagnostics(
      entry,
      speciesDiagnostics
    );
  }

  if (
    !movement.slowestUpdate ||
    totalMs >
      movement.slowestUpdate.totalMs
  ) {
    movement.slowestUpdate = {
      critterId:
        normaliseOptionalString(
          details?.critterId
        ),
      typeId,
      populationId,
      scheduleMode,
      totalMs,
      phases:
        copyRuntimeProfilerMovementPhaseCosts(
          phaseCosts
        ),
      speciesPhases:
        speciesPhaseCosts,
      speciesDetails:
        speciesDetailCosts,
      speciesCounters,
      speciesDiagnostics
    };
  }
}

/**
 * Complete and store one sampled frame.
 *
 * @param {object|null} frame - Profiler frame token.
 * @param {object} [context={}] - Completed frame facts.
 * @returns {number|null} Stored sequence or null.
 */
export function completeRuntimeProfilerFrame(
  frame,
  context = {}
) {
  if (
    !frame ||
    frame.state.recording !==
      true
  ) {
    return null;
  }

  const completedAt =
    readRuntimeProfilerTime();

  const totalMs =
    normaliseNonNegativeNumber(
      completedAt -
      frame.startedAt
    );

  frame.phases.mainLoop =
    totalMs;

  frame.phases.total =
    totalMs;

  if (
    frame.userTiming ===
      true
  ) {
    emitRuntimeProfilerMeasure({
      name:
        "Ambient Critters / total",
      startedAt:
        frame.startedAt,
      durationMs:
        totalMs
    });
  }

  const sample =
    Object.freeze({
      sequence:
        frame.sequence,
      capturedAt:
        frame.currentTime,
      frameDeltaMs:
        frame.frameDeltaMs,
      phases:
        Object.freeze({
          ...frame.phases
        }),
      movement:
        createRuntimeProfilerMovementFrameSnapshot(
          frame.movement
        ),
      context:
        createRuntimeProfilerContext(
          frame.runtime,
          context,
          false
        )
    });

  frame.state.samples.push(
    sample
  );

  frame.state.sampledFrameCount +=
    1;

  if (
    frame.state.samples.length >=
      frame.state.maximumSamples
  ) {
    stopRuntimeProfilerState(
      frame.runtime,
      frame.state,
      "sample-limit"
    );
  } else if (
    Date.now() >=
      frame.state.stopAt
  ) {
    stopRuntimeProfilerState(
      frame.runtime,
      frame.state,
      "duration"
    );
  }

  return frame.sequence;
}

/**
 * Replace one completed sample's aggregate total with the complete ticker cost.
 *
 * updateAllCritters() completes the detailed phase sample before ticker.js runs
 * its adjacent debug-overlay work. The ticker then calls this helper with the
 * returned sequence so the report preserves both mainLoop and full ticker cost.
 *
 * @param {object} runtime - Runtime owner.
 * @param {number|null} sequence - Completed profiler sequence.
 * @param {number} costMs - Complete ticker callback cost.
 * @param {object} [options={}] - Optional marker start.
 * @returns {boolean} True when a sample was updated.
 */
export function recordRuntimeProfilerTickerCost(
  runtime,
  sequence,
  costMs,
  options = {}
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  const numericSequence =
    Number(
      sequence
    );

  if (
    !state ||
    !Number.isInteger(
      numericSequence
    )
  ) {
    return false;
  }

  let sampleIndex =
    -1;

  for (
    let index =
      state.samples.length -
      1;
    index >=
      0;
    index -=
      1
  ) {
    if (
      state.samples[
        index
      ].sequence ===
        numericSequence
    ) {
      sampleIndex =
        index;

      break;
    }
  }

  if (sampleIndex <
    0) {
    return false;
  }

  const existingSample =
    state.samples[
      sampleIndex
    ];

  const safeCostMs =
    normaliseNonNegativeNumber(
      costMs
    );

  const phases =
    Object.freeze({
      ...existingSample.phases,
      mainLoop:
        normaliseNonNegativeNumber(
          existingSample.phases?.mainLoop ??
          existingSample.phases?.total
        ),
      ticker:
        safeCostMs,
      total:
        safeCostMs
    });

  state.samples[
    sampleIndex
  ] =
    Object.freeze({
      ...existingSample,
      phases
    });

  if (state.userTiming ===
    true) {
    emitRuntimeProfilerMeasure({
      name:
        "Ambient Critters / ticker",
      startedAt:
        options?.startedAt,
      durationMs:
        safeCostMs
    });
  }

  return true;
}

/**
 * Return a small status snapshot suitable for getState() diagnostics.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {Readonly<object>} Frozen status.
 */
export function getRuntimeProfilerStatus(
  runtime
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  refreshRuntimeProfilerDurationState(
    runtime,
    state
  );

  if (!state) {
    return Object.freeze({
      available:
        true,
      recording:
        false,
      hasReport:
        false,
      captureId:
        null,
      startedAt:
        null,
      stoppedAt:
        null,
      stopReason:
        null,
      durationMs:
        null,
      observedFrameCount:
        0,
      sampledFrameCount:
        0,
      sampleEveryNFrames:
        null,
      userTiming:
        false,
      renderTextureMode:
        RUNTIME_PROFILER_RENDER_TEXTURE_MODES.NORMAL,
      renderVisionMode:
        RUNTIME_PROFILER_RENDER_VISION_MODES.NORMAL,
      renderAnimationMode:
        RUNTIME_PROFILER_RENDER_ANIMATION_MODES.NORMAL
    });
  }

  return Object.freeze({
    available:
      true,
    recording:
      state.recording ===
        true,
    hasReport:
      state.samples.length >
        0,
    captureId:
      state.captureId,
    startedAt:
      state.startedAt,
    stoppedAt:
      state.stoppedAt,
    stopReason:
      state.stopReason,
    durationMs:
      state.durationMs,
    observedFrameCount:
      state.observedFrameCount,
    sampledFrameCount:
      state.sampledFrameCount,
    sampleEveryNFrames:
      state.sampleEveryNFrames,
    userTiming:
      state.userTiming ===
        true,
    renderTextureMode:
      state.renderTextureMode,
    renderVisionMode:
      state.renderVisionMode,
    renderAnimationMode:
      state.renderAnimationMode
  });
}

/**
 * Build a percentile report from the current bounded sample buffer.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object} [options={}] - Report options.
 * @returns {Readonly<object>|null} Frozen report or null.
 */
export function getRuntimeProfilerReport(
  runtime,
  options = {}
) {
  const state =
    profilerStateByRuntime.get(
      runtime
    );

  refreshRuntimeProfilerDurationState(
    runtime,
    state
  );

  if (!state) {
    return null;
  }

  const samples =
    state.samples;

  const phaseStatistics =
    createProfilerPhaseStatistics(
      samples,
      RUNTIME_PROFILER_PHASES
    );

  const hasCombinedRenderPipeline =
    samples.some(
      (sample) =>
        normaliseNonNegativeNumber(
          sample?.phases?.renderPipeline
        ) >
          0
    );

  const excludedRankingPhases =
    new Set([
      "total",
      "mainLoop",
      "ticker"
    ]);

  if (hasCombinedRenderPipeline) {
    /*
     * render and spritesheet are compatibility aliases once animation frame
     * work is interleaved with renderPipeline. spritesheetApply was an earlier
     * diagnostic sub-phase. Ranking any of them would double-count the same
     * elapsed time and produce meaningless share percentages.
     */
    excludedRankingPhases.add(
      "render"
    );

    excludedRankingPhases.add(
      "spritesheet"
    );

    excludedRankingPhases.add(
      "spritesheetApply"
    );
  } else {
    excludedRankingPhases.add(
      "renderPipeline"
    );

    excludedRankingPhases.add(
      "spritesheetCadence"
    );

    excludedRankingPhases.add(
      "spritesheetApply"
    );
  }

  const rankedPhaseEntries =
    Object.entries(
      phaseStatistics
    ).filter(
      ([name]) =>
        !excludedRankingPhases.has(
          name
        ) &&
        !name.startsWith(
          "renderDetail."
        )
    );

  const accountedPhaseMean =
    rankedPhaseEntries.reduce(
      (
        total,
        [
          _name,
          statistics
        ]
      ) =>
        total +
        statistics.mean,
      0
    );

  const phaseRanking =
    rankedPhaseEntries
      .map(
        ([
          name,
          statistics
        ]) =>
          Object.freeze({
            name,
            meanMs:
              statistics.mean,
            p95Ms:
              statistics.p95,
            maxMs:
              statistics.max,
            meanSharePercent:
              accountedPhaseMean >
                0
                ? statistics.mean /
                    accountedPhaseMean *
                    100
                : 0
          })
      )
      .sort(
        (
          first,
          second
        ) =>
          second.meanMs -
          first.meanMs
      );

  const frameDeltaStatistics =
    createProfilerStatistics(
      samples.map(
        sample =>
          sample.frameDeltaMs
      )
    );

  const estimatedFps =
    Object.freeze({
      fromMeanFrameDelta:
        frameDeltaStatistics.mean >
          0
          ? 1000 /
            frameDeltaStatistics.mean
          : 0,
      fromP50FrameDelta:
        frameDeltaStatistics.p50 >
          0
          ? 1000 /
            frameDeltaStatistics.p50
          : 0,
      fromP95FrameDelta:
        frameDeltaStatistics.p95 >
          0
          ? 1000 /
            frameDeltaStatistics.p95
          : 0
    });

  const worstFrames =
    samples
      .slice()
      .sort(
        (
          first,
          second
        ) =>
          normaliseNonNegativeNumber(
            second.phases?.total
          ) -
          normaliseNonNegativeNumber(
            first.phases?.total
          )
      )
      .slice(
        0,
        WORST_FRAME_LIMIT
      );

  const stoppedAt =
    state.stoppedAt ??
    Date.now();

  const report = {
    schemaVersion:
      REPORT_SCHEMA_VERSION,
    module:
      "ambient-critters",
    status:
      state.recording ===
        true
        ? "recording"
        : "stopped",
    startedAt:
      state.startedAt,
    stoppedAt:
      state.stoppedAt,
    elapsedMs:
      Math.max(
        0,
        stoppedAt -
        state.startedAt
      ),
    requestedDurationMs:
      state.durationMs,
    stopReason:
      state.stopReason,
    observedFrameCount:
      state.observedFrameCount,
    sampledFrameCount:
      state.sampledFrameCount,
    sampleEveryNFrames:
      state.sampleEveryNFrames,
    maximumSamples:
      state.maximumSamples,
    userTiming:
      state.userTiming ===
        true,
    renderTextureMode:
      state.renderTextureMode,
    renderVisionMode:
      state.renderVisionMode,
    renderAnimationMode:
      state.renderAnimationMode,
    frameDeltaMs:
      frameDeltaStatistics,
    estimatedFps,
    phases:
      phaseStatistics,
    phaseRanking:
      Object.freeze(
        phaseRanking
      ),
    movementBreakdown:
      createRuntimeProfilerMovementReport(
        samples,
        phaseStatistics.movement
      ),
    movementScheduling:
      createRuntimeProfilerMovementSchedulingReport(
        samples
      ),
    worstFrames:
      Object.freeze(
        worstFrames
      ),
    context:
      Object.freeze({
        start:
          state.startContext,
        end:
          state.endContext ??
          createRuntimeProfilerContext(
            runtime,
            {},
            true
          ),
        ranges:
          createRuntimeProfilerContextRanges(
            samples
          )
      })
  };

  if (
    options?.includeSamples ===
      true
  ) {
    report.samples =
      Object.freeze(
        samples.slice()
      );
  }

  return deepFreezeProfilerValue(
    report
  );
}

/**
 * Download the current report as JSON in a browser client.
 *
 * In non-browser tests the report is still returned with downloaded=false.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object} [options={}] - Download options.
 * @returns {Readonly<object>|null} Download result or null.
 */
export function downloadRuntimeProfilerReport(
  runtime,
  options = {}
) {
  const report =
    getRuntimeProfilerReport(
      runtime,
      {
        includeSamples:
          options?.includeSamples !==
            false
      }
    );

  if (!report) {
    return null;
  }

  const filename =
    normaliseProfilerFilename(
      options?.filename,
      report.startedAt
    );

  const documentReference =
    globalThis.document;

  const URLReference =
    globalThis.URL;

  const BlobConstructor =
    globalThis.Blob;

  if (
    !documentReference ||
    typeof documentReference.createElement !==
      "function" ||
    !URLReference ||
    typeof URLReference.createObjectURL !==
      "function" ||
    typeof URLReference.revokeObjectURL !==
      "function" ||
    typeof BlobConstructor !==
      "function"
  ) {
    return Object.freeze({
      downloaded:
        false,
      filename,
      report
    });
  }

  const blob =
    new BlobConstructor(
      [
        JSON.stringify(
          report,
          null,
          2
        )
      ],
      {
        type:
          "application/json"
      }
    );

  const objectUrl =
    URLReference.createObjectURL(
      blob
    );

  let anchor;
  let failed = false;
  let failure;

  try {
    anchor = documentReference.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = "none";
    documentReference.body?.appendChild?.(anchor);
    anchor.click?.();
  } catch (error) {
    failed = true;
    failure = error;
  }

  try {
    anchor?.remove?.();
  } catch (error) {
    if (!failed) {
      failed = true;
      failure = error;
    }
  }

  try {
    URLReference.revokeObjectURL(objectUrl);
  } catch (error) {
    if (!failed) {
      failed = true;
      failure = error;
    }
  }

  if (failed) {
    throw failure;
  }

  return Object.freeze({
    downloaded:
      true,
    filename,
    report
  });
}

function refreshRuntimeProfilerDurationState(
  runtime,
  state
) {
  if (
    state?.recording ===
      true &&
    Date.now() >=
      state.stopAt
  ) {
    stopRuntimeProfilerState(
      runtime,
      state,
      "duration"
    );
  }
}

function stopRuntimeProfilerState(
  runtime,
  state,
  reason
) {
  if (
    state.recording !==
      true
  ) {
    return;
  }

  state.recording =
    false;

  state.stoppedAt =
    Date.now();

  state.stopReason =
    normaliseProfilerStopReason(
      reason
    );

  state.endContext =
    createRuntimeProfilerContext(
      runtime,
      {},
      true
    );
}

function requireProfilerRuntime(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      "Ambient Critters | A runtime object is required for profiling."
    );
  }
}

export {
  RUNTIME_PROFILER_PHASES,
  RUNTIME_PROFILER_RENDER_TEXTURE_MODES,
  RUNTIME_PROFILER_RENDER_VISION_MODES,
  RUNTIME_PROFILER_RENDER_ANIMATION_MODES,
  RUNTIME_PROFILER_MOVEMENT_PHASES,
  RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES,
  RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS
} from "./runtimeProfilerConstants.js";

export {
  readRuntimeProfilerTime
} from "./runtimeProfilerValues.js";
