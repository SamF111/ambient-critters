// scripts/records/squashingMilestones.js

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getCritterType
} from "../critters/registry/critterTypeRegistry.js";

import {
  detectAndRecordAuthoritativePersonalSquashMilestones
} from "./squashingStatistics.js";

import {
  shouldSuppressNpcSquashStatistics
} from "../config/moduleSettings.js";

import {
  SQUASH_CONFIRMED_HOOK
} from "../networking/socketController.js";

/**
 * Personal fatal-squash milestones for one token and critter type.
 *
 * The first fatal squash is deliberately a type milestone rather than an
 * all-critter milestone, allowing messages such as:
 *
 *     Kara has squashed their first ant.
 */
export const PERSONAL_CRITTER_TYPE_MILESTONES =
  Object.freeze([
    1,
    10,
    25,
    50,
    100,
    250,
    500,
    1000
  ]);

/**
 * Personal fatal-squash milestones across every critter type.
 */
export const PERSONAL_ALL_CRITTER_MILESTONES =
  Object.freeze([
    10,
    25,
    50,
    100,
    250,
    500,
    1000,
    2500,
    5000
  ]);

/**
 * Actor and token-type identifiers that are treated as NPC-like for
 * player-facing personal milestone announcements.
 *
 * The milestone layer is intentionally conservative: when NPC statistics are
 * suppressed, obvious NPC-like actors and unowned actor-less tokens should not
 * emit public milestone hooks.
 */
const NPC_ACTOR_TYPE_IDENTIFIERS =
  Object.freeze([
    "npc",
    "monster",
    "creature",
    "vehicle",
    "hazard",
    "loot",
    "group"
  ]);

/**
 * Hook emitted after personal milestone state has been recorded.
 *
 * The immutable payload contains milestone data only. UI modules decide
 * whether and how that data is presented.
 */
export const PERSONAL_SQUASH_MILESTONE_REACHED_HOOK =
  `${MODULE_ID}.personalSquashMilestoneReached`;

/**
 * Prevent duplicate Foundry hook registration.
 */
let milestoneHooksRegistered =
  false;

/**
 * Register fatal-only personal milestone detection.
 *
 * This module listens only to SQUASH_CONFIRMED_HOOK. Consequently:
 *
 * - Nonfatal damaging interactions are excluded.
 * - Zero-damage interactions are excluded.
 * - Respawns are excluded.
 * - Duplicate confirmations are excluded through wasAlreadyKnown and the
 *   reached-milestone Sets.
 *
 * Milestones are always recorded before the immutable milestone-data hook is
 * emitted. This statistics module contains no chat rendering or HTML.
 *
 * Registration is idempotent.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerMilestoneHooks() {
  if (milestoneHooksRegistered) {
    return false;
  }

  const hooks =
    globalThis.Hooks;

  if (
    !hooks ||
    typeof hooks.on !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry Hooks are unavailable during milestone registration.`
    );
  }

  milestoneHooksRegistered =
    true;

  hooks.on(
    SQUASH_CONFIRMED_HOOK,
    handleFatalSquashConfirmed
  );

  console.log(
    `${MODULE_ID} | Personal squash milestone hooks registered.`
  );

  return true;
}

/**
 * Process one fatal squash confirmation after statistics have been incremented.
 *
 * Milestone state is recorded synchronously before the immutable
 * milestone-data hook is emitted.
 *
 * @param {object} confirmation - Fatal squash confirmation metadata.
 */
function handleFatalSquashConfirmed(
  confirmation
) {
  if (!isAuthoritativeActiveGM()) {
    return;
  }

  if (
    confirmation?.wasAlreadyKnown ===
      true
  ) {
    return;
  }

  if (
    confirmation?.fatal !==
      true
  ) {
    return;
  }

  try {
    if (
      shouldSuppressPlayerFacingMilestoneForConfirmation(
        confirmation
      )
    ) {
      return;
    }

    const milestone =
      detectAndRecordPersonalMilestones(
        confirmation
      );

    if (!milestone) {
      return;
    }

    logMilestoneDebugInformation(
      milestone
    );

    globalThis.Hooks?.callAll?.(
      PERSONAL_SQUASH_MILESTONE_REACHED_HOOK,
      milestone
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "records.personal-milestone-processing-failed",
      severity:
        "error",
      message:
        "Personal squash milestone processing failed.",
      context: {
        sceneId:
          confirmation?.sceneId ?? null,
        tokenId:
          confirmation?.tokenId ?? null,
        typeId:
          confirmation?.typeId ?? null,
        lifecycle:
          confirmation?.lifecycle ?? null
      },
      nextAction:
        "Inspect the fatal squash confirmation and authoritative statistics state; milestone chat may be skipped for this event.",
      error
    });
  }
}

