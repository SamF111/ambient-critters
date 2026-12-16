// Purpose: Resolve runtime-owned squashing capabilities and safely consume pending requests.

import {
  requireAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  reportSquashingInteractionDiagnostic
} from "./squashingRequestDiagnostics.js";

/**
 * Resolve the squashing runtime-state service for socket interaction requests.
 *
 * Socket request handling uses SquashingRuntimeStateService to keep pending
 * requests, contacts, and authoritative state behind their runtime-owned service.
 *
 * @returns {object} Squashing runtime-state service.
 */
function getSquashingStateService() {
  const runtime =
    requireAmbientCrittersRuntime();

  const service =
    typeof runtime?.getSquashingStateService ===
      "function"
      ? runtime.getSquashingStateService()
      : null;

  if (
    !service ||
    typeof service !==
      "object"
  ) {
    throw new Error(
      `${MODULE_ID} | Squashing runtime-state service is unavailable for interaction requests.`
    );
  }

  return service;
}

/**
 * @param {string} methodName - Required service method.
 * @returns {Function} Bound service method.
 */
function requireSquashingStateMethod(
  methodName
) {
  const service =
    getSquashingStateService();

  const method =
    service?.[methodName];

  if (
    typeof method !==
      "function"
  ) {
    throw new Error(
      `${MODULE_ID} | Squashing interaction-request service method "${methodName}" is unavailable.`
    );
  }

  return method.bind(
    service
  );
}

/** @param {object} request - Pending request record. */
export function addPendingSquashRequest(
  request
) {
  return requireSquashingStateMethod(
    "addPendingSquashRequest"
  )(
    request
  );
}

/** @param {string} requestId - Pending request identifier. */
function consumePendingSquashRequest(
  requestId
) {
  return requireSquashingStateMethod(
    "consumePendingSquashRequest"
  )(
    requestId
  );
}

/** @param {string} requestId - Pending request identifier. */
export function hasProcessedAuthoritativeSquashRequest(
  requestId
) {
  return requireSquashingStateMethod(
    "hasProcessedAuthoritativeSquashRequest"
  )(
    requestId
  );
}

/** @param {string} requestId - Pending request identifier. */
export function markAuthoritativeSquashRequestProcessed(
  requestId
) {
  return requireSquashingStateMethod(
    "markAuthoritativeSquashRequestProcessed"
  )(
    requestId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 */
export function getLocalCritterLifecycle(
  sceneId,
  critterId
) {
  return requireSquashingStateMethod(
    "getLocalCritterLifecycle"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 */
export function isLocalCritterLifecycleDead(
  sceneId,
  critterId
) {
  return requireSquashingStateMethod(
    "isLocalCritterLifecycleDead"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @returns {object} Local squashing Scene state.
 */
export function getOrCreateLocalSquashingSceneState(
  sceneId
) {
  return requireSquashingStateMethod(
    "getOrCreateLocalSquashingSceneState"
  )(
    sceneId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 */
export function getAuthoritativeCritterLifecycle(
  sceneId,
  critterId
) {
  return requireSquashingStateMethod(
    "getAuthoritativeCritterLifecycle"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 */
export function isAuthoritativeCritterLifecycleDead(
  sceneId,
  critterId
) {
  return requireSquashingStateMethod(
    "isAuthoritativeCritterLifecycleDead"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 */
export function getAuthoritativeCritterDeathRecord(
  sceneId,
  critterId
) {
  return requireSquashingStateMethod(
    "getAuthoritativeCritterDeathRecord"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 */
export function getAuthoritativeCritterSquishProgressRecord(
  sceneId,
  critterId
) {
  return requireSquashingStateMethod(
    "getAuthoritativeCritterSquishProgressRecord"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {object} progressRecord - Progress record.
 */
export function setAuthoritativeCritterSquishProgressRecord(
  sceneId,
  progressRecord
) {
  return requireSquashingStateMethod(
    "setAuthoritativeCritterSquishProgressRecord"
  )(
    sceneId,
    progressRecord
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {object} deathRecord - Death record.
 */
export function setAuthoritativeCritterDeathRecord(
  sceneId,
  deathRecord
) {
  return requireSquashingStateMethod(
    "setAuthoritativeCritterDeathRecord"
  )(
    sceneId,
    deathRecord
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {number} updatedAt - Revision timestamp.
 */
export function incrementAuthoritativeSquashingRevision(
  sceneId,
  updatedAt
) {
  return requireSquashingStateMethod(
    "incrementAuthoritativeSquashingRevision"
  )(
    sceneId,
    updatedAt
  );
}

/** @returns {number} Next local squash-request sequence. */
export function takeNextSquashRequestSequence() {
  return requireSquashingStateMethod(
    "takeNextSquashRequestSequence"
  )();
}

/** @returns {object[]} Local pending squash requests. */
export function getLocalPendingSquashRequests() {
  return requireSquashingStateMethod(
    "getLocalPendingSquashRequests"
  )();
}

/**
 * Consume one pending request without allowing malformed remote input to
 * escape through a socket handler.
 *
 * @param {string} requestId - Request identifier.
 */
export function consumePendingRequestSafely(
  requestId
) {
  try {
    consumePendingSquashRequest(
      requestId
    );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.pending-request-clear-failed",
      message:
        `Could not clear pending squash request "${String(requestId)}".`,
      context: {
        requestId:
          String(
            requestId
          )
      },
      nextAction:
        "Check local squashing runtime state; stale pending flags may block repeated interactions until expiry or scene rebuild.",
      error
    });
  }
}
