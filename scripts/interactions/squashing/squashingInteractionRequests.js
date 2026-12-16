// scripts/interactions/squashing/squashingInteractionRequests.js

import {
  shouldSuppressNpcSquashChatMessages,
  shouldSuppressNpcSquashStatistics
} from "../../config/moduleSettings.js";

import {
  requestCritterSquishHit
} from "../../networking/socketController.js";

import {
  isMovementLevelCompatibleWithCritter
} from "./squashingLevelCompatibility.js";

import {
  clearLocalCritterSquashPendingState,
  hasResolvedLocalSquashConfirmation
} from "./squashingPendingState.js";

import {
  resolveCritterPreset,
  resolveDisplayedFrameIndex
} from "./squashingPopulationLookup.js";

import {
  clearContactLatchesForCritter
} from "./squashingContactLatches.js";

import {
  isMovementTokenEligibleForLocalSquashing
} from "./squashingTokenAccess.js";

let interactionRequestCallbacks = Object.freeze({});

/**
 * Configure controller-owned orchestration callbacks used by request creation.
 *
 * @param {object} callbacks - Callback collection.
 */
export function setInteractionRequestCallbacks(callbacks) {
  interactionRequestCallbacks =
    callbacks &&
    typeof callbacks === "object"
      ? Object.freeze({ ...callbacks })
      : Object.freeze({});
}

function isLocalSquashingBlockedByGamePause() {
  return interactionRequestCallbacks
    .isLocalSquashingBlockedByGamePause?.() === true;
}

function clearInteractionTrackingForPausedGame() {
  interactionRequestCallbacks
    .clearInteractionTrackingForPausedGame?.();
}

function isConfiguredPopulationRunning(runtime, expectedSceneId = null) {
  return interactionRequestCallbacks
    .isConfiguredPopulationRunning?.(
      runtime,
      expectedSceneId
    ) === true;
}

function clearInteractionTrackingForToken(sceneId, tokenId) {
  interactionRequestCallbacks
    .clearInteractionTrackingForToken?.(
      sceneId,
      tokenId
    );
}

/**
 * Request one authoritative squish interaction for a locally detected entry.
 *
 * @param {object} options - Interaction request values.
 * @param {object} options.movementSnapshot - Captured token movement.
 * @param {object} options.runtime - Active runtime.
 * @param {object} options.critter - Intersected local critter.
 * @param {number} options.lifecycle - Current critter lifecycle.
 * @returns {string|null} Request ID or null.
 */
export function requestCritterInteraction({
  movementSnapshot,
  runtime,
  critter,
  lifecycle
}) {
  if (isLocalSquashingBlockedByGamePause()) {
    clearInteractionTrackingForPausedGame();

    return null;
  }

  if (
    !isConfiguredPopulationRunning(
      runtime,
      movementSnapshot?.sceneId
    )
  ) {
    return null;
  }

  if (
    !isMovementTokenEligibleForLocalSquashing(
      movementSnapshot
    )
  ) {
    clearInteractionTrackingForToken(
      movementSnapshot.sceneId,
      movementSnapshot.tokenId
    );

    return null;
  }

  if (
    !isMovementLevelCompatibleWithCritter(
      movementSnapshot,
      critter
    )
  ) {
    return null;
  }

  const preset =
    resolveCritterPreset(
      critter,
      runtime
    );

  const displayedFrameIndex =
    resolveDisplayedFrameIndex(
      critter,
      preset
    );

  if (
    !preset ||
    displayedFrameIndex ===
      null
  ) {
    return null;
  }

  const pendingRequestedAt =
    Date.now();

  /**
   * Submit identity and collision evidence only. Token width, height,
   * footprint, and proposed damage multipliers are intentionally absent. The
   * authoritative GM resolves those values from the real TokenDocument.
   */
  const requestId =
    requestCritterSquishHit({
      sceneId:
        movementSnapshot.sceneId,

      critterId:
        critter.id,

      lifecycle,

      collisionX:
        critter.x,

      collisionY:
        critter.y,

      displayedFrameIndex,

      critterLevelId:
        critter.levelId,

      critterLevelLabel:
        critter.levelLabel,

      critterElevationBand:
        critter.elevationBand,

      tokenLevelId:
        movementSnapshot.tokenLevelId,

      tokenLevelLabel:
        movementSnapshot.tokenLevelLabel,

      tokenElevationBand:
        movementSnapshot.tokenElevationBand,

      levelCompatibility:
        isMovementLevelCompatibleWithCritter(
          movementSnapshot,
          critter
        ),

      tokenId:
        movementSnapshot.tokenId,

      tokenName:
        movementSnapshot.tokenName,

      tokenActorType:
        movementSnapshot.tokenActorType,

      tokenDisposition:
        movementSnapshot.tokenDisposition,

      tokenIsNpc:
        movementSnapshot.tokenIsNpc ===
          true,

      suppressChatMessages:
        movementSnapshot.tokenIsNpc ===
          true &&
        shouldSuppressNpcSquashChatMessages(),

      suppressStatistics:
        movementSnapshot.tokenIsNpc ===
          true &&
        shouldSuppressNpcSquashStatistics(),

      populationId:
        critter.populationId,

      populationEntryId:
        critter.populationEntryId,

      variantId:
        preset.id
    });

  if (!requestId) {
    return null;
  }

  critter.squashPending =
    true;

  critter.squashPendingLifecycle =
    lifecycle;

  critter.squashPendingRequestId =
    requestId;

  critter.squashPendingRequestedAt =
    pendingRequestedAt;

  if (
    hasResolvedLocalSquashConfirmation({
      sceneId:
        movementSnapshot.sceneId,

      critter,
      lifecycle
    })
  ) {
    clearLocalCritterSquashPendingState(
      critter
    );

    clearContactLatchesForCritter(
      movementSnapshot.sceneId,
      critter.id
    );
  }

  return requestId;
}
