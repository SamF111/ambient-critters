// scripts/rendering/animation/simulationWorkBalance.js
// Purpose: compare incoming and serviced logical time across complete scheduler
// passes. Retirement/death debt discarded elsewhere is never credited as service.
const WINDOW_MS = 5000;
const NO_BALANCE = Object.freeze({ready: false, fresh: false, windowMs: 0,
  incomingMs: 0, processedMs: 0, discardedMs: 0, serviceRatio: null, growing: false, keepingUp: false});

export function createSimulationWorkBalance() {
  return {baseline: null, samples: [], elapsedMs: 0, incomingMs: 0, processedMs: 0, discardedMs: 0};
}

export function resetSimulationWorkBalance(state) {
  state.baseline = null;
  state.samples.length = 0;
  state.elapsedMs = state.incomingMs = state.processedMs = state.discardedMs = 0;
}

/** Cumulative totals include every pass between observations, not just the last
 * sampled frame. Mode/membership/profiler boundaries are reset by the owner. */
export function observeSimulationWorkBalance(state, budget, elapsedMs) {
  const incoming = budget?.cumulativeIncomingSimulationMs;
  const processed = budget?.cumulativeProcessedSimulationMs;
  const discarded = budget?.cumulativeDiscardedSimulationMs ?? 0;
  const passes = budget?.workPasses;
  if (![incoming, processed, discarded, passes, elapsedMs].every(Number.isFinite) ||
      incoming < 0 || processed < 0 || discarded < 0 || passes < 1 || elapsedMs <= 0) {
    resetSimulationWorkBalance(state);
    return NO_BALANCE;
  }
  const previous = state.baseline;
  if (previous && passes === previous.passes) {
    resetSimulationWorkBalance(state);
    state.baseline = {incoming, processed, discarded, passes};
    return NO_BALANCE;
  }
  if (!previous || passes < previous.passes || incoming < previous.incoming || processed < previous.processed || discarded < previous.discarded) {
    resetSimulationWorkBalance(state);
    state.baseline = {incoming, processed, discarded, passes};
    return NO_BALANCE;
  }
  state.baseline = {incoming, processed, discarded, passes};
  const sample = {elapsedMs, incoming: incoming - previous.incoming, processed: processed - previous.processed,
    discarded: discarded - previous.discarded};
  state.samples.push(sample);
  state.elapsedMs += elapsedMs;
  state.incomingMs += sample.incoming;
  state.processedMs += sample.processed;
  // Keep complete sample intervals spanning at least five seconds; never prune
  // by frame rate or reinterpret a missing/stale interval as spare capacity.
  while (state.samples.length > 1 && state.elapsedMs - state.samples[0].elapsedMs >= WINDOW_MS) {
    const removed = state.samples.shift();
    state.elapsedMs -= removed.elapsedMs;
    state.incomingMs -= removed.incoming;
    state.processedMs -= removed.processed;
  }
  // A tiny cancellation residue must not look like ongoing expiry and block
  // recovery forever. Sum retained samples so a no-discard window is exactly zero.
  state.discardedMs = state.samples.reduce((sum, entry) => sum + entry.discarded, 0);
  const ready = state.elapsedMs >= WINDOW_MS;
  const ratio = state.incomingMs > 0 ? state.processedMs / state.incomingMs : null;
  return Object.freeze({ready, fresh: true, windowMs: state.elapsedMs,
    incomingMs: state.incomingMs, processedMs: state.processedMs, discardedMs: state.discardedMs, serviceRatio: ratio,
    growing: ready && ratio !== null && ratio < 0.99,
    keepingUp: ready && (ratio === null || ratio >= 0.99)});
}
