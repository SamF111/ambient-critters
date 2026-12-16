// scripts/interactions/squashing/squashingPendingState.js

import {
  LOCAL_SQUASH_PENDING_MAXIMUM_AGE_MS
} from "./squashingConstants.js";

import {
  getLocalCritterDeathRecord,
  getLocalCritterLifecycle,
  getLocalCritterSquishProgressRecord,
  getSquashingStateService
} from "./squashingRuntimeAccess.js";

import {
  normaliseNonNegativeIntegerOrNull
} from "./squashingValueUtils.js";

/**
 * Clear a local pending flag when runtime state proves it has already resolved.
 *
 * The socket confirmation path should normally clear this immediately. This
 * defensive local check prevents multi-hit critters from becoming permanently
 * protected by a stale squashPending flag after a confirmed nonfatal hit.
 *
 * @param {string} sceneId - Active Scene identifier.
 * @param {object} critter - Local critter state.
 * @param {number} lifecycle - Current lifecycle number.
 */
export function clearResolvedOrExpiredLocalSquashPendingState(
  sceneId,
  critter,
  lifecycle
) {
  if (
    critter?.squashPending !==
      true
  ) {
    return;
  }

  if (
    critter.squashPendingLifecycle !== undefined &&
    critter.squashPendingLifecycle !== null &&
    Number(critter.squashPendingLifecycle) !==
      lifecycle
  ) {
    clearLocalCritterSquashPendingState(
      critter
    );

    return;
  }

  if (
    hasResolvedLocalSquashConfirmation({
      sceneId,
      critter,
      lifecycle
    }) ||
    hasExpiredLocalSquashPendingState(
      critter
    )
  ) {
    clearLocalCritterSquashPendingState(
      critter
    );
  }
}

/**
 * Determine whether local records show that a pending request was resolved.
 *
 * @param {object} options - Pending-state values.
 * @returns {boolean} True when local authoritative state has moved on.
 */
export function hasResolvedLocalSquashConfirmation({
  sceneId,
  critter,
  lifecycle
}) {
  const localDeathRecord = getLocalCritterDeathRecord(
    sceneId,
    critter.id
  );

  if (
    localDeathRecord &&
    Number(localDeathRecord.lifecycle) ===
      lifecycle
  ) {
    return true;
  }

  if (getSquashingStateService()?.hasLocalPendingSquashRequest?.(sceneId, critter.id, lifecycle) === true) {
    return false;
  }

  const progressRecord =
    getLocalCritterSquishProgressRecord(
      sceneId,
      critter.id
    );

  if (
    !progressRecord ||
    Number(progressRecord.lifecycle) !==
      lifecycle
  ) {
    return false;
  }

  const pendingRequestedAt =
    normaliseNonNegativeIntegerOrNull(
      critter.squashPendingRequestedAt
    );

  const lastInteractionAt =
    normaliseNonNegativeIntegerOrNull(
      progressRecord.lastInteractionAt
    );

  if (
    pendingRequestedAt !==
      null &&
    lastInteractionAt !==
      null &&
    lastInteractionAt >=
      pendingRequestedAt
  ) {
    return true;
  }

  const currentProgress =
    normaliseNonNegativeIntegerOrNull(
      critter.squishProgress
    ) ??
    0;

  const recordedProgress =
    normaliseNonNegativeIntegerOrNull(
      progressRecord.progress
    );

  return Boolean(
    recordedProgress !==
      null &&
    recordedProgress >
      currentProgress
  );
}

/**
 * Determine whether a pending local squash flag is stale enough to clear.
 *
 * @param {object} critter - Local critter state.
 * @returns {boolean} True when the pending flag is stale.
 */
export function hasExpiredLocalSquashPendingState(
  critter
) {
  const pendingRequestedAt =
    normaliseNonNegativeIntegerOrNull(
      critter?.squashPendingRequestedAt
    );

  if (
    pendingRequestedAt ===
      null
  ) {
    return false;
  }

  return Date.now() -
    pendingRequestedAt >=
    LOCAL_SQUASH_PENDING_MAXIMUM_AGE_MS;
}

/**
 * Clear the local pending marker on one rendered critter.
 *
 * @param {object} critter - Local critter state.
 */
export function clearLocalCritterSquashPendingState(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.squashPending =
    false;

  critter.squashPendingLifecycle =
    null;

  critter.squashPendingRequestId =
    null;

  critter.squashPendingRequestedAt =
    null;
}

/**
 * Resolve one critter's current local lifecycle.
 *
 * The rendered state is preferred. Runtime lifecycle state is used as a
 * fallback for transitional and late-synchronisation cases.
 *
 * @param {string} sceneId - Active Scene identifier.
 * @param {object} critter - Local critter state.
 * @returns {number} Current non-negative lifecycle.
 */
export function resolveLocalCritterLifecycle(
  sceneId,
  critter
) {
  const renderedLifecycle =
    Number(critter?.lifecycle);

  if (
    Number.isInteger(renderedLifecycle) &&
    renderedLifecycle >= 0
  ) {
    return renderedLifecycle;
  }

  return getLocalCritterLifecycle(
    sceneId,
    critter.id
  );
}

