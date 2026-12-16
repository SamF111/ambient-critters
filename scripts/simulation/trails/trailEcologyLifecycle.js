// Purpose: Apply trail use, decay, retirement and influence expiry.

import {
  validateTrailEcologyState,
  incrementTrailEcologyRevision
} from "./trailEcologyState.js";

import {
  normaliseOptionalString,
  resolveTimestamp,
  normaliseFiniteNumber,
  clampNumber,
  resolveNullableTimestamp,
  normaliseNonNegativeNumber,
  wasTrailUsedRecently
} from "./trailEcologyValues.js";

import {
  TRAIL_LIFECYCLE_STATES
} from "./trailEcologyConstants.js";

/**
 * Mark one trail as recently used and optionally reinforce it.
 *
 * @param {object} state - Trail ecology state.
 * @param {string} trailId - Trail identifier.
 * @param {object} [options={}] - Use options.
 * @returns {boolean} True when a trail was updated.
 */
export function recordTrailUse(
  state,
  trailId,
  options = {}
) {
  validateTrailEcologyState(
    state
  );

  const id =
    normaliseOptionalString(
      trailId
    );

  if (!id) {
    return false;
  }

  const trail =
    state.trails.find(
      (
        candidate
      ) =>
        candidate?.id ===
          id
    );

  if (!trail) {
    return false;
  }

  const currentTime =
    resolveTimestamp(
      options.currentTime,
      Date.now()
    );

  const reinforcementAmount =
    normaliseFiniteNumber(
      options.reinforcementAmount,
      state.options.reinforcementAmount
    );

  trail.lastUsedAt =
    currentTime;

  trail.updatedAt =
    currentTime;

  trail.strength =
    clampNumber(
      Number(
        trail.strength
      ) +
        reinforcementAmount,
      state.options.minimumStrength,
      state.options.maximumStrength,
      state.options.initialStrength
    );

  if (
    trail.lifecycleState ===
      TRAIL_LIFECYCLE_STATES.FADING &&
    trail.strength >
      state.options.fadeOutBelowStrength
  ) {
    trail.lifecycleState =
      TRAIL_LIFECYCLE_STATES.ACTIVE;
  }

  incrementTrailEcologyRevision(
    state
  );

  return true;
}

/**
 * Retire one trail by id.
 *
 * @param {object} state - Trail ecology state.
 * @param {string} trailId - Trail identifier.
 * @param {object} [options={}] - Retire options.
 * @returns {boolean} True when a trail was retired.
 */
export function retireTrail(
  state,
  trailId,
  options = {}
) {
  validateTrailEcologyState(
    state
  );

  const id =
    normaliseOptionalString(
      trailId
    );

  if (!id) {
    return false;
  }

  const currentTime =
    resolveTimestamp(
      options.currentTime,
      Date.now()
    );

  const trail =
    state.trails.find(
      (
        candidate
      ) =>
        candidate?.id ===
          id
    );

  if (!trail) {
    return false;
  }

  trail.lifecycleState =
    TRAIL_LIFECYCLE_STATES.RETIRED;

  trail.retiredAt =
    currentTime;

  trail.retiredReason =
    normaliseOptionalString(
      options.reason
    ) ??
    "manual";

  trail.updatedAt =
    currentTime;

  incrementTrailEcologyRevision(
    state
  );

  return true;
}

/**
 * Advance trail decay, influence expiry, and trail lifecycle state.
 *
 * This function performs generic ecology maintenance only. It does not move
 * critters, select sprites, fade ants, or mutate Foundry
 * documents.
 *
 * @param {object} state - Trail ecology state.
 * @param {object} [options={}] - Update options.
 * @returns {object} Update summary.
 */
export function updateTrailEcologyState(
  state,
  options = {}
) {
  validateTrailEcologyState(
    state
  );

  const currentTime =
    resolveTimestamp(
      options.currentTime,
      Date.now()
    );

  const previousUpdatedAt =
    resolveTimestamp(
      state.lastUpdatedAt,
      currentTime
    );

  const elapsedMs =
    Math.max(
      0,
      currentTime -
        previousUpdatedAt
    );

  state.lastUpdatedAt =
    currentTime;

  const expiredInfluenceCount =
    removeExpiredTrailInfluences(
      state,
      currentTime
    );

  const retiredTrailCount =
    updateTrailLifecycleStates({
      state,
      currentTime,
      elapsedMs
    });

  const changed =
    expiredInfluenceCount >
      0 ||
    retiredTrailCount >
      0;

  if (changed) {
    incrementTrailEcologyRevision(
      state
    );
  }

  return Object.freeze({
    elapsedMs,

    expiredInfluenceCount,

    retiredTrailCount,

    changed
  });
}

/**
 * Remove expired influences from state.
 *
 * @param {object} state - Trail ecology state.
 * @param {number} currentTime - Current timestamp.
 * @returns {number} Number removed.
 */
