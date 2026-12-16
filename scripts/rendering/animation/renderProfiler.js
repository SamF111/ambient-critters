import {
  readRuntimeProfilerTime,
  recordRuntimeProfilerPhaseCost
} from "../../diagnostics/runtimeProfiler.js";

/**
 * Purpose
 *
 * This helper owns bounded render-detail profiling for the opt-in runtime
 * profiler. It samples one rotating subset of critters, accumulates costs in a
 * short-lived pass object, and flushes only aggregate phase estimates. It does
 * not retain critters, mutate renderer state, or run while profiling is off.
 */

const RENDER_DETAIL_SAMPLE_STRIDE =
  16;

const RENDER_DETAIL_PHASE_PREFIX =
  "renderDetail.";

const RENDER_DETAIL_COUNTER_NAMES =
  Object.freeze([
    "visionCacheHitCount",
    "visionGeometryCheckCount",
    "visionUnrestrictedFastPathCount",
    "animationStateHeldCount",
    "positionWriteCount",
    "rotationWriteCount",
    "scaleWriteCount",
    "alphaWriteCount",
    "visibilityWriteCount",
    "elevationWriteCount",
    "depthEvaluationCount",
    "depthChangeCount",
    "regionVisibilityCallCount",
    "regionMaskActiveCount",
    "regionMaskStateChangeCount",
    "appearanceCallCount",
    "speciesEffectCallCount",
    "suppressionCallCount",
    "suppressionFirstApplicationCount",
    "suppressionVisibilityWriteCount"
  ]);

/**
 * Create one mutable render-detail accumulator for a sampled profiler frame.
 *
 * @param {object|null} profilerFrame - Runtime profiler frame token.
 * @returns {object|null} Mutable pass state or null while profiling is off.
 */
export function createRenderProfilerPassContext(
  profilerFrame
) {
  if (!profilerFrame) {
    return null;
  }

  const sequence =
    Number(
      profilerFrame.sequence
    );

  const sampleOffset =
    Number.isInteger(
      sequence
    )
      ? Math.abs(
          sequence
        ) %
          RENDER_DETAIL_SAMPLE_STRIDE
      : 0;

  return {
    profilerFrame,
    sequence:
      Number.isInteger(
        sequence
      )
        ? sequence
        : 0,
    sampleStride:
      RENDER_DETAIL_SAMPLE_STRIDE,
    sampleOffset,
    inspectedCritterCount:
      0,
    sampledCritterCount:
      0,
    sampledPhaseCosts:
      Object.create(
        null
      ),
    exactPhaseCosts:
      Object.create(
        null
      ),
    counters:
      Object.create(
        null
      )
  };
}

/**
 * Configure the sampling stride from the render collection size.
 *
 * Small populations use a smaller stride so every frame still samples at
 * least one inspected critter. Large populations retain the bounded stride.
 *
 * @param {object|null} context - Render profiler pass context.
 * @param {number} critterCount - Render collection size.
 */
export function configureRenderProfilerCritterCount(
  context,
  critterCount
) {
  if (!context) {
    return;
  }

  const count =
    Math.max(
      0,
      Math.floor(
        Number(
          critterCount
        ) ||
        0
      )
    );

  context.sampleStride =
    count >
      0
      ? Math.min(
          RENDER_DETAIL_SAMPLE_STRIDE,
          count
        )
      : RENDER_DETAIL_SAMPLE_STRIDE;

  context.sampleOffset =
    Math.abs(
      context.sequence
    ) %
    context.sampleStride;
}

/**
 * Select one rotating critter sample for detailed timings.
 *
 * Exact counters remain unsampled. The rotating offset prevents the same
 * render slots from being measured in every captured frame.
 *
 * @param {object|null} context - Render profiler pass context.
 * @returns {boolean} True when this critter receives detailed timers.
 */
export function beginRenderProfilerCritter(
  context
) {
  if (!context) {
    return false;
  }

  const index =
    context.inspectedCritterCount;

  context.inspectedCritterCount +=
    1;

  const sampled =
    index %
      context.sampleStride ===
    context.sampleOffset;

  if (sampled) {
    context.sampledCritterCount +=
      1;
  }

  return sampled;
}

/** @returns {number} Current profiler clock when a pass exists, otherwise 0. */
export function readRenderProfilerTime(
  context
) {
  return context
    ? readRuntimeProfilerTime()
    : 0;
}

