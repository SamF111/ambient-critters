// scripts/critterState/critterDurability.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Default progress for a new critter lifecycle.
 */
export const DEFAULT_CRITTER_SQUISH_PROGRESS =
  0;

/**
 * Create one immutable durability-progress record.
 *
 * A record belongs to exactly one stable critter ID and lifecycle. Progress
 * from an older lifecycle must never be applied to a respawned critter.
 *
 * This function creates the record without storing it. SquashingRuntimeStateService
 * owns runtime storage; socket handlers synchronise local and authoritative records.
 *
 * @param {object} options - Progress-record values.
 * @param {string} options.sceneId - Stable Foundry Scene ID.
 * @param {string} options.critterId - Stable critter-slot ID.
 * @param {number} options.lifecycle - Non-negative lifecycle number.
 * @param {number} [options.progress=0] - Current squish progress.
 * @param {number|null} [options.lastInteractionAt=null]
 *   Last confirmed interaction timestamp.
 * @param {string|null} [options.lastInteractionTokenId=null]
 *   Token responsible for the last confirmed interaction.
 * @param {number} [options.lastDamage=0]
 *   Damage applied by the last confirmed interaction.
 * @returns {object} Immutable normalised progress record.
 */
export function createCritterSquishProgressRecord({
  sceneId,
  critterId,
  lifecycle,
  progress =
    DEFAULT_CRITTER_SQUISH_PROGRESS,
  lastInteractionAt = null,
  lastInteractionTokenId = null,
  lastDamage = 0
}) {
  return normaliseCritterSquishProgressRecord({
    sceneId,
    critterId,
    lifecycle,
    progress,
    lastInteractionAt,
    lastInteractionTokenId,
    lastDamage
  });
}

/**
 * Normalise and freeze one durability-progress record.
 *
 * Unknown properties are deliberately omitted so socket snapshots and runtime
 * state use one stable serialisable shape.
 *
 * @param {object} record - Candidate durability-progress record.
 * @returns {object} Immutable normalised progress record.
 */
export function normaliseCritterSquishProgressRecord(
  record
) {
  if (!isPlainObject(record)) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter squish-progress record must be a plain object.`
    );
  }

  const sceneId =
    normaliseRequiredIdentifier(
      record.sceneId,
      "Squish progress sceneId"
    );

  const critterId =
    normaliseRequiredIdentifier(
      record.critterId,
      "Squish progress critterId"
    );

  const lifecycle =
    normaliseNonNegativeInteger(
      record.lifecycle,
      "Squish progress lifecycle"
    );

  const progress =
    normaliseNonNegativeInteger(
      record.progress ??
        DEFAULT_CRITTER_SQUISH_PROGRESS,
      "Squish progress"
    );

  const lastInteractionAt =
    normaliseOptionalTimestamp(
      record.lastInteractionAt,
      "Squish progress lastInteractionAt"
    );

  const lastInteractionTokenId =
    normaliseOptionalIdentifier(
      record.lastInteractionTokenId,
      "Squish progress lastInteractionTokenId"
    );

  const lastDamage =
    normaliseNonNegativeInteger(
      record.lastDamage ??
        0,
      "Squish progress lastDamage"
    );

  if (
    lastInteractionAt ===
      null &&
    (
      lastInteractionTokenId !==
        null ||
      lastDamage !==
        0
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Squish progress interaction metadata requires lastInteractionAt.`
    );
  }

  return Object.freeze({
    sceneId,
    critterId,
    lifecycle,
    progress,
    lastInteractionAt,
    lastInteractionTokenId,
    lastDamage
  });
}

/**
 * Apply one confirmed squish interaction to a durability-progress record.
 *
 * This is a pure durability calculation. It does not:
 *
 * - Decide which client is authoritative.
 * - Validate token collision.
 * - Create a death record.
 * - Increment statistics.
 * - Emit hooks.
 * - Broadcast socket messages.
 * - Respawn a critter.
 *
 * The caller supplies an already calculated authoritative integer damage
 * amount. Token geometry, footprint multipliers, and CritterType lookup belong
 * to the authoritative interaction-request layer and are deliberately absent
 * here.
 *
 * The caller must supply the already calculated authoritative integer damage
 * as appliedDamage.
 *
 * Damage may be zero. A zero-damage interaction updates the interaction
 * metadata but leaves progress unchanged and can never be fatal.
 *
 * expectedLifecycle may be supplied by an authoritative caller to guarantee
 * that a stale progress record is not applied to a different respawn lifecycle.
 *
 * @param {object} options - Interaction values.
 * @param {object} options.record - Current durability-progress record.
 * @param {number} options.threshold - Positive fatal-progress threshold.
 * @param {number} options.appliedDamage
 *   Explicit authoritative damage amount.
 * @param {number|null} [options.expectedLifecycle=null]
 *   Lifecycle the current record must belong to.
 * @param {number} [options.interactionAt=Date.now()]
 *   Confirmed interaction timestamp.
 * @param {string|null} [options.tokenId=null]
 *   Token responsible for the interaction.
 * @returns {{
 *   record: object,
 *   previousProgress: number,
 *   progress: number,
 *   threshold: number,
 *   appliedDamage: number,
 *   progressChanged: boolean,
 *   immune: boolean,
 *   fatal: boolean
 * }} Immutable interaction result.
 */
