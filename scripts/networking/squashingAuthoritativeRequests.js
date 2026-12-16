// Purpose: Process authoritative hit requests and broadcast confirmations or rejections.

import {
  isAuthoritativeActiveGM,
  normaliseOptionalIdentifier,
  createSocketMessage,
  SOCKET_MESSAGE_TYPES,
  normaliseNonNegativeInteger,
  dispatchSocketMessage,
  emitSocketMessage
} from "./socketShared.js";

import {
  normaliseSquashRequestPayload
} from "./squashingRequestValues.js";

import {
  ensureAuthoritativeSceneStateRecovered
} from "./sceneStateMessages.js";

import {
  hasProcessedAuthoritativeSquashRequest,
  markAuthoritativeSquashRequestProcessed,
  getAuthoritativeCritterSquishProgressRecord,
  setAuthoritativeCritterSquishProgressRecord,
  setAuthoritativeCritterDeathRecord,
  incrementAuthoritativeSquashingRevision
} from "./squashingRequestState.js";

import {
  validateAuthoritativeSquishHitRequest
} from "./squashingRequestValidation.js";

import {
  createCritterSquishProgressRecord,
  applySquishInteractionToRecord,
  createCritterSquishHitConfirmation
} from "../critterState/critterDurability.js";

import {
  createCritterDeathRecord,
  DEFAULT_CRITTER_DEATH_FADE_DURATION_MS
} from "../critterState/critterLifecycle.js";

import {
  getSquashedCritterDurationMs
} from "../config/moduleSettings.js";

import {
  recordAuthoritativeSquashStatistics,
  serialiseAuthoritativeStatistics
} from "./statisticsMessages.js";

/**
 * Process one client interaction request on the authoritative active GM.
 *
 * Every accepted interaction emits CRITTER_SQUISH_HIT_CONFIRMED_HOOK on all
 * clients. Only a fatal threshold crossing creates a death record, increments
 * fatal-squash statistics, and emits SQUASH_CONFIRMED_HOOK.
 *
 * @param {object} message - Valid socket message.
 */
