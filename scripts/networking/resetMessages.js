// scripts/networking/resetMessages.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  requireAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {noteSquashingStatisticsReset} from "./statisticsMessages.js";

import {
  SOCKET_MESSAGE_TYPES,
  SQUASHING_RESET_RECEIVED_HOOK,
  createSocketMessage,
  dispatchSocketMessage,
  emitSocketMessage,
  getCurrentUserId,
  isAuthoritativeActiveGM,
  isMessageFromAuthoritativeGM,
  normaliseRequiredIdentifier,
  normaliseTimestamp
} from "./socketShared.js";

/**
 * Destructive lifecycle, durability, contact, statistics, and milestone reset
 * synchronisation.
 */

/**
 * Resolve the runtime-owned squashing state service for reset sockets.
 *
 * Reset socket handling owns message validation and hook emission. The runtime
 * service owns the actual lifecycle, death, durability, respawn-seed, request,
 * and contact state clearing.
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
      `${MODULE_ID} | Squashing runtime-state service is unavailable for reset sockets.`
    );
  }

  return service;
}

/**
 * Process the GM-facing destructive lifecycle reset.
 */
export function handleAuthoritativeResetRequested() {
  if (!isAuthoritativeActiveGM()) {
    return;
  }

  const message =
    createSocketMessage(
      SOCKET_MESSAGE_TYPES.SQUASHING_RESET,
      {
        resetAt:
          Date.now(),

        resetByUserId:
          getCurrentUserId()
      }
    );

  dispatchSocketMessage(
    message
  );

  emitSocketMessage(
    message
  );
}

/**
 * Clear local and authoritative death, lifecycle, durability, respawn, request,
 * contact, statistics, and milestone state.
 *
 * @param {object} message - Reset socket message.
 */
export function handleSquashingResetMessage(
  message
) {
  if (
    !isMessageFromAuthoritativeGM(
      message
    )
  ) {
    return;
  }

  const reset =
    normaliseResetPayload(
      message.payload
    );

  if (!reset) {
    return;
  }

  getSquashingStateService()
    .clearAllSquashingRuntimeState();
  noteSquashingStatisticsReset(reset.resetAt);

  globalThis.Hooks?.callAll?.(
    SQUASHING_RESET_RECEIVED_HOOK,
    reset
  );
}

/**
 * Normalise one reset payload.
 *
 * @param {unknown} payload - Candidate payload.
 * @returns {object|null} Normalised reset data.
 */
function normaliseResetPayload(payload) {
  if (
    !payload ||
    typeof payload !==
      "object"
  ) {
    return null;
  }

  const resetByUserId =
    normaliseRequiredIdentifier(
      payload.resetByUserId
    );

  if (!resetByUserId) {
    return null;
  }

  return {
    resetByUserId,

    resetAt:
      normaliseTimestamp(
        payload.resetAt
      )
  };
}