function removeExpiredTrailInfluences(
  state,
  currentTime
) {
  const beforeCount =
    state.influences.length;

  state.influences =
    state.influences.filter(
      (
        influence
      ) =>
        !isTrailInfluenceExpired(
          influence,
          currentTime,
          state.options
        )
    );

  return beforeCount -
    state.influences.length;
}

/**
 * Determine whether one influence has expired.
 *
 * @param {object} influence - Trail influence.
 * @param {number} currentTime - Current timestamp.
 * @param {object} options - Ecology options.
 * @returns {boolean} True when expired.
 */
export function isTrailInfluenceExpired(
  influence,
  currentTime,
  options
) {
  const expiresAt =
    resolveNullableTimestamp(
      influence?.expiresAt
    );

  if (
    expiresAt !==
      null &&
    currentTime >=
      expiresAt
  ) {
    return true;
  }

  const createdAt =
    resolveNullableTimestamp(
      influence?.createdAt
    );

  return createdAt !==
    null &&
    currentTime -
      createdAt >
      options.maximumInfluenceAgeMs;
}

/**
 * Update trail strength and lifecycle states.
 *
 * @param {object} options - Update options.
 * @returns {number} Number of trails retired during update.
 */
function updateTrailLifecycleStates({
  state,
  currentTime,
  elapsedMs
}) {
  let retiredCount =
    0;

  for (
    const trail of
    state.trails
  ) {
    if (
      !trail ||
      typeof trail !==
        "object" ||
      trail.lifecycleState ===
        TRAIL_LIFECYCLE_STATES.RETIRED
    ) {
      continue;
    }

    const previousLifecycleState =
      trail.lifecycleState;

    const decayPerSecond =
      normaliseNonNegativeNumber(
        trail.decayPerSecond,
        state.options.decayPerSecond
      );

    const usedRecently =
      wasTrailUsedRecently(
        trail,
        currentTime,
        state.options
      );

    const decayMultiplier =
      usedRecently
        ? 1
        : state.options.unusedDecayMultiplier;

    const decayAmount =
      decayPerSecond *
      (
        elapsedMs /
        1000
      ) *
      decayMultiplier;

    trail.strength =
      clampNumber(
        Number(
          trail.strength
        ) -
          decayAmount,
        state.options.minimumStrength,
        state.options.maximumStrength,
        state.options.initialStrength
      );

    if (
      shouldRetireTrail(
        trail,
        currentTime,
        state.options
      )
    ) {
      trail.lifecycleState =
        TRAIL_LIFECYCLE_STATES.RETIRED;

      trail.retiredAt =
        currentTime;

      trail.retiredReason =
        trail.strength <=
          state.options.retireBelowStrength
          ? "strength"
          : "age";

      retiredCount +=
        1;
    } else if (
      trail.strength <=
        state.options.fadeOutBelowStrength
    ) {
      trail.lifecycleState =
        TRAIL_LIFECYCLE_STATES.FADING;
    } else {
      trail.lifecycleState =
        TRAIL_LIFECYCLE_STATES.ACTIVE;
    }

    if (
      trail.lifecycleState !==
      previousLifecycleState
    ) {
      trail.updatedAt =
        currentTime;
    }
  }

  return retiredCount;
}

/**
 * Determine whether one trail should be retired.
 *
 * @param {object} trail - Ecological trail.
 * @param {number} currentTime - Current timestamp.
 * @param {object} options - Ecology options.
 * @returns {boolean} True when trail should retire.
 */
function shouldRetireTrail(
  trail,
  currentTime,
  options
) {
  if (
    Number(
      trail.strength
    ) <=
      options.retireBelowStrength
  ) {
    return true;
  }

  const expiresAt =
    resolveNullableTimestamp(
      trail.expiresAt
    );

  if (
    expiresAt !==
      null &&
    currentTime >=
      expiresAt
  ) {
    return true;
  }

  const createdAt =
    resolveNullableTimestamp(
      trail.createdAt
    );

  return createdAt !==
    null &&
    currentTime -
      createdAt >=
      options.maximumAgeMs;
}

/**
 * Update one trail lifecycle after an immediate strength change.
 *
 * @param {object} options - Lifecycle update values.
 */
export function updateTrailLifecycleAfterStrengthChange({
  trail,
  currentTime,
  reason,
  stateOptions
}) {
  if (
    trail.lifecycleState ===
      TRAIL_LIFECYCLE_STATES.RETIRED
  ) {
    return;
  }

  if (
    trail.strength <=
      stateOptions.retireBelowStrength
  ) {
    trail.lifecycleState =
      TRAIL_LIFECYCLE_STATES.RETIRED;

    trail.retiredAt =
      currentTime;

    trail.retiredReason =
      reason;

    return;
  }

  if (
    trail.strength <=
      stateOptions.fadeOutBelowStrength
  ) {
    trail.lifecycleState =
      TRAIL_LIFECYCLE_STATES.FADING;

    return;
  }

  trail.lifecycleState =
    TRAIL_LIFECYCLE_STATES.ACTIVE;
}
