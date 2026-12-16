// scripts/runtime/squashing/squashingRuntimeState.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  normaliseCritterDeathRecord,
  validateLifecycleNumber
} from "../../critterState/critterLifecycle.js";

import {
  isSquishProgressRecordCurrent,
  normaliseCritterSquishProgressRecord
} from "../../critterState/critterDurability.js";

/**
 * Purpose
 *
 * This module owns shared runtime squashing, lifecycle, durability, respawn,
 * interaction-request, and contact-latch state. It exposes focused accessors
 * and mutation helpers so interaction, socket, debug, and runtime code do not
 * pass nested Maps and Sets through unrelated layers.
 */

/**
 * Runtime-provider callback installed by SquashingRuntimeStateService.
 *
 * The service refreshes this callback before low-level operations to select
 * its runtime's mutable store. runtimeRegistry.js owns the singleton reference;
 * this module owns storage operations without importing the registry.
 *
 * @type {Function|null}
 */
let runtimeProvider = null;

/**
 * Supported lifecycle and durability-state ownership scopes.
 *
 * LOCAL:
 * State confirmed or synchronised to the current client.
 *
 * AUTHORITATIVE:
 * State owned by the deterministically elected active GM.
 */
export const CRITTER_STATE_SCOPES =
  Object.freeze({
    LOCAL: "local",
    AUTHORITATIVE: "authoritative"
  });

/**
 * Install the runtime-provider callback used by this helper module.
 *
 * @param {Function} provider - Function returning the current runtime.
 */
export function configureSquashingRuntimeProvider(
  provider
) {
  if (
    typeof provider !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Squashing runtime provider must be a function.`
    );
  }

  runtimeProvider =
    provider;
}

/**
 * Return or create this client's local lifecycle and durability state for one
 * Scene.
 *
 * A local Scene state may include critter slots that this client does not
 * render because its local population limit is lower than another client's.
 *
 * Tracking every known lifecycle and progress record ensures that increasing
 * the local population later creates the correct living, damaged, dead,
 * fading, or respawned state.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {object} Mutable local Scene state.
 */
export function getOrCreateLocalSquashingSceneState(
  sceneId
) {
  return getOrCreateSquashingSceneState(
    sceneId,
    CRITTER_STATE_SCOPES.LOCAL
  );
}

/**
 * Return or create the authoritative GM lifecycle and durability state for one
 * Scene.
 *
 * Only elected authoritative active-GM code should mutate the returned object.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {object} Mutable authoritative Scene state.
 */
export function getOrCreateAuthoritativeSquashingSceneState(
  sceneId
) {
  return getOrCreateSquashingSceneState(
    sceneId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Return an existing local Scene state without creating it.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {object|null} Existing local Scene state or null.
 */
export function getLocalSquashingSceneState(
  sceneId
) {
  return getSquashingSceneState(
    sceneId,
    CRITTER_STATE_SCOPES.LOCAL
  );
}

/**
 * Return an existing authoritative Scene state without creating it.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {object|null} Existing authoritative Scene state or null.
 */
export function getAuthoritativeSquashingSceneState(
  sceneId
) {
  return getSquashingSceneState(
    sceneId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Return one locally confirmed death record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {Readonly<object>|null} Death record or null.
 */
export function getLocalCritterDeathRecord(
  sceneId,
  critterId
) {
  return getCritterDeathRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.LOCAL
  );
}

/**
 * Return one authoritative death record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {Readonly<object>|null} Death record or null.
 */
export function getAuthoritativeCritterDeathRecord(
  sceneId,
  critterId
) {
  return getCritterDeathRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Store one locally confirmed authoritative death record.
 *
 * A record older than the locally known lifecycle is ignored.
 *
 * A record from a newer lifecycle advances the local lifecycle Map. This may
 * occur when applying a complete authoritative Scene snapshot.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {object} deathRecord - Authoritative death record.
 * @param {object} [options] - Local synchronisation metadata.
 * @param {number|null} [options.revision=null] - Authoritative revision.
 * @param {number|null} [options.synchronisedAt=null] - Sync timestamp.
 * @returns {boolean} True when the record was stored.
 */
export function setLocalCritterDeathRecord(
  sceneId,
  deathRecord,
  {
    revision = null,
    synchronisedAt = null
  } = {}
) {
  const stored =
    setCritterDeathRecord(
      sceneId,
      deathRecord,
      CRITTER_STATE_SCOPES.LOCAL
    );

  if (!stored) {
    return false;
  }

  updateLocalSceneSynchronisationMetadata(
    sceneId,
    revision,
    synchronisedAt
  );

  return true;
}

/**
 * Store one authoritative death record.
 *
 * The record becomes the active death for its stable critter ID. A record
 * older than the current authoritative lifecycle is ignored.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {object} deathRecord - Valid authoritative death record.
 * @returns {boolean} True when the record was stored.
 */
export function setAuthoritativeCritterDeathRecord(
  sceneId,
  deathRecord
) {
  return setCritterDeathRecord(
    sceneId,
    deathRecord,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Remove one locally stored death record.
 *
 * When expectedLifecycle is supplied, a newer lifecycle record cannot be
 * removed by a delayed respawn or reset message.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {number|null} [expectedLifecycle=null] - Lifecycle being removed.
 * @returns {Readonly<object>|null} Removed record or null.
 */
export function removeLocalCritterDeathRecord(
  sceneId,
  critterId,
  expectedLifecycle = null
) {
  return removeCritterDeathRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.LOCAL,
    expectedLifecycle
  );
}

/**
 * Remove one authoritative death record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {number|null} [expectedLifecycle=null] - Lifecycle being removed.
 * @returns {Readonly<object>|null} Removed record or null.
 */
export function removeAuthoritativeCritterDeathRecord(
  sceneId,
  critterId,
  expectedLifecycle = null
) {
  return removeCritterDeathRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE,
    expectedLifecycle
  );
}

/**
 * Return one current squish-progress record.
 *
 * A stored record from another lifecycle is treated as stale and returns null.
 * The record itself is immutable and safe to expose as a read-only value.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @returns {Readonly<object>|null} Current progress record or null.
 */
export function getCritterSquishProgressRecord(
  sceneId,
  critterId,
  scope = CRITTER_STATE_SCOPES.LOCAL
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const progressRecord =
    sceneState
      .critterSquishProgress
      .get(
        validCritterId
      ) ??
    null;

  if (!progressRecord) {
    return null;
  }

  const lifecycle =
    getCritterLifecycle(
      sceneState.sceneId,
      validCritterId,
      scope
    );

  return isSquishProgressRecordCurrent(
    progressRecord,
    {
      sceneId:
        sceneState.sceneId,

      critterId:
        validCritterId,

      lifecycle
    }
  )
    ? progressRecord
    : null;
}

/**
 * Return one locally synchronised squish-progress record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {Readonly<object>|null} Current local progress record or null.
 */
export function getLocalCritterSquishProgressRecord(
  sceneId,
  critterId
) {
  return getCritterSquishProgressRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.LOCAL
  );
}

/**
 * Return one authoritative squish-progress record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @returns {Readonly<object>|null} Current authoritative record or null.
 */
export function getAuthoritativeCritterSquishProgressRecord(
  sceneId,
  critterId
) {
  return getCritterSquishProgressRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Store one lifecycle-bound squish-progress record.
 *
 * Older records are ignored. A newer record may advance the known lifecycle,
 * which is required when applying an authoritative snapshot to a client that
 * missed an earlier respawn message.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {object} progressRecord - Candidate durability-progress record.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @param {object} [options] - Storage options.
 * @param {boolean} [options.allowLifecycleAdvance=true]
 *   Permit a newer record to advance the known lifecycle.
 * @returns {boolean} True when the record was stored.
 */
export function setCritterSquishProgressRecord(
  sceneId,
  progressRecord,
  scope = CRITTER_STATE_SCOPES.LOCAL,
  {
    allowLifecycleAdvance = true
  } = {}
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const validProgressRecord =
    normaliseCritterSquishProgressRecord(
      progressRecord
    );

  if (
    validProgressRecord.sceneId !==
    validSceneId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Squish-progress record Scene "${validProgressRecord.sceneId}" does not match "${validSceneId}".`
    );
  }

  const sceneState =
    getOrCreateSquashingSceneState(
      validSceneId,
      scope
    );

  const currentLifecycle =
    getCritterLifecycle(
      validSceneId,
      validProgressRecord.critterId,
      scope
    );

  if (
    validProgressRecord.lifecycle <
    currentLifecycle
  ) {
    return false;
  }

  if (
    validProgressRecord.lifecycle >
    currentLifecycle
  ) {
    if (
      allowLifecycleAdvance !==
      true
    ) {
      return false;
    }

    setCritterLifecycle(
      validSceneId,
      validProgressRecord.critterId,
      validProgressRecord.lifecycle,
      scope
    );
  }

  const existingRecord =
    sceneState
      .critterSquishProgress
      .get(
        validProgressRecord.critterId
      );

  if (
    existingRecord &&
    existingRecord.lifecycle >
      validProgressRecord.lifecycle
  ) {
    return false;
  }

  sceneState
    .critterSquishProgress
    .set(
      validProgressRecord.critterId,
      validProgressRecord
    );

  return true;
}

