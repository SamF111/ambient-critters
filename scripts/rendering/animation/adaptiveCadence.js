// Purpose: Schedule local main-loop work against an opt-in FPS target; never change Foundry's ticker.
const states = new WeakMap();
const RATES = [10, 15, 20, 30, 45, 60];
const EPSILON = 0.000001;

function clearWindow(state) {
  state.windowMs = state.costMs = state.frames = state.updates = 0;
}

function resetPressure(state) {
  clearWindow(state);
  state.pressureMs = state.healthyMs = 0;
}

/** Stop/rebuild must discard this owner's scheduling and measurement history. */
export function resetAdaptiveCadence(runtime) { states.delete(runtime); }

/**
 * Return a due update or null. Only elapsed time already accepted by the ticker
 * is accumulated. At the 10 Hz floor, a due interval can contain under 100 ms
 * carried time plus one <=100 ms incoming tick. The main loop explicitly allows
 * up to seven coalesced movement steps for that bounded combined interval.
 * Paused ticks run their ordinary pause bookkeeping while retaining unpaused debt.
 */
export function prepareAdaptiveCadenceTick(runtime, deltaMS, {
  targetFps = 0, mode = "adaptive", paused = false, profiling = false,
  hidden = false, frameGapMs = deltaMS, force = false
} = {}) {
  targetFps = [15, 20, 30, 60].includes(targetFps) ? targetFps : 0;
  const enabled = targetFps > 0 && mode !== "high-density";
  const delta = Number.isFinite(deltaMS) && deltaMS > 0 ? Math.min(deltaMS, 100) : 0;
  let state = states.get(runtime);
  const changed = !state || state.targetFps !== targetFps || state.enabled !== enabled;
  if (changed) {
    const pendingMs = state?.pendingMs ?? 0;
    state = {targetFps, enabled, effectiveFps: enabled ? targetFps : 0, pendingMs,
      phaseMs: 0, pressureMs: 0, healthyMs: 0, observedSceneFps: 0,
      observedUpdateFps: 0, costShare: 0, reason: enabled ? "target" :
        mode === "high-density" ? "high-density" : "off"};
    clearWindow(state);
    states.set(runtime, state);
  }
  state.sampleEligible = enabled && !paused && !profiling && !hidden &&
    Number.isFinite(frameGapMs) && frameGapMs > 0 && frameGapMs <= 100;
  if (!state.sampleEligible) resetPressure(state);
  if (state.sampleEligible) {state.windowMs += frameGapMs; state.frames++;}
  if (paused) {
    state.reason = "paused";
    return {deltaMS: delta, coalesced: false};
  }
  state.pendingMs += delta;
  state.phaseMs += delta;
  const badGap = !Number.isFinite(frameGapMs) || frameGapMs <= 0 || frameGapMs > 100;
  const bypass = !enabled || hidden || badGap;
  const interval = enabled ? 1000 / state.effectiveFps : 0;
  if (!bypass && !force && !changed && state.phaseMs + EPSILON < interval) return null;
  const elapsed = state.pendingMs;
  state.pendingMs = 0;
  state.phaseMs = bypass || force || changed ? 0 : Math.max(0, state.phaseMs % interval);
  // Avoid a floating-point remainder of almost one full interval at exact boundaries.
  if (interval - state.phaseMs < EPSILON) state.phaseMs = 0;
  state.reason = !enabled ? mode === "high-density" ? "high-density" : "off" :
    hidden ? "background" : badGap ? "frame-gap" : profiling ? "profiling" :
      ["paused", "profiling", "background", "frame-gap"].includes(state.reason) ? "target" : state.reason;
  return {deltaMS: elapsed, coalesced: enabled || elapsed > delta + EPSILON,
    measure: state.sampleEligible};
}

/** Charge only completed main-loop work. Call with zero after a skipped tick. */
export function recordAdaptiveCadenceCost(runtime, costMs, updated = true) {
  const state = states.get(runtime);
  if (!state?.sampleEligible) return;
  if (!Number.isFinite(costMs) || costMs < 0) {resetPressure(state); return;}
  state.costMs = Math.min(10000, state.costMs + costMs);
  if (updated) state.updates++;
  if (state.windowMs + EPSILON < 1000) return;
  const elapsed = state.windowMs;
  const frameMs = elapsed / state.frames;
  state.observedSceneFps = 1000 / frameMs;
  state.observedUpdateFps = state.updates * 1000 / elapsed;
  state.costShare = state.costMs / elapsed;
  const period = 1000 / state.targetFps;
  const pressured = state.frames >= 10 && frameMs > period * 1.1 && state.costShare >= 0.1;
  const healthy = state.frames >= 10 && frameMs <= period * 1.02;
  state.pressureMs = pressured ? state.pressureMs + elapsed : 0;
  state.healthyMs = healthy ? state.healthyMs + elapsed : 0;
  if (state.pressureMs + EPSILON >= 2000) {
    state.effectiveFps = [...RATES].reverse().find(rate => rate < state.effectiveFps) ?? 10;
    state.reason = "module-pressure";
    state.pressureMs = state.healthyMs = 0;
  } else if (state.healthyMs + EPSILON >= 8000) {
    state.effectiveFps = Math.min(state.targetFps,
      RATES.find(rate => rate > state.effectiveFps) ?? state.targetFps);
    state.reason = "recovery";
    state.pressureMs = state.healthyMs = 0;
  }
  clearWindow(state);
}

/** Detached, finite plain diagnostics; private timing state never escapes. */
export function getAdaptiveCadenceDiagnostics(runtime) {
  const state = states.get(runtime);
  return {enabled: state?.enabled ?? false, targetFps: state?.targetFps ?? 0,
    effectiveFps: state?.effectiveFps ?? 0, pendingMs: state?.pendingMs ?? 0,
    observedSceneFps: state?.observedSceneFps ?? 0, observedUpdateFps: state?.observedUpdateFps ?? 0,
    moduleCostShare: state?.costShare ?? 0, reason: state?.reason ?? "off"};
}
