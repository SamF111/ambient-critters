// scripts/critterState/critterLifecycle.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Shared critter lifecycle states.
 *
 * ALIVE:
 * The critter may move, animate, and receive squish interactions.
 *
 * DEAD_HOLD:
 * The critter remains stationary on its selected death frame at full opacity.
 *
 * FADING:
 * The critter remains stationary on its death frame while its opacity
 * decreases.
 *
 * Expiration is deliberately not represented as another lifecycle state.
 * isDeathRecordExpired() determines whether the authoritative GM should
 * replace the dead lifecycle with a fresh one.
 */
export const CRITTER_LIFECYCLE_STATES =
  Object.freeze({
    ALIVE: "alive",
    DEAD_HOLD: "dead-hold",
    FADING: "fading"
  });

/**
 * Default visual fade duration.
 *
 * The fully visible death-hold period is controlled by a World setting. The
 * fade period remains code-owned initially to avoid adding unnecessary
 * settings.
 */
export const DEFAULT_CRITTER_DEATH_FADE_DURATION_MS =
  2000;

/**
 * Durability integration boundary.
 *
 * This module owns only fatal death, fading, and respawn-record lifecycle
 * structures. Pre-death squish progress belongs to critterDurability.js and
 * SquashingRuntimeStateService. The socket layer creates a death record after an
 * authoritative interaction has crossed its configured durability threshold.
 *
 * Zero-damage and nonfatal interactions must never call
 * createCritterDeathRecord() or enter DEAD_HOLD or FADING state.
 */

/**
 * Create one immutable authoritative critter-death record.
 *
 * The elected GM should create this record only after validating a fatal
 * squish interaction.
 * Every client can derive the current visual phase from its timestamps.
 *
 * Either holdDurationMs or holdUntil may be provided.
 * Either fadeDurationMs or fadeUntil may be provided.
 *
 * Explicit timestamps are useful when reconstructing an existing record from
 * synchronised Scene state. Durations are convenient when creating a new
 * authoritative death.
 *
 * @param {object} options - Death-record values.
 * @param {string} options.sceneId - Scene containing the critter.
 * @param {string} options.critterId - Stable critter-slot identifier.
 * @param {string} options.typeId - Registered critter-type identifier.
 * @param {string} options.presetId - Preset identifier.
 * @param {string|null} [options.variantId=null] - Optional visual variant.
 * @param {number} options.lifecycle - Lifecycle being killed.
 * @param {number} options.deathX - Confirmed world-space horizontal position.
 * @param {number} options.deathY - Confirmed world-space vertical position.
 * @param {number} options.deathFrameIndex - Frozen death-frame index.
 * @param {number} [options.squashedAt=Date.now()] - Authoritative timestamp.
 * @param {number|null} [options.holdDurationMs=null] - Visible hold duration.
 * @param {number|null} [options.holdUntil=null] - Explicit hold end.
 * @param {number} [options.fadeDurationMs=2000] - Fade duration.
 * @param {number|null} [options.fadeUntil=null] - Explicit fade end.
 * @param {string|null} [options.tokenId=null] - Responsible token.
 * @param {string|null} [options.requestingUserId=null] - Requesting user.
 * @param {string|null} [options.requestId=null] - Original request ID.
 * @returns {Readonly<object>} Immutable death record.
 */