export function handleSquishHitRequestMessage(
  message,
  recovered = false
) {
  if (!isAuthoritativeActiveGM()) {
    return;
  }

  const request =
    normaliseSquashRequestPayload(
      message.payload
    );

  if (!request) {
    return;
  }

  if (
    message.senderUserId !==
    request.requestingUserId
  ) {
    return;
  }

  const recovery = recovered ? null : ensureAuthoritativeSceneStateRecovered(request.sceneId);
  if (recovery) {
    void recovery.then(ready => {
      if (!isAuthoritativeActiveGM()) return;
      if (ready) handleSquishHitRequestMessage(message, true);
      else broadcastSquashRejection(request, "scene-state-recovery-unavailable");
    });
    return;
  }

  if (
    hasProcessedAuthoritativeSquashRequest(
      request.requestId
    )
  ) {
    broadcastSquashRejection(
      request,
      "request-already-processed"
    );

    return;
  }

  markAuthoritativeSquashRequestProcessed(
    request.requestId
  );

  const validation =
    validateAuthoritativeSquishHitRequest(
      request
    );

  if (!validation.accepted) {
    broadcastSquashRejection(
      request,
      validation.reason
    );

    return;
  }

  const confirmedAt =
    Date.now();

  const currentRecord =
    getAuthoritativeCritterSquishProgressRecord(
      request.sceneId,
      request.critterId
    ) ??
    createCritterSquishProgressRecord({
      sceneId:
        request.sceneId,

      critterId:
        request.critterId,

      lifecycle:
        request.lifecycle
    });

  const interactionResult =
    applySquishInteractionToRecord({
      record:
        currentRecord,

      threshold:
        validation.threshold,

      appliedDamage:
        validation.appliedDamage,

      interactionAt:
        confirmedAt,

      tokenId:
        request.tokenId
    });

  if (
    interactionResult.progressChanged
  ) {
    const progressStored =
      setAuthoritativeCritterSquishProgressRecord(
        request.sceneId,
        interactionResult.record
      );

    if (!progressStored) {
      broadcastSquashRejection(
        request,
        "progress-record-not-stored"
      );

      return;
    }
  }

  const baseHitConfirmation =
    createCritterSquishHitConfirmation({
      requestId:
        request.requestId,

      sceneId:
        request.sceneId,

      critterId:
        request.critterId,

      typeId:
        validation.preset.typeId,

      presetId:
        validation.preset.id,

      lifecycle:
        request.lifecycle,

      tokenId:
        request.tokenId,

      critterLevelId:
        request.critterLevelId,

      critterLevelLabel:
        request.critterLevelLabel,

      critterElevationBand:
        request.critterElevationBand,

      tokenLevelId:
        validation.tokenLevelId,

      tokenLevelLabel:
        validation.tokenLevelLabel,

      tokenElevationBand:
        validation.tokenElevationBand,

      levelCompatibility:
        true,

      tokenName:
        validation.tokenMetadata.tokenName,

      actorName:
        validation.tokenMetadata.actorName,

      userId:
        request.requestingUserId,

      previousProgress:
        interactionResult.previousProgress,

      progress:
        interactionResult.progress,

      threshold:
        interactionResult.threshold,

      appliedDamage:
        interactionResult.appliedDamage,

      confirmedAt
    });

  /**
   * Confirmation metadata records every authoritative input used to
   * calculate the applied damage. These fields are informational on receiving
   * clients and must never be used to recalculate progress.
   */
  const hitConfirmation =
    Object.freeze({
      ...baseHitConfirmation,

      tokenWidth:
        validation.tokenWidth,

      tokenHeight:
        validation.tokenHeight,

      baseDamage:
        validation.baseDamage,

      damageMultiplier:
        validation.damageMultiplier,

      appliedDamage:
        interactionResult.appliedDamage
    });

  let deathRecord =
    null;

  if (hitConfirmation.fatal) {
    deathRecord =
      createCritterDeathRecord({
        requestId:
          request.requestId,

        sceneId:
          request.sceneId,

        critterId:
          request.critterId,

        typeId:
          validation.preset.typeId,

        presetId:
          validation.preset.id,

        variantId:
          normaliseOptionalIdentifier(
            validation.preset.variant
          ) ??
          request.variantId ??
          validation.preset.id,

        lifecycle:
          request.lifecycle,

        deathX:
          request.collisionX,

        deathY:
          request.collisionY,

        deathFrameIndex:
          validation.deathFrameIndex,

        squashedAt:
          confirmedAt,

        holdDurationMs:
          getSquashedCritterDurationMs(),

        fadeDurationMs:
          DEFAULT_CRITTER_DEATH_FADE_DURATION_MS,

        tokenId:
          request.tokenId,

        critterLevelId:
          request.critterLevelId,

        critterLevelLabel:
          request.critterLevelLabel,

        critterElevationBand:
          request.critterElevationBand,

        tokenLevelId:
          validation.tokenLevelId,

        tokenLevelLabel:
          validation.tokenLevelLabel,

        tokenElevationBand:
          validation.tokenElevationBand,

        requestingUserId:
          request.requestingUserId
      });

    const deathStored =
      setAuthoritativeCritterDeathRecord(
        request.sceneId,
        deathRecord
      );

    if (!deathStored) {
      broadcastSquashRejection(
        request,
        "death-record-not-stored"
      );

      return;
    }
  }

  /**
   * Every accepted interaction advances the authoritative revision, including
   * zero-damage interactions. This preserves message ordering and ensures an
   * immune-interaction confirmation is not discarded behind a later state
   * update merely because no durability record changed.
   */
  const revision =
    incrementAuthoritativeSquashingRevision(
      request.sceneId,
      confirmedAt
    );

  if (
    hitConfirmation.fatal &&
    deathRecord
  ) {
    recordAuthoritativeSquashStatistics(
      deathRecord
    );
  }

  broadcastSquishInteractionConfirmation({
    hitConfirmation,
    deathRecord,
    revision
  });
}

/**
 * Broadcast one authoritative interaction confirmation.
 *
 * Nonfatal and zero-damage interactions use the dedicated hit-confirmed
 * message. Fatal interactions retain the established squash-confirmed message
 * and include the authoritative death record and statistics snapshot.
 *
 * @param {object} options - Confirmation values.
 * @param {object} options.hitConfirmation - Confirmed durability result.
 * @param {object|null} options.deathRecord - Fatal death record or null.
 * @param {number} options.revision - Authoritative Scene revision.
 */
function broadcastSquishInteractionConfirmation({
  hitConfirmation,
  deathRecord,
  revision
}) {
  const fatal =
    hitConfirmation.fatal ===
    true;

  const message =
    createSocketMessage(
      fatal
        ? SOCKET_MESSAGE_TYPES.SQUASH_CONFIRMED
        : SOCKET_MESSAGE_TYPES.CRITTER_SQUISH_HIT_CONFIRMED,
      {
        ...hitConfirmation,

        revision:
          normaliseNonNegativeInteger(
            revision
          ),

        deathRecord:
          fatal
            ? {
                ...deathRecord
              }
            : null,

        statistics:
          fatal
            ? serialiseAuthoritativeStatistics()
            : null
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
 * Broadcast rejection of one interaction request.
 *
 * @param {object} request - Rejected request.
 * @param {string} reason - Stable rejection reason.
 */
function broadcastSquashRejection(
  request,
  reason
) {
  const message =
    createSocketMessage(
      SOCKET_MESSAGE_TYPES.SQUASH_REJECTED,
      {
        requestId:
          request.requestId,

        sceneId:
          request.sceneId,

        critterId:
          request.critterId,

        lifecycle:
          request.lifecycle,

        requestingUserId:
          request.requestingUserId,

        rejectedAt:
          Date.now(),

        reason
      }
    );

  dispatchSocketMessage(
    message
  );

  emitSocketMessage(
    message
  );
}
