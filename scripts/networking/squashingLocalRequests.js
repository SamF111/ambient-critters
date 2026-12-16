// Purpose: Capture local requests, deduplicate pending contacts and emit current-frame payloads.

import {
  isCritterSquashingEnabled
} from "../config/moduleSettings.js";

import {
  normaliseRequiredIdentifier,
  getCurrentUserId,
  getAuthoritativeActiveGM,
  getSceneById,
  doesTokenExist,
  getTokenDocument,
  findLocallyRenderedCritter,
  normaliseNonNegativeIntegerOrNull,
  normaliseFiniteNumberOrNull,
  normaliseOptionalIdentifier,
  resolveTokenMetadata,
  createSocketMessage,
  SOCKET_MESSAGE_TYPES,
  dispatchSocketMessage,
  emitSocketMessage
} from "./socketShared.js";

import {
  reportSquashingInteractionDiagnostic
} from "./squashingRequestDiagnostics.js";

import {
  isTokenEligibleForSquashingSafely
} from "./squashingRequestDamage.js";

import {
  resolvePresetSafely
} from "./squashingRequestPopulations.js";

import {
  getLocalCritterLifecycle,
  isLocalCritterLifecycleDead,
  addPendingSquashRequest,
  consumePendingRequestSafely,
  getLocalPendingSquashRequests,
  getOrCreateLocalSquashingSceneState,
  takeNextSquashRequestSequence
} from "./squashingRequestState.js";

import {
  normaliseSquashLevelMetadata
} from "./squashingRequestValues.js";

import {
  resolveTokenElevationBand,
  areTokenAndCritterLevelsCompatible
} from "../spatial/levelAwareness.js";

import {
  MODULE_ID
} from "../module/moduleConstants.js";

/**
 * Maximum time a local pending squish request may block the same critter slot
 * when its confirmation or rejection cleanup has not reached the requester.
 *
 * Normal confirmations should clear immediately. This timeout is only a final
 * defensive escape hatch for missed socket cleanup, stale local state, or a
 * mid-flight renderer rebuild.
 */
const MAXIMUM_LOCAL_PENDING_SQUISH_REQUEST_AGE_MS =
  5000;

/**
 * Request one authoritative squish interaction for a living critter.
 *
 * A request no longer assumes that contact is immediately fatal.
 *
 * The request is not sent when:
 *
 * - Squashing is disabled.
 * - No authoritative active GM exists.
 * - The current lifecycle is already dead.
 * - The same critter lifecycle already has a pending interaction.
 * - The responsible token is unavailable.
 * - The preset, position, frame, or lifecycle cannot be resolved safely.
 *
 * @param {object} options - Interaction-request values.
 * @param {string} options.sceneId - Scene containing the critter.
 * @param {string} options.critterId - Stable critter-slot identifier.
 * @param {number|null} [options.lifecycle=null] - Current lifecycle.
 * @param {number|null} [options.collisionX=null] - Contact x position.
 * @param {number|null} [options.collisionY=null] - Contact y position.
 * @param {number|null} [options.displayedFrameIndex=null] - Visible frame.
 * @param {string|null} [options.tokenId=null] - Responsible token.
 * @param {string|null} [options.variantId=null] - Preset or variant identity.
 * @returns {string|null} Request ID or null.
 */
