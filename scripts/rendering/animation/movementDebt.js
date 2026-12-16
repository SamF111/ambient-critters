// scripts/rendering/animation/movementDebt.js
// Purpose: bound local Adaptive movement replay without moving sprites or changing
// lifecycle timestamps. Pre-existing excess is shed over two seconds of active ticks.
import {normaliseElapsedTime} from "./numberUtils.js";
export const HIDDEN_MOVEMENT_DEBT_MS = 500;
export const MINIMUM_VISIBLE_MOVEMENT_DEBT_MS = 100;
const ADOPTION_MS = 2000;
const transitions = new WeakMap();

export function resetCritterMovementDebtLimit(critter) {
  if (critter && typeof critter === "object") transitions.delete(critter);
}

/** Called once per eligible critter/pass, after background accrual or before
 * foreground catch-up. accruedMS is zero for foreground (its new step is direct).
 * Returns discarded logical time; it is never serviced movement or CPU time. */
export function limitCritterMovementDebt(critter, elapsedMS, {
  unrestricted = false, accruedMS = elapsedMS, limitMS = HIDDEN_MOVEMENT_DEBT_MS
} = {}) {
  if (unrestricted) {
    resetCritterMovementDebtLimit(critter);
    return 0;
  }
  const pending = normaliseElapsedTime(critter.offscreenElapsedMs);
  const elapsed = normaliseElapsedTime(elapsedMS);
  const limit = normaliseElapsedTime(limitMS) || HIDDEN_MOVEMENT_DEBT_MS;
  const accrued = normaliseElapsedTime(accruedMS);
  let transition = transitions.get(critter);
  if (!transition || transition.limit !== limit) {
    const inheritedExcess = Math.max(0, pending - accrued - limit);
    transition = {limit, excess: inheritedExcess, remainingMS: inheritedExcess > 0 ? ADOPTION_MS : 0};
    transitions.set(critter, transition);
  }
  transition.remainingMS = Math.max(0, transition.remainingMS - elapsed);
  // Preserve the current pass's accrual: a normal cadence boundary can overshoot
  // by one ticker step. Expire older excess, not ordinary batching or frame jitter.
  const ceiling = limit + accrued + transition.excess * transition.remainingMS / ADOPTION_MS;
  const discarded = Math.max(0, pending - ceiling);
  critter.offscreenElapsedMs = pending - discarded;
  return discarded;
}
