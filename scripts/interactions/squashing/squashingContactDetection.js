// scripts/interactions/squashing/squashingContactDetection.js

import {
  createCritterContactKey,
  hasMovementAlreadyRequestedContact,
  markMovementRequestedContact
} from "./squashingContactKeys.js";

import {
  isCritterEligibleForLocalSquishInteraction
} from "./squashingCritterEligibility.js";

import {
  resolveSweptTokenCritterContact
} from "./squashingGeometry.js";

import {
  requestCritterInteraction
} from "./squashingInteractionRequests.js";

import {
  isMovementLevelCompatibleWithCritter
} from "./squashingLevelCompatibility.js";

import {
  resolveLocalCritterLifecycle
} from "./squashingPendingState.js";

import {
  isUsableLocalCritter
} from "./squashingRenderedCritters.js";

import {
  addActiveCritterContact,
  hasActiveCritterContact,
  removeActiveCritterContact
} from "./squashingRuntimeAccess.js";

import {
  isMovementTokenEligibleForLocalSquashing
} from "./squashingTokenAccess.js";

let contactDetectionCallbacks = Object.freeze({});

/**
 * Configure controller-owned orchestration callbacks used by contact detection.
 *
 * @param {object} callbacks - Callback collection.
 */
export function setContactDetectionCallbacks(callbacks) {
  contactDetectionCallbacks =
    callbacks &&
    typeof callbacks === "object"
      ? Object.freeze({ ...callbacks })
      : Object.freeze({});
}

function isLocalSquashingBlockedByGamePause() {
  return contactDetectionCallbacks
    .isLocalSquashingBlockedByGamePause?.() === true;
}

function clearInteractionTrackingForPausedGame() {
  contactDetectionCallbacks
    .clearInteractionTrackingForPausedGame?.();
}

function isConfiguredPopulationRunning(runtime, expectedSceneId = null) {
  return contactDetectionCallbacks
    .isConfiguredPopulationRunning?.(
      runtime,
      expectedSceneId
    ) === true;
}

function clearInteractionTrackingForToken(sceneId, tokenId) {
  contactDetectionCallbacks
    .clearInteractionTrackingForToken?.(
      sceneId,
      tokenId
    );
}

/**
 * Detect critter contact transitions along one rendered movement segment.
 *
 * Contact keys use:
 *
 *     sceneId:tokenId:critterId:lifecycle
 *
 * Behaviour:
 *
 * - Outside to inside: request one interaction and retain the latch.
 * - Outside through outside: request one interaction, but retain no latch.
 * - Inside to inside: retain the latch and request nothing.
 * - Inside to outside: clear the latch and request nothing.
 *
 * Starting a tracker while already inside an unlatched collision area does not
 * create an interaction because no outside-to-inside transition was observed.
 * The contact is latched so remaining inside still cannot create a later
 * duplicate.
 *
 * One movement snapshot may request only one interaction for the same contact
 * key, even if a fast local confirmation clears transient pending/contact state
 * before the visual movement tracker has finished processing later segments.
 *
 * @param {object} options - Segment detection values.
 * @param {object} options.movementSnapshot - Captured token movement.
 * @param {object} options.runtime - Active Ambient Critters runtime.
 * @param {number} options.startX - Previous rendered token centre x.
 * @param {number} options.startY - Previous rendered token centre y.
 * @param {number} options.endX - Current rendered token centre x.
 * @param {number} options.endY - Current rendered token centre y.
 */
export function detectCritterContactsAlongSegment({
  movementSnapshot,
  runtime,
  startX,
  startY,
  endX,
  endY
}) {
  if (isLocalSquashingBlockedByGamePause()) {
    clearInteractionTrackingForPausedGame();

    return;
  }

  if (
    !isConfiguredPopulationRunning(
      runtime,
      movementSnapshot?.sceneId
    )
  ) {
    return;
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

    return;
  }

  for (const critter of runtime.critters) {
    if (!isUsableLocalCritter(critter)) continue;

    const lifecycle =
      resolveLocalCritterLifecycle(
        movementSnapshot.sceneId,
        critter
      );

    const contactKey =
      createCritterContactKey({
        sceneId:
          movementSnapshot.sceneId,

        tokenId:
          movementSnapshot.tokenId,

        critterId:
          critter.id,

        lifecycle
      });

    if (
      !isMovementLevelCompatibleWithCritter(
        movementSnapshot,
        critter
      )
    ) {
      removeActiveCritterContact(
        contactKey
      );

      continue;
    }

    const contact =
      resolveSweptTokenCritterContact({
        movementSnapshot,
        critter,
        startX,
        startY,
        endX,
        endY
      });

    let contactLatched =
      hasActiveCritterContact(
        contactKey
      );

    if (
      contactLatched &&
      contact.startInside !==
        true
    ) {
      removeActiveCritterContact(
        contactKey
      );

      contactLatched =
        false;
    }

    if (
      contact.startInside ===
        true &&
      !contactLatched
    ) {
      addActiveCritterContact(
        contactKey
      );

      contactLatched =
        true;
    }

    const enteredFromOutside =
      contact.startInside !==
        true &&
      contact.intersects ===
        true &&
      !contactLatched;

    if (
      enteredFromOutside &&
      contact.endInside ===
        true
    ) {
      addActiveCritterContact(
        contactKey
      );

      contactLatched =
        true;
    }

    if (
      enteredFromOutside &&
      !hasMovementAlreadyRequestedContact(
        movementSnapshot,
        contactKey
      ) &&
      isCritterEligibleForLocalSquishInteraction(
        movementSnapshot.sceneId,
        critter,
        lifecycle
      )
    ) {
      const requestId =
        requestCritterInteraction({
          movementSnapshot,
          runtime,
          critter,
          lifecycle
        });

      if (requestId) {
        markMovementRequestedContact(
          movementSnapshot,
          contactKey
        );
      }
    }

    if (
      contact.endInside !==
        true &&
      contactLatched
    ) {
      removeActiveCritterContact(
        contactKey
      );
    }
  }
}