/**
 * Determine whether one fatal squash should be suppressed before milestone
 * state is recorded or a player-facing milestone hook is emitted.
 *
 * This guard exists in the milestone path because personal milestone chat is a
 * live reporting path, separate from the manual statistics report snapshot.
 * When NPC squash statistics are suppressed, NPC-like actors, unowned actors,
 * and actor-less tokens must not create public "first squash" style messages.
 *
 * @param {object} confirmation - Fatal squash confirmation metadata.
 * @returns {boolean} True when the milestone hook should not be emitted.
 */
function shouldSuppressPlayerFacingMilestoneForConfirmation(
  confirmation
) {
  if (
    shouldSuppressNpcSquashStatistics() !==
      true
  ) {
    return false;
  }

  const actor =
    resolveMilestoneActor(
      confirmation
    );

  if (
    isNpcLikeMilestoneActor(
      actor,
      confirmation
    )
  ) {
    return true;
  }

  if (!actor) {
    return true;
  }

  return !hasNonGmOwner(
    actor
  );
}

/**
 * Resolve the actor responsible for one milestone source token.
 *
 * Resolution prefers the current TokenDocument actor because it reflects
 * synthetic-token ownership and actor type most accurately. Actor metadata on
 * the confirmation is used only as a fallback when the token cannot be found.
 *
 * @param {object} confirmation - Fatal squash confirmation metadata.
 * @returns {object|null} Actor-like object or null.
 */
function resolveMilestoneActor(
  confirmation
) {
  const sceneId =
    normaliseOptionalText(
      confirmation?.sceneId
    );

  const tokenId =
    normaliseOptionalText(
      confirmation?.tokenId
    );

  const scene =
    sceneId
      ? getSceneById(
          sceneId
        )
      : null;

  const token =
    scene &&
    tokenId
      ? getTokenDocument(
          scene,
          tokenId
        )
      : null;

  const tokenActor =
    token?.actor ??
    token?.baseActor ??
    token?.document?.actor ??
    null;

  if (
    tokenActor &&
    typeof tokenActor ===
      "object"
  ) {
    return tokenActor;
  }

  const actorId =
    normaliseOptionalText(
      confirmation?.actorId
    );

  if (!actorId) {
    return null;
  }

  return getActorById(
    actorId
  );
}

/**
 * Determine whether one milestone source actor is NPC-like.
 *
 * @param {object|null} actor - Actor-like object.
 * @param {object} confirmation - Fatal squash confirmation metadata.
 * @returns {boolean} True when the source should be treated as NPC-like.
 */
function isNpcLikeMilestoneActor(
  actor,
  confirmation
) {
  const candidateTypes = [
    actor?.type,
    actor?.documentName,
    actor?.constructor?.name,
    confirmation?.actorType,
    confirmation?.tokenType,
    confirmation?.sourceActorType,
    confirmation?.sourceTokenType
  ];

  return candidateTypes.some(
    (
      candidateType
    ) =>
      isNpcLikeActorTypeIdentifier(
        candidateType
      )
  );
}

/**
 * Determine whether an actor-like object has at least one non-GM owner.
 *
 * @param {object} actor - Actor-like object.
 * @returns {boolean} True when a player owns the actor.
 */
