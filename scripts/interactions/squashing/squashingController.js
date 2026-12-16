// scripts/interactions/squashing/squashingController.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  isCritterSquashingEnabled,
  SQUASHING_ENABLED_CHANGED_HOOK
} from "../../config/moduleSettings.js";

import {
  doesTokenUpdateAffectSquashing
} from "../../config/tokenSquashingConfiguration.js";

import {
  CRITTER_RESPAWN_CONFIRMED_HOOK,
  CRITTER_SQUISH_HIT_CONFIRMED_HOOK,
  SQUASH_CONFIRMED_HOOK,
  SQUASHING_RESET_RECEIVED_HOOK,
  SQUASHING_SCENE_STATE_HOOK
} from "../../networking/socketController.js";

import {
  detectCritterContactsAlongSegment,
  setContactDetectionCallbacks
} from "./squashingContactDetection.js";

import {
  setInteractionRequestCallbacks
} from "./squashingInteractionRequests.js";

import {
  clearAllInteractionTracking,
  clearInteractionTrackingForPausedGame,
  clearInteractionTrackingForToken,
  clearInteractionTrackingForUnavailablePopulation,
  handleTokenSquashingConfigurationChange,
  isConfiguredPopulationRunning,
  isLocalSquashingBlockedByGamePause
} from "./squashingInteractionTracking.js";

import {
  createTokenMovementSnapshot,
  hasTokenMovementChange
} from "./squashingMovementSnapshot.js";

import {
  consumeTokenMovementSnapshot,
  storeTokenMovementSnapshot
} from "./squashingMovementSnapshotStore.js";

import {
  resetCurrentRenderedCritterLifecycles
} from "./squashingRenderedCritters.js";

import {
  getRuntime
} from "./squashingRuntimeAccess.js";

import {
  isTokenEligibleForLocalSquashing
} from "./squashingTokenPolicy.js";

import {
  clearTrailDisturbedDeathKeys
} from "./squashingTrailDisturbance.js";

import {
  handleCritterRespawnConfirmed,
  handleSquashConfirmed,
  handleSquashingSceneState,
  handleSquishHitConfirmed
} from "./squashingSocketHandlers.js";

import {
  getCurrentSceneId,
  getCurrentUserId,
  getTokenSceneId,
  normaliseIdentifier
} from "./squashingValueUtils.js";

import {
  setVisualMovementTrackingCallbacks,
  startVisualMovementTracker
} from "./squashingVisualMovementTracking.js";

/**
 * Client-side critter contact detection and local interaction application.
 *
 * The initiating client captures TokenDocument movement, then follows the
 * Token placeable's rendered PIXI position through Foundry's canvas ticker.
 * Collision checks therefore occur as the visible token travels rather than
 * immediately when the TokenDocument receives its destination coordinates.
 *
 * One squish interaction is requested only when an eligible token enters a
 * critter's collision area from outside. Tokens whose placed or Prototype
 * Token configuration disables squashing are ignored locally. A persistent
 * Scene, token, critter, and lifecycle contact latch prevents repeated
 * interactions while the token remains over the same critter.
 *
 * Collision checks use the current rendered sprite's scaled and rotated
 * axis-aligned bounds. Scene scale therefore changes the physical area in
 * which a moving token may contact a critter.
 *
 * Accepted nonfatal interactions update local durability progress. Fatal
 * confirmations additionally apply the authoritative death frame and position,
 * after which rendering/animation.js owns death hold and fading while state/respawn.js
 * regenerates the stable slot.
 *
 * This file never decides authority, calculates authoritative damage,
 * calculates token-footprint multipliers, resolves Scene intensity or
 * population, or updates TokenDocuments, Actors, Scenes, or embedded
 * documents.
 *
 * Requests submit stable token and critter identity plus observed collision
 * evidence only. Token dimensions and damage multipliers are deliberately not
 * sent as trusted request data.
 *
 * Interaction processing consumes only already-resolved runtime state. No
 * collision request is created unless an enabled configured population is
 * actively running and at least one stable slot is rendered.
 *
 * A single TokenDocument movement may submit at most one interaction for a
 * given Scene, Token, critter, and lifecycle. This prevents the rendered
 * movement ticker from double-counting multi-hit critters across several
 * small visual movement segments during one drag or animated token move.
 */

