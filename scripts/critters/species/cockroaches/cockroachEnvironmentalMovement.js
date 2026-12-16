// scripts/critters/species/cockroaches/cockroachEnvironmentalMovement.js
// Purpose: Apply environmental movement bursts and resolve their speed, direction, and steering priority.

import {
  getLoiterMoveBurstRangeMs,
  normaliseNonNegativeNumber,
  normalisePositiveNumber,
  normaliseRotation,
  sampleRange
} from "./cockroachUtilities.js";

import {
  turnCockroachTowards
} from "./cockroachTurning.js";

/**
 * Apply environmental influence by forcing a short movement burst if needed.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} influence - Environmental influence snapshot.
 */
export function applyCockroachEnvironmentalInfluence(
  critter,
  updateContext,
  influence
) {
  if (
    !influence ||
    influence.active !==
      true ||
    influence.forceMovement !==
      true
  ) {
    return;
  }

  const burstRangeMs =
    Array.isArray(
      influence.burstRangeMs
    )
      ? influence.burstRangeMs
      : getLoiterMoveBurstRangeMs(
          updateContext.preset
        );

  const burstMs =
    sampleRange(
      burstRangeMs,
      critter.random
    );

  if (
    influence.kind ===
      "crowding"
  ) {
    critter.cockroachCrowdingBurstRemainingMs =
      Math.max(
        normaliseNonNegativeNumber(
          critter.cockroachCrowdingBurstRemainingMs,
          0
        ),
        burstMs
      );

    if (
      Number.isFinite(
        influence.direction
      )
    ) {
      critter.cockroachCrowdingDirection =
        normaliseRotation(
          influence.direction
        );
    }
  }

  if (
    influence.kind ===
      "harbourage"
  ) {
    critter.cockroachHarbourageReturnRemainingMs =
      Math.max(
        normaliseNonNegativeNumber(
          critter.cockroachHarbourageReturnRemainingMs,
          0
        ),
        burstMs
      );

    if (
      Number.isFinite(
        influence.direction
      )
    ) {
      critter.cockroachHarbourageReturnDirection =
        normaliseRotation(
          influence.direction
        );
    }
  }

  if (
    influence.kind ===
      "darkness"
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      Math.max(
        normaliseNonNegativeNumber(
          critter.cockroachDarknessSeekRemainingMs,
          0
        ),
        burstMs
      );

    if (
      Number.isFinite(
        influence.direction
      )
    ) {
      critter.cockroachDarknessSeekDirection =
        normaliseRotation(
          influence.direction
        );
    }
  }

  critter.cockroachLoiterMode =
    "burst";

  critter.cockroachLoiterRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachLoiterRemainingMs,
        0
      ),
      burstMs
    );

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;
}

/**
 * Turn a calm moving cockroach according to active crowding/harbourage bias.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function applyCockroachEnvironmentalMovementBias(
  critter,
  updateContext
) {
  const targetDirection =
    resolveCockroachEnvironmentalDirection(
      critter
    );

  if (
    targetDirection ===
      null
  ) {
    return;
  }

  const turnStrength =
    resolveCockroachEnvironmentalTurnStrength(
      critter
    );

  if (
    turnStrength <=
      0
  ) {
    return;
  }

  turnCockroachTowards(
    critter,
    targetDirection,
    updateContext,
    turnStrength
  );
}

/**
 * Resolve the current environmental movement speed multiplier.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number} Positive movement multiplier.
 */
export function resolveCockroachEnvironmentalSpeedMultiplier(
  critter
) {
  if (
    isCockroachCrowdingMovementActive(
      critter
    )
  ) {
    return normalisePositiveNumber(
      critter.cockroachDebugCrowdingSpeedMultiplier,
      1
    );
  }

  if (
    isCockroachDarknessSeekingActive(
      critter
    )
  ) {
    return normalisePositiveNumber(
      critter.cockroachDebugDarknessSpeedMultiplier,
      1
    );
  }

  if (
    isCockroachHarbourageReturnActive(
      critter
    )
  ) {
    return normalisePositiveNumber(
      critter.cockroachDebugHarbourageSpeedMultiplier,
      1
    );
  }

  return 1;
}

/**
 * Resolve the current calm environmental movement mode.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {string} Movement mode identifier.
 */
export function resolveCockroachCalmMovementMode(
  critter
) {
  if (
    isCockroachCrowdingMovementActive(
      critter
    )
  ) {
    return "crowding";
  }

  if (
    isCockroachDarknessSeekingActive(
      critter
    )
  ) {
    return "darkness";
  }

  if (
    isCockroachHarbourageReturnActive(
      critter
    )
  ) {
    return "harbourage";
  }

  return "loiter";
}

/**
 * Resolve an environmental target direction, if one is active.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number|null} Target direction or null.
 */
export function resolveCockroachEnvironmentalDirection(
  critter
) {
  if (
    isCockroachCrowdingMovementActive(
      critter
    ) &&
    Number.isFinite(
      Number(
        critter.cockroachCrowdingDirection
      )
    )
  ) {
    return normaliseRotation(
      critter.cockroachCrowdingDirection
    );
  }

  if (
    isCockroachDarknessSeekingActive(
      critter
    ) &&
    Number.isFinite(
      Number(
        critter.cockroachDarknessSeekDirection
      )
    )
  ) {
    return normaliseRotation(
      critter.cockroachDarknessSeekDirection
    );
  }

  if (
    isCockroachHarbourageReturnActive(
      critter
    ) &&
    Number.isFinite(
      Number(
        critter.cockroachHarbourageReturnDirection
      )
    )
  ) {
    return normaliseRotation(
      critter.cockroachHarbourageReturnDirection
    );
  }

  return null;
}

/**
 * Resolve the active environmental turn strength.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number} Non-negative turn strength.
 */
export function resolveCockroachEnvironmentalTurnStrength(
  critter
) {
  if (
    isCockroachCrowdingMovementActive(
      critter
    )
  ) {
    return normaliseNonNegativeNumber(
      critter.cockroachDebugCrowdingTurnStrength,
      0
    );
  }

  if (
    isCockroachDarknessSeekingActive(
      critter
    )
  ) {
    return normaliseNonNegativeNumber(
      critter.cockroachDebugDarknessTurnStrength,
      0
    );
  }

  if (
    isCockroachHarbourageReturnActive(
      critter
    )
  ) {
    return normaliseNonNegativeNumber(
      critter.cockroachDebugHarbourageTurnStrength,
      0
    );
  }

  return 0;
}

/**
 * Determine whether crowding currently forces or continues movement.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {boolean} True when crowding movement is active.
 */
export function isCockroachCrowdingMovementActive(
  critter
) {
  return normaliseNonNegativeNumber(
    critter.cockroachCrowdingBurstRemainingMs,
    0
  ) >
    0;
}

/**
 * Determine whether harbourage return currently forces or continues movement.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {boolean} True when harbourage return movement is active.
 */
export function isCockroachHarbourageReturnActive(
  critter
) {
  return normaliseNonNegativeNumber(
    critter.cockroachHarbourageReturnRemainingMs,
    0
  ) >
    0;
}

/**
 * Determine whether darkness seeking currently forces or continues movement.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {boolean} True when darkness-seeking movement is active.
 */
export function isCockroachDarknessSeekingActive(
  critter
) {
  return normaliseNonNegativeNumber(
    critter.cockroachDarknessSeekRemainingMs,
    0
  ) >
    0;
}
