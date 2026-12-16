// scripts/simulation/movement/regionMovementQueries.js
// Purpose: reuse one exact Region point within a single synchronous movement
// update. Custom callbacks and external indexes keep their existing call behavior.
import {isOwnedRegionRestrictionIndex, isPointAllowedByRegionRestriction} from "../../spatial/regionRestrictionIndex.js";

const nativePredicates = new WeakMap();

/** Preserve numeric and point-object calls for a module-owned Region index. */
export function createNativeRegionMovementPredicate(index) {
  if (!isOwnedRegionRestrictionIndex(index)) return null;
  const predicate = (x, y) => isPointAllowedByRegionRestriction(index,
    x && typeof x === "object" ? x.x : x, x && typeof x === "object" ? x.y : y);
  nativePredicates.set(predicate, index);
  return predicate;
}

/** Authorise the wider broad phase only for the exact index this predicate reads. */
export function hasNativeRegionMovementPredicate(context) {
  const index = context?.regionRestrictionIndex;
  return Boolean(index && nativePredicates.get(context.isMovementPointAllowed) === index);
}

/**
 * Each call creates its own one-point scope. Nothing survives the movement
 * update, and distinct coordinates always take the authoritative query path.
 *
 * @param {object} context - Movement context.
 * @param {boolean} [ownsContext=false] - The caller just created this context and has not shared it.
 * @returns {object} Context with the per-update predicate, when eligible.
 */
export function createMovementRegionQueryContext(context, ownsContext = false) {
  const predicate = context?.isMovementPointAllowed;
  const index = nativePredicates.get(predicate);
  if (context?.regionRestrictionActive !== true || !index) return context;
  let ready = false, firstX, firstY, firstAnswer;
  const scopedPredicate = (x, y) => {
    if (ready) return typeof x === "number" && typeof y === "number" &&
      x === firstX && y === firstY ? firstAnswer : predicate(x, y);
    firstX = x;
    firstY = y;
    firstAnswer = predicate(x, y);
    ready = true;
    return firstAnswer;
  };
  nativePredicates.set(scopedPredicate, index);
  if (ownsContext) {
    context.isMovementPointAllowed = scopedPredicate;
    return Object.freeze(context);
  }
  return Object.freeze({...context, isMovementPointAllowed: scopedPredicate});
}