export function createCritterDeathRecord({
  sceneId,
  critterId,
  typeId,
  presetId,
  variantId = null,
  lifecycle,
  deathX,
  deathY,
  deathFrameIndex,
  squashedAt = Date.now(),
  holdDurationMs = null,
  holdUntil = null,
  fadeDurationMs =
    DEFAULT_CRITTER_DEATH_FADE_DURATION_MS,
  fadeUntil = null,
  tokenId = null,
  requestingUserId = null,
  requestId = null
}) {
  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId,
      "sceneId"
    );

  const validCritterId =
    normaliseRequiredIdentifier(
      critterId,
      "critterId"
    );

  const validTypeId =
    normaliseRequiredIdentifier(
      typeId,
      "typeId"
    );

  const validPresetId =
    normaliseRequiredIdentifier(
      presetId,
      "presetId"
    );

  const validVariantId =
    normaliseOptionalIdentifier(
      variantId,
      "variantId"
    );

  const validLifecycle =
    validateLifecycleNumber(
      lifecycle,
      "lifecycle"
    );

  const validDeathX =
    normaliseFiniteNumber(
      deathX,
      "deathX"
    );

  const validDeathY =
    normaliseFiniteNumber(
      deathY,
      "deathY"
    );

  const validDeathFrameIndex =
    normaliseNonNegativeInteger(
      deathFrameIndex,
      "deathFrameIndex"
    );

  const validSquashedAt =
    normaliseTimestamp(
      squashedAt,
      "squashedAt"
    );

  const validHoldUntil =
    resolveHoldUntil({
      squashedAt:
        validSquashedAt,

      holdDurationMs,
      holdUntil
    });

  const validFadeUntil =
    resolveFadeUntil({
      holdUntil:
        validHoldUntil,

      fadeDurationMs,
      fadeUntil
    });

  return Object.freeze({
    sceneId:
      validSceneId,

    critterId:
      validCritterId,

    typeId:
      validTypeId,

    presetId:
      validPresetId,

    variantId:
      validVariantId,

    lifecycle:
      validLifecycle,

    deathX:
      validDeathX,

    deathY:
      validDeathY,

    deathFrameIndex:
      validDeathFrameIndex,

    squashedAt:
      validSquashedAt,

    holdUntil:
      validHoldUntil,

    fadeUntil:
      validFadeUntil,

    tokenId:
      normaliseOptionalIdentifier(
        tokenId,
        "tokenId"
      ),

    requestingUserId:
      normaliseOptionalIdentifier(
        requestingUserId,
        "requestingUserId"
      ),

    requestId:
      normaliseOptionalIdentifier(
        requestId,
        "requestId"
      )
  });
}

/**
 * Validate and copy one received death record.
 *
 * Socket data and Scene-state snapshots should pass through this function
 * before entering local or authoritative runtime Maps.
 *
 * @param {object} deathRecord - Candidate serialised death record.
 * @returns {Readonly<object>} Valid immutable death record.
 */
