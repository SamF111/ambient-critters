// Purpose: Measure bounded module render pressure and resolve adaptive overview budgets.

import {
  getPopulationPerformanceMode,
  getMaximumGmOverviewCritterCount
} from "../../config/moduleSettings.js";

import {
  adaptiveRenderLodStateByRuntime
} from "./viewportStateCaches.js";

import {
  RENDER_LOD_ADAPTIVE_ADJUSTMENT_INTERVAL_MS,
  RENDER_LOD_ADAPTIVE_EWMA_ALPHA,
  RENDER_LOD_ADAPTIVE_MINIMUM_SAMPLES,
  RENDER_LOD_ADAPTIVE_COST_HIGH_MS,
  RENDER_LOD_ADAPTIVE_COST_LOW_MS,
  RENDER_LOD_ADAPTIVE_HIGH_WINDOWS_REQUIRED,
  RENDER_LOD_ADAPTIVE_MINIMUM_SCALE,
  RENDER_LOD_ADAPTIVE_DECREASE_MULTIPLIER,
  RENDER_LOD_ADAPTIVE_LOW_WINDOWS_REQUIRED,
  RENDER_LOD_ADAPTIVE_INCREASE_STEP,
  RENDER_LOD_REFERENCE_SCREEN_AREA_PX,
  RENDER_LOD_REFERENCE_BUDGET,
  RENDER_LOD_MINIMUM_BUDGET,
  RENDER_LOD_ADAPTIVE_MINIMUM_BUDGET
} from "./viewportStateConstants.js";

/**
 * Record one completed render-path timing sample for adaptive overview LOD.
 *
 * This measures only Ambient Critters' own viewport, render-state, and
 * spritesheet JavaScript phases. Whole-frame delta is retained for diagnostics,
 * but it does not control this budget: unrelated Foundry or module work must not
 * make otherwise cheap critters disappear from an unrestricted GM overview.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @param {object} sample - Timing sample.
 */
export function recordRenderLodPerformanceSample(
  runtime,
  sample = {}
) {
  if (getPopulationPerformanceMode() === "high-density") return;
  if (
    !runtime ||
    typeof runtime !==
      "object" ||
    runtime.renderLodState?.adaptiveEligible !==
      true
  ) {
    return;
  }

  const totalCostMs =
    normaliseNonNegativeFiniteNumber(
      sample.totalCostMs
    );

  const frameDeltaMs =
    normaliseNonNegativeFiniteNumber(
      sample.frameDeltaMs
    );

  const currentTime =
    normaliseRenderLodTimestamp(
      sample.currentTime
    );

  const state =
    adaptiveRenderLodStateByRuntime.get(
      runtime
    ) ??
    {
      averageCostMs:
        totalCostMs,
      averageFrameDeltaMs:
        frameDeltaMs,
      budgetScale:
        1,
      sampleCount:
        0,
      highPressureWindows:
        0,
      lowPressureWindows:
        0,
      nextAdjustmentAt:
        currentTime +
        RENDER_LOD_ADAPTIVE_ADJUSTMENT_INTERVAL_MS
    };

  const alpha =
    state.sampleCount > 0
      ? RENDER_LOD_ADAPTIVE_EWMA_ALPHA
      : 1;

  state.averageCostMs =
    blendRenderLodSample(
      state.averageCostMs,
      totalCostMs,
      alpha
    );

  state.averageFrameDeltaMs =
    blendRenderLodSample(
      state.averageFrameDeltaMs,
      frameDeltaMs,
      alpha
    );

  state.sampleCount +=
    1;

  if (
    state.sampleCount >=
      RENDER_LOD_ADAPTIVE_MINIMUM_SAMPLES &&
    currentTime >=
      state.nextAdjustmentAt
  ) {
    const underPressure =
      state.averageCostMs >
        RENDER_LOD_ADAPTIVE_COST_HIGH_MS;

    const comfortablyBelowBudget =
      state.averageCostMs <
        RENDER_LOD_ADAPTIVE_COST_LOW_MS;

    if (underPressure) {
      state.highPressureWindows =
        normaliseNonNegativeFiniteNumber(
          state.highPressureWindows
        ) +
        1;

      state.lowPressureWindows =
        0;

      if (
        state.highPressureWindows >=
          RENDER_LOD_ADAPTIVE_HIGH_WINDOWS_REQUIRED
      ) {
        state.budgetScale =
          Math.max(
            RENDER_LOD_ADAPTIVE_MINIMUM_SCALE,
            state.budgetScale *
              RENDER_LOD_ADAPTIVE_DECREASE_MULTIPLIER
          );

        state.highPressureWindows =
          0;
      }
    } else if (comfortablyBelowBudget) {
      state.lowPressureWindows =
        normaliseNonNegativeFiniteNumber(
          state.lowPressureWindows
        ) +
        1;

      state.highPressureWindows =
        0;

      if (
        state.lowPressureWindows >=
          RENDER_LOD_ADAPTIVE_LOW_WINDOWS_REQUIRED
      ) {
        state.budgetScale =
          Math.min(
            1,
            state.budgetScale +
              RENDER_LOD_ADAPTIVE_INCREASE_STEP
          );

        state.lowPressureWindows =
          0;
      }
    } else {
      state.highPressureWindows =
        0;

      state.lowPressureWindows =
        0;
    }

    state.nextAdjustmentAt =
      currentTime +
      RENDER_LOD_ADAPTIVE_ADJUSTMENT_INTERVAL_MS;
  }

  adaptiveRenderLodStateByRuntime.set(
    runtime,
    state
  );
}