export function requestCritterSquishHit({
  sceneId,
  critterId,
  lifecycle = null,
  collisionX = null,
  collisionY = null,
  displayedFrameIndex = null,
  tokenId = null,
  variantId = null,
  populationId = null,
  populationEntryId = null,
  critterLevelId = null,
  critterLevelLabel = null,
  critterElevationBand = null,
  tokenLevelId = null,
  tokenLevelLabel = null,
  tokenElevationBand = null,
  levelCompatibility = null
}) {
  if (!isCritterSquashingEnabled()) {
    return null;
  }

  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId
    );

  const validCritterId =
    normaliseRequiredIdentifier(
      critterId
    );

  const validTokenId =
    normaliseRequiredIdentifier(
      tokenId
    );

  if (
    !validSceneId ||
    !validCritterId ||
    !validTokenId
  ) {
    return null;
  }

  const currentUserId =
    getCurrentUserId();

  if (!currentUserId) {
    return null;
  }

  const authoritativeGM =
    getAuthoritativeActiveGM();

  if (!authoritativeGM) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.request.no-active-gm",
      message:
        "A critter interaction could not be requested because no active GM is available.",
      context: {
        sceneId:
          validSceneId,
        critterId:
          validCritterId,
        tokenId:
          validTokenId,
        currentUserId
      },
      nextAction:
        "Ensure at least one GM user is active before player clients request authoritative critter interactions."
    });

    return null;
  }

  const scene =
    getSceneById(
      validSceneId
    );

  if (
    !scene ||
    !doesTokenExist(
      scene,
      validTokenId
    )
  ) {
    return null;
  }

  const tokenDocument =
    getTokenDocument(
      scene,
      validTokenId
    );

  if (
    !tokenDocument ||
    !isTokenEligibleForSquashingSafely(
      tokenDocument
    )
  ) {
    return null;
  }

  const localCritter =
    findLocallyRenderedCritter(
      validSceneId,
      validCritterId
    );

  const preset =
    resolvePresetSafely({
      requestedPresetOrVariant:
        variantId,

      critterId:
        validCritterId,

      localPreset:
        localCritter?.preset
    });

  if (!preset) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.request.preset-unresolved",
      message:
        `An interaction request could not resolve a preset for "${validCritterId}".`,
      context: {
        sceneId:
          validSceneId,
        critterId:
          validCritterId,
        tokenId:
          validTokenId,
        requestedPresetOrVariant:
          variantId ?? null,
        hasLocalCritter:
          Boolean(
            localCritter
          ),
        localPresetId:
          localCritter?.preset?.id ??
          null
      },
      nextAction:
        "Check that the local critter snapshot still exists and references a registered preset before requesting a squash interaction."
    });

    return null;
  }

  const validLifecycle =
    normaliseNonNegativeIntegerOrNull(
      lifecycle ??
      localCritter?.lifecycle ??
      getLocalCritterLifecycle(
        validSceneId,
        validCritterId
      )
    );

  const validCollisionX =
    normaliseFiniteNumberOrNull(
      collisionX ??
      localCritter?.x
    );

  const validCollisionY =
    normaliseFiniteNumberOrNull(
      collisionY ??
      localCritter?.y
    );

  const validDisplayedFrameIndex =
    normaliseNonNegativeIntegerOrNull(
      displayedFrameIndex ??
      localCritter?.displayedFrameIndex
    );

  if (
    validLifecycle ===
      null ||
    validCollisionX ===
      null ||
    validCollisionY ===
      null ||
    validDisplayedFrameIndex ===
      null
  ) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.request.incomplete-data",
      message:
        `Interaction request data for "${validCritterId}" is incomplete.`,
      context: {
        sceneId:
          validSceneId,
        critterId:
          validCritterId,
        tokenId:
          validTokenId,
        lifecycle:
          validLifecycle,
        collisionX:
          validCollisionX,
        collisionY:
          validCollisionY,
        displayedFrameIndex:
          validDisplayedFrameIndex
      },
      nextAction:
        "Check local rendered critter state; lifecycle, contact position, and displayed frame index are required for authoritative squashing."
    });

    return null;
  }

  if (
    isLocalCritterLifecycleDead(
      validSceneId,
      validCritterId
    )
  ) {
    return null;
  }

  if (
    hasEquivalentPendingRequest(
      validSceneId,
      validCritterId,
      validLifecycle
    )
  ) {
    return null;
  }

  const squishProgressAtRequest =
    resolveCurrentSquishProgressForRequest({
      sceneId:
        validSceneId,

      critterId:
        validCritterId,

      lifecycle:
        validLifecycle,

      localCritter
    });

  const requestId =
    createSquashRequestId({
      userId:
        currentUserId,

      sceneId:
        validSceneId,

      critterId:
        validCritterId,

      lifecycle:
        validLifecycle
    });

  const requestedAt =
    Date.now();

  const variantIdentity =
    normaliseOptionalIdentifier(
      preset.variant
    ) ??
    preset.id;

  const requestPopulationId =
    normaliseOptionalIdentifier(
      populationId
    ) ??
    normaliseOptionalIdentifier(
      populationEntryId
    ) ??
    normaliseOptionalIdentifier(
      localCritter?.populationId
    ) ??
    normaliseOptionalIdentifier(
      localCritter?.populationEntryId
    );

  const tokenMetadata =
    resolveTokenMetadata(
      scene,
      validTokenId
    );

  const critterLevelMetadata =
    normaliseSquashLevelMetadata({
      levelId:
        critterLevelId ??
        localCritter?.levelId,
      levelLabel:
        critterLevelLabel ??
        localCritter?.levelLabel,
      elevationBand:
        critterElevationBand ??
        localCritter?.elevationBand
    });

  const tokenLevelMetadata =
    normaliseSquashLevelMetadata({
      levelId:
        tokenLevelId,
      levelLabel:
        tokenLevelLabel,
      elevationBand:
        tokenElevationBand ??
        resolveTokenElevationBand(
          tokenDocument
        )
    });

  const levelsCompatible =
    levelCompatibility !== false &&
    areTokenAndCritterLevelsCompatible(
      tokenDocument,
      {
        visibleByLevel:
          localCritter?.visibleByLevel,
        levelId:
          critterLevelMetadata.levelId,
        levelLabel:
          critterLevelMetadata.levelLabel,
        elevationBand:
          critterLevelMetadata.elevationBand
      }
    );

  if (!levelsCompatible) {
    return null;
  }

  addPendingSquashRequest({
    requestId,
    sceneId:
      validSceneId,

    critterId:
      validCritterId,

    lifecycle:
      validLifecycle,

    typeId:
      preset.typeId,

    presetId:
      preset.id,

    variantId:
      variantIdentity,

    populationId:
      requestPopulationId,

    populationEntryId:
      requestPopulationId,

    tokenId:
      validTokenId,

    tokenName:
      tokenMetadata.tokenName,

    actorName:
      tokenMetadata.actorName,

    requestingUserId:
      currentUserId,

    deathX:
      validCollisionX,

    deathY:
      validCollisionY,

    displayedFrameIndex:
      validDisplayedFrameIndex,

    critterLevelId:
      critterLevelMetadata.levelId,

    critterLevelLabel:
      critterLevelMetadata.levelLabel,

    critterElevationBand:
      critterLevelMetadata.elevationBand,

    tokenLevelId:
      tokenLevelMetadata.levelId,

    tokenLevelLabel:
      tokenLevelMetadata.levelLabel,

    tokenElevationBand:
      tokenLevelMetadata.elevationBand,

    levelCompatibility:
      levelsCompatible,

    requestedAt,

    squishProgressAtRequest
  });

  if (localCritter) {
    localCritter.squashPending =
      true;
    localCritter.squashPendingLifecycle =
      validLifecycle;
    localCritter.squashPendingRequestId =
      requestId;
    localCritter.squashPendingRequestedAt =
      requestedAt;
  }

  const message =
    createSocketMessage(
      SOCKET_MESSAGE_TYPES.CRITTER_SQUISH_HIT_REQUESTED,
      {
        requestId,

        sceneId:
          validSceneId,

        critterId:
          validCritterId,

        lifecycle:
          validLifecycle,

        collisionX:
          validCollisionX,

        collisionY:
          validCollisionY,

        displayedFrameIndex:
          validDisplayedFrameIndex,

        critterLevelId:
          critterLevelMetadata.levelId,

        critterLevelLabel:
          critterLevelMetadata.levelLabel,

        critterElevationBand:
          critterLevelMetadata.elevationBand,

        tokenLevelId:
          tokenLevelMetadata.levelId,

        tokenLevelLabel:
          tokenLevelMetadata.levelLabel,

        tokenElevationBand:
          tokenLevelMetadata.elevationBand,

        levelCompatibility:
          levelsCompatible,

        tokenId:
          validTokenId,

        typeId:
          preset.typeId,

        presetId:
          preset.id,

        variantId:
          variantIdentity,

        populationId:
          requestPopulationId,

        populationEntryId:
          requestPopulationId,

        requestingUserId:
          currentUserId,

        requestedAt
      }
    );

  try {
    if (
      authoritativeGM.id ===
      currentUserId
    ) {
      dispatchSocketMessage(
        message
      );
    } else {
      emitSocketMessage(
        message
      );
    }
  } catch (error) {
    consumePendingRequestSafely(
      requestId
    );

    if (localCritter) {
      localCritter.squashPending =
        false;
    }

    reportSquashingInteractionDiagnostic({
      code:
        "squashing.request.send-failed",
      severity:
        "error",
      message:
        `Failed to send interaction request "${requestId}".`,
      context: {
        requestId,
        sceneId:
          validSceneId,
        critterId:
          validCritterId,
        tokenId:
          validTokenId,
        currentUserId,
        authoritativeGMId:
          authoritativeGM.id,
        dispatchedLocally:
          authoritativeGM.id ===
          currentUserId
      },
      nextAction:
        "Check the Foundry socket connection and the original error stack. The local pending request was cleared.",
      error
    });

    return null;
  }

  return requestId;
}

