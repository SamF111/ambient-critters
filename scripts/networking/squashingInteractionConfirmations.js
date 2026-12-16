// scripts/networking/squashingInteractionConfirmations.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  applyDeathRecordToCritter,
  normaliseCritterDeathRecord
} from "../critterState/critterLifecycle.js";

import {
  createCritterSquishProgressRecord
} from "../critterState/critterDurability.js";

import {
  requireAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  CRITTER_SQUISH_HIT_CONFIRMED_HOOK,
  SQUASH_CONFIRMED_HOOK,
  SQUASH_REJECTED_HOOK,
  findLocallyRenderedCritter,
  getCurrentUserId,
  isMessageFromAuthoritativeGM,
  normaliseFiniteNumberOrNull,
  normaliseNonNegativeIntegerOrNull,
  normaliseOptionalIdentifier,
  normalisePositiveIntegerOrNull,
  normaliseRequiredIdentifier,
  normaliseTimestamp
} from "./socketShared.js";

import {
  consumePendingRequestSafely
} from "./squashingInteractionRequests.js";

import {
  applyAuthoritativeStatisticsSnapshot,
  normaliseStatisticsSnapshot
} from "./statisticsMessages.js";

/**
 * Application of accepted, fatal, immune, nonfatal, and rejected interaction
 * messages after transport and authority validation.
 *
 * The elected authoritative GM is the source of truth for:
 *
 * - Token dimensions.
 * - Base damage.
 * - Footprint multiplier.
 * - Applied integer damage.
 * - Previous and resulting progress.
 * - Immunity.
 * - Threshold crossing and fatality.
 *
 * Receiving clients validate the transmitted shape and message type, then
 * store and expose the authoritative result. They do not recalculate damage,
 * progress, immunity, or fatality from local TokenDocuments or CritterTypes.
 */

/**
 * Resolve the runtime owner for socket interaction confirmations.
 *
 * runtimeRegistry.js supplies the AmbientCrittersRuntime owner. Its composed
 * SquashingRuntimeStateService owns access to lifecycle, durability, death,
 * request, and authoritative mirror state used by these confirmations.
 *
 * @returns {object} Runtime owner.
 */
function getRuntime() {
  return requireAmbientCrittersRuntime();
}

/**
 * Resolve the runtime-owned squashing state service.
 *
 * @returns {object} SquashingRuntimeStateService instance.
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
      `${MODULE_ID} | Squashing runtime state service is unavailable for interaction confirmations.`
    );
  }

  return service;
}

/**
 * @param {string} methodName - Required squashing service method.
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
 * @param {object} progressRecord - Progress record.
 * @param {object} options - Local synchronisation options.
 */
