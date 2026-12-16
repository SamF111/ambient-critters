// scripts/rendering/renderer/critter/movementVariationSnapshot.js

/**
 * Purpose
 *
 * This renderer helper snapshots and restores the generic movement-speed
 * variation fields owned by local rendering. It exists so respawn rollback can
 * preserve the previous movement multiplier without making the variation
 * generator own failure recovery details.
 */

/**
 * Snapshot renderer-owned movement variation before a respawn reset.
 *
 * @param {object} critter - Mutable critter runtime state.
 * @returns {Readonly<object>} Previous movement variation state.
 */
export function snapshotCritterMovementVariationState(
  critter
) {
  return Object.freeze({
    movementSpeedMultiplier:
      critter.movementSpeedMultiplier
  });
}

/**
 * Restore renderer-owned movement variation after a failed respawn reset.
 *
 * @param {object} critter - Mutable critter runtime state.
 * @param {object} movementVariationState - Previous movement variation state.
 */
export function restoreCritterMovementVariationState(
  critter,
  movementVariationState
) {
  if (
    !movementVariationState ||
    typeof movementVariationState !==
      "object"
  ) {
    return;
  }

  critter.movementSpeedMultiplier =
    movementVariationState.movementSpeedMultiplier;
}