/**
 * Store one locally synchronised progress record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {object} progressRecord - Authoritative progress record.
 * @param {object} [options] - Local synchronisation metadata.
 * @param {number|null} [options.revision=null] - Authoritative revision.
 * @param {number|null} [options.synchronisedAt=null] - Sync timestamp.
 * @returns {boolean} True when the record was stored.
 */
export function setLocalCritterSquishProgressRecord(
  sceneId,
  progressRecord,
  {
    revision = null,
    synchronisedAt = null
  } = {}
) {
  const stored =
    setCritterSquishProgressRecord(
      sceneId,
      progressRecord,
      CRITTER_STATE_SCOPES.LOCAL
    );

  if (!stored) {
    return false;
  }

  updateLocalSceneSynchronisationMetadata(
    sceneId,
    revision,
    synchronisedAt
  );

  return true;
}

/**
 * Store one authoritative progress record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {object} progressRecord - Valid progress record.
 * @returns {boolean} True when the record was stored.
 */
export function setAuthoritativeCritterSquishProgressRecord(
  sceneId,
  progressRecord
) {
  return setCritterSquishProgressRecord(
    sceneId,
    progressRecord,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Remove one lifecycle-bound squish-progress record.
 *
 * When expectedLifecycle is supplied, a delayed message cannot remove progress
 * belonging to a newer lifecycle.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @param {number|null} [expectedLifecycle=null] - Optional lifecycle guard.
 * @returns {Readonly<object>|null} Removed progress record or null.
 */
export function removeCritterSquishProgressRecord(
  sceneId,
  critterId,
  scope = CRITTER_STATE_SCOPES.LOCAL,
  expectedLifecycle = null
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const progressRecord =
    sceneState
      .critterSquishProgress
      .get(
        validCritterId
      ) ??
    null;

  if (!progressRecord) {
    return null;
  }

  if (
    expectedLifecycle !==
      null &&
    expectedLifecycle !==
      undefined &&
    progressRecord.lifecycle !==
      validateLifecycleNumber(
        expectedLifecycle,
        "expectedLifecycle"
      )
  ) {
    return null;
  }

  sceneState
    .critterSquishProgress
    .delete(
      validCritterId
    );

  return progressRecord;
}

/**
 * Remove one locally stored squish-progress record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @param {number|null} [expectedLifecycle=null] - Optional lifecycle guard.
 * @returns {Readonly<object>|null} Removed record or null.
 */
export function removeLocalCritterSquishProgressRecord(
  sceneId,
  critterId,
  expectedLifecycle = null
) {
  return removeCritterSquishProgressRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.LOCAL,
    expectedLifecycle
  );
}

/**
 * Remove one authoritative squish-progress record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter-slot identifier.
 * @param {number|null} [expectedLifecycle=null] - Optional lifecycle guard.
 * @returns {Readonly<object>|null} Removed record or null.
 */
export function removeAuthoritativeCritterSquishProgressRecord(
  sceneId,
  critterId,
  expectedLifecycle = null
) {
  return removeCritterSquishProgressRecord(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE,
    expectedLifecycle
  );
}

/**
 * Return the current lifecycle number for one stable critter slot.
 *
 * Missing entries represent initial lifecycle zero.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @returns {number} Current non-negative lifecycle number.
 */
export function getCritterLifecycle(
  sceneId,
  critterId,
  scope = CRITTER_STATE_SCOPES.LOCAL
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const storedLifecycle =
    sceneState
      .critterLifecycles
      .get(
        validCritterId
      );

  if (
    storedLifecycle ===
      undefined
  ) {
    return 0;
  }

  return validateLifecycleNumber(
    storedLifecycle,
    "stored lifecycle"
  );
}

/**
 * Return the locally known lifecycle number.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @returns {number} Local lifecycle number.
 */
export function getLocalCritterLifecycle(
  sceneId,
  critterId
) {
  return getCritterLifecycle(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.LOCAL
  );
}

/**
 * Return the authoritative lifecycle number.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @returns {number} Authoritative lifecycle number.
 */
export function getAuthoritativeCritterLifecycle(
  sceneId,
  critterId
) {
  return getCritterLifecycle(
    sceneId,
    critterId,
    CRITTER_STATE_SCOPES.AUTHORITATIVE
  );
}

/**
 * Store the lifecycle number for one stable critter slot.
 *
 * Lifecycle numbers may not move backwards unless allowDecrease is explicitly
 * enabled for a complete destructive reset or state replacement operation.
 *
 * Advancing to another lifecycle removes stale durability progress belonging
 * to the previous lifecycle.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {number} lifecycle - New lifecycle number.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @param {object} [options] - Update options.
 * @param {boolean} [options.allowDecrease=false] - Permit backwards update.
 * @returns {number} Stored lifecycle number.
 */
export function setCritterLifecycle(
  sceneId,
  critterId,
  lifecycle,
  scope = CRITTER_STATE_SCOPES.LOCAL,
  {
    allowDecrease = false
  } = {}
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const validLifecycle =
    validateLifecycleNumber(
      lifecycle,
      "lifecycle"
    );

  const currentLifecycle =
    getCritterLifecycle(
      sceneId,
      validCritterId,
      scope
    );

  if (
    allowDecrease !==
      true &&
    validLifecycle <
      currentLifecycle
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${validCritterId}" lifecycle cannot move backwards from ${currentLifecycle} to ${validLifecycle}.`
    );
  }

  sceneState
    .critterLifecycles
    .set(
      validCritterId,
      validLifecycle
    );

  if (
    validLifecycle !==
    currentLifecycle
  ) {
    const progressRecord =
      sceneState
        .critterSquishProgress
        .get(
          validCritterId
        );

    if (
      progressRecord &&
      progressRecord.lifecycle !==
        validLifecycle
    ) {
      sceneState
        .critterSquishProgress
        .delete(
          validCritterId
        );
    }
  }

  return validLifecycle;
}