function hasNonGmOwner(
  actor
) {
  if (
    actor?.hasPlayerOwner ===
      true
  ) {
    return true;
  }

  const users =
    getWorldUsers()
      .filter(
        (
          user
        ) =>
          user?.isGM !==
            true
      );

  for (
    const user of
    users
  ) {
    if (
      userHasOwnerPermission(
        actor,
        user
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Determine whether one user has owner-level permission for an actor.
 *
 * @param {object} actor - Actor-like object.
 * @param {object} user - Foundry user document.
 * @returns {boolean} True when owner-level permission is present.
 */
function userHasOwnerPermission(
  actor,
  user
) {
  if (
    !user ||
    typeof user.id !==
      "string"
  ) {
    return false;
  }

  if (
    typeof actor?.testUserPermission ===
      "function"
  ) {
    try {
      if (
        actor.testUserPermission(
          user,
          "OWNER"
        ) ===
          true
      ) {
        return true;
      }
    } catch (error) {
      /**
       * Fall back to direct ownership maps below. Some mocked or migrated
       * actor-like objects may expose testUserPermission without supporting the
       * current Foundry signature.
       */
    }
  }

  const ownership =
    actor?.ownership ??
    actor?.permission ??
    null;

  if (
    !ownership ||
    typeof ownership !==
      "object"
  ) {
    return false;
  }

  const userLevel =
    Number(
      ownership[
        user.id
      ]
    );

  const defaultLevel =
    Number(
      ownership.default
    );

  return isOwnerPermissionLevel(
    userLevel
  ) ||
    isOwnerPermissionLevel(
      defaultLevel
    );
}

/**
 * Determine whether one permission level is owner-level.
 *
 * @param {unknown} value - Candidate Foundry ownership level.
 * @returns {boolean} True when owner-level.
 */
function isOwnerPermissionLevel(
  value
) {
  const numericValue =
    Number(
      value
    );

  const ownerLevel =
    Number(
      globalThis.CONST
        ?.DOCUMENT_OWNERSHIP_LEVELS
        ?.OWNER ??
      3
    );

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      ownerLevel
  );
}

/**
 * Return an Actor document by stable ID.
 *
 * @param {string} actorId - Actor identifier.
 * @returns {object|null} Actor document or null.
 */
function getActorById(
  actorId
) {
  const actors =
    globalThis.game?.actors;

  if (
    typeof actors?.get ===
      "function"
  ) {
    return actors.get(
      actorId
    ) ??
    null;
  }

  if (
    Array.isArray(
      actors?.contents
    )
  ) {
    return (
      actors.contents.find(
        (
          actor
        ) =>
          actor?.id ===
            actorId
      ) ??
      null
    );
  }

  return null;
}

/**
 * Determine whether an actor type identifier is NPC-like.
 *
 * @param {unknown} identifier - Candidate actor type.
 * @returns {boolean} True when NPC-like.
 */
function isNpcLikeActorTypeIdentifier(
  identifier
) {
  const normalisedIdentifier =
    normaliseOptionalText(
      identifier
    );

  if (!normalisedIdentifier) {
    return false;
  }

  return NPC_ACTOR_TYPE_IDENTIFIERS.includes(
    normalisedIdentifier.toLowerCase()
  );
}

/**
 * Detect milestones reached by one already-counted fatal interaction.
 *
 * Runtime statistics are read after socket.js has incremented:
 *
 * - byToken using "sceneId:tokenId".
 * - byTokenType using "sceneId:tokenId:typeId".
 *
 * Reached milestone keys are written before this function returns. This
 * prevents a duplicate hook or rapid subsequent squash from emitting the same
 * milestone twice.
 *
 * @param {object} confirmation - Fatal squash confirmation.
 * @returns {Readonly<object>|null} Recorded milestone data or null.
 */
function detectAndRecordPersonalMilestones(
  confirmation
) {
  const sceneId =
    requireIdentifier(
      confirmation?.sceneId,
      "Scene"
    );

  const tokenId =
    requireIdentifier(
      confirmation?.tokenId,
      "Token"
    );

  const typeId =
    requireIdentifier(
      confirmation?.typeId,
      "Critter type"
    );

  const lifecycle =
    normaliseNonNegativeInteger(
      confirmation?.lifecycle,
      "Lifecycle"
    );

  const milestoneState =
    detectAndRecordAuthoritativePersonalSquashMilestones({
      sceneId,
      tokenId,
      typeId,
      allCritterMilestones:
        PERSONAL_ALL_CRITTER_MILESTONES,
      critterTypeMilestones:
        PERSONAL_CRITTER_TYPE_MILESTONES
    });

  if (!milestoneState) {
    return null;
  }

  const {
    tokenKey,
    tokenTypeKey,
    allCritterCount,
    typeCount,
    allCritterMilestone,
    typeMilestone,
    allCritterMilestoneKey,
    typeMilestoneKey,
    reachedAllCritterMilestone,
    reachedTypeMilestone
  } =
    milestoneState;

  const tokenName =
    resolveTokenDisplayName({
      tokenKey,
      confirmation
    });

  const {typeLabel, typePluralLabel} =
    resolveCritterTypeLabels(
      typeId
    );

  return deepFreeze({
    sceneId,
    tokenId,
    typeId,
    lifecycle,

    tokenKey,
    tokenTypeKey,

    tokenName,
    typeLabel,
    typePluralLabel,

    allCritterCount,
    typeCount,

    allCritterMilestone:
      reachedAllCritterMilestone
        ? allCritterMilestone
        : null,

    typeMilestone:
      reachedTypeMilestone
        ? typeMilestone
        : null,

    allCritterMilestoneKey:
      reachedAllCritterMilestone
        ? allCritterMilestoneKey
        : null,

    typeMilestoneKey:
      reachedTypeMilestone
        ? typeMilestoneKey
        : null,

    reachedAt:
      normaliseTimestamp(
        confirmation?.confirmedAt
      )
  });
}

/**
 * Resolve the token name represented by one Scene-qualified statistics key.
 *
 * Resolution order:
 *
 * 1. Current TokenDocument name from the key's Scene and token IDs.
 * 2. Token name stored in fatal confirmation metadata.
 * 3. Actor name stored in fatal confirmation metadata.
 * 4. "Unknown Token".
 *
 * @param {object} options - Name-resolution values.
 * @param {string} options.tokenKey - "sceneId:tokenId" statistics key.
 * @param {object} options.confirmation - Fatal confirmation metadata.
 * @returns {string} Public token display name.
 */
function resolveTokenDisplayName({
  tokenKey,
  confirmation
}) {
  const {
    sceneId,
    tokenId
  } =
    parseTokenStatisticsKey(
      tokenKey
    );

  const scene =
    getSceneById(
      sceneId
    );

  const token =
    getTokenDocument(
      scene,
      tokenId
    );

  return (
    normaliseOptionalText(
      token?.name
    ) ??
    normaliseOptionalText(
      confirmation?.tokenName
    ) ??
    normaliseOptionalText(
      confirmation?.actorName
    ) ??
    "Unknown Token"
  );
}

/**
 * Resolve milestone noun forms separately from the registry's picker caption.
 *
 * Optional singular/plural metadata supplies grammatical nouns. Types without
 * it retain their configured-label/type-ID fallback; the UI keeps its legacy
 * plural fallback when no explicit plural is provided.
 *
 * @param {string} typeId - Registered critter type ID.
 * @returns {object} Singular noun and optional explicit plural.
 */
function resolveCritterTypeLabels(
  typeId
) {
  let critterType =
    null;

  try {
    critterType =
      getCritterType(
        typeId
      );
  } catch (error) {
    reportDiagnostic({
      code:
        "records.personal-milestone-type-resolution-failed",
      severity:
        "warn",
      message:
        `Critter type "${typeId}" could not be resolved while formatting a milestone.`,
      context: {
        typeId
      },
      nextAction:
        "Check the critter type registry; milestone formatting will fall back to the type ID.",
      error
    });
  }

  const configuredLabel =
    normaliseOptionalText(
      critterType?.configuration?.singularTypeLabel
    ) ??
    normaliseOptionalText(
      critterType
        ?.configuration
        ?.typeLabel
    ) ??
    normaliseOptionalText(
      critterType
        ?.configuration
        ?.label
    ) ??
    normaliseOptionalText(
      critterType?.label
    );

  const fallbackLabel =
    humaniseIdentifier(
      typeId
    );

  return {
    typeLabel: (configuredLabel ?? fallbackLabel).toLocaleLowerCase(),
    typePluralLabel: normaliseOptionalText(
      critterType?.configuration?.pluralTypeLabel
    )?.toLocaleLowerCase() ?? null
  };
}

/**
 * Parse a Scene-qualified token statistics key.
 *
 * Foundry IDs do not contain colons, so the two-part key is unambiguous.
 *
 * @param {string} tokenKey - "sceneId:tokenId" key.
 * @returns {{sceneId: string, tokenId: string}} Parsed identifiers.
 */
function parseTokenStatisticsKey(
  tokenKey
) {
  const separatorIndex =
    tokenKey.indexOf(
      ":"
    );

  if (
    separatorIndex <=
      0 ||
    separatorIndex ===
      tokenKey.length -
      1
  ) {
    throw new Error(
      `${MODULE_TITLE} | Invalid Scene-qualified token statistics key "${tokenKey}".`
    );
  }

  return {
    sceneId:
      requireIdentifier(
        tokenKey.slice(
          0,
          separatorIndex
        ),
        "Scene"
      ),

    tokenId:
      requireIdentifier(
        tokenKey.slice(
          separatorIndex +
          1
        ),
        "Token"
      )
  };
}

/**
 * Return one Scene document by stable ID.
 *
 * @param {string} sceneId - Scene identifier.
 * @returns {object|null} Scene document or null.
 */
function getSceneById(
  sceneId
) {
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
    globalThis.canvas?.scene?.id ===
      sceneId
      ? globalThis.canvas.scene
      : null
  );
}

/**
 * Return one embedded TokenDocument from a Scene.
 *
 * @param {object|null} scene - Scene document.
 * @param {string} tokenId - Token identifier.
 * @returns {object|null} TokenDocument or null.
 */
function getTokenDocument(
  scene,
  tokenId
) {
  const tokens =
    scene?.tokens;

  if (
    typeof tokens?.get ===
      "function"
  ) {
    return tokens.get(
      tokenId
    ) ??
    null;
  }

  if (
    Array.isArray(
      tokens?.contents
    )
  ) {
    return (
      tokens.contents.find(
        (token) =>
          token?.id ===
          tokenId
      ) ??
      null
    );
  }

  return null;
}

/**
 * Write structured milestone diagnostics to the authoritative GM console.
 *
 * Required debugging identifiers are included explicitly rather than only
 * inside composite keys.
 *
 * @param {object} milestone - Recorded milestone data.
 */
function logMilestoneDebugInformation(
  milestone
) {
  logDebug(
    `${MODULE_ID} | Personal fatal-squash milestone reached.`,
    {
      lifecycle:
        milestone.lifecycle,

      sceneId:
        milestone.sceneId,

      tokenId:
        milestone.tokenId,

      typeId:
        milestone.typeId,

      typeMilestone:
        milestone.typeMilestone,

      allCritterMilestone:
        milestone.allCritterMilestone,

      typeCount:
        milestone.typeCount,

      allCritterCount:
        milestone.allCritterCount,

      reachedAt:
        milestone.reachedAt
    }
  );
}

/**
 * Determine whether the current client is the elected authoritative active GM.
 *
 * The active GM with the lexicographically lowest stable user ID owns
 * milestone detection and reached-key mutation.
 *
 * @returns {boolean} True when the current client is authoritative.
 */
function isAuthoritativeActiveGM() {
  const currentUser =
    globalThis.game?.user;

  if (
    !currentUser ||
    currentUser.isGM !==
      true ||
    currentUser.active ===
      false
  ) {
    return false;
  }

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

  if (
    activeGMs.length ===
      0
  ) {
    return true;
  }

  return (
    activeGMs[0].id ===
    currentUser.id
  );
}

/**
 * Return Foundry users as a plain array.
 *
 * @returns {object[]} User documents.
 */
function getWorldUsers() {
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
 * Convert a stable identifier into a readable label.
 *
 * @param {string} identifier - Stable identifier.
 * @returns {string} Human-readable label.
 */
function humaniseIdentifier(
  identifier
) {
  return identifier
    .split(
      /[-_]+/
    )
    .filter(
      Boolean
    )
    .join(
      " "
    );
}

/**
 * Normalise one required identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable field label.
 * @returns {string} Trimmed identifier.
 */
function requireIdentifier(
  value,
  label
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} identifier must be a non-empty string.`
    );
  }

  return value.trim();
}

/**
 * Normalise optional display text.
 *
 * @param {unknown} value - Candidate text.
 * @returns {string|null} Trimmed text or null.
 */
function normaliseOptionalText(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const text =
    value.trim();

  return text.length >
    0
    ? text
    : null;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a timestamp, falling back to the current time.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Non-negative timestamp.
 */
function normaliseTimestamp(
  value
) {
  const numericValue =
    Number(
      value
    );

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
      ? numericValue
      : Date.now()
  );
}

/**
 * Recursively freeze one plain milestone data object.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Frozen value.
 */
function deepFreeze(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const child of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      child
    );
  }

  return Object.freeze(
    value
  );
}
