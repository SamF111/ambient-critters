// scripts/rendering/warmup/warmupScheduler.js
// Purpose: Cooperatively drain warm-up work without changing simulation order.

export class WarmupCancelledError extends Error {
  constructor() {
    super("Population warm-up was superseded.");
    this.name = "WarmupCancelledError";
  }
}

/**
 * Yield between atomic critter updates when the wall-clock budget is spent.
 * A single species update cannot be preempted, so this is a soft slice limit.
 * Native scheduler continuations avoid nested-timer clamping where available.
 * Timers provide a fallback even when a hidden tab is not receiving rAF.
 * The clock and yield function are injectable for deterministic tests.
 */
export async function drainWarmupWork(work, {
  budgetMs = 4,
  now = () => globalThis.performance?.now?.() ?? Date.now(),
  yieldTask = () => typeof globalThis.scheduler?.yield === "function"
    ? globalThis.scheduler.yield()
    : new Promise(resolve => setTimeout(resolve, 0)),
  isCancelled = () => false
} = {}) {
  const budget = Number.isFinite(budgetMs) && budgetMs > 0 ? budgetMs : 4;
  let sliceStart = now();
  let yieldCount = 0;
  let maximumSliceMs = 0;
  try {
    while (true) {
      if (isCancelled()) throw new WarmupCancelledError();
      const next = work.next();
      const elapsed = Math.max(0, now() - sliceStart);
      maximumSliceMs = Math.max(maximumSliceMs, elapsed);
      if (next.done) {
        return Object.freeze({...next.value, yieldCount, maximumSliceMs});
      }
      if (elapsed >= budget) {
        yieldCount += 1;
        await yieldTask();
        sliceStart = now();
      }
    }
  } finally {
    work.return?.();
  }
}