/**
 * Increment and return one stable critter lifecycle.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @returns {number} New lifecycle number.
 */
export function incrementCritterLifecycle(
  sceneId,
  critterId,
  scope = CRITTER_STATE_SCOPES.LOCAL
) {
  const nextLifecycle =
    getCritterLifecycle(
      sceneId,
      critterId,
      scope
    ) + 1;

  return setCritterLifecycle(
    sceneId,
    critterId,
    nextLifecycle,
    scope
  );
}

/**
 * Return one stable critter slot's current respawn seed.
 *
 * Initial lifecycle slots normally have no respawn seed.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @returns {string|null} Respawn seed or null.
 */
export function getCritterRespawnSeed(
  sceneId,
  critterId,
  scope = CRITTER_STATE_SCOPES.LOCAL
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  return (
    sceneState
      .critterRespawnSeeds
      .get(
        validCritterId
      ) ??
    null
  );
}

/**
 * Store or clear one stable critter slot's respawn seed.
 *
 * Passing null removes the stored seed.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string|number|null} respawnSeed - Seed or null.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @returns {string|null} Stored normalised seed or null.
 */
export function setCritterRespawnSeed(
  sceneId,
  critterId,
  respawnSeed,
  scope = CRITTER_STATE_SCOPES.LOCAL
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  if (
    respawnSeed ===
      null ||
    respawnSeed ===
      undefined
  ) {
    sceneState
      .critterRespawnSeeds
      .delete(
        validCritterId
      );

    return null;
  }

  const validRespawnSeed =
    normaliseRequiredSeed(
      respawnSeed
    );

  sceneState
    .critterRespawnSeeds
    .set(
      validCritterId,
      validRespawnSeed
    );

  return validRespawnSeed;
}

/**
 * Determine whether the current lifecycle of one stable critter slot has an
 * active death record.
 *
 * A stale death record from an older lifecycle does not count as currently
 * dead.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string} [scope="local"] - Local or authoritative scope.
 * @returns {boolean} True when the current lifecycle is dead.
 */
export function isCritterLifecycleDead(
  sceneId,
  critterId,
  scope = CRITTER_STATE_SCOPES.LOCAL
) {
  const deathRecord =
    getCritterDeathRecord(
      sceneId,
      critterId,
      scope
    );

  if (!deathRecord) {
    return false;
  }

  const lifecycle =
    getCritterLifecycle(
      sceneId,
      critterId,
      scope
    );

  return (
    deathRecord.lifecycle ===
    lifecycle
  );
}

/**
 * Add one pending local squish-interaction request.
 *
 * Additional serialisable metadata is retained when supplied.
 *
 * @param {object} request - Pending request metadata.
 * @param {string} request.requestId - Unique request identifier.
 * @param {string} request.sceneId - Scene containing the critter.
 * @param {string} request.critterId - Stable critter identifier.
 * @param {number} request.lifecycle - Requested lifecycle.
 * @param {string|null} [request.typeId=null] - Critter type ID.
 * @param {string|null} [request.presetId=null] - Critter preset ID.
 * @param {string|null} [request.variantId=null] - Visual variant ID.
 * @param {string|null} [request.tokenId=null] - Responsible token.
 * @param {string|null} [request.tokenName=null] - Token display name.
 * @param {string|null} [request.actorName=null] - Actor-name fallback.
 * @param {string|null} [request.requestingUserId=null] - Requesting user.
 * @param {number|null} [request.deathX=null] - Collision position.
 * @param {number|null} [request.deathY=null] - Collision position.
 * @param {number|null} [request.displayedFrameIndex=null] - Visible frame.
 * @param {number|null} [request.requestedAt=null] - Request timestamp.
 * @returns {object} Stored pending request.
 */