/**
 * Determine whether one Scene, critter, and lifecycle already has a pending
 * local request.
 *
 * Resolved or stale pending requests are cleared defensively. This prevents
 * multi-hit critters from becoming permanently immune after the first
 * nonfatal confirmed hit advances local durability but fails to clear the
 * local pending flag.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Current lifecycle.
 * @returns {boolean} True when an equivalent active request is still pending.
 */
function hasEquivalentPendingRequest(
  sceneId,
  critterId,
  lifecycle
) {
  const pendingRequests =
    getLocalPendingSquashRequests();

  if (
    !Array.isArray(
      pendingRequests
    )
  ) {
    return false;
  }

  for (
    const request of
    pendingRequests
  ) {
    if (
      !isEquivalentPendingRequest(
        request,
        sceneId,
        critterId,
        lifecycle
      )
    ) {
      continue;
    }

    if (
      isPendingRequestResolvedLocally(
        request
      ) ||
      isPendingRequestExpired(
        request
      )
    ) {
      clearLocalPendingRequestState(
        request
      );

      continue;
    }

    return true;
  }

  return false;
}

/**
 * Determine whether one pending request matches a new request candidate.
 *
 * @param {object} request - Pending request record.
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @param {number} lifecycle - Current lifecycle.
 * @returns {boolean} True when the request blocks the same critter lifecycle.
 */