export function normaliseCritterDeathRecord(
  deathRecord
) {
  if (
    !deathRecord ||
    typeof deathRecord !==
      "object" ||
    Array.isArray(
      deathRecord
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter death record must be an object.`
    );
  }

  return createCritterDeathRecord({
    sceneId:
      deathRecord.sceneId,

    critterId:
      deathRecord.critterId,

    typeId:
      deathRecord.typeId,

    presetId:
      deathRecord.presetId,

    variantId:
      deathRecord.variantId,

    lifecycle:
      deathRecord.lifecycle,

    deathX:
      deathRecord.deathX,

    deathY:
      deathRecord.deathY,

    deathFrameIndex:
      deathRecord.deathFrameIndex,

    squashedAt:
      deathRecord.squashedAt,

    holdUntil:
      deathRecord.holdUntil,

    fadeUntil:
      deathRecord.fadeUntil,

    tokenId:
      deathRecord.tokenId,

    requestingUserId:
      deathRecord.requestingUserId,

    requestId:
      deathRecord.requestId
  });
}

/**
 * Determine the current visual lifecycle state for one death record.
 *
 * A missing record represents a living critter.
 *
 * Once fadeUntil has passed, this function still returns FADING. The caller
 * should use isDeathRecordExpired() to determine that authoritative respawn is
 * due. This prevents a dead critter from becoming locally alive before the GM
 * broadcasts a new lifecycle.
 *
 * @param {object|null} deathRecord - Active death record or null.
 * @param {number} [currentTime=Date.now()] - Current timestamp.
 * @returns {string} One CRITTER_LIFECYCLE_STATES value.
 */
export function getCritterLifecycleState(
  deathRecord,
  currentTime = Date.now()
) {
  if (
    deathRecord === null ||
    deathRecord === undefined
  ) {
    return CRITTER_LIFECYCLE_STATES.ALIVE;
  }

  const validDeathRecord =
    normaliseCritterDeathRecord(
      deathRecord
    );

  const validCurrentTime =
    normaliseTimestamp(
      currentTime,
      "currentTime"
    );

  if (
    validCurrentTime <
    validDeathRecord.holdUntil
  ) {
    return CRITTER_LIFECYCLE_STATES.DEAD_HOLD;
  }

  return CRITTER_LIFECYCLE_STATES.FADING;
}

/**
 * Calculate the current death-opacity multiplier.
 *
 * The returned value is between zero and one:
 *
 * - 1 during the fully visible hold period.
 * - Linearly decreasing during the fade period.
 * - 0 once the fade has expired.
 *
 * This is a multiplier rather than the sprite's final alpha. Rendering should
 * multiply it by the critter's base opacity.
 *
 * @param {object} deathRecord - Active death record.
 * @param {number} [currentTime=Date.now()] - Current timestamp.
 * @returns {number} Opacity multiplier between zero and one.
 */
export function calculateDeathFadeAlpha(
  deathRecord,
  currentTime = Date.now()
) {
  const validDeathRecord =
    normaliseCritterDeathRecord(
      deathRecord
    );

  const validCurrentTime =
    normaliseTimestamp(
      currentTime,
      "currentTime"
    );

  if (
    validCurrentTime <
    validDeathRecord.holdUntil
  ) {
    return 1;
  }

  if (
    validCurrentTime >=
    validDeathRecord.fadeUntil
  ) {
    return 0;
  }

  const fadeDurationMs =
    validDeathRecord.fadeUntil -
    validDeathRecord.holdUntil;

  if (
    fadeDurationMs <= 0
  ) {
    return 0;
  }

  const fadeProgress =
    (
      validCurrentTime -
      validDeathRecord.holdUntil
    ) /
    fadeDurationMs;

  return clamp(
    1 - fadeProgress,
    0,
    1
  );
}

/**
 * Determine whether a death record has completed its fade period.
 *
 * Expiration means that the authoritative GM may create and broadcast the next
 * lifecycle. It does not make the critter locally alive by itself.
 *
 * @param {object} deathRecord - Active death record.
 * @param {number} [currentTime=Date.now()] - Current timestamp.
 * @returns {boolean} True when authoritative respawn is due.
 */
export function isDeathRecordExpired(
  deathRecord,
  currentTime = Date.now()
) {
  const validDeathRecord =
    normaliseCritterDeathRecord(
      deathRecord
    );

  const validCurrentTime =
    normaliseTimestamp(
      currentTime,
      "currentTime"
    );

  return (
    validCurrentTime >=
    validDeathRecord.fadeUntil
  );
}

/**
 * Determine whether a death record belongs to the current critter lifecycle.
 *
 * This check prevents delayed squash confirmations or stale Scene-state
 * snapshots from killing a freshly respawned critter.
 *
 * Invalid values return false instead of throwing because this helper is
 * intended for socket and synchronisation guards.
 *
 * @param {object|null} critter - Local critter runtime state.
 * @param {object|null} deathRecord - Candidate death record.
 * @returns {boolean} True when ID and lifecycle both match.
 */
export function isDeathRecordCurrentForCritter(
  critter,
  deathRecord
) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    !deathRecord ||
    typeof deathRecord !==
      "object"
  ) {
    return false;
  }

  if (
    typeof critter.id !==
      "string" ||
    typeof deathRecord.critterId !==
      "string"
  ) {
    return false;
  }

  const critterLifecycle =
    Number(
      critter.lifecycle ??
      0
    );

  const recordLifecycle =
    Number(
      deathRecord.lifecycle
    );

  return (
    critter.id ===
      deathRecord.critterId &&
    Number.isInteger(
      critterLifecycle
    ) &&
    Number.isInteger(
      recordLifecycle
    ) &&
    critterLifecycle ===
      recordLifecycle
  );
}

/**
 * Apply an authoritative fatal-death record to one local critter state.
 *
 * This function assumes the socket layer has already confirmed that a
 * durability threshold was crossed. It does not inspect or modify squish
 * progress.
 *
 * This function updates generic lifecycle values only. It does not write to a
 * PIXI sprite. The animation and renderer layers remain responsible for
 * applying texture, position, rotation, visibility, and alpha.
 *
 * A stale record returns false without modifying the critter.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} deathRecord - Authoritative death record.
 * @param {number} [currentTime=Date.now()] - Current timestamp.
 * @returns {boolean} True when the record was applied.
 */
export function applyDeathRecordToCritter(
  critter,
  deathRecord,
  currentTime = Date.now()
) {
  validateMutableCritterState(
    critter
  );

  const validDeathRecord =
    normaliseCritterDeathRecord(
      deathRecord
    );

  if (
    !isDeathRecordCurrentForCritter(
      critter,
      validDeathRecord
    )
  ) {
    return false;
  }

  const validCurrentTime =
    normaliseTimestamp(
      currentTime,
      "currentTime"
    );

  critter.deathRecord =
    validDeathRecord;

  critter.lifecycleState =
    getCritterLifecycleState(
      validDeathRecord,
      validCurrentTime
    );

  critter.x =
    validDeathRecord.deathX;

  critter.y =
    validDeathRecord.deathY;

  critter.animationFrame =
    validDeathRecord.deathFrameIndex;

  critter.displayedFrameIndex =
    validDeathRecord.deathFrameIndex;

  critter.deathFadeAlpha =
    calculateDeathFadeAlpha(
      validDeathRecord,
      validCurrentTime
    );

  critter.squashPending =
    false;

  critter.squashable =
    false;

  return true;
}

/**
 * Refresh the derived lifecycle phase and fade multiplier for a dead critter.
 *
 * This is suitable for the animation ticker. It does not replace or
 * revalidate the stored death record on every call.
 *
 * A missing or stale death record returns false.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {number} [currentTime=Date.now()] - Current timestamp.
 * @returns {boolean} True when dead-state values were refreshed.
 */
export function updateCritterDeathState(
  critter,
  currentTime = Date.now()
) {
  validateMutableCritterState(
    critter
  );

  const deathRecord =
    critter.deathRecord;

  if (
    !isDeathRecordCurrentForCritter(
      critter,
      deathRecord
    )
  ) {
    return false;
  }

  const validCurrentTime =
    normaliseTimestamp(
      currentTime,
      "currentTime"
    );

  critter.lifecycleState =
    getCritterLifecycleState(
      deathRecord,
      validCurrentTime
    );

  critter.deathFadeAlpha =
    calculateDeathFadeAlpha(
      deathRecord,
      validCurrentTime
    );

  critter.x =
    deathRecord.deathX;

  critter.y =
    deathRecord.deathY;

  critter.animationFrame =
    deathRecord.deathFrameIndex;

  critter.displayedFrameIndex =
    deathRecord.deathFrameIndex;

  critter.squashPending =
    false;

  critter.squashable =
    false;

  return true;
}

/**
 * Clear generic death state from one critter.
 *
 * This does not increment the lifecycle, clear durability progress, or
 * regenerate species-specific state. respawn.js owns removal of the previous
 * lifecycle's durability record. The caller should apply a validated
 * authoritative respawn record and then call
 * critterType.resetForRespawn().
 *
 * expectedLifecycle prevents an old respawn message from clearing the death
 * state of a newer lifecycle.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {number|null} [expectedLifecycle=null] - Lifecycle expected to die.
 * @returns {boolean} True when death state was cleared.
 */
export function clearCritterDeathState(
  critter,
  expectedLifecycle = null
) {
  validateMutableCritterState(
    critter
  );

  const currentLifecycle =
    validateLifecycleNumber(
      critter.lifecycle ??
      0,
      "critter.lifecycle"
    );

  if (
    expectedLifecycle !==
      null &&
    currentLifecycle !==
      validateLifecycleNumber(
        expectedLifecycle,
        "expectedLifecycle"
      )
  ) {
    return false;
  }

  critter.deathRecord =
    null;

  critter.lifecycleState =
    CRITTER_LIFECYCLE_STATES.ALIVE;

  critter.deathFadeAlpha =
    1;

  critter.squashPending =
    false;

  critter.squashable =
    true;

  return true;
}

/**
 * Create one immutable authoritative respawn record.
 *
 * The new lifecycle must be exactly one greater than the dead lifecycle. This
 * prevents lifecycle gaps and ambiguous ordering.
 *
 * @param {object} options - Respawn-record values.
 * @param {string} options.sceneId - Scene containing the stable slot.
 * @param {string} options.critterId - Stable critter-slot identifier.
 * @param {string} options.typeId - Registered critter-type identifier.
 * @param {string} options.presetId - Preset identifier.
 * @param {number} options.previousLifecycle - Lifecycle being replaced.
 * @param {number|null} [options.lifecycle=null] - New lifecycle number.
 * @param {number} [options.respawnAt=Date.now()] - Authoritative timestamp.
 * @param {string|number} options.respawnSeed - Authoritative fresh seed.
 * @returns {Readonly<object>} Immutable respawn record.
 */
export function createCritterRespawnRecord({
  sceneId,
  critterId,
  typeId,
  presetId,
  previousLifecycle,
  lifecycle = null,
  respawnAt = Date.now(),
  respawnSeed
}) {
  const validPreviousLifecycle =
    validateLifecycleNumber(
      previousLifecycle,
      "previousLifecycle"
    );

  const expectedLifecycle =
    validPreviousLifecycle +
    1;

  const validLifecycle =
    lifecycle === null ||
    lifecycle === undefined
      ? expectedLifecycle
      : validateLifecycleNumber(
          lifecycle,
          "lifecycle"
        );

  if (
    validLifecycle !==
    expectedLifecycle
  ) {
    throw new Error(
      `${MODULE_TITLE} | Respawn lifecycle ${validLifecycle} must follow lifecycle ${validPreviousLifecycle}.`
    );
  }

  return Object.freeze({
    sceneId:
      normaliseRequiredIdentifier(
        sceneId,
        "sceneId"
      ),

    critterId:
      normaliseRequiredIdentifier(
        critterId,
        "critterId"
      ),

    typeId:
      normaliseRequiredIdentifier(
        typeId,
        "typeId"
      ),

    presetId:
      normaliseRequiredIdentifier(
        presetId,
        "presetId"
      ),

    previousLifecycle:
      validPreviousLifecycle,

    lifecycle:
      validLifecycle,

    respawnAt:
      normaliseTimestamp(
        respawnAt,
        "respawnAt"
      ),

    respawnSeed:
      normaliseRequiredSeed(
        respawnSeed
      )
  });
}

/**
 * Validate and copy one received respawn record.
 *
 * @param {object} respawnRecord - Candidate serialised respawn record.
 * @returns {Readonly<object>} Valid immutable respawn record.
 */
export function normaliseCritterRespawnRecord(
  respawnRecord
) {
  if (
    !respawnRecord ||
    typeof respawnRecord !==
      "object" ||
    Array.isArray(
      respawnRecord
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter respawn record must be an object.`
    );
  }

  return createCritterRespawnRecord({
    sceneId:
      respawnRecord.sceneId,

    critterId:
      respawnRecord.critterId,

    typeId:
      respawnRecord.typeId,

    presetId:
      respawnRecord.presetId,

    previousLifecycle:
      respawnRecord.previousLifecycle,

    lifecycle:
      respawnRecord.lifecycle,

    respawnAt:
      respawnRecord.respawnAt,

    respawnSeed:
      respawnRecord.respawnSeed
  });
}

