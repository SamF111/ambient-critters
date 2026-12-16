// scripts/rendering/animation/clientPopulationPolicy.js
// Purpose: conservatively retire local simulation slots under sustained overload,
// retaining identities and scene requests. This never edits documents or death state.
import {createSimulationWorkBalance, resetSimulationWorkBalance, observeSimulationWorkBalance}
  from "./simulationWorkBalance.js";
const states = new WeakMap();
const FADE_MS = 2000;
const PRESSURE_MS = 15000;
const RECOVERY_MS = 60000;

export function isClientDensitySuppressed(critter) { return critter?.clientDensitySuppressed === true; }
export function getClientDensityAlpha(critter) { return critter?.clientDensityAlpha ?? 1; }

function protectedCritter(critter) {
  return !critter || critter.deathRecord || critter.webCaptured === true || critter.squashPending === true ||
    critter.timeSensitivityActive === false || critter.motionSuppressed === true || critter.behaviourSuppressed === true ||
    critter.lifecycleState === "dead-hold" || critter.lifecycleState === "fading";
}

/** Elapsed time comes only from unpaused ticker calls. No wall-clock catch-up,
 * profiler samples, or isolated large frame gaps count as sustained pressure. */
export function updateClientPopulationPolicy(runtime, deltaMS, {mode = "adaptive", profiling = false} = {}) {
  mode = mode === "high-density" ? mode : "adaptive";
  let state = states.get(runtime);
  if (!state && mode !== "adaptive") {
    if (runtime.clientPopulationPolicy?.mode !== mode || runtime.clientPopulationPolicy?.allocated !== runtime.critters?.length) {
      runtime.clientPopulationPolicy = {mode, allocated: runtime.critters?.length ?? 0, suppressed: 0, retiring: 0};
    }
    return;
  }
  if (!state) {
    state = {time: 0, sampleAt: 0, pressure: 0, healthy: 0, lastChange: 0, retired: new Map(),
      balance: createSimulationWorkBalance(), provenActive: 0, mode};
    states.set(runtime, state);
  }
  const delta = Math.min(100, Math.max(0, Number(deltaMS) || 0));
  state.time += delta;
  if (state.mode !== mode) {
    resetSimulationWorkBalance(state.balance);
    state.pressure = state.healthy = 0;
    state.mode = mode;
  }
  // Diagnostic overhead must not change the population being measured.
  if (profiling) {
    state.pressure = 0;
    state.healthy = 0;
    resetSimulationWorkBalance(state.balance);
    state.sampleAt = state.time;
    if (runtime.clientPopulationPolicy) runtime.clientPopulationPolicy.profilingHeld = true;
    return;
  }
  for (const [critter, entry] of state.retired) {
    if (protectedCritter(critter)) entry.restore = true;
    if (!entry.restore && isClientDensitySuppressed(critter)) continue;
    const alpha = Math.max(0, Math.min(1, getClientDensityAlpha(critter) + (entry.restore ? 1 : -1) * delta / FADE_MS));
    critter.clientDensityAlpha = alpha;
    critter.clientDensitySuppressed = alpha === 0 && !entry.restore;
    if (entry.restore && alpha === 1) {
      delete critter.clientDensityAlpha;
      delete critter.clientDensitySuppressed;
      state.retired.delete(critter);
    }
  }
  if (state.time - state.sampleAt < 1000) return;
  const elapsed = Math.min(1100, state.time - state.sampleAt);
  state.sampleAt = state.time;
  const critters = Array.isArray(runtime.critters) ? runtime.critters : [];
  const members = state.retired.size ? new Set(critters) : null;
  for (const critter of state.retired.keys()) if (!members.has(critter)) {
    delete critter.clientDensityAlpha;
    delete critter.clientDensitySuppressed;
    state.retired.delete(critter);
  }
  const budget = runtime.backgroundSimulationBudget;
  const membershipChanged = state.members !== runtime.critters || state.memberCount !== critters.length;
  if (membershipChanged) {
    state.pressure = 0;
    state.healthy = 0;
    state.provenActive = 0;
    resetSimulationWorkBalance(state.balance);
    state.members = runtime.critters;
    state.memberCount = critters.length;
  }
  const fresh = budget && budget.observedAt !== state.observedAt;
  state.observedAt = budget?.observedAt;
  const active = Math.max(1, critters.length - [...state.retired.keys()].filter(isClientDensitySuppressed).length);
  const mean = (budget?.totalPendingSimulationMs ?? 0) / active;
  const balance = observeSimulationWorkBalance(state.balance, budget, elapsed);
  // Expiry bounds retained debt; it cannot hide a continuing service deficit.
  // Discarded time is pressure evidence, never credited to the service ratio.
  const historicalPressure = budget?.maxPendingSimulationMs > 2500 &&
    budget.pendingCritterCount / active >= 0.1 && mean > 500;
  const overloaded = !membershipChanged && fresh && budget.deferred > 0 &&
    (historicalPressure || balance.discardedMs > 0) && balance.growing;
  const healthy = !membershipChanged && fresh && budget.maxPendingSimulationMs < 750 && mean < 200 &&
    balance.keepingUp && balance.discardedMs === 0;
  state.pressure = mode === "adaptive" && !profiling && overloaded ? state.pressure + elapsed : 0;
  state.healthy = mode === "adaptive" && !profiling && healthy ? state.healthy + elapsed : 0;
  // Only low-debt, budgeted operation establishes a population proven healthy.
  // Probes above that cohort stay small; an earlier healthy cohort can recover
  // in larger bounded steps after a temporary overload has ended.
  if (!healthy || state.healthyCandidate !== active) {
    state.healthyCandidate = healthy ? active : null;
    state.healthyCountSince = state.time;
  }
  if (state.healthy >= PRESSURE_MS && state.time - state.healthyCountSince >= PRESSURE_MS && balance.incomingMs > 0) {
    state.provenActive = Math.max(state.provenActive, active);
  }

  if (!profiling && state.pressure >= PRESSURE_MS && state.time - state.lastChange >= PRESSURE_MS) {
    // Small proportional cuts preserve population diversity. Stable array order
    // breaks ties; offscreen/vision-hidden slots are preferred without reshuffling
    // an existing retired cohort whenever the camera moves.
    const groups = new Map();
    for (const critter of critters) {
      const key = critter?.populationId ?? critter?.typeId ?? "default";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(critter);
    }
    for (const group of groups.values()) {
      const available = group.filter(c => !protectedCritter(c) && !state.retired.has(c));
      const count = Math.min(Math.floor(group.length * 0.05),
        Math.max(0, available.length - Math.max(1, Math.ceil(group.length * 0.1))));
      available.sort((a, b) => Number(a.viewportVisible === true && a.visibleByVision !== false) -
        Number(b.viewportVisible === true && b.visibleByVision !== false));
      for (const critter of available.slice(0, count)) state.retired.set(critter, {restore: false});
    }
    state.pressure = 0;
    state.lastChange = state.time;
  } else if (!profiling && ((mode !== "adaptive" && state.time - state.lastChange >= 5000) ||
      (state.healthy >= RECOVERY_MS && state.time - state.lastChange >= 30000))) {
    const knownHealthyGap = Math.max(0, state.provenActive - active);
    const count = mode !== "adaptive" ? Math.max(1, Math.floor(critters.length * 0.05))
      : knownHealthyGap > 0 ? Math.min(knownHealthyGap, Math.max(1, Math.floor(critters.length * 0.05)))
      : Math.max(1, Math.floor(critters.length * 0.01));
    let restored = 0;
    for (const [critter, entry] of state.retired) if (!entry.restore && restored < count) {
      if (protectedCritter(critter)) continue;
      entry.restore = true;
      critter.clientDensitySuppressed = false;
      restored++;
    }
    state.lastChange = state.time;
  }
  runtime.clientPopulationPolicy = {mode, allocated: critters.length,
    suppressed: [...state.retired.keys()].filter(isClientDensitySuppressed).length,
    retiring: [...state.retired.values()].filter(entry => !entry.restore).length,
    pressureMs: state.pressure, healthyMs: state.healthy, profilingHeld: profiling,
    provenHealthyCount: state.provenActive, workBalance: balance};
}