export function addPendingSquashRequest({
  requestId,
  sceneId,
  critterId,
  lifecycle = 0,
  typeId = null,
  presetId = null,
  variantId = null,
  tokenId = null,
  tokenName = null,
  actorName = null,
  requestingUserId = null,
  deathX = null,
  deathY = null,
  displayedFrameIndex = null,
  requestedAt = null
}) {
  const currentRuntime =
    requireRuntime();

  const validRequestId =
    requireIdentifier(
      requestId,
      "Squish request"
    );

  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const pendingRequest = {
    requestId:
      validRequestId,

    sceneId:
      validSceneId,

    critterId:
      validCritterId,

    lifecycle:
      validateLifecycleNumber(
        lifecycle,
        "request.lifecycle"
      ),

    typeId:
      normaliseOptionalIdentifier(
        typeId
      ),

    presetId:
      normaliseOptionalIdentifier(
        presetId
      ),

    variantId:
      normaliseOptionalIdentifier(
        variantId
      ),

    tokenId:
      normaliseOptionalIdentifier(
        tokenId
      ),

    tokenName:
      normaliseOptionalIdentifier(
        tokenName
      ),

    actorName:
      normaliseOptionalIdentifier(
        actorName
      ),

    requestingUserId:
      normaliseOptionalIdentifier(
        requestingUserId
      ),

    deathX:
      normaliseOptionalFiniteNumber(
        deathX,
        "request.deathX"
      ),

    deathY:
      normaliseOptionalFiniteNumber(
        deathY,
        "request.deathY"
      ),

    displayedFrameIndex:
      normaliseOptionalNonNegativeInteger(
        displayedFrameIndex,
        "request.displayedFrameIndex"
      ),

    requestedAt:
      normaliseTimestamp(
        requestedAt
      )
  };

  currentRuntime
    .squashing
    .local
    .pendingRequests
    .set(
      validRequestId,
      pendingRequest
    );

  return pendingRequest;
}

/**
 * Return one pending local request without removing it.
 *
 * @param {string} requestId - Unique request identifier.
 * @returns {object|null} Pending request or null.
 */
export function getPendingSquashRequest(
  requestId
) {
  const validRequestId =
    requireIdentifier(
      requestId,
      "Squish request"
    );

  return (
    requireRuntime()
      .squashing
      .local
      .pendingRequests
      .get(
        validRequestId
      ) ??
    null
  );
}

/**
 * Remove and return one pending local request.
 *
 * @param {string} requestId - Unique request identifier.
 * @returns {object|null} Removed request or null.
 */
export function consumePendingSquashRequest(
  requestId
) {
  const currentRuntime =
    requireRuntime();

  const validRequestId =
    requireIdentifier(
      requestId,
      "Squish request"
    );

  const pendingRequests =
    currentRuntime
      .squashing
      .local
      .pendingRequests;

  const request =
    pendingRequests.get(
      validRequestId
    ) ??
    null;

  pendingRequests.delete(
    validRequestId
  );

  return request;
}

/**
 * Determine whether the authoritative GM has already processed an interaction
 * request.
 *
 * @param {string} requestId - Unique request identifier.
 * @returns {boolean} True when already processed.
 */
export function hasProcessedAuthoritativeSquashRequest(
  requestId
) {
  const validRequestId =
    requireIdentifier(
      requestId,
      "Squish request"
    );

  return requireRuntime()
    .squashing
    .authoritative
    .processedRequestIds
    .has(
      validRequestId
    );
}

/**
 * Mark one interaction request as processed by the authoritative GM.
 *
 * @param {string} requestId - Unique request identifier.
 */
export function markAuthoritativeSquashRequestProcessed(
  requestId
) {
  const validRequestId =
    requireIdentifier(
      requestId,
      "Squish request"
    );

  requireRuntime()
    .squashing
    .authoritative
    .processedRequestIds
    .add(
      validRequestId
    );
}

/**
 * Return and increment this client's local request sequence.
 *
 * @returns {number} Next positive local sequence.
 */
export function takeNextSquashRequestSequence() {
  const currentRuntime =
    requireRuntime();

  const nextSequence =
    currentRuntime
      .squashing
      .local
      .nextRequestSequence;

  currentRuntime
    .squashing
    .local
    .nextRequestSequence +=
      1;

  return nextSequence;
}

/**
 * Clear pending local requests belonging to one Scene.
 *
 * Confirmed lifecycle, durability, and death records are retained.
 *
 * @param {string} sceneId - Scene whose requests should be cleared.
 */
export function clearPendingSquashRequestsForScene(
  sceneId
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const pendingRequests =
    requireRuntime()
      .squashing
      .local
      .pendingRequests;

  for (
    const [
      requestId,
      request
    ] of pendingRequests
  ) {
    if (
      request?.sceneId ===
      validSceneId
    ) {
      pendingRequests.delete(
        requestId
      );
    }
  }
}

/**
 * Clear every pending local interaction request.
 */
export function clearAllPendingSquashRequests() {
  requireRuntime()
    .squashing
    .local
    .pendingRequests
    .clear();
}

/**
 * Determine whether a token/critter contact key is currently latched.
 *
 * @param {string} contactKey - Scene-qualified contact key.
 * @returns {boolean} True when the contact is active.
 */
export function hasActiveCritterContact(
  contactKey
) {
  const validContactKey =
    requireIdentifier(
      contactKey,
      "Critter contact"
    );

  return requireRuntime()
    .squashing
    .local
    .activeCritterContacts
    .has(
      validContactKey
    );
}

/**
 * Add one token/critter contact latch.
 *
 * @param {string} contactKey - Scene-qualified contact key.
 * @returns {string} Stored contact key.
 */
export function addActiveCritterContact(
  contactKey
) {
  const validContactKey =
    requireIdentifier(
      contactKey,
      "Critter contact"
    );

  requireRuntime()
    .squashing
    .local
    .activeCritterContacts
    .add(
      validContactKey
    );

  return validContactKey;
}

/**
 * Remove one token/critter contact latch.
 *
 * @param {string} contactKey - Scene-qualified contact key.
 * @returns {boolean} True when an entry was removed.
 */
export function removeActiveCritterContact(
  contactKey
) {
  const validContactKey =
    requireIdentifier(
      contactKey,
      "Critter contact"
    );

  return requireRuntime()
    .squashing
    .local
    .activeCritterContacts
    .delete(
      validContactKey
    );
}

/**
 * Clear contact latches belonging to one Scene.
 *
 * Contact keys are expected to begin with "sceneId:".
 *
 * @param {string} sceneId - Foundry Scene identifier.
 */
export function clearActiveCritterContactsForScene(
  sceneId
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const prefix =
    `${validSceneId}:`;

  const activeContacts =
    requireRuntime()
      .squashing
      .local
      .activeCritterContacts;

  for (
    const contactKey of
    activeContacts
  ) {
    if (
      contactKey.startsWith(
        prefix
      )
    ) {
      activeContacts.delete(
        contactKey
      );
    }
  }
}

/**
 * Clear every active token/critter contact latch.
 */
export function clearAllActiveCritterContacts() {
  requireRuntime()
    .squashing
    .local
    .activeCritterContacts
    .clear();
}

/**
 * Mark one local Scene as synchronised with an authoritative revision.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {number} revision - Applied authoritative revision.
 * @param {number|null} [synchronisedAt=null] - Sync timestamp.
 * @returns {object} Updated local Scene state.
 */
