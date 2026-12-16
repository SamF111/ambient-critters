// scripts/networking/socketShared.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

/**
 * Shared socket protocol, transport, authority, and validation helpers.
 *
 * Scene Configuration is deliberately absent from this protocol. Preset and
 * intensity changes are stored on the Scene document and propagate through
 * Foundry's normal document-update system. Socket messages synchronise only
 * lifecycle, durability, respawn, statistics, and destructive reset state.
 */

export const SOCKET_CHANNEL =
  `module.${MODULE_ID}`;

/**
 * Protocol version four adds authoritative token-footprint damage metadata to
 * interaction confirmations:
 *
 * - tokenWidth
 * - tokenHeight
 * - baseDamage
 * - damageMultiplier
 * - appliedDamage
 * - authoritative progress and result flags
 *
 * Scene-state recovery uses additional message types with this same envelope;
 * existing interaction payloads and public APIs remain unchanged.
 *
 * These fields are validated structurally by receiving clients but are never
 * recalculated from local TokenDocuments or CritterTypes.
 */
export const SOCKET_PROTOCOL_VERSION =
  4;

const MAXIMUM_TRACKED_MESSAGE_IDS =
  2000;

/**
 * Supported lifecycle and durability socket messages.
 *
 * No Scene Configuration message exists. In particular, preset and intensity
 * changes are never broadcast separately.
 */
export const SOCKET_MESSAGE_TYPES =
  Object.freeze({
    CRITTER_SQUISH_HIT_REQUESTED:
      "critter-squish-hit-requested",

    CRITTER_SQUISH_HIT_CONFIRMED:
      "critter-squish-hit-confirmed",

    SQUASH_CONFIRMED:
      "squash-confirmed",

    SQUASH_REJECTED:
      "squash-rejected",

    CRITTER_RESPAWNED:
      "critter-respawned",

    SCENE_STATE_REQUEST:
      "scene-state-request",

    SCENE_STATE:
      "scene-state",

    SCENE_STATE_RECOVERY_REQUEST:
      "scene-state-recovery-request",

    SCENE_STATE_RECOVERY_RESPONSE:
      "scene-state-recovery-response",

    SQUASHING_RESET:
      "squashing-reset"
  });

export const CRITTER_SQUISH_HIT_CONFIRMED_HOOK =
  `${MODULE_ID}.critterSquishHitConfirmed`;

export const SQUASH_CONFIRMED_HOOK =
  `${MODULE_ID}.squashConfirmed`;

export const SQUASH_REJECTED_HOOK =
  `${MODULE_ID}.squashRejected`;

export const CRITTER_RESPAWN_CONFIRMED_HOOK =
  `${MODULE_ID}.critterRespawnConfirmed`;

export const SQUASHING_SCENE_STATE_HOOK =
  `${MODULE_ID}.squashingSceneState`;

export const SQUASHING_RESET_RECEIVED_HOOK =
  `${MODULE_ID}.squashingResetReceived`;

let socketTransportRegistered =
  false;

let localMessageSequence =
  1;

const processedMessageIds =
  new Set();

const processedMessageIdQueue =
  [];

const socketMessageHandlers =
  new Map();

/**
 * Register the module socket channel and the complete message-handler map.
 *
 * Registration is idempotent. The façade in networking/socket.js constructs
 * the handler map so transport code does not depend on interaction, respawn,
 * Scene-state, statistics, or reset modules.
 *
 * @param {Readonly<Record<string, Function>>} handlers
 *   Message handlers keyed by SOCKET_MESSAGE_TYPES value.
 * @returns {boolean} True when registration occurred.
 */
