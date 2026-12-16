// scripts/api/profilerApi.js
// Purpose: Expose opt-in profiling and a cheap snapshot of pending simulation work.
import {
  clearRuntimeProfiler,
  downloadRuntimeProfilerReport,
  getRuntimeProfilerReport,
  getRuntimeProfilerStatus,
  startRuntimeProfiler,
  stopRuntimeProfiler
} from "../diagnostics/runtimeProfiler.js";

import {
  validateRuntime
} from "./publicData.js";

/**
 * Create the frozen local runtime-profiler API.
 *
 * Profiling is diagnostic-only. It does not alter Scene documents, simulation
 * state, population membership, movement, visibility, or rendering policy.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Frozen profiler API.
 */
export function createPublicProfilerApi(
  runtime
) {
  validateRuntime(
    runtime
  );

  return Object.freeze({
    // Reading these existing counters never starts profiling or scans critters.
    getSimulationStatus: () => Object.freeze({
      available: Boolean(runtime.backgroundSimulationBudget),
      paused: globalThis.game?.paused === true,
      profiling: getRuntimeProfilerStatus(runtime).recording,
      observedAt: runtime.backgroundSimulationBudget?.observedAt ?? null,
      budgetMs: runtime.backgroundSimulationBudget?.unrestricted === true ? null : runtime.backgroundSimulationBudget?.budgetMs ?? 0,
      budgetUnrestricted: runtime.backgroundSimulationBudget?.unrestricted === true,
      spentMs: runtime.backgroundSimulationBudget?.spentMs ?? 0,
      completed: runtime.backgroundSimulationBudget?.completed ?? 0,
      deferred: runtime.backgroundSimulationBudget?.deferred ?? 0,
      visibleCompleted: runtime.backgroundSimulationBudget?.visibleCompleted ?? 0,
      hiddenCompleted: runtime.backgroundSimulationBudget?.hiddenCompleted ?? 0,
      visibleDeferred: runtime.backgroundSimulationBudget?.visibleDeferred ?? 0,
      hiddenDeferred: runtime.backgroundSimulationBudget?.hiddenDeferred ?? 0,
      maxVisibleServiceAgeMs: runtime.backgroundSimulationBudget?.maxVisibleServiceAgeMs ?? 0,
      maxHiddenServiceAgeMs: runtime.backgroundSimulationBudget?.maxHiddenServiceAgeMs ?? 0,
      maxVisiblePendingSimulationMs: runtime.backgroundSimulationBudget?.maxVisiblePendingSimulationMs ?? 0,
      maxHiddenPendingSimulationMs: runtime.backgroundSimulationBudget?.maxHiddenPendingSimulationMs ?? 0,
      pendingCritterCount: runtime.backgroundSimulationBudget?.pendingCritterCount ?? 0,
      maxPendingSimulationMs: runtime.backgroundSimulationBudget?.maxPendingSimulationMs ?? 0,
      totalPendingSimulationMs: runtime.backgroundSimulationBudget?.totalPendingSimulationMs ?? 0,
      incomingSimulationMs: runtime.backgroundSimulationBudget?.incomingSimulationMs ?? 0,
      processedSimulationMs: runtime.backgroundSimulationBudget?.processedSimulationMs ?? 0,
      discardedSimulationMs: runtime.backgroundSimulationBudget?.discardedSimulationMs ?? 0,
      discardedCritterCount: runtime.backgroundSimulationBudget?.discardedCritterCount ?? 0,
      cumulativeIncomingSimulationMs: runtime.backgroundSimulationBudget?.cumulativeIncomingSimulationMs ?? null,
      cumulativeProcessedSimulationMs: runtime.backgroundSimulationBudget?.cumulativeProcessedSimulationMs ?? null,
      cumulativeDiscardedSimulationMs: runtime.backgroundSimulationBudget?.cumulativeDiscardedSimulationMs ?? null,
      workPasses: runtime.backgroundSimulationBudget?.workPasses ?? null,
      populationPolicy: runtime.clientPopulationPolicy ? Object.freeze({...runtime.clientPopulationPolicy}) : null,
      // The animation loop publishes a deeply frozen snapshot during normal play.
      // These CPU timings exclude PIXI/GPU drawing; spritesheet is cadence setup,
      // while per-critter texture work is included in render.
      renderPerformance: runtime.renderPerformanceState ?? null
    }),
    start:
      (
        options = {}
      ) =>
        startRuntimeProfiler(
          runtime,
          options
        ),

    stop:
      () =>
        stopRuntimeProfiler(
          runtime
        ),

    getStatus:
      () =>
        getRuntimeProfilerStatus(
          runtime
        ),

    getReport:
      (
        options = {}
      ) =>
        getRuntimeProfilerReport(
          runtime,
          options
        ),

    downloadReport:
      (
        options = {}
      ) =>
        downloadRuntimeProfilerReport(
          runtime,
          options
        ),

    clear:
      () =>
        clearRuntimeProfiler(
          runtime
        )
  });
}