function isEquivalentPendingRequest(
  request,
  sceneId,
  critterId,
  lifecycle
) {
  return Boolean(
    request?.sceneId ===
      sceneId &&
    request?.critterId ===
      critterId &&
    request?.lifecycle ===
      lifecycle
  );
}

/**
 * Determine whether a pending local request has already been resolved locally.
 *
 * @param {object} request - Pending request record.
 * @returns {boolean} True when local state proves the request has resolved.
 */
function isPendingRequestResolvedLocally(
  request
) {
  const sceneState =
    getOrCreateLocalSquashingSceneState(
      request.sceneId
    );

  const deathRecord =
    sceneState
      .critterDeaths
      .get(
        request.critterId
      ) ??
    null;

  if (
    deathRecord &&
    deathRecord.lifecycle ===
      request.lifecycle
  ) {
    return true;
  }

  const progressRecord =
    sceneState
      .critterSquishProgress
      .get(
        request.critterId
      ) ??
    null;

  if (
    !progressRecord ||
    progressRecord.lifecycle !==
      request.lifecycle
  ) {
    return false;
  }

  const progressAtRequest =
    normaliseNonNegativeIntegerOrNull(
      request.squishProgressAtRequest
    ) ??
    0;

  const currentProgress =
    normaliseNonNegativeIntegerOrNull(
      progressRecord.progress
    );

  if (
    currentProgress !==
      null &&
    currentProgress >
      progressAtRequest
  ) {
    return true;
  }

  const requestedAt =
    normaliseNonNegativeIntegerOrNull(
      request.requestedAt
    );

  const lastInteractionAt =
    normaliseNonNegativeIntegerOrNull(
      progressRecord.lastInteractionAt
    );

  return Boolean(
    requestedAt !==
      null &&
    lastInteractionAt !==
      null &&
    lastInteractionAt >=
      requestedAt
  );
}

/**
 * Determine whether one pending request is old enough to stop blocking input.
 *
 * @param {object} request - Pending request record.
 * @returns {boolean} True when the pending request is stale.
 */
function isPendingRequestExpired(
  request
) {
  const requestedAt =
    normaliseNonNegativeIntegerOrNull(
      request?.requestedAt
    );

  if (
    requestedAt ===
      null
  ) {
    return true;
  }

  return Date.now() -
    requestedAt >=
    MAXIMUM_LOCAL_PENDING_SQUISH_REQUEST_AGE_MS;
}

/**
 * Clear local pending state for one resolved or stale request.
 *
 * @param {object} request - Pending request record.
 */
function clearLocalPendingRequestState(
  request
) {
  consumePendingRequestSafely(
    request.requestId
  );

  const localCritter =
    findLocallyRenderedCritter(
      request.sceneId,
      request.critterId
    );

  if (
    localCritter &&
    Number(
      localCritter.lifecycle
    ) ===
      request.lifecycle
  ) {
    localCritter.squashPending =
      false;
  }
}

/**
 * Resolve the best currently known squish progress before sending a request.
 *
 * @param {object} options - Progress lookup values.
 * @returns {number} Current non-negative progress.
 */
function resolveCurrentSquishProgressForRequest({
  sceneId,
  critterId,
  lifecycle,
  localCritter
}) {
  const localProgress =
    normaliseNonNegativeIntegerOrNull(
      localCritter?.squishProgress
    );

  if (
    localProgress !==
      null
  ) {
    return localProgress;
  }

  const sceneState =
    getOrCreateLocalSquashingSceneState(
      sceneId
    );

  const progressRecord =
    sceneState
      .critterSquishProgress
      .get(
        critterId
      ) ??
    null;

  if (
    progressRecord &&
    progressRecord.lifecycle ===
      lifecycle
  ) {
    return normaliseNonNegativeIntegerOrNull(
      progressRecord.progress
    ) ??
    0;
  }

  return 0;
}

/**
 * Create a unique squash-request ID.
 *
 * @param {object} values - Request identity values.
 * @returns {string} Unique request identifier.
 */
function createSquashRequestId({
  userId,
  sceneId,
  critterId,
  lifecycle
}) {
  const sequence =
    takeNextSquashRequestSequence();

  return [
    MODULE_ID,
    "squish-hit",
    userId,
    sceneId,
    critterId,
    lifecycle,
    Date.now().toString(
      36
    ),
    sequence.toString(
      36
    )
  ].join(
    ":"
  );
}