export function registerSocketTransport(
  handlers
) {
  if (socketTransportRegistered) {
    return false;
  }

  const socket =
    globalThis.game?.socket;

  if (
    !socket ||
    typeof socket.on !==
      "function" ||
    typeof socket.emit !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry's game socket is unavailable.`
    );
  }

  if (
    !handlers ||
    typeof handlers !==
      "object" ||
    Array.isArray(
      handlers
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A socket message-handler map is required.`
    );
  }

  socketMessageHandlers.clear();

  for (
    const [
      messageType,
      handler
    ] of Object.entries(
      handlers
    )
  ) {
    if (
      !Object.values(
        SOCKET_MESSAGE_TYPES
      ).includes(
        messageType
      ) ||
      typeof handler !==
        "function"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | Invalid socket handler for message type "${String(messageType)}".`
      );
    }

    socketMessageHandlers.set(
      messageType,
      handler
    );
  }

  socketTransportRegistered =
    true;

  socket.on(
    SOCKET_CHANNEL,
    handleSocketMessage
  );

  return true;
}

/**
 * Handle one message received from Foundry's module socket.
 *
 * @param {unknown} message - Candidate socket message.
 */
function handleSocketMessage(
  message
) {
  dispatchSocketMessage(
    message
  );
}

/**
 * Validate, deduplicate, and dispatch one socket message.
 *
 * The authoritative GM uses this function to apply its own outgoing messages
 * locally before emitting them. Message-ID tracking prevents an echoed message
 * from being applied twice.
 *
 * @param {unknown} message - Candidate socket message.
 * @returns {boolean} True when a registered handler was invoked.
 */
export function dispatchSocketMessage(
  message
) {
  if (!isValidSocketMessage(message)) {
    return false;
  }

  if (
    !rememberMessageId(
      message.messageId
    )
  ) {
    return false;
  }

  const handler =
    socketMessageHandlers.get(
      message.type
    );

  if (
    typeof handler !==
      "function"
  ) {
    return false;
  }

  handler(
    message
  );

  return true;
}

/**
 * Return one embedded token document from a Scene.
 *
 * @param {object} scene - Foundry Scene document.
 * @param {string} tokenId - Embedded token ID.
 * @returns {object|null} Token document or null.
 */
export function getTokenDocument(
  scene,
  tokenId
) {
  const validTokenId =
    normaliseRequiredIdentifier(
      tokenId
    );

  if (!validTokenId) {
    return null;
  }

  const tokens =
    scene?.tokens;

  if (
    typeof tokens?.get ===
      "function"
  ) {
    return tokens.get(
      validTokenId
    ) ??
    null;
  }

  if (
    Array.isArray(
      tokens?.contents
    )
  ) {
    return tokens.contents.find(
      (token) =>
        token?.id ===
        validTokenId
    ) ??
    null;
  }

  return null;
}

/**
 * Resolve authoritative token and actor display names.
 *
 * Client-supplied names are never trusted for milestone or statistics output.
 *
 * @param {object} scene - Foundry Scene document.
 * @param {string} tokenId - Embedded token ID.
 * @returns {{tokenName: string|null, actorName: string|null}} Display names.
 */
export function resolveTokenMetadata(
  scene,
  tokenId
) {
  const token =
    getTokenDocument(
      scene,
      tokenId
    );

  if (!token) {
    return {
      tokenName: null,
      actorName: null
    };
  }

  const tokenName =
    normaliseOptionalIdentifier(
      token.name
    );

  const actorName =
    normaliseOptionalIdentifier(
      token.actor?.name
    ) ??
    normaliseOptionalIdentifier(
      globalThis.game
        ?.actors
        ?.get?.(
          token.actorId
        )
        ?.name
    );

  return {
    tokenName,
    actorName
  };
}

/**
 * Create one socket-message envelope.
 *
 * @param {string} type - Supported message type.
 * @param {object} payload - Message-specific plain data.
 * @returns {object} Socket message.
 */
export function createSocketMessage(
  type,
  payload
) {
  const currentUserId =
    getCurrentUserId();

  if (!currentUserId) {
    throw new Error(
      `${MODULE_TITLE} | A socket message cannot be created without a current user.`
    );
  }

  return {
    protocolVersion:
      SOCKET_PROTOCOL_VERSION,

    type,

    messageId:
      createUniqueMessageId(
        type
      ),

    senderUserId:
      currentUserId,

    sentAt:
      Date.now(),

    payload
  };
}

/**
 * Emit one message through the module socket channel.
 *
 * @param {object} message - Valid socket message.
 */