let squashingHooksRegistered = false;

/**
 * Register client-side squashing hooks.
 */
export function registerSquashingHooks() {
  if (squashingHooksRegistered) return;

  squashingHooksRegistered = true;

  setVisualMovementTrackingCallbacks({
    clearInteractionTrackingForPausedGame,
    clearInteractionTrackingForToken,
    clearInteractionTrackingForUnavailablePopulation,
    detectCritterContactsAlongSegment,
    isConfiguredPopulationRunning,
    isLocalSquashingBlockedByGamePause
  });

  setContactDetectionCallbacks({
    clearInteractionTrackingForPausedGame,
    clearInteractionTrackingForToken,
    isConfiguredPopulationRunning,
    isLocalSquashingBlockedByGamePause
  });

  setInteractionRequestCallbacks({
    clearInteractionTrackingForPausedGame,
    clearInteractionTrackingForToken,
    isConfiguredPopulationRunning,
    isLocalSquashingBlockedByGamePause
  });

  globalThis.Hooks?.on?.("preUpdateToken", handlePreUpdateToken);
  globalThis.Hooks?.on?.("updateToken", handleUpdateToken);
  globalThis.Hooks?.on?.("deleteToken", handleDeleteToken);
  globalThis.Hooks?.on?.("canvasTearDown", handleCanvasTearDown);
  globalThis.Hooks?.on?.(
    SQUASHING_ENABLED_CHANGED_HOOK,
    handleSquashingEnabledChanged
  );
  globalThis.Hooks?.on?.(
    CRITTER_SQUISH_HIT_CONFIRMED_HOOK,
    handleSquishHitConfirmed
  );
  globalThis.Hooks?.on?.(
    SQUASH_CONFIRMED_HOOK,
    handleSquashConfirmed
  );
  globalThis.Hooks?.on?.(
    SQUASHING_SCENE_STATE_HOOK,
    handleSquashingSceneState
  );
  globalThis.Hooks?.on?.(
    CRITTER_RESPAWN_CONFIRMED_HOOK,
    handleCritterRespawnConfirmed
  );
  globalThis.Hooks?.on?.(
    SQUASHING_RESET_RECEIVED_HOOK,
    handleSquashingReset
  );

  console.log(`${MODULE_ID} | Squashing hooks registered.`);
}

/**
 * Capture the token's old position, destination, and collision dimensions.
 *
 * Only movement initiated by the current client is retained. Other connected
 * clients receive updateToken without a matching snapshot and therefore do
 * not submit duplicate squash requests.
 *
 * @param {object} tokenDocument - TokenDocument being updated.
 * @param {object} changed - Differential TokenDocument data.
 * @param {object} options - Foundry update options.
 * @param {string} userId - User initiating the update.
 */
function handlePreUpdateToken(tokenDocument, changed, options, userId) {
  void options;

  if (!isCritterSquashingEnabled()) return;

  if (isLocalSquashingBlockedByGamePause()) {
    clearInteractionTrackingForPausedGame();

    return;
  }

  if (userId !== getCurrentUserId()) return;
  if (!hasTokenMovementChange(changed)) return;

  /**
   * A combined movement and opt-out edit is ignored. The update hook cleans
   * existing tracking after Foundry applies the new flag value.
   */
  if (
    doesTokenUpdateAffectSquashing(
      changed
    )
  ) {
    return;
  }

  if (
    !isTokenEligibleForLocalSquashing(
      tokenDocument
    )
  ) {
    return;
  }

  const runtime =
    getRuntime();

  if (
    !isConfiguredPopulationRunning(
      runtime
    )
  ) {
    return;
  }

  const sceneId = getTokenSceneId(tokenDocument);
  const tokenId = normaliseIdentifier(tokenDocument?.id);

  if (
    !sceneId ||
    !tokenId ||
    sceneId !== runtime.sceneId ||
    sceneId !== getCurrentSceneId()
  ) {
    return;
  }

  const movementSnapshot = createTokenMovementSnapshot(
    tokenDocument,
    changed,
    sceneId,
    tokenId,
    userId
  );

  if (!movementSnapshot) return;

  storeTokenMovementSnapshot(
    sceneId,
    tokenId,
    movementSnapshot
  );
}