export function markLocalSquashingSceneSynchronised(
  sceneId,
  revision,
  synchronisedAt = null
) {
  const sceneState =
    getOrCreateLocalSquashingSceneState(
      sceneId
    );

  const validRevision =
    normaliseRevision(
      revision
    );

  if (
    validRevision <
    sceneState.revision
  ) {
    return sceneState;
  }

  sceneState.revision =
    validRevision;

  sceneState.synchronised =
    true;

  sceneState.lastSynchronisedAt =
    normaliseTimestamp(
      synchronisedAt
    );

  return sceneState;
}

/**
 * Increment one authoritative Scene revision.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {number|null} [updatedAt=null] - Authoritative timestamp.
 * @returns {number} New revision.
 */
export function incrementAuthoritativeSquashingRevision(
  sceneId,
  updatedAt = null
) {
  const sceneState =
    getOrCreateAuthoritativeSquashingSceneState(
      sceneId
    );

  sceneState.revision +=
    1;

  sceneState.lastUpdatedAt =
    normaliseTimestamp(
      updatedAt
    );

  return sceneState.revision;
}

/**
 * Create a serialisable lifecycle and durability snapshot for one Scene.
 *
 * Maps are converted to entry arrays or record arrays. Death and durability
 * records are copied into plain objects suitable for the Foundry socket.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} [scope="authoritative"] - State ownership scope.
 * @returns {object} Serialisable Scene snapshot.
 */
export function createSquashingSceneSnapshot(
  sceneId,
  scope =
    CRITTER_STATE_SCOPES.AUTHORITATIVE
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  return {
    sceneId:
      sceneState.sceneId,

    revision:
      sceneState.revision,

    critterDeaths:
      Array.from(
        sceneState
          .critterDeaths
          .values(),
        (deathRecord) => ({
          ...deathRecord
        })
      ),

    critterLifecycles:
      Array.from(
        sceneState
          .critterLifecycles
          .entries()
      ),

    critterRespawnSeeds:
      Array.from(
        sceneState
          .critterRespawnSeeds
          .entries()
      ),

    critterSquishProgress:
      Array.from(
        sceneState
          .critterSquishProgress
          .values(),
        (progressRecord) => ({
          ...progressRecord
        })
      ),

    generatedAt:
      Date.now()
  };
}

/**
 * Replace one local Scene lifecycle and durability state from an authoritative
 * full snapshot.
 *
 * Older snapshots are ignored. All incoming data is validated before the
 * existing local state is modified.
 *
 * @param {object} snapshot - Authoritative serialised Scene snapshot.
 * @returns {boolean} True when the snapshot was applied.
 */