export function emitSocketMessage(message) {
  const socket =
    globalThis.game?.socket;

  if (
    !socket ||
    typeof socket.emit !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry's game socket is unavailable.`
    );
  }

  socket.emit(
    SOCKET_CHANNEL,
    message
  );
}

/**
 * Validate the common socket-message envelope.
 *
 * @param {unknown} message - Candidate message.
 * @returns {boolean} True when valid.
 */
export function isValidSocketMessage(message) {
  if (
    !message ||
    typeof message !==
      "object" ||
    Array.isArray(
      message
    )
  ) {
    return false;
  }

  if (
    message.protocolVersion !==
    SOCKET_PROTOCOL_VERSION
  ) {
    return false;
  }

  if (
    !Object.values(
      SOCKET_MESSAGE_TYPES
    ).includes(
      message.type
    )
  ) {
    return false;
  }

  const messageId =
    normaliseRequiredIdentifier(
      message.messageId
    );

  const senderUserId =
    normaliseRequiredIdentifier(
      message.senderUserId
    );

  if (
    !messageId ||
    !senderUserId ||
    !doesUserExist(
      senderUserId
    ) ||
    !message.payload ||
    typeof message.payload !==
      "object" ||
    Array.isArray(
      message.payload
    )
  ) {
    return false;
  }

  return true;
}

/**
 * Check whether a message claims the currently elected active GM as sender.
 * This payload field supports cooperative synchronization; it is not transport-
 * authenticated identity and must not authorize privileged document writes.
 *
 * @param {object} message - Valid socket message.
 * @returns {boolean} True when the payload identifies the elected authority.
 */
export function isMessageFromAuthoritativeGM(
  message
) {
  const authoritativeGM =
    getAuthoritativeActiveGM();

  return Boolean(
    authoritativeGM &&
    message?.senderUserId ===
      authoritativeGM.id
  );
}

/**
 * Remember one message ID and reject duplicates.
 *
 * @param {string} messageId - Message identifier.
 * @returns {boolean} True when newly remembered.
 */
function rememberMessageId(messageId) {
  if (
    processedMessageIds.has(
      messageId
    )
  ) {
    return false;
  }

  processedMessageIds.add(
    messageId
  );

  processedMessageIdQueue.push(
    messageId
  );

  while (
    processedMessageIdQueue.length >
    MAXIMUM_TRACKED_MESSAGE_IDS
  ) {
    const oldestMessageId =
      processedMessageIdQueue.shift();

    if (oldestMessageId) {
      processedMessageIds.delete(
        oldestMessageId
      );
    }
  }

  return true;
}

/**
 * Create a unique transport-message ID.
 *
 * @param {string} type - Message type.
 * @returns {string} Unique message identifier.
 */