/**
 * Accumulate one sampled critter phase.
 *
 * @param {object|null} context - Render profiler pass context.
 * @param {boolean} sampled - Whether this critter is in the rotating sample.
 * @param {string} phaseName - Detail phase name without prefix.
 * @param {number} startedAt - Profiler clock at phase start.
 */
export function completeRenderProfilerSampledPhase({
  context,
  sampled,
  phaseName,
  startedAt
}) {
  if (
    !context ||
    sampled !==
      true ||
    typeof phaseName !==
      "string" ||
    phaseName.length ===
      0
  ) {
    return;
  }

  const costMs =
    normaliseNonNegativeRenderNumber(
      readRuntimeProfilerTime() -
        startedAt
    );

  context.sampledPhaseCosts[
    phaseName
  ] =
    normaliseNonNegativeRenderNumber(
      context.sampledPhaseCosts[
        phaseName
      ]
    ) +
    costMs;
}

/**
 * Accumulate one exact pass-level phase.
 *
 * @param {object|null} context - Render profiler pass context.
 * @param {string} phaseName - Detail phase name without prefix.
 * @param {number} startedAt - Profiler clock at phase start.
 */
export function completeRenderProfilerExactPhase({
  context,
  phaseName,
  startedAt
}) {
  if (
    !context ||
    typeof phaseName !==
      "string" ||
    phaseName.length ===
      0
  ) {
    return;
  }

  const costMs =
    normaliseNonNegativeRenderNumber(
      readRuntimeProfilerTime() -
        startedAt
    );

  context.exactPhaseCosts[
    phaseName
  ] =
    normaliseNonNegativeRenderNumber(
      context.exactPhaseCosts[
        phaseName
      ]
    ) +
    costMs;
}

/**
 * Add one exact render counter.
 *
 * @param {object|null} context - Render profiler pass context.
 * @param {string} counterName - Counter key.
 * @param {number} [amount=1] - Non-negative increment.
 */
export function recordRenderProfilerCounter(
  context,
  counterName,
  amount = 1
) {
  if (
    !context ||
    typeof counterName !==
      "string" ||
    counterName.length ===
      0
  ) {
    return;
  }

  context.counters[
    counterName
  ] =
    normaliseNonNegativeRenderNumber(
      context.counters[
        counterName
      ]
    ) +
    normaliseNonNegativeRenderNumber(
      amount
    );
}

/**
 * Flush aggregate render timings and return exact counter data for the frame.
 *
 * Sampled costs are multiplied by the observed inspected/sample ratio. This
 * produces a frame-scale estimate without timing every critter. Pass setup and
 * finalisation costs are recorded exactly.
 *
 * @param {object|null} context - Render profiler pass context.
 * @returns {Readonly<object>|null} Counter summary or null.
 */
export function completeRenderProfilerPass(
  context
) {
  if (!context) {
    return null;
  }

  const sampleScale =
    context.sampledCritterCount >
      0
      ? context.inspectedCritterCount /
        context.sampledCritterCount
      : 0;

  for (const [
    phaseName,
    costMs
  ] of Object.entries(
    context.exactPhaseCosts
  )) {
    recordRuntimeProfilerPhaseCost(
      context.profilerFrame,
      `${RENDER_DETAIL_PHASE_PREFIX}${phaseName}`,
      costMs
    );
  }

  for (const [
    phaseName,
    sampledCostMs
  ] of Object.entries(
    context.sampledPhaseCosts
  )) {
    recordRuntimeProfilerPhaseCost(
      context.profilerFrame,
      `${RENDER_DETAIL_PHASE_PREFIX}${phaseName}`,
      sampledCostMs *
        sampleScale
    );
  }

  const summary = {
    inspectedCritterCount:
      context.inspectedCritterCount,
    sampledCritterCount:
      context.sampledCritterCount,
    sampleStride:
      context.sampleStride,
    sampleScale
  };

  for (const counterName of RENDER_DETAIL_COUNTER_NAMES) {
    summary[
      counterName
    ] =
      normaliseNonNegativeRenderNumber(
        context.counters[
          counterName
        ]
      );
  }

  return Object.freeze(
    summary
  );
}

/** @returns {number} Finite non-negative number. */
function normaliseNonNegativeRenderNumber(
  value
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
    : 0;
}