/**
 * Start following the rendered Token placeable after its document updates.
 *
 * TokenDocument coordinates already contain the destination at this point.
 * The visible token may still be travelling, so collision detection is moved
 * to a canvas ticker rather than checking the complete A-to-B path here.
 *
 * @param {object} tokenDocument - Updated TokenDocument.
 * @param {object} changed - Applied differential data.
 * @param {object} options - Foundry update options.
 * @param {string} userId - User who initiated the update.
 */
function handleUpdateToken(tokenDocument, changed, options, userId) {
  void options;

  const sceneId =
    getTokenSceneId(
      tokenDocument
    );

  const tokenId =
    normaliseIdentifier(
      tokenDocument?.id
    );

  if (
    !sceneId ||
    !tokenId
  ) {
    return;
  }

  if (isLocalSquashingBlockedByGamePause()) {
    clearInteractionTrackingForToken(
      sceneId,
      tokenId
    );

    return;
  }

  if (
    doesTokenUpdateAffectSquashing(
      changed
    )
  ) {
    handleTokenSquashingConfigurationChange({
      tokenDocument,
      sceneId,
      tokenId
    });
  }

  const movementSnapshot =
    consumeTokenMovementSnapshot(
      sceneId,
      tokenId
    );

  if (!movementSnapshot) return;
  if (userId !== getCurrentUserId()) return;
  if (movementSnapshot.userId !== getCurrentUserId()) return;
  if (!isCritterSquashingEnabled()) return;

  if (
    !isTokenEligibleForLocalSquashing(
      tokenDocument
    )
  ) {
    clearInteractionTrackingForToken(
      sceneId,
      tokenId
    );

    return;
  }

  const runtime =
    getRuntime();

  if (
    !isConfiguredPopulationRunning(
      runtime,
      movementSnapshot.sceneId
    ) ||
    getCurrentSceneId() !==
      movementSnapshot.sceneId
  ) {
    return;
  }

  startVisualMovementTracker(movementSnapshot, runtime);
}

/**
 * Clear transient movement tracking and restore rendered critter slots after
 * an authoritative lifecycle reset.
 */
function handleSquashingReset() {
  clearAllInteractionTracking();
  clearTrailDisturbedDeathKeys();
  resetCurrentRenderedCritterLifecycles();
}

/**
 * Clear transient movement tracking when squashing is disabled.
 *
 * @param {boolean} enabled - New World squashing state.
 */
function handleSquashingEnabledChanged(
  enabled
) {
  if (enabled === true) return;

  clearAllInteractionTracking();
}

/**
 * Clear transient movement and contact tracking when a token is deleted.
 *
 * @param {object} tokenDocument - Deleted TokenDocument.
 */
function handleDeleteToken(
  tokenDocument
) {
  const sceneId =
    getTokenSceneId(
      tokenDocument
    );

  const tokenId =
    normaliseIdentifier(
      tokenDocument?.id
    );

  if (
    !sceneId ||
    !tokenId
  ) {
    return;
  }

  clearInteractionTrackingForToken(
    sceneId,
    tokenId
  );
}

/**
 * Clear transient movement tracking during canvas teardown.
 */
function handleCanvasTearDown() {
  clearAllInteractionTracking();
}