/**
 * Determine whether a respawn record may replace the current local lifecycle.
 *
 * This prevents duplicate or delayed respawn messages from modifying a newer
 * critter.
 *
 * @param {object|null} critter - Local critter runtime state.
 * @param {object|null} respawnRecord - Candidate respawn record.
 * @returns {boolean} True when the record follows the current lifecycle.
 */
export function isRespawnRecordCurrentForCritter(
  critter,
  respawnRecord
) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    !respawnRecord ||
    typeof respawnRecord !==
      "object"
  ) {
    return false;
  }

  const currentLifecycle =
    Number(
      critter.lifecycle ??
      0
    );

  const previousLifecycle =
    Number(
      respawnRecord.previousLifecycle
    );

  const nextLifecycle =
    Number(
      respawnRecord.lifecycle
    );

  return (
    critter.id ===
      respawnRecord.critterId &&
    Number.isInteger(
      currentLifecycle
    ) &&
    Number.isInteger(
      previousLifecycle
    ) &&
    Number.isInteger(
      nextLifecycle
    ) &&
    currentLifecycle ===
      previousLifecycle &&
    nextLifecycle ===
      previousLifecycle + 1
  );
}

/**
 * Prepare one local critter for its type-specific respawn reset.
 *
 * This applies generic authoritative lifecycle values but does not remove
 * runtime durability records or regenerate movement, position, animation
 * phase, scale, or behaviour state. respawn.js must remove the old lifecycle's
 * progress before this function is reached, and the CritterType reset must
 * initialise local squishProgress to zero.
 *
 * After this succeeds, the caller should invoke:
 *
 * critter.critterType.resetForRespawn(critter, context)
 *
 * A stale respawn record returns false without modifying the critter.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} respawnRecord - Authoritative respawn record.
 * @returns {boolean} True when generic respawn state was applied.
 */