export function createUniqueMessageId(type) {
  const randomUUID =
    globalThis.crypto
      ?.randomUUID;

  if (
    typeof randomUUID ===
      "function"
  ) {
    try {
      return (
        `${MODULE_ID}:${type}:` +
        randomUUID.call(
          globalThis.crypto
        )
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "socket.message-id-random-uuid-failed",
        severity:
          "warn",
        message:
          "crypto.randomUUID() could not create a socket message ID.",
        context: {
          messageType:
            String(
              type
            )
        },
        nextAction:
          "Check the browser crypto implementation if socket message ID fallbacks are reported repeatedly.",
        error
      });
    }
  }

  const sequence =
    localMessageSequence;

  localMessageSequence +=
    1;

  return [
    MODULE_ID,
    type,
    getCurrentUserId() ??
      "unknown-user",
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

/**
 * Return the deterministically elected active GM.
 *
 * @returns {object|null} Active GM User document or null.
 */
export function getAuthoritativeActiveGM() {
  const activeGMs =
    getWorldUsers()
      .filter(
        (user) =>
          user?.isGM ===
            true &&
          user?.active ===
            true &&
          typeof user.id ===
            "string"
      )
      .sort(
        (
          firstUser,
          secondUser
        ) =>
          firstUser.id.localeCompare(
            secondUser.id
          )
      );

  return activeGMs[0] ??
    null;
}

/**
 * Determine whether the current user is the elected active GM.
 *
 * @returns {boolean} True when authoritative.
 */
export function isAuthoritativeActiveGM() {
  const authoritativeGM =
    getAuthoritativeActiveGM();

  const currentUserId =
    getCurrentUserId();

  return Boolean(
    authoritativeGM &&
    currentUserId &&
    authoritativeGM.id ===
      currentUserId
  );
}

/**
 * Return Foundry users as a plain array.
 *
 * @returns {object[]} User documents.
 */
export function getWorldUsers() {
  const users =
    globalThis.game?.users;

  if (
    Array.isArray(
      users?.contents
    )
  ) {
    return users.contents;
  }

  if (
    typeof users?.values ===
      "function"
  ) {
    return Array.from(
      users.values()
    );
  }

  if (
    users &&
    Symbol.iterator in
      Object(users)
  ) {
    return Array.from(
      users
    );
  }

  return [];
}

/**
 * Return the current user ID.
 *
 * @returns {string|null} User ID.
 */
export function getCurrentUserId() {
  return normaliseRequiredIdentifier(
    globalThis.game?.user?.id
  );
}

/**
 * Return the active Scene ID.
 *
 * @returns {string|null} Scene ID.
 */
export function getCurrentSceneId() {
  return normaliseRequiredIdentifier(
    globalThis.canvas?.scene?.id
  );
}

/**
 * Return one Scene document by ID.
 *
 * @param {string} sceneId - Scene identifier.
 * @returns {object|null} Scene document or null.
 */
export function getSceneById(sceneId) {
  const scenes =
    globalThis.game?.scenes;

  if (
    typeof scenes?.get ===
      "function"
  ) {
    return scenes.get(
      sceneId
    ) ??
    null;
  }

  return (
    getCurrentSceneId() ===
      sceneId
      ? globalThis.canvas?.scene ??
        null
      : null
  );
}

/**
 * Determine whether one user exists.
 *
 * @param {string} userId - User identifier.
 * @returns {boolean} True when present.
 */
export function doesUserExist(userId) {
  const users =
    globalThis.game?.users;

  if (
    typeof users?.get ===
      "function"
  ) {
    return Boolean(
      users.get(
        userId
      )
    );
  }

  return getWorldUsers().some(
    (user) =>
      user?.id ===
      userId
  );
}

/**
 * Determine whether one token exists in a Scene.
 *
 * @param {object} scene - Scene document.
 * @param {string} tokenId - Token identifier.
 * @returns {boolean} True when present.
 */
export function doesTokenExist(
  scene,
  tokenId
) {
  return Boolean(
    getTokenDocument(
      scene,
      tokenId
    )
  );
}

/**
 * Find one locally rendered stable critter slot.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @returns {object|null} Local critter state or null.
 */
export function findLocallyRenderedCritter(
  sceneId,
  critterId
) {
  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId
    );

  const validCritterId =
    normaliseRequiredIdentifier(
      critterId
    );

  if (
    !validSceneId ||
    !validCritterId
  ) {
    return null;
  }

  const currentRuntime =
    getAmbientCrittersRuntime();

  if (
    !currentRuntime ||
    currentRuntime.sceneId !==
      validSceneId ||
    !Array.isArray(
      currentRuntime.critters
    )
  ) {
    return null;
  }

  return (
    currentRuntime.critters.find(
      (critter) =>
        critter?.id ===
        validCritterId
    ) ??
    null
  );
}

/**
 * Normalise a required identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseRequiredIdentifier(value) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return (
    trimmedValue.length >
      0
      ? trimmedValue
      : null
  );
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseOptionalIdentifier(value) {
  return normaliseRequiredIdentifier(
    value
  );
}

/**
 * Normalise a finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Finite number or null.
 */
export function normaliseFiniteNumberOrNull(value) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    (
      typeof value ===
        "string" &&
      value.trim().length ===
        0
    )
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * Normalise a positive finite number.
 *
 * This is suitable for authoritative TokenDocument dimensions and footprint
 * multipliers, which may legitimately be fractional.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Positive finite number or null.
 */