function setLocalCritterSquishProgressRecord(
  sceneId,
  progressRecord,
  options
) {
  return requireSquashingStateServiceMethod(
    "setLocalCritterSquishProgressRecord"
  )(
    sceneId,
    progressRecord,
    options
  );
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {object} deathRecord - Death record.
 * @param {object} options - Local synchronisation options.
 */
function setLocalCritterDeathRecord(
  sceneId,
  deathRecord,
  options
) {
  return requireSquashingStateServiceMethod(
    "setLocalCritterDeathRecord"
  )(
    sceneId,
    deathRecord,
    options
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
 * @param {object} progressRecord - Progress record.
 */
function setAuthoritativeCritterSquishProgressRecord(
  sceneId,
  progressRecord
) {
  return requireSquashingStateServiceMethod(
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
function setAuthoritativeCritterDeathRecord(
  sceneId,
  deathRecord
) {
  return requireSquashingStateServiceMethod(
    "setAuthoritativeCritterDeathRecord"
  )(
    sceneId,
    deathRecord
  );
}

/**
 * Mark local Scene state as synchronised with an authoritative revision.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {number} revision - Authoritative revision.
 * @param {number} synchronisedAt - Synchronisation timestamp.
 */
function markLocalSquashingSceneSynchronised(
  sceneId,
  revision,
  synchronisedAt
) {
  return requireSquashingStateServiceMethod(
    "markLocalSquashingSceneSynchronised"
  )(
    sceneId,
    revision,
    synchronisedAt
  );
}

/**
 * Mark authoritative mirror Scene state as up to date with a confirmation.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {number} revision - Authoritative revision.
 * @param {number} updatedAt - Authoritative update timestamp.
 */
function markAuthoritativeSquashingSceneUpdated(
  sceneId,
  revision,
  updatedAt
) {
  return requireSquashingStateServiceMethod(
    "markAuthoritativeSquashingSceneUpdated"
  )(
    sceneId,
    revision,
    updatedAt
  );
}

/**
 * Apply one nonfatal or zero-damage interaction confirmation locally.
 *
 * @param {object} message - Hit-confirmed socket message.
 */
export function handleSquishHitConfirmedMessage(
  message
) {
  applySquishInteractionConfirmationMessage(
    message,
    false
  );
}

/**
 * Apply one fatal interaction confirmation locally.
 *
 * @param {object} message - Fatal confirmation socket message.
 */
export function handleSquashConfirmedMessage(
  message
) {
  applySquishInteractionConfirmationMessage(
    message,
    true
  );
}

/**
 * Validate and apply one authoritative interaction confirmation.
 *
 * Every client stores changed durability progress even when the stable critter
 * slot is outside its local population limit. Fatal confirmations additionally
 * store and apply the death record.
 *
 * @param {object} message - Confirmation socket message.
 * @param {boolean} requireFatal - Required fatality for this message type.
 */
function applySquishInteractionConfirmationMessage(
  message,
  requireFatal
) {
  if (
    !isMessageFromAuthoritativeGM(
      message
    )
  ) {
    return;
  }

  const confirmation =
    normaliseSquishInteractionConfirmationPayload(
      message.payload,
      requireFatal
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
    consumePendingRequestSafely(
      confirmation.requestId
    );

    clearPendingOnMatchingLocalCritters(
      confirmation
    );

    return;
  }

  const existingProgressRecord =
    localSceneState
      .critterSquishProgress
      .get(
        confirmation.critterId
      ) ??
    null;

  const existingDeathRecord =
    localSceneState
      .critterDeaths
      .get(
        confirmation.critterId
      ) ??
    null;

  const wasAlreadyKnown =
    confirmation.fatal
      ? Boolean(
          existingDeathRecord &&
          existingDeathRecord.lifecycle ===
            confirmation.lifecycle &&
          existingDeathRecord.requestId ===
            confirmation.requestId
        )
      : Boolean(
          existingProgressRecord &&
          existingProgressRecord.lifecycle ===
            confirmation.lifecycle &&
          existingProgressRecord.progress ===
            confirmation.progress &&
          existingProgressRecord.lastInteractionAt ===
            confirmation.confirmedAt &&
          existingProgressRecord.lastInteractionTokenId ===
            confirmation.tokenId &&
          existingProgressRecord.lastDamage ===
            confirmation.appliedDamage
        );

  if (
    confirmation.progressChanged
  ) {
    const progressRecord =
      createCritterSquishProgressRecord({
        sceneId:
          confirmation.sceneId,

        critterId:
          confirmation.critterId,

        lifecycle:
          confirmation.lifecycle,

        progress:
          confirmation.progress,

        lastInteractionAt:
          confirmation.confirmedAt,

        lastInteractionTokenId:
          confirmation.tokenId,

        lastDamage:
          confirmation.appliedDamage
      });

    const progressStored =
      setLocalCritterSquishProgressRecord(
        confirmation.sceneId,
        progressRecord,
        {
          revision:
            confirmation.revision,

          synchronisedAt:
            confirmation.confirmedAt
        }
      );

    if (!progressStored) {
      consumePendingRequestSafely(
        confirmation.requestId
      );

      clearPendingOnMatchingLocalCritters(
        confirmation
      );

      return;
    }
  } else {
    markLocalSquashingSceneSynchronised(
      confirmation.sceneId,
      confirmation.revision,
      confirmation.confirmedAt
    );
  }

  if (
    confirmation.fatal
  ) {
    const deathStored =
      setLocalCritterDeathRecord(
        confirmation.sceneId,
        confirmation.deathRecord,
        {
          revision:
            confirmation.revision,

          synchronisedAt:
            confirmation.confirmedAt
        }
      );

    if (!deathStored) {
      consumePendingRequestSafely(
        confirmation.requestId
      );

      clearPendingOnMatchingLocalCritters(
        confirmation
      );

      return;
    }
  }

  consumePendingRequestSafely(
    confirmation.requestId
  );

  applyInteractionToMatchingLocalCritter(
    confirmation
  );

  if (
    globalThis.game?.user?.isGM ===
    true
  ) {
    mirrorInteractionConfirmationIntoAuthoritativeState(
      confirmation
    );
  }

  const hookPayload =
    createInteractionHookPayload(
      confirmation,
      wasAlreadyKnown
    );

  globalThis.Hooks?.callAll?.(
    CRITTER_SQUISH_HIT_CONFIRMED_HOOK,
    hookPayload
  );

  if (
    confirmation.fatal
  ) {
    globalThis.Hooks?.callAll?.(
      SQUASH_CONFIRMED_HOOK,
      hookPayload
    );
  }
}

/**
 * Apply one rejected squash request on its requesting client.
 *
 * @param {object} message - Rejection socket message.
 */
export function handleSquashRejectedMessage(
  message
) {
  if (
    !isMessageFromAuthoritativeGM(
      message
    )
  ) {
    return;
  }

  const rejection =
    normaliseSquashRejectionPayload(
      message.payload
    );

  if (!rejection) {
    return;
  }

  if (
    rejection.requestingUserId !==
    getCurrentUserId()
  ) {
    return;
  }

  consumePendingRequestSafely(
    rejection.requestId
  );

  clearPendingOnMatchingLocalCritters(
    rejection
  );

  globalThis.Hooks?.callAll?.(
    SQUASH_REJECTED_HOOK,
    rejection
  );
}

/**
 * Apply one confirmed interaction to every matching local critter object.
 *
 * findLocallyRenderedCritter() is still used as the primary lookup, but the
 * runtime.critters array is scanned as a defensive fallback. This prevents a
 * confirmed nonfatal hit from updating local durability records while leaving
 * the mutable critter slot stuck with squashPending=true.
 *
 * @param {object} confirmation - Valid interaction confirmation.
 */
function applyInteractionToMatchingLocalCritter(
  confirmation
) {
  const critters =
    findMatchingLocalCritters({
      sceneId:
        confirmation.sceneId,

      critterId:
        confirmation.critterId,

      lifecycle:
        confirmation.lifecycle
    });

  for (
    const critter of
    critters
  ) {
    applyInteractionToLocalCritter(
      critter,
      confirmation
    );
  }
}

/**
 * Clear pending state on every matching local critter object.
 *
 * This is used for rejections and for already-known or stale confirmations
 * where the authoritative durability state has already moved on but the local
 * request flag still needs to be released.
 *
 * @param {object} values - Confirmation or rejection identity values.
 */
function clearPendingOnMatchingLocalCritters(
  values
) {
  if (hasPendingLocalSquashRequestFor(values)) {
    return;
  }

  const critters =
    findMatchingLocalCritters({
      sceneId:
        values.sceneId,

      critterId:
        values.critterId,

      lifecycle:
        values.lifecycle
    });

  for (
    const critter of
    critters
  ) {
    critter.squashPending =
      false;
  }
}

/** Preserve flags owned by another pending request for the same slot lifecycle. */
function hasPendingLocalSquashRequestFor(values) {
  const service = getSquashingStateService();
  return service.hasLocalPendingSquashRequest?.(
    values.sceneId,
    values.critterId,
    values.lifecycle
  ) === true;
}

/**
 * Apply one confirmed interaction to one mutable local critter object.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} confirmation - Valid interaction confirmation.
 */
function applyInteractionToLocalCritter(
  critter,
  confirmation
) {
  if (!hasPendingLocalSquashRequestFor(confirmation)) {
    critter.squashPending =
      false;
  }

  critter.squishProgress =
    confirmation.progress;

  critter.lastSquishHitAt =
    confirmation.confirmedAt;

  critter.lastSquishDamage =
    confirmation.appliedDamage;

  critter.lastSquishAppliedDamage =
    confirmation.appliedDamage;

  critter.lastSquishBaseDamage =
    confirmation.baseDamage;

  critter.lastSquishDamageMultiplier =
    confirmation.damageMultiplier;

  critter.lastSquishTokenWidth =
    confirmation.tokenWidth;

  critter.lastSquishTokenHeight =
    confirmation.tokenHeight;

  critter.lastSquishImmune =
    confirmation.immune;

  critter.lastSquishFatal =
    confirmation.fatal;

  if (
    !confirmation.fatal ||
    !confirmation.deathRecord
  ) {
    return;
  }

  try {
    applyDeathRecordToCritter(
      critter,
      confirmation.deathRecord,
      Date.now()
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "squashing.confirmation.local-death-state-apply-failed",
      severity:
        "warn",
      message:
        `Local death state could not be applied to "${confirmation.critterId}".`,
      context:
        createInteractionConfirmationDiagnosticContext(
          confirmation
        ),
      nextAction:
        "Rebuild or reload the Scene if the local critter remains visible after a fatal interaction.",
      error
    });
  }
}

/**
 * Find every matching mutable local critter object.
 *
 * The direct shared socket lookup is tried first. runtime.critters is then
 * scanned because the public diagnostics and renderer state are both backed by
 * that array. Current keyed runtime populations are scanned after the direct
 * runtime collections. Duplicate object references are ignored.
 *
 * @param {object} options - Critter identity values.
 * @param {string} options.sceneId - Scene identifier.
 * @param {string} options.critterId - Critter identifier.
 * @param {number} options.lifecycle - Critter lifecycle.
 * @returns {object[]} Matching mutable local critter objects.
 */
function findMatchingLocalCritters({
  sceneId,
  critterId,
  lifecycle
}) {
  const matches =
    [];

  addMatchingLocalCritter(
    matches,
    findLocallyRenderedCritter(
      sceneId,
      critterId
    ),
    {
      sceneId,
      critterId,
      lifecycle
    }
  );

  const runtime =
    getRuntime();

  const candidateCollections = [
    runtime?.critters,
    runtime?.renderedCritters,
    runtime?.localCritters,
    ...collectRuntimePopulationCritterCollections(
      runtime
    )
  ];

  for (
    const collection of
    candidateCollections
  ) {
    for (
      const candidate of
      normaliseCritterCollection(
        collection
      )
    ) {
      addMatchingLocalCritter(
        matches,
        candidate,
        {
          sceneId,
          critterId,
          lifecycle
        }
      );
    }
  }

  return matches;
}

/**
 * Collect critter arrays from keyed runtime population containers.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {unknown[]} Candidate critter collections.
 */
function collectRuntimePopulationCritterCollections(
  runtime
) {
  const populations =
    normalisePopulationCollection(
      runtime?.populations
    );

  return populations.map(
    (population) =>
      population?.critters
  );
}

/**
 * Add one candidate critter when it matches the target identity.
 *
 * @param {object[]} matches - Mutable match array.
 * @param {unknown} candidate - Candidate critter object.
 * @param {object} identity - Target identity values.
 */
function addMatchingLocalCritter(
  matches,
  candidate,
  identity
) {
  if (
    !isMatchingLocalCritter(
      candidate,
      identity
    )
  ) {
    return;
  }

  if (
    !matches.includes(
      candidate
    )
  ) {
    matches.push(
      candidate
    );
  }
}

/**
 * Determine whether one candidate is the requested local critter slot.
 *
 * Some older or test state shapes may not include sceneId directly on the
 * critter. When it is present, it must match. When it is absent, the stable
 * critter ID and lifecycle are still sufficient for the active local runtime.
 *
 * @param {unknown} candidate - Candidate critter object.
 * @param {object} identity - Target identity values.
 * @returns {boolean} True when the candidate matches.
 */
function isMatchingLocalCritter(
  candidate,
  identity
) {
  if (
    !candidate ||
    typeof candidate !==
      "object"
  ) {
    return false;
  }

  const candidateId =
    normaliseOptionalIdentifier(
      candidate.id
    );

  if (
    candidateId !==
    identity.critterId
  ) {
    return false;
  }

  if (
    Number(
      candidate.lifecycle
    ) !==
    identity.lifecycle
  ) {
    return false;
  }

  const candidateSceneId =
    normaliseOptionalIdentifier(
      candidate.sceneId
    );

  return (
    candidateSceneId ===
      null ||
    candidateSceneId ===
      identity.sceneId
  );
}

/**
 * Normalise one possible critter collection into an array.
 *
 * @param {unknown} collection - Candidate collection.
 * @returns {object[]} Candidate critters.
 */
function normaliseCritterCollection(
  collection
) {
  if (
    Array.isArray(
      collection
    )
  ) {
    return collection;
  }

  if (
    collection instanceof Map ||
    collection instanceof Set
  ) {
    return Array.from(
      collection.values()
    );
  }

  return [];
}

/**
 * Normalise a runtime population container into population objects.
 *
 * @param {unknown} collection - Candidate runtime population container.
 * @returns {object[]} Population objects.
 */
function normalisePopulationCollection(
  collection
) {
  if (
    Array.isArray(
      collection
    )
  ) {
    return collection.filter(
      (entry) =>
        entry &&
        typeof entry ===
          "object"
    );
  }

  if (
    collection instanceof Map ||
    collection instanceof Set
  ) {
    return normalisePopulationCollection(
      Array.from(
        collection.values()
      )
    );
  }

  if (
    collection &&
    typeof collection ===
      "object"
  ) {
    return normalisePopulationCollection(
      Object.values(
        collection
      )
    );
  }

  return [];
}

/**
 * Mirror one interaction confirmation into connected backup-GM state.
 *
 * @param {object} confirmation - Valid interaction confirmation.
 */
function mirrorInteractionConfirmationIntoAuthoritativeState(
  confirmation
) {
  getOrCreateAuthoritativeSquashingSceneState(
      confirmation.sceneId
    );

  const currentLifecycle =
    getAuthoritativeCritterLifecycle(
      confirmation.sceneId,
      confirmation.critterId
    );

  if (
    confirmation.lifecycle <
    currentLifecycle
  ) {
    return;
  }

  setAuthoritativeCritterLifecycle(
    confirmation.sceneId,
    confirmation.critterId,
    confirmation.lifecycle
  );

  if (
    confirmation.progressChanged
  ) {
    setAuthoritativeCritterSquishProgressRecord(
      confirmation.sceneId,
      createCritterSquishProgressRecord({
        sceneId:
          confirmation.sceneId,

        critterId:
          confirmation.critterId,

        lifecycle:
          confirmation.lifecycle,

        progress:
          confirmation.progress,

        lastInteractionAt:
          confirmation.confirmedAt,

        lastInteractionTokenId:
          confirmation.tokenId,

        lastDamage:
          confirmation.appliedDamage
      })
    );
  }

  if (
    confirmation.fatal &&
    confirmation.deathRecord
  ) {
    setAuthoritativeCritterDeathRecord(
      confirmation.sceneId,
      confirmation.deathRecord
    );

    applyAuthoritativeStatisticsSnapshot(
      confirmation.statistics
    );
  }

  markAuthoritativeSquashingSceneUpdated(
    confirmation.sceneId,
    confirmation.revision,
    confirmation.confirmedAt
  );
}

/**
 * Create the hook payload shared by all confirmed-interaction hooks.
 *
 * Fatal payloads expose death-record fields at the top level for compatibility
 * with existing statistics listeners.
 *
 * @param {object} confirmation - Valid interaction confirmation.
 * @param {boolean} wasAlreadyKnown - Whether local state already contained it.
 * @returns {object} Plain hook payload.
 */
function createInteractionHookPayload(
  confirmation,
  wasAlreadyKnown
) {
  return {
    ...(
      confirmation.deathRecord ??
      {}
    ),

    ...confirmation,

    confirmedAt:
      confirmation.confirmedAt,

    wasAlreadyKnown
  };
}

/**
 * Normalise one interaction-confirmation payload.
 *
 * @param {unknown} payload - Candidate payload.
 * @param {boolean} requireFatal - Required fatality for this message type.
 * @returns {object|null} Valid interaction confirmation.
 */

function normaliseConfirmationElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseConfirmationElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseConfirmationElevationBoundary(
      candidate.top,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

function normaliseConfirmationElevationBoundary(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function normaliseSquishInteractionConfirmationPayload(
  payload,
  requireFatal
) {
  if (
    !payload ||
    typeof payload !==
      "object" ||
    Array.isArray(
      payload
    )
  ) {
    return null;
  }

  try {
    const requestId =
      normaliseRequiredIdentifier(
        payload.requestId
      );

    const sceneId =
      normaliseRequiredIdentifier(
        payload.sceneId
      );

    const critterId =
      normaliseRequiredIdentifier(
        payload.critterId
      );

    const typeId =
      normaliseRequiredIdentifier(
        payload.typeId
      );

    const presetId =
      normaliseRequiredIdentifier(
        payload.presetId
      );

    const tokenId =
      normaliseRequiredIdentifier(
        payload.tokenId
      );

    const lifecycle =
      normaliseNonNegativeIntegerOrNull(
        payload.lifecycle
      );

    const previousProgress =
      normaliseNonNegativeIntegerOrNull(
        payload.previousProgress
      );

    const progress =
      normaliseNonNegativeIntegerOrNull(
        payload.progress
      );

    const threshold =
      normalisePositiveIntegerOrNull(
        payload.threshold
      );

    const baseDamage =
      normaliseNonNegativeIntegerOrNull(
        payload.baseDamage
      );

    const appliedDamage =
      normaliseNonNegativeIntegerOrNull(
        payload.appliedDamage
      );

    const tokenWidth =
      normalisePositiveFiniteNumberOrNull(
        payload.tokenWidth
      );

    const tokenHeight =
      normalisePositiveFiniteNumberOrNull(
        payload.tokenHeight
      );

    const damageMultiplier =
      normalisePositiveFiniteNumberOrNull(
        payload.damageMultiplier
      );

    const confirmedAt =
      normaliseNonNegativeIntegerOrNull(
        payload.confirmedAt
      );

    const revision =
      normaliseNonNegativeIntegerOrNull(
        payload.revision
      );

    const fatal =
      normaliseRequiredBoolean(
        payload.fatal,
        "fatal"
      );

    const progressChanged =
      normaliseRequiredBoolean(
        payload.progressChanged,
        "progressChanged"
      );

    const immune =
      normaliseRequiredBoolean(
        payload.immune,
        "immune"
      );

    if (
      !requestId ||
      !sceneId ||
      !critterId ||
      !typeId ||
      !presetId ||
      !tokenId ||
      lifecycle ===
        null ||
      previousProgress ===
        null ||
      progress ===
        null ||
      threshold ===
        null ||
      baseDamage ===
        null ||
      appliedDamage ===
        null ||
      tokenWidth ===
        null ||
      tokenHeight ===
        null ||
      damageMultiplier ===
        null ||
      confirmedAt ===
        null ||
      revision ===
        null
    ) {
      return null;
    }

    if (
      previousProgress >
        threshold ||
      progress >
        threshold ||
      progress <
        previousProgress
    ) {
      throw new Error(
        `${MODULE_TITLE} | Authoritative durability progress is outside its valid range.`
      );
    }

    /**
     * The socket message type selects the expected fatality. The receiver does
     * not derive fatality from damage or progress.
     */
    if (
      fatal !==
        requireFatal
    ) {
      return null;
    }

    const hitConfirmation =
      Object.freeze({
        requestId,
        sceneId,
        critterId,
        typeId,
        presetId,
        lifecycle,
        tokenId,

        critterLevelId:
          normaliseOptionalIdentifier(
            payload.critterLevelId
          ) ??
          BASE_CRITTER_LEVEL_ID,

        critterLevelLabel:
          normaliseOptionalIdentifier(
            payload.critterLevelLabel
          ) ??
          BASE_CRITTER_LEVEL_LABEL,

        critterElevationBand:
          normaliseConfirmationElevationBand(
            payload.critterElevationBand
          ),

        tokenLevelId:
          normaliseOptionalIdentifier(
            payload.tokenLevelId
          ) ??
          BASE_CRITTER_LEVEL_ID,

        tokenLevelLabel:
          normaliseOptionalIdentifier(
            payload.tokenLevelLabel
          ) ??
          BASE_CRITTER_LEVEL_LABEL,

        tokenElevationBand:
          normaliseConfirmationElevationBand(
            payload.tokenElevationBand
          ),

        levelCompatibility:
          payload.levelCompatibility !==
            false,

        tokenName:
          normaliseOptionalIdentifier(
            payload.tokenName
          ),

        actorName:
          normaliseOptionalIdentifier(
            payload.actorName
          ),

        userId:
          normaliseOptionalIdentifier(
            payload.userId
          ),

        tokenWidth,
        tokenHeight,
        baseDamage,
        damageMultiplier,
        appliedDamage,

        previousProgress,
        progress,
        threshold,
        progressChanged,
        immune,
        fatal,
        confirmedAt
      });

    let deathRecord =
      null;

    if (requireFatal) {
      deathRecord =
        normaliseCritterDeathRecord(
          payload.deathRecord
        );

      if (
        deathRecord.requestId !==
          hitConfirmation.requestId ||
        deathRecord.sceneId !==
          hitConfirmation.sceneId ||
        deathRecord.critterId !==
          hitConfirmation.critterId ||
        deathRecord.lifecycle !==
          hitConfirmation.lifecycle ||
        deathRecord.typeId !==
          hitConfirmation.typeId ||
        deathRecord.presetId !==
          hitConfirmation.presetId ||
        deathRecord.tokenId !==
          hitConfirmation.tokenId ||
        deathRecord.requestingUserId !==
          hitConfirmation.userId
      ) {
        throw new Error(
          `${MODULE_TITLE} | Fatal interaction and death-record identities do not match.`
        );
      }
    } else if (
      payload.deathRecord !==
        null &&
      payload.deathRecord !==
        undefined
    ) {
      return null;
    }

    return {
      ...hitConfirmation,
      revision,
      deathRecord,

      statistics:
        requireFatal
          ? normaliseStatisticsSnapshot(
              payload.statistics
            )
          : null
    };
  } catch (error) {
    reportDiagnostic({
      code:
        "squashing.confirmation.invalid-payload",
      severity:
        "warn",
      message:
        "Ignored an invalid interaction confirmation.",
      context:
        createInteractionConfirmationDiagnosticContext(
          payload
        ),
      nextAction:
        "Check the authoritative GM and socket protocol version if invalid confirmations repeat across clients.",
      error
    });

    return null;
  }
}

function createInteractionConfirmationDiagnosticContext(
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
    requestId:
      payload.requestId ?? null,
    sceneId:
      payload.sceneId ?? null,
    critterId:
      payload.critterId ?? null,
    lifecycle:
      payload.lifecycle ?? null,
    tokenId:
      payload.tokenId ?? null,
    revision:
      payload.revision ?? null,
    fatal:
      payload.fatal ?? null
  };
}

/**
 * Normalise a positive finite authoritative numeric value.
 *
 * This is used for TokenDocument dimensions and the authoritative footprint
 * multiplier. No relationship between these fields is recalculated locally.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Positive finite number or null.
 */
function normalisePositiveFiniteNumberOrNull(
  value
) {
  const numericValue =
    normaliseFiniteNumberOrNull(
      value
    );

  return (
    numericValue !==
      null &&
    numericValue >
      0
  )
    ? numericValue
    : null;
}

/**
 * Normalise one required authoritative Boolean.
 *
 * Confirmed result flags must be actual Booleans. String coercion is rejected
 * so remote payloads cannot change meaning through truthy values.
 *
 * @param {unknown} value - Candidate Boolean.
 * @param {string} fieldName - Diagnostic field name.
 * @returns {boolean} Valid Boolean.
 */
function normaliseRequiredBoolean(
  value,
  fieldName
) {
  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Authoritative interaction field "${fieldName}" must be Boolean.`
    );
  }

  return value;
}

/**
 * Normalise one squash-rejection payload.
 *
 * @param {unknown} payload - Candidate payload.
 * @returns {object|null} Normalised rejection.
 */
function normaliseSquashRejectionPayload(
  payload
) {
  if (
    !payload ||
    typeof payload !==
      "object"
  ) {
    return null;
  }

  const requestId =
    normaliseRequiredIdentifier(
      payload.requestId
    );

  const sceneId =
    normaliseRequiredIdentifier(
      payload.sceneId
    );

  const critterId =
    normaliseRequiredIdentifier(
      payload.critterId
    );

  const requestingUserId =
    normaliseRequiredIdentifier(
      payload.requestingUserId
    );

  const reason =
    normaliseRequiredIdentifier(
      payload.reason
    );

  const lifecycle =
    normaliseNonNegativeIntegerOrNull(
      payload.lifecycle
    );

  if (
    !requestId ||
    !sceneId ||
    !critterId ||
    !requestingUserId ||
    !reason ||
    lifecycle ===
      null
  ) {
    return null;
  }

  return {
    requestId,
    sceneId,
    critterId,
    lifecycle,
    requestingUserId,
    reason,

    rejectedAt:
      normaliseTimestamp(
        payload.rejectedAt
      )
  };
}