export function applySquishInteractionToRecord({
  record,
  threshold,
  appliedDamage,
  expectedLifecycle = null,
  interactionAt =
    Date.now(),
  tokenId = null
}) {
  const currentRecord =
    normaliseCritterSquishProgressRecord(
      record
    );

  const validThreshold =
    normalisePositiveInteger(
      threshold,
      "Squish threshold"
    );

  const validDamage =
    normaliseNonNegativeInteger(
      appliedDamage,
      "Squish interaction appliedDamage"
    );

  const validExpectedLifecycle =
    expectedLifecycle ===
      null ||
    expectedLifecycle ===
      undefined
      ? currentRecord.lifecycle
      : normaliseNonNegativeInteger(
          expectedLifecycle,
          "Expected squish interaction lifecycle"
        );

  if (
    currentRecord.lifecycle !==
      validExpectedLifecycle
  ) {
    throw new Error(
      `${MODULE_TITLE} | Squish progress lifecycle ${currentRecord.lifecycle} does not match expected lifecycle ${validExpectedLifecycle}.`
    );
  }

  const validInteractionAt =
    normaliseRequiredTimestamp(
      interactionAt,
      "Squish interaction timestamp"
    );

  const validTokenId =
    normaliseOptionalIdentifier(
      tokenId,
      "Squish interaction tokenId"
    );

  const previousProgress =
    currentRecord.progress;

  if (
    previousProgress >
    validThreshold
  ) {
    throw new Error(
      `${MODULE_TITLE} | Existing squish progress ${previousProgress} exceeds threshold ${validThreshold}.`
    );
  }

  /**
   * Avoid adding two large integers when the threshold will be reached anyway.
   * This preserves exact integer behaviour without risking unsafe arithmetic.
   */
  const remainingProgress =
    validThreshold -
    previousProgress;

  const progress =
    validDamage >=
      remainingProgress
      ? validThreshold
      : previousProgress +
        validDamage;

  const progressChanged =
    progress !==
    previousProgress;

  const fatal =
    validDamage > 0 &&
    previousProgress <
      validThreshold &&
    progress >=
      validThreshold;

  const updatedRecord =
    normaliseCritterSquishProgressRecord({
      sceneId:
        currentRecord.sceneId,

      critterId:
        currentRecord.critterId,

      lifecycle:
        currentRecord.lifecycle,

      progress,

      lastInteractionAt:
        validInteractionAt,

      lastInteractionTokenId:
        validTokenId,

      lastDamage:
        validDamage
    });

  return Object.freeze({
    record:
      updatedRecord,

    previousProgress,
    progress,

    threshold:
      validThreshold,

    appliedDamage:
      validDamage,

    progressChanged,

    immune:
      validDamage ===
      0,

    fatal
  });
}

/**
 * Determine whether a progress record belongs to a requested critter lifecycle.
 *
 * Scene ID and critter ID checks are optional, allowing callers that already
 * selected a record from a Scene-specific map to validate only its lifecycle.
 *
 * Invalid candidate records return false rather than throwing. Invalid
 * expected values still throw because they indicate a caller error.
 *
 * @param {unknown} record - Candidate durability-progress record.
 * @param {object} expected - Expected identity values.
 * @param {string|null} [expected.sceneId=null] - Expected Scene ID.
 * @param {string|null} [expected.critterId=null] - Expected critter ID.
 * @param {number} expected.lifecycle - Expected lifecycle number.
 * @returns {boolean} True when the record belongs to the expected lifecycle.
 */
