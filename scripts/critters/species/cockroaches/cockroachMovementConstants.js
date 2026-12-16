// Purpose: Define fixed panic wall-follow and Region recovery defaults.

export const DEFAULT_SKITTER_WALL_FOLLOW_SPEED_MULTIPLIER =
  0.9;

export const DEFAULT_SKITTER_WALL_FOLLOW_MINIMUM_REMAINING_FRACTION =
  0.35;

export const DEFAULT_SKITTER_WALL_FOLLOW_FALLBACK_FRACTION =
  0.75;

/**
 * Short threat-suppression window after a Region boundary veto.
 *
 * Without this, a token on the wrong side of a restricted habitat can keep
 * reapplying the same flee vector every frame, so the cockroach repeatedly
 * pushes into the invisible Region edge. The recovery window lets the already
 * selected inward/allowed heading take effect for a brief period.
 */
export const DEFAULT_REGION_SKITTER_SUPPRESSION_RANGE_MS =
  Object.freeze([
    650,
    1250
  ]);

/**
 * Fraction of panic speed used by the immediate inward recovery step.
 */
export const DEFAULT_REGION_SKITTER_RECOVERY_SPEED_MULTIPLIER =
  0.65;