export function applyLocalSquashingSceneSnapshot(
  snapshot
) {
  if (
    !snapshot ||
    typeof snapshot !==
      "object" ||
    Array.isArray(
      snapshot
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A lifecycle Scene snapshot must be an object.`
    );
  }

  const sceneId =
    requireIdentifier(
      snapshot.sceneId,
      "Scene"
    );

  const revision =
    normaliseRevision(
      snapshot.revision
    );

  const currentSceneState =
    getOrCreateLocalSquashingSceneState(
      sceneId
    );

  if (
    revision <
    currentSceneState.revision
  ) {
    return false;
  }

  const incomingDeaths =
    normaliseDeathRecordCollection(
      snapshot.critterDeaths,
      sceneId
    );

  const incomingLifecycles =
    normaliseLifecycleEntryCollection(
      snapshot.critterLifecycles
    );

  const incomingRespawnSeeds =
    normaliseRespawnSeedEntryCollection(
      snapshot.critterRespawnSeeds
    );

  const incomingSquishProgress =
    normaliseSquishProgressRecordCollection(
      snapshot.critterSquishProgress,
      sceneId
    );

  reconcileSnapshotLifecycles(
    incomingLifecycles,
    incomingDeaths.values(),
    "death record"
  );

  reconcileSnapshotLifecycles(
    incomingLifecycles,
    incomingSquishProgress.values(),
    "squish-progress record"
  );

  currentSceneState.critterDeaths =
    incomingDeaths;

  currentSceneState.critterLifecycles =
    incomingLifecycles;

  currentSceneState.critterRespawnSeeds =
    incomingRespawnSeeds;

  currentSceneState.critterSquishProgress =
    incomingSquishProgress;

  currentSceneState.revision =
    revision;

  currentSceneState.synchronised =
    true;

  currentSceneState.lastSynchronisedAt =
    normaliseTimestamp(
      snapshot.generatedAt
    );

  clearPendingSquashRequestsForScene(
    sceneId
  );

  clearActiveCritterContactsForScene(
    sceneId
  );

  return true;
}

/**
 * Return the live authoritative statistics object.
 *
 * Only authoritative GM code should mutate this object.
 *
 * @returns {object} Authoritative aggregate statistics.
 */
export function getAuthoritativeSquashingStatistics() {
  return requireRuntime()
    .squashing
    .authoritative
    .statistics;
}

/**
 * Clear all local and authoritative squashing, durability, and lifecycle
 * runtime state.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {object} Empty squashing runtime state.
 */
export function clearSquashingRuntimeStateForRuntime(
  currentRuntime
) {
  currentRuntime.squashing =
    createSquashingRuntimeState();

  return currentRuntime.squashing;
}

/**
 * Return a snapshot of local active-death IDs for one Scene.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {Set<string>} Snapshot of currently dead critter IDs.
 */
export function getLocalSquashedCritterIds(
  sceneId
) {
  return new Set(
    getOrCreateLocalSquashingSceneState(
      sceneId
    )
      .critterDeaths
      .keys()
  );
}

/**
 * Return a snapshot of authoritative active-death IDs for one Scene.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {Set<string>} Snapshot of currently dead critter IDs.
 */
export function getAuthoritativeSquashedCritterIds(
  sceneId
) {
  return new Set(
    getOrCreateAuthoritativeSquashingSceneState(
      sceneId
    )
      .critterDeaths
      .keys()
  );
}

/**
 * Create the complete empty squashing, durability, and lifecycle runtime
 * shape.
 *
 * @returns {object} Empty squashing runtime state.
 */
export function createSquashingRuntimeState() {
  return {
    /**
     * State used by every connected client.
     */
    local: {
      /**
       * Keyed by Scene ID.
       *
       * Each value contains:
       *
       * - revision
       * - synchronised
       * - critterDeaths
       * - critterLifecycles
       * - critterRespawnSeeds
       * - critterSquishProgress
       * - lastSynchronisedAt
       */
      sceneStates:
        new Map(),

      /**
       * Keyed by unique interaction request ID.
       */
      pendingRequests:
        new Map(),

      /**
       * Active outside-to-inside token/critter contact keys.
       *
       * squashing.js owns the contact semantics. Keeping the Set in shared
       * runtime state ensures a complete reset can clear it.
       */
      activeCritterContacts:
        new Set(),

      /**
       * Monotonic local sequence used when constructing request IDs.
       */
      nextRequestSequence:
        1
    },

    /**
     * State mutated only by the elected authoritative active GM.
     */
    authoritative: {
      /**
       * Keyed by Scene ID.
       *
       * Each value contains:
       *
       * - revision
       * - critterDeaths
       * - critterLifecycles
       * - critterRespawnSeeds
       * - critterSquishProgress
       * - lastUpdatedAt
       */
      sceneStates:
        new Map(),

      /**
       * Interaction request IDs already accepted or rejected by the
       * authoritative GM.
       */
      processedRequestIds:
        new Set(),

      /**
       * Cumulative fatal-squash statistics.
       *
       * Nonfatal and zero-damage interactions do not increment these totals.
       * Respawning does not reduce them.
       */
      statistics:
        createSquashingStatisticsState()
    }
  };
}

/**
 * Create one empty local Scene state.
 *
 * @param {string} sceneId - Valid Scene identifier.
 * @returns {object} Local Scene state.
 */
function createLocalSquashingSceneState(
  sceneId
) {
  return {
    sceneId,

    /**
     * Latest authoritative revision applied locally.
     */
    revision: 0,

    /**
     * True after a complete authoritative state sync has been received.
     */
    synchronised: false,

    /**
     * Active authoritative death records keyed by stable critter ID.
     */
    critterDeaths:
      new Map(),

    /**
     * Current lifecycle numbers keyed by stable critter ID.
     *
     * Missing entries imply lifecycle zero.
     */
    critterLifecycles:
      new Map(),

    /**
     * Current respawn seeds keyed by stable critter ID.
     *
     * Initial lifecycle-zero critters normally have no entry.
     */
    critterRespawnSeeds:
      new Map(),

    /**
     * Current lifecycle-bound squish progress keyed by stable critter ID.
     *
     * Missing entries imply zero progress.
     */
    critterSquishProgress:
      new Map(),

    /**
     * Timestamp of the most recent authoritative local update.
     */
    lastSynchronisedAt:
      null
  };
}

/**
 * Create one empty authoritative Scene state.
 *
 * @param {string} sceneId - Valid Scene identifier.
 * @returns {object} Authoritative Scene state.
 */
function createAuthoritativeSquashingSceneState(
  sceneId
) {
  return {
    sceneId,

    /**
     * Incremented whenever authoritative lifecycle or durability state changes.
     */
    revision: 0,

    /**
     * Active authoritative death records keyed by stable critter ID.
     */
    critterDeaths:
      new Map(),

    /**
     * Current lifecycle numbers keyed by stable critter ID.
     */
    critterLifecycles:
      new Map(),

    /**
     * Current authoritative respawn seeds keyed by stable critter ID.
     */
    critterRespawnSeeds:
      new Map(),

    /**
     * Current authoritative lifecycle-bound squish progress keyed by stable
     * critter ID. Missing entries imply zero progress.
     */
    critterSquishProgress:
      new Map(),

    /**
     * Timestamp of the most recent authoritative change.
     */
    lastUpdatedAt:
      null
  };
}

/**
 * Create empty cumulative fatal-squash statistics.
 *
 * @returns {object} Mutable statistics state.
 */
function createSquashingStatisticsState() {
  return {
    totalFatalSquashEvents: 0,

    /**
     * Counts keyed by Scene ID.
     */
    byScene:
      new Map(),

    /**
     * Counts keyed by critter preset or visual variant ID.
     */
    byVariant:
      new Map(),

    /**
     * Counts keyed by registered critter type ID.
     *
     * Multiple visual variants of one type contribute to the same total.
     */
    byType:
      new Map(),

    /**
     * Counts keyed by requesting Foundry user ID.
     */
    byUser:
      new Map(),

    /**
     * Counts keyed by "sceneId:tokenId".
     */
    byToken:
      new Map(),

    /**
     * Counts keyed by "sceneId:tokenId:typeId".
     */
    byTokenType:
      new Map(),

    /**
     * Personal all-critter milestone keys already announced.
     *
     * Keys use "sceneId:tokenId:milestone".
     */
    reachedTokenMilestones:
      new Set(),

    /**
     * Personal critter-type milestone keys already announced.
     *
     * Keys use "sceneId:tokenId:typeId:milestone".
     */
    reachedTokenTypeMilestones:
      new Set(),

    firstFatalSquashAt:
      null,

    lastFatalSquashAt:
      null
  };
}


/**
 * Return or create one Scene state for the requested ownership scope.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} scope - Local or authoritative scope.
 * @returns {object} Mutable Scene state.
 */
function getOrCreateSquashingSceneState(
  sceneId,
  scope
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const validScope =
    normaliseScope(
      scope
    );

  const currentRuntime =
    requireRuntime();

  const sceneStates =
    currentRuntime
      .squashing[
        validScope
      ]
      .sceneStates;

  let sceneState =
    sceneStates.get(
      validSceneId
    );

  if (sceneState) {
    return sceneState;
  }

  sceneState =
    validScope ===
      CRITTER_STATE_SCOPES.LOCAL
      ? createLocalSquashingSceneState(
          validSceneId
        )
      : createAuthoritativeSquashingSceneState(
          validSceneId
        );

  sceneStates.set(
    validSceneId,
    sceneState
  );

  return sceneState;
}

/**
 * Return an existing Scene state without creating it.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} scope - Local or authoritative scope.
 * @returns {object|null} Existing state or null.
 */
function getSquashingSceneState(
  sceneId,
  scope
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const validScope =
    normaliseScope(
      scope
    );

  return (
    requireRuntime()
      .squashing[
        validScope
      ]
      .sceneStates
      .get(
        validSceneId
      ) ??
    null
  );
}

/**
 * Return one active death record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string} scope - Local or authoritative scope.
 * @returns {Readonly<object>|null} Death record or null.
 */
function getCritterDeathRecord(
  sceneId,
  critterId,
  scope
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  return (
    sceneState
      .critterDeaths
      .get(
        validCritterId
      ) ??
    null
  );
}

/**
 * Store one validated death record.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {object} deathRecord - Candidate death record.
 * @param {string} scope - Local or authoritative scope.
 * @returns {boolean} True when stored.
 */
function setCritterDeathRecord(
  sceneId,
  deathRecord,
  scope
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const validDeathRecord =
    normaliseCritterDeathRecord(
      deathRecord
    );

  if (
    validDeathRecord.sceneId !==
    validSceneId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Death record Scene "${validDeathRecord.sceneId}" does not match "${validSceneId}".`
    );
  }

  const sceneState =
    getOrCreateSquashingSceneState(
      validSceneId,
      scope
    );

  const currentLifecycle =
    getCritterLifecycle(
      validSceneId,
      validDeathRecord.critterId,
      scope
    );

  if (
    validDeathRecord.lifecycle <
    currentLifecycle
  ) {
    return false;
  }

  if (
    validDeathRecord.lifecycle >
    currentLifecycle
  ) {
    setCritterLifecycle(
      validSceneId,
      validDeathRecord.critterId,
      validDeathRecord.lifecycle,
      scope
    );
  }

  const existingRecord =
    sceneState
      .critterDeaths
      .get(
        validDeathRecord.critterId
      );

  if (
    existingRecord &&
    existingRecord.lifecycle >
      validDeathRecord.lifecycle
  ) {
    return false;
  }

  sceneState
    .critterDeaths
    .set(
      validDeathRecord.critterId,
      validDeathRecord
    );

  return true;
}