export function isSquishProgressRecordCurrent(
  record,
  {
    sceneId = null,
    critterId = null,
    lifecycle
  }
) {
  const expectedLifecycle =
    normaliseNonNegativeInteger(
      lifecycle,
      "Expected squish-progress lifecycle"
    );

  const expectedSceneId =
    normaliseOptionalIdentifier(
      sceneId,
      "Expected squish-progress sceneId"
    );

  const expectedCritterId =
    normaliseOptionalIdentifier(
      critterId,
      "Expected squish-progress critterId"
    );

  let normalisedRecord;

  try {
    normalisedRecord =
      normaliseCritterSquishProgressRecord(
        record
      );
  } catch {
    return false;
  }

  if (
    normalisedRecord.lifecycle !==
    expectedLifecycle
  ) {
    return false;
  }

  if (
    expectedSceneId !==
      null &&
    normalisedRecord.sceneId !==
      expectedSceneId
  ) {
    return false;
  }

  if (
    expectedCritterId !==
      null &&
    normalisedRecord.critterId !==
      expectedCritterId
  ) {
    return false;
  }

  return true;
}

/**
 * Determine whether an interaction result represents a fatal threshold
 * crossing.
 *
 * The result is validated from its numeric fields rather than trusting an
 * existing fatal Boolean.
 *
 * @param {object} interactionResult - Candidate interaction result.
 * @returns {boolean} True only when positive damage crossed the threshold.
 */
export function isSquishInteractionFatal(
  interactionResult
) {
  if (!isPlainObject(interactionResult)) {
    return false;
  }

  const previousProgress =
    Number(
      interactionResult.previousProgress
    );

  const progress =
    Number(
      interactionResult.progress
    );

  const threshold =
    Number(
      interactionResult.threshold
    );

  const damage =
    Number(
      interactionResult.appliedDamage
    );

  if (
    !Number.isInteger(
      previousProgress
    ) ||
    previousProgress < 0 ||
    !Number.isInteger(
      progress
    ) ||
    progress < 0 ||
    !Number.isInteger(
      threshold
    ) ||
    threshold <= 0 ||
    !Number.isInteger(
      damage
    ) ||
    damage < 0
  ) {
    return false;
  }

  return (
    damage > 0 &&
    previousProgress <
      threshold &&
    progress >=
      threshold
  );
}

/**
 * Return a cleared durability record for the same critter lifecycle.
 *
 * This pure helper does not remove the record from a runtime Map. Callers may
 * either store the cleared record or remove the map entry entirely.
 *
 * @param {object} record - Existing durability-progress record.
 * @returns {object} Immutable zero-progress record.
 */
export function clearCritterSquishProgress(
  record
) {
  const currentRecord =
    normaliseCritterSquishProgressRecord(
      record
    );

  return createCritterSquishProgressRecord({
    sceneId:
      currentRecord.sceneId,

    critterId:
      currentRecord.critterId,

    lifecycle:
      currentRecord.lifecycle,

    progress:
      DEFAULT_CRITTER_SQUISH_PROGRESS,

    lastInteractionAt:
      null,

    lastInteractionTokenId:
      null,

    lastDamage:
      0
  });
}

/**
 * Create one serialisable confirmed-interaction payload.
 *
 * This helper derives progressChanged, immune, and fatal from the supplied
 * numeric values. It does not broadcast the payload or decide whether the
 * current client may create it.
 *
 * @param {object} options - Confirmation values.
 * @param {string} options.requestId - Stable interaction request ID.
 * @param {string} options.sceneId - Stable Foundry Scene ID.
 * @param {string} options.critterId - Stable critter ID.
 * @param {string} options.typeId - Registered critter-type ID.
 * @param {string} options.presetId - Active preset ID.
 * @param {number} options.lifecycle - Current lifecycle number.
 * @param {string} options.tokenId - Interacting token ID.
 * @param {string|null} [options.tokenName=null]
 *   Token name retained for later statistics and milestone display.
 * @param {string|null} [options.actorName=null]
 *   Actor-name fallback for later display.
 * @param {string|null} [options.userId=null]
 *   User associated with the token interaction.
 * @param {number} options.previousProgress - Progress before the interaction.
 * @param {number} options.progress - Progress after the interaction.
 * @param {number} options.threshold - Positive fatal-progress threshold.
 * @param {number} options.appliedDamage
 *   Explicit authoritative damage amount.
 * @param {number} [options.confirmedAt=Date.now()]
 *   Authoritative confirmation timestamp.
 * @returns {object} Immutable serialisable confirmation payload.
 */