export function prepareCritterForRespawn(
  critter,
  respawnRecord
) {
  validateMutableCritterState(
    critter
  );

  const validRespawnRecord =
    normaliseCritterRespawnRecord(
      respawnRecord
    );

  if (
    !isRespawnRecordCurrentForCritter(
      critter,
      validRespawnRecord
    )
  ) {
    return false;
  }

  const cleared =
    clearCritterDeathState(
      critter,
      validRespawnRecord
        .previousLifecycle
    );

  if (!cleared) {
    return false;
  }

  critter.lifecycle =
    validRespawnRecord.lifecycle;

  critter.respawnSeed =
    validRespawnRecord.respawnSeed;

  critter.lifecycleState =
    CRITTER_LIFECYCLE_STATES.ALIVE;

  return true;
}

/**
 * Validate and return a non-negative lifecycle number.
 *
 * Exported so runtime, socket, renderer, and respawn modules use one consistent
 * validation rule.
 *
 * @param {unknown} value - Candidate lifecycle number.
 * @param {string} [contextLabel="lifecycle"] - Error context.
 * @returns {number} Valid non-negative integer.
 */
export function validateLifecycleNumber(
  value,
  contextLabel = "lifecycle"
) {
  return normaliseNonNegativeInteger(
    value,
    contextLabel
  );
}

