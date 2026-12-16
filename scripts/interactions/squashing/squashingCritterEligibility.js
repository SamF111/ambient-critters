// scripts/interactions/squashing/squashingCritterEligibility.js

import {
  CRITTER_LIFECYCLE_STATES
} from "../../critterState/critterLifecycle.js";

import {
  resolveSquashingServiceOrDefault
} from "./SquashingService.js";

import {
  clearResolvedOrExpiredLocalSquashPendingState
} from "./squashingPendingState.js";

import {
  getLocalCritterDeathRecord,
  getRuntime,
  isLocalCritterLifecycleDead
} from "./squashingRuntimeAccess.js";

/**
 * Determine whether one local critter lifecycle may submit a squash request.
 *
 * @param {string} sceneId - Active Scene identifier.
 * @param {object} critter - Local critter state.
 * @param {number} lifecycle - Current lifecycle number.
 * @returns {boolean} True when collision submission is permitted.
 */
export function isCritterEligibleForLocalSquishInteraction(
  sceneId,
  critter,
  lifecycle
) {
  if (critter.clientDensitySuppressed === true) return false;
  if (
    critter.lifecycleState ===
      CRITTER_LIFECYCLE_STATES.DEAD_HOLD ||
    critter.lifecycleState ===
      CRITTER_LIFECYCLE_STATES.FADING
  ) {
    return false;
  }

  clearResolvedOrExpiredLocalSquashPendingState(
    sceneId,
    critter,
    lifecycle
  );

  if (
    critter.squashPending === true &&
    (
      critter.squashPendingLifecycle === undefined ||
      Number(critter.squashPendingLifecycle) === lifecycle
    )
  ) {
    return false;
  }

  const localDeathRecord = getLocalCritterDeathRecord(
    sceneId,
    critter.id
  );

  if (
    localDeathRecord &&
    Number(localDeathRecord.lifecycle) === lifecycle
  ) {
    return false;
  }

  if (
    isLocalCritterLifecycleDead(
      sceneId,
      critter.id
    )
  ) {
    return false;
  }

  return resolveSquashingServiceOrDefault(
    getRuntime()
  ).canCritterBeSquashed(
    critter
  );
}