export function createCritterSquishHitConfirmation({
  requestId,
  sceneId,
  critterId,
  typeId,
  presetId,
  lifecycle,
  tokenId,
  tokenName = null,
  actorName = null,
  userId = null,
  previousProgress,
  progress,
  threshold,
  appliedDamage,
  confirmedAt =
    Date.now()
}) {
  const validRequestId =
    normaliseRequiredIdentifier(
      requestId,
      "Squish confirmation requestId"
    );

  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId,
      "Squish confirmation sceneId"
    );

  const validCritterId =
    normaliseRequiredIdentifier(
      critterId,
      "Squish confirmation critterId"
    );

  const validTypeId =
    normaliseRequiredIdentifier(
      typeId,
      "Squish confirmation typeId"
    );

  const validPresetId =
    normaliseRequiredIdentifier(
      presetId,
      "Squish confirmation presetId"
    );

  const validLifecycle =
    normaliseNonNegativeInteger(
      lifecycle,
      "Squish confirmation lifecycle"
    );

  const validTokenId =
    normaliseRequiredIdentifier(
      tokenId,
      "Squish confirmation tokenId"
    );

  const validTokenName =
    normaliseOptionalIdentifier(
      tokenName,
      "Squish confirmation tokenName"
    );

  const validActorName =
    normaliseOptionalIdentifier(
      actorName,
      "Squish confirmation actorName"
    );

  const validUserId =
    normaliseOptionalIdentifier(
      userId,
      "Squish confirmation userId"
    );

  const validPreviousProgress =
    normaliseNonNegativeInteger(
      previousProgress,
      "Squish confirmation previousProgress"
    );

  const validProgress =
    normaliseNonNegativeInteger(
      progress,
      "Squish confirmation progress"
    );

  const validThreshold =
    normalisePositiveInteger(
      threshold,
      "Squish confirmation threshold"
    );

  const validDamage =
    normaliseNonNegativeInteger(
      appliedDamage,
      "Squish confirmation appliedDamage"
    );

  const validConfirmedAt =
    normaliseRequiredTimestamp(
      confirmedAt,
      "Squish confirmation confirmedAt"
    );

  if (
    validPreviousProgress >
    validThreshold
  ) {
    throw new Error(
      `${MODULE_TITLE} | Squish confirmation previous progress exceeds its threshold.`
    );
  }

  const expectedProgress =
    Math.min(
      validThreshold,
      validPreviousProgress +
        validDamage
    );

  if (
    validProgress !==
    expectedProgress
  ) {
    throw new Error(
      `${MODULE_TITLE} | Squish confirmation progress does not match its previous progress and damage.`
    );
  }

  const progressChanged =
    validProgress !==
    validPreviousProgress;

  const fatal =
    validDamage > 0 &&
    validPreviousProgress <
      validThreshold &&
    validProgress >=
      validThreshold;

  return Object.freeze({
    requestId:
      validRequestId,

    sceneId:
      validSceneId,

    critterId:
      validCritterId,

    typeId:
      validTypeId,

    presetId:
      validPresetId,

    lifecycle:
      validLifecycle,

    tokenId:
      validTokenId,

    tokenName:
      validTokenName,

    actorName:
      validActorName,

    userId:
      validUserId,

    previousProgress:
      validPreviousProgress,

    progress:
      validProgress,

    threshold:
      validThreshold,

    appliedDamage:
      validDamage,

    progressChanged,

    immune:
      validDamage ===
      0,

    fatal,

    confirmedAt:
      validConfirmedAt
  });
}

/**
 * Determine whether a value is a plain object.
 *
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True for object literals and null-prototype objects.
 */
function isPlainObject(value) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype =
    Object.getPrototypeOf(
      value
    );

  return (
    prototype ===
      Object.prototype ||
    prototype ===
      null
  );
}

/**
 * Normalise a required non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {string} Trimmed identifier.
 */
function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const identifier =
    value.trim();

  if (
    identifier.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return identifier;
}

/**
 * Normalise an optional non-empty identifier.
 *
 * Null and undefined represent an absent optional identifier. Empty strings
 * are rejected because they are normally malformed serialised values.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  return normaliseRequiredIdentifier(
    value,
    contextLabel
  );
}

/**
 * Normalise a positive integer.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number} Positive integer.
 */
function normalisePositiveInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isSafeInteger(
      numericValue
    ) ||
    numericValue <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative integer.
 *
 * Zero is explicitly valid for durability progress and interaction damage.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isSafeInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a required millisecond timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number} Non-negative integer timestamp.
 */
function normaliseRequiredTimestamp(
  value,
  contextLabel
) {
  return normaliseNonNegativeInteger(
    value,
    contextLabel
  );
}

/**
 * Normalise an optional millisecond timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number|null} Non-negative integer timestamp or null.
 */
function normaliseOptionalTimestamp(
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  return normaliseRequiredTimestamp(
    value,
    contextLabel
  );
}