/**
 * Remove one active death record with an optional lifecycle guard.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {string} scope - Local or authoritative scope.
 * @param {number|null} expectedLifecycle - Optional lifecycle guard.
 * @returns {Readonly<object>|null} Removed record or null.
 */
function removeCritterDeathRecord(
  sceneId,
  critterId,
  scope,
  expectedLifecycle
) {
  const sceneState =
    getOrCreateSquashingSceneState(
      sceneId,
      scope
    );

  const validCritterId =
    requireIdentifier(
      critterId,
      "Critter"
    );

  const deathRecord =
    sceneState
      .critterDeaths
      .get(
        validCritterId
      ) ??
    null;

  if (!deathRecord) {
    return null;
  }

  if (
    expectedLifecycle !==
      null &&
    expectedLifecycle !==
      undefined &&
    deathRecord.lifecycle !==
      validateLifecycleNumber(
        expectedLifecycle,
        "expectedLifecycle"
      )
  ) {
    return null;
  }

  sceneState
    .critterDeaths
    .delete(
      validCritterId
    );

  return deathRecord;
}

/**
 * Apply revision and timestamp metadata after a local record update.
 *
 * @param {string} sceneId - Foundry Scene identifier.
 * @param {number|null} revision - Optional authoritative revision.
 * @param {number|null} synchronisedAt - Optional sync timestamp.
 */
function updateLocalSceneSynchronisationMetadata(
  sceneId,
  revision,
  synchronisedAt
) {
  const sceneState =
    getOrCreateLocalSquashingSceneState(
      sceneId
    );

  if (
    revision !==
      null &&
    revision !==
      undefined
  ) {
    const validRevision =
      normaliseRevision(
        revision
      );

    if (
      validRevision >=
      sceneState.revision
    ) {
      sceneState.revision =
        validRevision;
    }
  }

  sceneState.synchronised =
    true;

  sceneState.lastSynchronisedAt =
    normaliseTimestamp(
      synchronisedAt
    );
}

/**
 * Normalise a death-record collection received through a socket snapshot.
 *
 * Supported forms:
 *
 * - Array of death-record objects.
 * - Map keyed by critter ID.
 * - Plain object keyed by critter ID.
 *
 * @param {unknown} value - Candidate collection.
 * @param {string} sceneId - Expected Scene identifier.
 * @returns {Map<string, Readonly<object>>} Valid death Map.
 */
function normaliseDeathRecordCollection(
  value,
  sceneId
) {
  const result =
    new Map();

  for (
    const rawDeathRecord of
    normaliseRecordCollection(
      value
    )
  ) {
    const deathRecord =
      normaliseCritterDeathRecord(
        rawDeathRecord
      );

    if (
      deathRecord.sceneId !==
      sceneId
    ) {
      throw new Error(
        `${MODULE_TITLE} | Snapshot death record "${deathRecord.critterId}" belongs to another Scene.`
      );
    }

    const existing =
      result.get(
        deathRecord.critterId
      );

    if (
      existing &&
      existing.lifecycle !==
        deathRecord.lifecycle
    ) {
      throw new Error(
        `${MODULE_TITLE} | Snapshot contains conflicting deaths for "${deathRecord.critterId}".`
      );
    }

    result.set(
      deathRecord.critterId,
      deathRecord
    );
  }

  return result;
}

/**
 * Normalise durability-progress records from a socket snapshot.
 *
 * Supported forms:
 *
 * - Array of progress-record objects.
 * - Map keyed by critter ID.
 * - Plain object keyed by critter ID.
 *
 * @param {unknown} value - Candidate collection.
 * @param {string} sceneId - Expected Scene identifier.
 * @returns {Map<string, Readonly<object>>} Valid progress Map.
 */
function normaliseSquishProgressRecordCollection(
  value,
  sceneId
) {
  const result =
    new Map();

  for (
    const rawProgressRecord of
    normaliseRecordCollection(
      value
    )
  ) {
    const progressRecord =
      normaliseCritterSquishProgressRecord(
        rawProgressRecord
      );

    if (
      progressRecord.sceneId !==
      sceneId
    ) {
      throw new Error(
        `${MODULE_TITLE} | Snapshot squish-progress record "${progressRecord.critterId}" belongs to another Scene.`
      );
    }

    const existing =
      result.get(
        progressRecord.critterId
      );

    if (
      existing &&
      (
        existing.lifecycle !==
          progressRecord.lifecycle ||
        existing.progress !==
          progressRecord.progress ||
        existing.lastInteractionAt !==
          progressRecord.lastInteractionAt ||
        existing.lastInteractionTokenId !==
          progressRecord.lastInteractionTokenId ||
        existing.lastDamage !==
          progressRecord.lastDamage
      )
    ) {
      throw new Error(
        `${MODULE_TITLE} | Snapshot contains conflicting squish-progress records for "${progressRecord.critterId}".`
      );
    }

    result.set(
      progressRecord.critterId,
      progressRecord
    );
  }

  return result;
}

/**
 * Reconcile record lifecycles with one snapshot lifecycle Map.
 *
 * Missing lifecycle entries are created from their records. Conflicting
 * entries reject the complete snapshot before local state is modified.
 *
 * @param {Map<string, number>} lifecycleMap - Incoming lifecycle Map.
 * @param {Iterable<object>} records - Death or progress records.
 * @param {string} recordLabel - Human-readable record type.
 */