/** A complete snapshot may skip respawns missed while this client was loading. */
export function prepareCritterForSnapshot(critter, respawnRecord) {
  const record = normaliseCritterRespawnRecord(respawnRecord);
  const current = validateLifecycleNumber(critter?.lifecycle ?? 0, "critter.lifecycle");
  if (!critter || critter.id !== record.critterId || current >= record.lifecycle) return false;
  if (!clearCritterDeathState(critter, current)) return false;
  critter.lifecycle = record.lifecycle;
  critter.respawnSeed = record.respawnSeed;
  critter.lifecycleState = CRITTER_LIFECYCLE_STATES.ALIVE;
  return true;
}

/**
 * Resolve the authoritative hold-end timestamp.
 *
 * @param {object} options - Hold timing values.
 * @returns {number} Valid hold-end timestamp.
 */
function resolveHoldUntil({
  squashedAt,
  holdDurationMs,
  holdUntil
}) {
  if (
    holdUntil !== null &&
    holdUntil !== undefined
  ) {
    const validHoldUntil =
      normaliseTimestamp(
        holdUntil,
        "holdUntil"
      );

    if (
      validHoldUntil <
      squashedAt
    ) {
      throw new Error(
        `${MODULE_TITLE} | holdUntil cannot precede squashedAt.`
      );
    }

    return validHoldUntil;
  }

  if (
    holdDurationMs === null ||
    holdDurationMs === undefined
  ) {
    throw new Error(
      `${MODULE_TITLE} | A death record requires holdDurationMs or holdUntil.`
    );
  }

  const validHoldDurationMs =
    normaliseNonNegativeNumber(
      holdDurationMs,
      "holdDurationMs"
    );

  return (
    squashedAt +
    validHoldDurationMs
  );
}

