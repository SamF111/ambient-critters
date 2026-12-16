// scripts/rendering/animation/backgroundWorkBudget.js
// Purpose: Share a soft background CPU budget and fair cursors across populations.
import {getPopulationPerformanceMode, getTargetSceneFps} from "../../config/moduleSettings.js";
import {limitCritterMovementDebt} from "./movementDebt.js";
export const BACKGROUND_WORK_BUDGET_MS = 4;
export const MAXIMUM_BACKGROUND_CATCHUP_MS = 500;
const states = new WeakMap();
const cadenceAllowances = new WeakMap();
const MANUAL_MOVEMENT_STEP_MS = 1000 / 30;
const MAXIMUM_CARRIED_ALLOWANCE_MS = BACKGROUND_WORK_BUDGET_MS * 4;

/** Count the behavior passes manual scheduling would have supplied on these
 * accepted raw ticks, including its three-step clamp. Do not multiply every
 * host tick: fast hosts already skip manual behavior passes below 30 Hz.
 * The 10 Hz cadence floor carries <100 ms plus one <=100 ms incoming tick,
 * so four manual-pass allowances bound the next background burst to 16 ms. */
export function recordBackgroundWorkBudgetTick(runtime, deltaMS, {
  enabled = false, paused = false, movementAccumulatorMs = 0
} = {}) {
  if (!runtime || typeof runtime !== "object") return;
  if (!enabled) {cadenceAllowances.delete(runtime); return;}
  if (paused) return;
  let state = cadenceAllowances.get(runtime);
  if (!state || state.generationId !== runtime.generationId) {
    state = {generationId: runtime.generationId, creditMs: 0,
      accumulatorMs: Number.isFinite(movementAccumulatorMs) ? Math.max(0, Math.min(100, movementAccumulatorMs)) : 0};
    cadenceAllowances.set(runtime, state);
  }
  const delta = Number.isFinite(deltaMS) && deltaMS > 0 ? Math.min(deltaMS, 100) : 0;
  state.accumulatorMs = Math.min(state.accumulatorMs + delta, MANUAL_MOVEMENT_STEP_MS * 3);
  const steps = Math.min(3, Math.floor((state.accumulatorMs + 0.000001) / MANUAL_MOVEMENT_STEP_MS));
  if (steps > 0) {
    state.accumulatorMs = Math.max(0, state.accumulatorMs - steps * MANUAL_MOVEMENT_STEP_MS);
    state.creditMs = Math.min(MAXIMUM_CARRIED_ALLOWANCE_MS, state.creditMs + BACKGROUND_WORK_BUDGET_MS);
  }
}

/** Stop/restart, unavailable simulation and manual policy discard old credit. */
export function resetBackgroundWorkBudgetTick(runtime) {cadenceAllowances.delete(runtime);}

/** Charge only background work; an atomic species update may exceed the budget.
 * Weak cursors survive frame changes without retaining removed populations.
 * The main loop coalesces logical steps into one behaviour pass per tick.
 */
export function createBackgroundWorkBudget(runtime, now = () => performance.now(), {carryCadenceAllowance = false} = {}) {
  let state = states.get(runtime);
  if (!state) {
    state = {populationOffset: 0, critterOffsets: new WeakMap(), workPasses: 0,
      incomingSimulationMs: 0, processedSimulationMs: 0, discardedSimulationMs: 0,
      visibleCritterOffsets: new WeakMap(), serviceAges: new WeakMap()};
    states.set(runtime, state);
  }
  const unrestricted = getPopulationPerformanceMode() === "high-density";
  let allowance = cadenceAllowances.get(runtime);
  if (allowance && (unrestricted || getTargetSceneFps() === 0 || allowance.generationId !== runtime.generationId)) {
    cadenceAllowances.delete(runtime); allowance = null;
  }
  const budgetMs = carryCadenceAllowance && allowance ? allowance.creditMs : BACKGROUND_WORK_BUDGET_MS;
  // Spend the offer once, even if no background work is due. Unused CPU time
  // cannot become an ever-growing reserve for a later frame.
  if (carryCadenceAllowance && allowance) allowance.creditMs = 0;
  state.workPasses += 1;
  return {
    state, now, spentMs: 0, completed: 0, deferred: 0,
    incomingSimulationMs: 0, processedSimulationMs: 0, discardedSimulationMs: 0, discardedCritterCount: 0,
    visiblePass: false, reserveHiddenWork: false, visibleCompleted: 0, hiddenCompleted: 0, visibleDeferred: 0, hiddenDeferred: 0,
    maxVisibleServiceAgeMs: 0, maxHiddenServiceAgeMs: 0,
    maxVisiblePendingSimulationMs: 0, maxHiddenPendingSimulationMs: 0,
    // A nullable allowance is JSON-safe and makes unrestricted status explicit.
    // The scheduler still visits each critter only once per finite pass.
    unrestricted, budgetMs: unrestricted ? null : budgetMs,
    pendingCritterCount: 0, maxPendingSimulationMs: 0, totalPendingSimulationMs: 0,
    // Call only for due or catch-up work left after this pass. Ordinary cadence
    // accumulation is not overdue. This is simulation time, not wall-clock age.
    recordPending(elapsedMs, visible = false) {
      if (!Number.isFinite(elapsedMs) || elapsedMs <= 0.001) return;
      this.pendingCritterCount += 1;
      this.totalPendingSimulationMs += elapsedMs;
      this.maxPendingSimulationMs = Math.max(this.maxPendingSimulationMs, elapsedMs);
      const key = visible ? "maxVisiblePendingSimulationMs" : "maxHiddenPendingSimulationMs";
      this[key] = Math.max(this[key], elapsedMs);
    },
    // Summed logical simulation time, not CPU time. Cadence accumulation is
    // demand even when not due; discarded dormant/death time is never service.
    recordIncoming(elapsedMs, critter) {
      if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
      this.incomingSimulationMs += elapsedMs;
      state.incomingSimulationMs += elapsedMs;
      if (critter) state.serviceAges.set(critter, (state.serviceAges.get(critter) ?? 0) + elapsedMs);
    },
    recordProcessed(elapsedMs, critter) {
      if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
      this.processedSimulationMs += elapsedMs;
      state.processedSimulationMs += elapsedMs;
      if (critter) state.serviceAges.set(critter, 0);
    },
    recordServiceAge(critter, visible) {
      const key = visible ? "maxVisibleServiceAgeMs" : "maxHiddenServiceAgeMs";
      this[key] = Math.max(this[key], state.serviceAges.get(critter) ?? 0);
    },
    limitMovementDebt(critter, elapsedMS, accruedMS = elapsedMS, limitMS) {
      const discarded = limitCritterMovementDebt(critter, elapsedMS, {unrestricted, accruedMS, limitMS});
      if (discarded <= 0) return;
      this.discardedCritterCount += 1;
      this.discardedSimulationMs += discarded;
      state.discardedSimulationMs += discarded;
    },
    // Visible work goes first, reserving the same quarter share for hidden work.
    // An atomic update can overrun either boundary; the total allowance is shared.
    get exhausted() { return !this.unrestricted && this.spentMs >= (this.visiblePass && this.reserveHiddenWork ? this.budgetMs * 0.75 : this.budgetMs); },
    record(startedAt, visible = false) {
      this.spentMs += Math.max(0, now() - startedAt);
      this.completed += 1;
      this[visible ? "visibleCompleted" : "hiddenCompleted"] += 1;
    }
  };
}