export function normalisePositiveFiniteNumberOrNull(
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
 * Normalise a required Boolean without coercion.
 *
 * Socket result flags must be actual Booleans. Strings such as "false" are
 * rejected rather than treated as truthy values.
 *
 * @param {unknown} value - Candidate Boolean.
 * @returns {boolean|null} Boolean or null.
 */
export function normaliseRequiredBooleanOrNull(
  value
) {
  return typeof value ===
    "boolean"
    ? value
    : null;
}

/**
 * Normalise a positive integer.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Positive integer or null.
 */
export function normalisePositiveIntegerOrNull(
  value
) {
  const numericValue =
    normaliseFiniteNumberOrNull(
      value
    );

  if (
    numericValue ===
      null ||
    !Number.isSafeInteger(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    return null;
  }

  return numericValue;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Non-negative integer or null.
 */
export function normaliseNonNegativeIntegerOrNull(
  value
) {
  const numericValue =
    normaliseFiniteNumberOrNull(
      value
    );

  if (
    numericValue ===
      null ||
    !Number.isSafeInteger(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    return null;
  }

  return numericValue;
}

/**
 * Normalise the authoritative squish-result fields.
 *
 * This helper validates transport shape and safe numeric ranges only. It does
 * not recalculate:
 *
 * - damageMultiplier from tokenWidth and tokenHeight
 * - appliedDamage from baseDamage and damageMultiplier
 * - progress from previousProgress and appliedDamage
 * - progressChanged
 * - immunity
 * - fatality
 *
 * Those results belong to the elected authoritative GM. Receiving clients may
 * reject malformed or internally impossible ranges, but must not replace the
 * transmitted result with a locally derived one.
 *
 * @param {unknown} payload - Candidate socket payload or field collection.
 * @returns {Readonly<object>|null} Frozen normalised fields or null.
 */
export function normaliseAuthoritativeSquishResultFields(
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
    return null;
  }

  const tokenWidth =
    normalisePositiveFiniteNumberOrNull(
      payload.tokenWidth
    );

  const tokenHeight =
    normalisePositiveFiniteNumberOrNull(
      payload.tokenHeight
    );

  const baseDamage =
    normaliseNonNegativeIntegerOrNull(
      payload.baseDamage
    );

  const damageMultiplier =
    normalisePositiveFiniteNumberOrNull(
      payload.damageMultiplier
    );

  const appliedDamage =
    normaliseNonNegativeIntegerOrNull(
      payload.appliedDamage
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

  const progressChanged =
    normaliseRequiredBooleanOrNull(
      payload.progressChanged
    );

  const immune =
    normaliseRequiredBooleanOrNull(
      payload.immune
    );

  const fatal =
    normaliseRequiredBooleanOrNull(
      payload.fatal
    );

  if (
    tokenWidth ===
      null ||
    tokenHeight ===
      null ||
    baseDamage ===
      null ||
    damageMultiplier ===
      null ||
    appliedDamage ===
      null ||
    previousProgress ===
      null ||
    progress ===
      null ||
    threshold ===
      null ||
    progressChanged ===
      null ||
    immune ===
      null ||
    fatal ===
      null
  ) {
    return null;
  }

  /**
   * These are range checks, not recalculation. Progress cannot move backwards
   * or exceed the transmitted positive threshold.
   */
  if (
    previousProgress >
      threshold ||
    progress >
      threshold ||
    progress <
      previousProgress
  ) {
    return null;
  }

  return Object.freeze({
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
    fatal
  });
}

/**
 * Normalise a non-negative integer with zero fallback.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Safe non-negative integer.
 */
export function normaliseNonNegativeInteger(value) {
  return (
    normaliseNonNegativeIntegerOrNull(
      value
    ) ??
    0
  );
}

/**
 * Normalise a timestamp, falling back to now.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Safe timestamp.
 */
export function normaliseTimestamp(value) {
  const numericValue =
    Number(value);

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return Date.now();
}

/**
 * Normalise a nullable timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
export function normaliseNullableTimestamp(value) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(value);

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
      ? numericValue
      : null
  );
}