/**
 * Resolve the authoritative fade-end timestamp.
 *
 * @param {object} options - Fade timing values.
 * @returns {number} Valid fade-end timestamp.
 */
function resolveFadeUntil({
  holdUntil,
  fadeDurationMs,
  fadeUntil
}) {
  if (
    fadeUntil !== null &&
    fadeUntil !== undefined
  ) {
    const validFadeUntil =
      normaliseTimestamp(
        fadeUntil,
        "fadeUntil"
      );

    if (
      validFadeUntil <
      holdUntil
    ) {
      throw new Error(
        `${MODULE_TITLE} | fadeUntil cannot precede holdUntil.`
      );
    }

    return validFadeUntil;
  }

  const validFadeDurationMs =
    normaliseNonNegativeNumber(
      fadeDurationMs,
      "fadeDurationMs"
    );

  return (
    holdUntil +
    validFadeDurationMs
  );
}

/**
 * Validate a mutable local critter runtime state.
 *
 * @param {unknown} critter - Candidate runtime state.
 */
function validateMutableCritterState(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    Array.isArray(
      critter
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A mutable critter runtime state is required.`
    );
  }

  normaliseRequiredIdentifier(
    critter.id,
    "critter.id"
  );

  validateLifecycleNumber(
    critter.lifecycle ??
    0,
    "critter.lifecycle"
  );
}

/**
 * Normalise a required non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Error context.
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

  const normalisedValue =
    value.trim();

  if (
    normalisedValue.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return normalisedValue;
}

/**
 * Normalise an optional string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Error context.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value,
  contextLabel
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  return normaliseRequiredIdentifier(
    value,
    contextLabel
  );
}

/**
 * Normalise a required respawn seed.
 *
 * @param {unknown} value - Candidate seed.
 * @returns {string} Non-empty string seed.
 */
function normaliseRequiredSeed(value) {
  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | respawnSeed must be a string or number.`
    );
  }

  const normalisedSeed =
    String(value).trim();

  if (
    normalisedSeed.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | respawnSeed cannot be empty.`
    );
  }

  return normalisedSeed;
}

/**
 * Normalise a finite world-space number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Error context.
 * @returns {number} Finite number.
 */
function normaliseFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be finite.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative number.
 */
function normaliseNonNegativeNumber(
  value,
  contextLabel
) {
  const numericValue =
    normaliseFiniteNumber(
      value,
      contextLabel
    );

  if (
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be negative.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(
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
 * Normalise a non-negative millisecond timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @param {string} contextLabel - Error context.
 * @returns {number} Valid timestamp.
 */
function normaliseTimestamp(
  value,
  contextLabel
) {
  const numericValue =
    normaliseFiniteNumber(
      value,
      contextLabel
    );

  if (
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be negative.`
    );
  }

  return numericValue;
}

/**
 * Clamp one number to an inclusive range.
 *
 * @param {number} value - Candidate number.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @returns {number} Clamped number.
 */
function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