/**
 * Resolve the base and adaptive fully-rendered critter budgets.
 *
 * @param {object} canvasContext - Renderer dimensions.
 * @param {object|null} runtime - Runtime owner.
 * @returns {Readonly<object>} Budget state.
 */
export function resolveRenderLodBudgetState(
  canvasContext,
  runtime
) {
  if (getPopulationPerformanceMode() === "high-density") {
    const configuredMaximum = getMaximumGmOverviewCritterCount();
    return Object.freeze({configuredMaximum, baseBudget: configuredMaximum, budget: configuredMaximum,
      adaptiveScale: 1, averageCostMs: 0, averageFrameDeltaMs: 0});
  }
  const screenArea =
    canvasContext.screenWidth *
    canvasContext.screenHeight;

  const areaMultiplier =
    screenArea /
    RENDER_LOD_REFERENCE_SCREEN_AREA_PX;

  const areaScaledBudget =
    Math.round(
      RENDER_LOD_REFERENCE_BUDGET *
      areaMultiplier
    );

  const configuredMaximum =
    getMaximumGmOverviewCritterCount();

  const densityBudget =
    Math.max(
      RENDER_LOD_MINIMUM_BUDGET,
      areaScaledBudget
    );

  const baseBudget =
    Math.min(
      configuredMaximum,
      densityBudget
    );

  const adaptiveState =
    adaptiveRenderLodStateByRuntime.get(
      runtime
    ) ??
    null;

  const adaptiveScale =
    Math.max(
      RENDER_LOD_ADAPTIVE_MINIMUM_SCALE,
      Math.min(
        1,
        Number(
          adaptiveState?.budgetScale
        ) ||
        1
      )
    );

  const adaptiveMinimumBudget =
    Math.min(
      baseBudget,
      RENDER_LOD_ADAPTIVE_MINIMUM_BUDGET
    );

  const budget =
    Math.max(
      adaptiveMinimumBudget,
      Math.min(
        baseBudget,
        Math.round(
          baseBudget *
          adaptiveScale
        )
      )
    );

  return Object.freeze({
    configuredMaximum,
    baseBudget,
    budget,
    adaptiveScale,
    averageCostMs:
      normaliseNonNegativeFiniteNumber(
        adaptiveState?.averageCostMs
      ),
    averageFrameDeltaMs:
      normaliseNonNegativeFiniteNumber(
        adaptiveState?.averageFrameDeltaMs
      )
  });
}

/** @returns {number} Finite non-negative timing value. */
export function normaliseNonNegativeFiniteNumber(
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

/** @returns {number} EWMA sample blend. */
function blendRenderLodSample(
  previous,
  next,
  alpha
) {
  const previousValue =
    normaliseNonNegativeFiniteNumber(
      previous
    );

  const nextValue =
    normaliseNonNegativeFiniteNumber(
      next
    );

  return previousValue *
      (1 - alpha) +
    nextValue *
      alpha;
}

/** @returns {number} Safe LOD scheduling timestamp. */
export function normaliseRenderLodTimestamp(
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
