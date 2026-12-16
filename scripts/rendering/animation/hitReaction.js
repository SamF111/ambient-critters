// scripts/rendering/animation/hitReaction.js

import {
  normaliseNonNegativeInteger
} from "./numberUtils.js";

import {
  isCritterAliveForSimulation
} from "./lifecycleState.js";

/**
 * Optional render-only confirmed-interaction reaction limits.
 *
 * Critter types opt in by assigning a positive hitReactionDurationMs to their
 * lightweight runtime state. Critter presets that do not opt in retain their
 * ordinary visible behaviour.
 */
const MAXIMUM_HIT_REACTION_DURATION_MS = 1000;
const DAMAGING_HIT_SCALE_COMPRESSION = 0.12;
const IMMUNE_HIT_SCALE_BOUNCE = 0.08;

/**
 * Resolve one optional socket-confirmed hit-reaction multiplier.
 *
 * No reaction is applied unless hitReactionDurationMs is explicitly positive.
 * This keeps current ants visually unchanged while allowing future critter
 * types to opt in without another animation-loop refactor.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {number} currentTime - Current timestamp.
 * @returns {number} Positive scale multiplier.
 */
export function resolveConfirmedHitScaleMultiplier(
  critter,
  currentTime
) {
  if (
    !isCritterAliveForSimulation(
      critter
    )
  ) {
    return 1;
  }

  const durationMs =
    normaliseHitReactionDurationMs(
      critter.hitReactionDurationMs
    );

  if (
    durationMs <=
      0
  ) {
    return 1;
  }

  const hitAt =
    Number(
      critter.lastSquishHitAt
    );

  if (
    !Number.isFinite(
      hitAt
    )
  ) {
    return 1;
  }

  const elapsedMs =
    currentTime -
    hitAt;

  if (
    elapsedMs <
      0
  ) {
    return 1;
  }

  if (
    elapsedMs >=
      durationMs
  ) {
    clearExpiredHitReactionState(
      critter
    );

    return 1;
  }

  const reactionProgress =
    elapsedMs /
    durationMs;

  const pulse =
    Math.sin(
      Math.PI *
      reactionProgress
    );

  const damage =
    normaliseNonNegativeInteger(
      critter.lastSquishDamage
    );

  const immune =
    critter.lastSquishImmune ===
      true ||
    damage ===
      0;

  return immune
    ? 1 +
        IMMUNE_HIT_SCALE_BOUNCE *
        pulse
    : 1 -
        DAMAGING_HIT_SCALE_COMPRESSION *
        pulse;
}

/**
 * Clear completed render-only interaction metadata.
 *
 * Durability progress remains untouched.
 *
 * @param {object} critter - Mutable local critter state.
 */
function clearExpiredHitReactionState(
  critter
) {
  critter.lastSquishHitAt =
    null;

  critter.lastSquishDamage =
    0;

  critter.lastSquishImmune =
    false;
}

/**
 * Normalise an optional hit-reaction duration.
 *
 * Zero or invalid values disable the reaction. Positive values are clamped to
 * a defensive maximum.
 *
 * @param {unknown} value - Candidate duration in milliseconds.
 * @returns {number} Safe reaction duration.
 */
function normaliseHitReactionDurationMs(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    return 0;
  }

  return Math.min(
    MAXIMUM_HIT_REACTION_DURATION_MS,
    numericValue
  );
}
