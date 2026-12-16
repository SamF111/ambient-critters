// scripts/networking/respawnMessages.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  normaliseCritterRespawnRecord
} from "../critterState/critterLifecycle.js";


import {
  requireAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  CRITTER_RESPAWN_CONFIRMED_HOOK,
  SOCKET_MESSAGE_TYPES,
  createSocketMessage,
  dispatchSocketMessage,
  emitSocketMessage,
  isAuthoritativeActiveGM,
  isMessageFromAuthoritativeGM,
  normaliseNonNegativeIntegerOrNull
} from "./socketShared.js";

import {
  requestSquashingSceneState
} from "./sceneStateMessages.js";

/**
 * Authoritative respawn broadcasts and local lifecycle-map application.
 *
 * Socket state advances even when the relevant Scene is disabled or not
 * displayed. state/respawn.js decides whether an existing sprite can be reset.
 */


/**
 * Resolve the runtime owner for respawn socket messages.
 *
 * runtimeRegistry.js supplies the AmbientCrittersRuntime owner, whose
 * SquashingRuntimeStateService provides the lifecycle and respawn records
 * used by this socket module.
 *
 * @returns {object} Runtime owner.
 */
function getRuntime() {
  return requireAmbientCrittersRuntime();
}

/**
 * Resolve the composed squashing runtime state service.
 *
 * @returns {object} Squashing runtime state service.
 */
function getSquashingStateService() {
  const runtime =
    getRuntime();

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
      `${MODULE_ID} | Squashing runtime state service is unavailable.`
    );
  }

  return service;
}

/**
 * @param {string} methodName - Required service method.
 * @returns {Function} Bound service method.
 */
