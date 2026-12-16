// scripts/critters/species/cockroaches/cockroachTurning.js
// Purpose: Shared bounded heading steering without importing either cockroach movement controller.

import {
  clamp,
  normalisePositiveNumber,
  normaliseRotation,
  resolveBaseTurnRate,
  shortestAngleDifference
} from "./cockroachUtilities.js";

/**
 * Turn toward a target with a bounded turn rate.
 *
 * Calm and environmental movement share this helper. Panic skittering does not
 * use it, so fleeing can change direction immediately.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {number} targetRotation - Target heading in radians.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {number} turnRateMultiplier - Temporary turn-rate multiplier.
 */
export function turnCockroachTowards(
  critter,
  targetRotation,
  updateContext,
  turnRateMultiplier
) {
  const currentRotation =
    normaliseRotation(
      critter.rotation
    );

  const safeTargetRotation =
    normaliseRotation(
      targetRotation
    );

  const difference =
    shortestAngleDifference(
      currentRotation,
      safeTargetRotation
    );

  const maximumTurn =
    resolveBaseTurnRate(
      critter,
      updateContext.preset
    ) *
    normalisePositiveNumber(
      turnRateMultiplier,
      1
    ) *
    (
      updateContext.deltaMS /
      1000
    );

  if (
    maximumTurn <=
      0
  ) {
    return;
  }

  const appliedTurn =
    clamp(
      difference,
      -maximumTurn,
      maximumTurn,
      0
    );

  critter.rotation =
    normaliseRotation(
      currentRotation +
        appliedTurn
    );
}
