// scripts/networking/socketController.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  RESET_SQUASHING_HOOK
} from "../config/moduleSettings.js";

import {
  SOCKET_MESSAGE_TYPES,
  SQUASHING_RESET_RECEIVED_HOOK,
  getCurrentSceneId,
  registerSocketTransport
} from "./socketShared.js";
import {clearSceneStateRecovery, clearAllSceneStateRecoveries} from "./sceneStateRecovery.js";

import {
  handleSquishHitRequestMessage,
  requestCritterSquishHit
} from "./squashingInteractionRequests.js";

import {
  handleSquashConfirmedMessage,
  handleSquashRejectedMessage,
  handleSquishHitConfirmedMessage
} from "./squashingInteractionConfirmations.js";

import {
  broadcastCritterRespawn,
  handleCritterRespawnedMessage
} from "./respawnMessages.js";

import {
  handleSceneStateMessage,
  handleSceneStateRequestMessage,
  handleSceneStateRecoveryRequestMessage,
  handleSceneStateRecoveryResponseMessage,
  isSquashingSceneSynchronised,
  requestSquashingSceneState
} from "./sceneStateMessages.js";

import {
  handleAuthoritativeResetRequested,
  handleSquashingResetMessage
} from "./resetMessages.js";

/**
 * Public Ambient Critters socket façade.
 *
 * The implementation is split by responsibility:
 *
 * - shared.js: protocol, transport, authority election, and normalisers.
 * - interactionRequests.js: requests and authoritative validation.
 * - interactionConfirmations.js: accepted and rejected confirmations.
 * - respawns.js: respawn confirmations.
 * - sceneState.js: lifecycle/durability/statistics snapshots.
 * - statistics.js: fatal-squash statistics serialisation.
 * - reset.js: destructive reset synchronisation.
 *
 * Scene Configuration is not part of the socket protocol. Foundry synchronises
 * the Scene document flags normally, and lifecycle.js reacts to those document
 * updates by rebuilding or disabling the local population.
 */

let socketHandlersRegistered =
  false;

/**
 * Register the socket transport, message handlers, and World reset hook.
 *
 * lifecycle.js remains responsible for requesting Scene state during
 * canvasReady. Registration also requests the current Scene once because ready
 * may occur after the first canvasReady hook.
 *
 * @returns {boolean} True when registration occurred.
 */
export function registerSocketHandlers() {
  if (socketHandlersRegistered) {
    return false;
  }

  registerSocketTransport({
    [SOCKET_MESSAGE_TYPES.CRITTER_SQUISH_HIT_REQUESTED]:
      handleSquishHitRequestMessage,

    [SOCKET_MESSAGE_TYPES.CRITTER_SQUISH_HIT_CONFIRMED]:
      handleSquishHitConfirmedMessage,

    [SOCKET_MESSAGE_TYPES.SQUASH_CONFIRMED]:
      handleSquashConfirmedMessage,

    [SOCKET_MESSAGE_TYPES.SQUASH_REJECTED]:
      handleSquashRejectedMessage,

    [SOCKET_MESSAGE_TYPES.CRITTER_RESPAWNED]:
      handleCritterRespawnedMessage,

    [SOCKET_MESSAGE_TYPES.SCENE_STATE_REQUEST]:
      handleSceneStateRequestMessage,

    [SOCKET_MESSAGE_TYPES.SCENE_STATE]:
      handleSceneStateMessage,

    [SOCKET_MESSAGE_TYPES.SCENE_STATE_RECOVERY_REQUEST]:
      handleSceneStateRecoveryRequestMessage,

    [SOCKET_MESSAGE_TYPES.SCENE_STATE_RECOVERY_RESPONSE]:
      handleSceneStateRecoveryResponseMessage,

    [SOCKET_MESSAGE_TYPES.SQUASHING_RESET]:
      handleSquashingResetMessage
  });

  globalThis.Hooks?.on?.(
    RESET_SQUASHING_HOOK,
    handleAuthoritativeResetRequested
  );
  globalThis.Hooks?.on?.("deleteScene", scene => clearSceneStateRecovery(scene.id));
  globalThis.Hooks?.on?.(SQUASHING_RESET_RECEIVED_HOOK, clearAllSceneStateRecoveries);

  socketHandlersRegistered =
    true;

  const sceneId =
    getCurrentSceneId();

  if (sceneId) {
    requestSquashingSceneState(
      sceneId
    );
  }

  console.log(
    `${MODULE_ID} | Socket handlers registered.`
  );

  return true;
}

export {
  requestCritterSquishHit,
  broadcastCritterRespawn,
  requestSquashingSceneState,
  isSquashingSceneSynchronised
};

export {
  SOCKET_MESSAGE_TYPES,
  SOCKET_PROTOCOL_VERSION,
  CRITTER_SQUISH_HIT_CONFIRMED_HOOK,
  SQUASH_CONFIRMED_HOOK,
  SQUASH_REJECTED_HOOK,
  CRITTER_RESPAWN_CONFIRMED_HOOK,
  SQUASHING_SCENE_STATE_HOOK,
  SQUASHING_RESET_RECEIVED_HOOK
} from "./socketShared.js";