function requireSquashingStateServiceMethod(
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
      `${MODULE_ID} | Squashing runtime state service method "${methodName}" is unavailable.`
    );
  }

  return method.bind(
    service
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @returns {object} Local squashing Scene state.
 */
function getOrCreateLocalSquashingSceneState(
  sceneId
) {
  return requireSquashingStateServiceMethod(
    "getOrCreateLocalSquashingSceneState"
  )(
    sceneId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @returns {object} Authoritative squashing Scene state.
 */
function getOrCreateAuthoritativeSquashingSceneState(
  sceneId
) {
  return requireSquashingStateServiceMethod(
    "getOrCreateAuthoritativeSquashingSceneState"
  )(
    sceneId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {number} Local lifecycle number.
 */
function getLocalCritterLifecycle(
  sceneId,
  critterId
) {
  return requireSquashingStateServiceMethod(
    "getLocalCritterLifecycle"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {number} Authoritative lifecycle number.
 */
function getAuthoritativeCritterLifecycle(
  sceneId,
  critterId
) {
  return requireSquashingStateServiceMethod(
    "getAuthoritativeCritterLifecycle"
  )(
    sceneId,
    critterId
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Lifecycle number.
 */
function setLocalCritterLifecycle(
  sceneId,
  critterId,
  lifecycle
) {
  return requireSquashingStateServiceMethod(
    "setLocalCritterLifecycle"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Lifecycle number.
 */
function setAuthoritativeCritterLifecycle(
  sceneId,
  critterId,
  lifecycle
) {
  return requireSquashingStateServiceMethod(
    "setAuthoritativeCritterLifecycle"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {string|null} respawnSeed - Respawn seed.
 */
function setLocalCritterRespawnSeed(
  sceneId,
  critterId,
  respawnSeed
) {
  return requireSquashingStateServiceMethod(
    "setLocalCritterRespawnSeed"
  )(
    sceneId,
    critterId,
    respawnSeed
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {string|null} respawnSeed - Respawn seed.
 */
function setAuthoritativeCritterRespawnSeed(
  sceneId,
  critterId,
  respawnSeed
) {
  return requireSquashingStateServiceMethod(
    "setAuthoritativeCritterRespawnSeed"
  )(
    sceneId,
    critterId,
    respawnSeed
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Removed lifecycle number.
 */
function removeLocalCritterDeathRecord(
  sceneId,
  critterId,
  lifecycle
) {
  return requireSquashingStateServiceMethod(
    "removeLocalCritterDeathRecord"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Removed lifecycle number.
 */
function removeLocalCritterSquishProgressRecord(
  sceneId,
  critterId,
  lifecycle
) {
  return requireSquashingStateServiceMethod(
    "removeLocalCritterSquishProgressRecord"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Removed lifecycle number.
 */
function removeAuthoritativeCritterDeathRecord(
  sceneId,
  critterId,
  lifecycle
) {
  return requireSquashingStateServiceMethod(
    "removeAuthoritativeCritterDeathRecord"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Removed lifecycle number.
 */
function removeAuthoritativeCritterSquishProgressRecord(
  sceneId,
  critterId,
  lifecycle
) {
  return requireSquashingStateServiceMethod(
    "removeAuthoritativeCritterSquishProgressRecord"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * Broadcast an authoritative confirmed respawn.
 *
 * respawn.js calls this only after it has committed the next lifecycle,
 * removed the expired death record, generated the respawn seed, and advanced
 * the authoritative Scene revision.
 *
 * @param {object} confirmation - Authoritative respawn confirmation.
 * @returns {boolean} True when the message was applied locally and emitted.
 */
export function broadcastCritterRespawn(
  confirmation
) {
  if (!isAuthoritativeActiveGM()) {
    return false;
  }

  const validConfirmation =
    normaliseRespawnConfirmationPayload(
      confirmation
    );

  if (!validConfirmation) {
    throw new Error(
      `${MODULE_TITLE} | A valid critter respawn confirmation is required.`
    );
  }

  const message =
    createSocketMessage(
      SOCKET_MESSAGE_TYPES.CRITTER_RESPAWNED,
      validConfirmation
    );

  dispatchSocketMessage(
    message
  );

  emitSocketMessage(
    message
  );

  return true;
}

/**
 * Apply one authoritative respawn confirmation locally.
 *
 * The runtime Maps are updated before the hook is emitted. respawn.js listens
 * for the hook and regenerates any matching locally rendered critter.
 *
 * @param {object} message - Respawn socket message.
 */
export function handleCritterRespawnedMessage(
  message
) {
  if (
    !isMessageFromAuthoritativeGM(
      message
    )
  ) {
    return;
  }

  const confirmation =
    normaliseRespawnConfirmationPayload(
      message.payload
    );

  if (!confirmation) {
    return;
  }

  const localSceneState =
    getOrCreateLocalSquashingSceneState(
      confirmation.sceneId
    );

  if (
    confirmation.revision <
    localSceneState.revision
  ) {
    return;
  }

  const currentLifecycle =
    getLocalCritterLifecycle(
      confirmation.sceneId,
      confirmation.critterId
    );

  if (
    currentLifecycle >
    confirmation.previousLifecycle
  ) {
    return;
  }

  if (
    currentLifecycle !==
    confirmation.previousLifecycle
  ) {
    requestSquashingSceneState(
      confirmation.sceneId
    );

    return;
  }

  removeLocalCritterDeathRecord(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.previousLifecycle
  );

  removeLocalCritterSquishProgressRecord(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.previousLifecycle
  );

  setLocalCritterLifecycle(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.lifecycle
  );

  setLocalCritterRespawnSeed(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.respawnSeed
  );

  localSceneState.revision =
    Math.max(
      localSceneState.revision,
      confirmation.revision
    );

  localSceneState.synchronised =
    true;

  localSceneState.lastSynchronisedAt =
    confirmation.respawnAt;

  clearPendingRequestsForCritterLifecycle(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.previousLifecycle
  );

  if (
    globalThis.game?.user?.isGM ===
    true
  ) {
    mirrorRespawnIntoAuthoritativeState(
      confirmation
    );
  }

  globalThis.Hooks?.callAll?.(
    CRITTER_RESPAWN_CONFIRMED_HOOK,
    confirmation
  );
}

/**
 * Mirror one respawn into connected backup-GM state.
 *
 * @param {object} confirmation - Valid respawn confirmation.
 */
function mirrorRespawnIntoAuthoritativeState(
  confirmation
) {
  const sceneState =
    getOrCreateAuthoritativeSquashingSceneState(
      confirmation.sceneId
    );

  const currentLifecycle =
    getAuthoritativeCritterLifecycle(
      confirmation.sceneId,
      confirmation.critterId
    );

  if (
    currentLifecycle >
    confirmation.lifecycle
  ) {
    return;
  }

  removeAuthoritativeCritterDeathRecord(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.previousLifecycle
  );

  removeAuthoritativeCritterSquishProgressRecord(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.previousLifecycle
  );

  setAuthoritativeCritterLifecycle(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.lifecycle
  );

  setAuthoritativeCritterRespawnSeed(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.respawnSeed
  );

  sceneState.revision =
    Math.max(
      sceneState.revision,
      confirmation.revision
    );

  sceneState.lastUpdatedAt =
    confirmation.respawnAt;
}

/**
 * Clear pending requests for one lifecycle after respawn.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {number} lifecycle - Replaced lifecycle.
 */
function clearPendingRequestsForCritterLifecycle(
  sceneId,
  critterId,
  lifecycle
) {
  requireSquashingStateServiceMethod(
    "clearPendingRequestsForCritterLifecycle"
  )(
    sceneId,
    critterId,
    lifecycle
  );
}

/**
 * Normalise one respawn-confirmation payload.
 *
 * @param {unknown} payload - Candidate payload.
 * @returns {object|null} Valid respawn confirmation.
 */
function normaliseRespawnConfirmationPayload(
  payload
) {
  if (
    !payload ||
    typeof payload !==
      "object"
  ) {
    return null;
  }

  try {
    const respawnRecord =
      normaliseCritterRespawnRecord(
        payload
      );

    const revision =
      normaliseNonNegativeIntegerOrNull(
        payload.revision
      );

    if (revision === null) {
      return null;
    }

    return {
      ...respawnRecord,
      revision
    };
  } catch (error) {
    reportDiagnostic({
      code:
        "respawn.confirmation.invalid-payload",
      severity:
        "warn",
      message:
        "Ignored an invalid critter respawn confirmation.",
      context:
        createRespawnConfirmationDiagnosticContext(
          payload
        ),
      nextAction:
        "Check the authoritative GM and socket protocol version if invalid respawn confirmations repeat across clients.",
      error
    });

    return null;
  }
}

function createRespawnConfirmationDiagnosticContext(
  payload
) {
  if (
    !payload ||
    typeof payload !==
      "object" ||
    Array.isArray(
      payload
    )
  ) {
    return {
      payloadType:
        typeof payload
    };
  }

  return {
    sceneId:
      payload.sceneId ?? null,
    critterId:
      payload.critterId ?? null,
    previousLifecycle:
      payload.previousLifecycle ?? null,
    lifecycle:
      payload.lifecycle ?? null,
    revision:
      payload.revision ?? null,
    respawnSeed:
      payload.respawnSeed ?? null
  };
}