function reconcileSnapshotLifecycles(
  lifecycleMap,
  records,
  recordLabel
) {
  for (
    const record of
    records
  ) {
    const storedLifecycle =
      lifecycleMap.get(
        record.critterId
      );

    if (
      storedLifecycle ===
      undefined
    ) {
      lifecycleMap.set(
        record.critterId,
        record.lifecycle
      );

      continue;
    }

    if (
      storedLifecycle !==
      record.lifecycle
    ) {
      throw new Error(
        `${MODULE_TITLE} | Snapshot lifecycle for "${record.critterId}" does not match its ${recordLabel}.`
      );
    }
  }
}

/**
 * Normalise lifecycle Map entries from a socket snapshot.
 *
 * @param {unknown} value - Candidate collection.
 * @returns {Map<string, number>} Lifecycle Map.
 */
function normaliseLifecycleEntryCollection(
  value
) {
  const result =
    new Map();

  for (
    const [
      critterId,
      lifecycle
    ] of normaliseEntryCollection(
      value
    )
  ) {
    result.set(
      requireIdentifier(
        critterId,
        "Critter"
      ),
      validateLifecycleNumber(
        lifecycle,
        "snapshot lifecycle"
      )
    );
  }

  return result;
}

/**
 * Normalise respawn-seed Map entries from a socket snapshot.
 *
 * @param {unknown} value - Candidate collection.
 * @returns {Map<string, string>} Respawn-seed Map.
 */
function normaliseRespawnSeedEntryCollection(
  value
) {
  const result =
    new Map();

  for (
    const [
      critterId,
      respawnSeed
    ] of normaliseEntryCollection(
      value
    )
  ) {
    result.set(
      requireIdentifier(
        critterId,
        "Critter"
      ),
      normaliseRequiredSeed(
        respawnSeed
      )
    );
  }

  return result;
}

/**
 * Convert Map, record-array, or plain-object data to a record array.
 *
 * @param {unknown} value - Candidate collection.
 * @returns {object[]} Record array.
 */
function normaliseRecordCollection(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return [];
  }

  if (
    value instanceof
    Map
  ) {
    return Array.from(
      value.values()
    );
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return value;
  }

  if (
    typeof value ===
      "object"
  ) {
    return Object.values(
      value
    );
  }

  throw new TypeError(
    `${MODULE_TITLE} | Scene snapshot records must be a Map, array, or object.`
  );
}

/**
 * Convert Map, entry-array, or plain-object data to an entry array.
 *
 * @param {unknown} value - Candidate collection.
 * @returns {Array<[unknown, unknown]>} Entry array.
 */
function normaliseEntryCollection(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return [];
  }

  let entries;

  if (
    value instanceof
    Map
  ) {
    entries =
      Array.from(
        value.entries()
      );
  } else if (
    Array.isArray(
      value
    )
  ) {
    entries =
      value;
  } else if (
    typeof value ===
      "object"
  ) {
    entries =
      Object.entries(
        value
      );
  } else {
    throw new TypeError(
      `${MODULE_TITLE} | Scene snapshot collection must be a Map, entry array, or object.`
    );
  }

  for (
    const entry of
    entries
  ) {
    if (
      !Array.isArray(
        entry
      ) ||
      entry.length !==
        2
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | Scene snapshot entries must contain exactly two values.`
      );
    }
  }

  return entries;
}

/**
 * Summarise Scene-state Maps for diagnostics.
 *
 * @param {Map<string, object>} sceneStates - Local or authoritative states.
 * @returns {object[]} Plain per-Scene count summaries.
 */
export function summariseSquashingSceneStates(
  sceneStates
) {
  return Array.from(
    sceneStates.values(),
    (sceneState) => ({
      sceneId:
        sceneState.sceneId,

      revision:
        sceneState.revision,

      deathCount:
        sceneState.critterDeaths.size,

      lifecycleCount:
        sceneState.critterLifecycles.size,

      respawnSeedCount:
        sceneState.critterRespawnSeeds.size,

      squishProgressCount:
        sceneState.critterSquishProgress.size
    })
  );
}

/**
 * Validate and normalise a state ownership scope.
 *
 * @param {unknown} scope - Candidate scope.
 * @returns {string} Valid scope.
 */
function normaliseScope(scope) {
  if (
    scope ===
      CRITTER_STATE_SCOPES.LOCAL ||
    scope ===
      CRITTER_STATE_SCOPES.AUTHORITATIVE
  ) {
    return scope;
  }

  throw new Error(
    `${MODULE_TITLE} | Unknown critter state scope: ${String(scope)}`
  );
}

/**
 * Require a non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable identifier type.
 * @returns {string} Valid identifier.
 */
function requireIdentifier(
  value,
  label
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} identifier must be a non-empty string.`
    );
  }

  return value.trim();
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Normalised identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    return null;
  }

  return value.trim();
}

/**
 * Normalise a required respawn seed.
 *
 * @param {unknown} value - Candidate seed.
 * @returns {string} Normalised seed.
 */
function normaliseRequiredSeed(value) {
  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Respawn seed must be a string or number.`
    );
  }

  const seed =
    String(
      value
    ).trim();

  if (
    seed.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Respawn seed cannot be empty.`
    );
  }

  return seed;
}








/**
 * Normalise an optional finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} label - Error context.
 * @returns {number|null} Finite number or null.
 */
function normaliseOptionalFiniteNumber(
  value,
  label
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${label} must be finite.`
    );
  }

  return numericValue;
}

/**
 * Normalise an optional non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} label - Error context.
 * @returns {number|null} Non-negative integer or null.
 */
function normaliseOptionalNonNegativeInteger(
  value,
  label
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${label} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a Scene-state revision.
 *
 * @param {unknown} value - Candidate revision.
 * @returns {number} Non-negative integer revision.
 */
function normaliseRevision(value) {
  const numericValue =
    Number(
      value ??
      0
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene revision must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a timestamp.
 *
 * Missing values use the current time.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Safe timestamp in milliseconds.
 */
function normaliseTimestamp(value) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return Date.now();
  }

  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >= 0
  ) {
    return numericValue;
  }

  return Date.now();
}

/**
 * Return the current runtime through the configured provider.
 *
 * @returns {object} Initialised runtime.
 */
function requireRuntime() {
  if (
    typeof runtimeProvider !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Squashing runtime provider has not been configured.`
    );
  }

  const currentRuntime =
    runtimeProvider();

  if (
    currentRuntime &&
    typeof currentRuntime ===
      "object"
  ) {
    return currentRuntime;
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime has not been initialised.`
  );
}
