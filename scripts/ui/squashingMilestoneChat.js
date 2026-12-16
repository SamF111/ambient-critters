// scripts/ui/squashingMilestoneChat.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  shouldAutoAnnounceSquashingMilestones,
  shouldSuppressNpcSquashStatistics
} from "../config/moduleSettings.js";

import {
  PERSONAL_SQUASH_MILESTONE_REACHED_HOOK
} from "../records/squashingMilestones.js";

/**
 * ChatMessage flag used to identify module-owned milestone cards whose
 * standard Foundry speaker header should be hidden during rendering.
 *
 * The flag persists on each ChatMessage so the presentation survives chat-log
 * reloads and remains consistent for every connected client.
 */
const HIDE_STANDARD_CHAT_HEADER_FLAG =
  "hideStandardHeader";

/**
 * Token or actor type identifiers whose milestone chat should be treated as
 * NPC-owned when NPC squashing statistics are suppressed.
 */
const NPC_TOKEN_TYPE_IDENTIFIERS =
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
 * Foundry ownership level used for actor owners.
 */
const OWNER_PERMISSION_LEVEL =
  3;

/**
 * Prevent duplicate milestone-chat hook registration.
 */
let milestoneChatHooksRegistered =
  false;

/**
 * Register personal milestone chat presentation.
 *
 * statistics/milestones.js detects and records milestones, then emits
 * immutable data. This UI module alone owns:
 *
 * - The automatic-announcement setting.
 * - Public ChatMessage creation.
 * - Message wording and card HTML.
 * - Render-time standard-header hiding.
 *
 * Registration is idempotent.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerMilestoneChatHooks() {
  if (milestoneChatHooksRegistered) {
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
      `${MODULE_TITLE} | Foundry Hooks are unavailable during milestone chat registration.`
    );
  }

  milestoneChatHooksRegistered =
    true;

  hooks.on(
    PERSONAL_SQUASH_MILESTONE_REACHED_HOOK,
    handlePersonalSquashMilestoneReached
  );

  hooks.on(
    "renderChatMessageHTML",
    handleRenderChatMessageHtml
  );

  console.log(
    `${MODULE_ID} | Personal squash milestone chat hooks registered.`
  );

  return true;
}

/**
 * Announce one recorded milestone when automatic announcements are enabled.
 *
 * @param {Readonly<object>} milestone - Immutable milestone data.
 */
function handlePersonalSquashMilestoneReached(
  milestone
) {
  if (
    !shouldAutoAnnounceSquashingMilestones()
  ) {
    return;
  }

  if (
    shouldSuppressMilestoneChat(
      milestone
    )
  ) {
    return;
  }

  void postPublicMilestoneMessage(
    milestone
  );
}

/**
 * Determine whether one milestone chat card should be suppressed.
 *
 * This is a defensive UI-side guard. The reporting layer should normally avoid
 * emitting player-facing milestone hooks for NPC or unowned-token squashers,
 * but this module refuses to create public ChatMessages if a stale or external
 * hook payload reaches the presentation layer.
 *
 * @param {Readonly<object>} milestone - Immutable milestone data.
 * @returns {boolean} True when no public milestone ChatMessage should be made.
 */
function shouldSuppressMilestoneChat(
  milestone
) {
  if (
    shouldSuppressNpcSquashStatistics() !==
      true
  ) {
    return false;
  }

  return isSuppressedNpcOrUnownedMilestoneSource(
    milestone
  );
}

/**
 * Determine whether a milestone came from an NPC-like or unowned source.
 *
 * Unresolvable token sources are suppressed defensively when NPC statistics
 * suppression is enabled. A missing token cannot be proven player-owned and
 * should therefore not create public milestone chat.
 *
 * @param {Readonly<object>} milestone - Immutable milestone data.
 * @returns {boolean} True when the source should be hidden from public chat.
 */
function isSuppressedNpcOrUnownedMilestoneSource(
  milestone
) {
  const tokenDocument =
    resolveMilestoneTokenDocument(
      milestone
    );

  if (!tokenDocument) {
    return true;
  }

  const actor =
    tokenDocument.actor ??
    tokenDocument.actorLink?.actor ??
    tokenDocument.document?.actor ??
    null;

  if (!actor) {
    return true;
  }

  if (
    isNpcLikeIdentifier(
      actor.type ??
      actor.documentName ??
      tokenDocument.actorType ??
      tokenDocument.type
    )
  ) {
    return true;
  }

  return !actorHasNonGmOwner(
    actor
  );
}

/**
 * Resolve the TokenDocument represented by milestone scene/token identifiers.
 *
 * @param {Readonly<object>} milestone - Immutable milestone data.
 * @returns {object|null} TokenDocument or null.
 */
function resolveMilestoneTokenDocument(
  milestone
) {
  const sceneId =
    normaliseOptionalIdentifier(
      milestone?.sceneId
    );

  const tokenId =
    normaliseOptionalIdentifier(
      milestone?.tokenId
    );

  if (
    !sceneId ||
    !tokenId
  ) {
    return null;
  }

  const scene =
    getSceneById(
      sceneId
    );

  return getTokenDocument(
    scene,
    tokenId
  );
}

/**
 * Determine whether an actor has at least one non-GM owner.
 *
 * Foundry exposes ownership through different shapes across systems and
 * versions. This helper prefers hasPlayerOwner when available, then falls back
 * to explicit ownership/permission maps.
 *
 * @param {object} actor - Candidate Actor document.
 * @returns {boolean} True when a non-GM user owns the actor.
 */
function actorHasNonGmOwner(
  actor
) {
  if (
    actor?.hasPlayerOwner ===
      true
  ) {
    return true;
  }

  const ownership =
    actor?.ownership ??
    actor?.permission ??
    actor?.data?.ownership ??
    actor?.data?.permission ??
    null;

  if (
    !ownership ||
    typeof ownership !==
      "object"
  ) {
    return false;
  }

  const users =
    getWorldUsers();

  const defaultOwnership =
    Number(
      ownership.default
    );

  if (
    Number.isFinite(
      defaultOwnership
    ) &&
    defaultOwnership >=
      OWNER_PERMISSION_LEVEL &&
    users.some(
      (user) =>
        user?.isGM !==
          true
    )
  ) {
    return true;
  }

  return users.some(
    (user) =>
      user?.isGM !==
        true &&
      typeof user?.id ===
        "string" &&
      Number(
        ownership[user.id]
      ) >=
        OWNER_PERMISSION_LEVEL
  );
}

/**
 * Determine whether an identifier is NPC-like.
 *
 * @param {unknown} identifier - Candidate actor/token type identifier.
 * @returns {boolean} True when the identifier is NPC-like.
 */
function isNpcLikeIdentifier(
  identifier
) {
  const normalisedIdentifier =
    normaliseOptionalIdentifier(
      identifier
    );

  if (!normalisedIdentifier) {
    return false;
  }

  return NPC_TOKEN_TYPE_IDENTIFIERS.includes(
    normalisedIdentifier.toLowerCase()
  );
}

/**
 * Create one public milestone sentence.
 *
 * @param {object} options - Message values.
 * @param {string} options.tokenName - Resolved token display name.
 * @param {string} options.typeLabel - Singular critter-type label.
 * @param {number|null} options.allCritterMilestone - All-critter milestone.
 * @param {number|null} options.typeMilestone - Type-specific milestone.
 * @returns {string} Public milestone sentence.
 */
function createMilestoneMessage(
  milestone
) {
  const {
    tokenName,
    typeLabel,
    allCritterMilestone,
    typeMilestone
  } =
    milestone;
  const typePhrase =
    typeMilestone ===
      null
      ? null
      : typeMilestone ===
          1
        ? `their first ${typeLabel}`
        : `their ${formatOrdinal(typeMilestone)} ${typeLabel}`;

  const allCritterPhrase =
    allCritterMilestone ===
      null
      ? null
      : `${formatOrdinal(allCritterMilestone)} critter`;

  if (
    typePhrase &&
    allCritterPhrase
  ) {
    return (
      `${tokenName} has squashed ` +
      `${typePhrase} and ${allCritterPhrase}.`
    );
  }

  if (typePhrase) {
    return (
      `${tokenName} has squashed ` +
      `${typePhrase}.`
    );
  }

  if (allCritterPhrase) {
    return (
      `${tokenName} has squashed their ` +
      `${allCritterPhrase}.`
    );
  }

  throw new Error(
    `${MODULE_TITLE} | A milestone message requires at least one reached milestone.`
  );
}

/**
 * Post one public Foundry chat milestone card.
 *
 * The speaker alias uses the already-resolved token name as plain text for
 * document metadata, but the standard Foundry speaker header is hidden by a
 * persistent module flag. The custom card therefore remains readable without
 * depending on the original TokenDocument still existing.
 *
 * No whisper recipients and no blind-roll flag are supplied, making the card
 * visible to every connected player with access to ordinary public chat.
 *
 * Reached milestone state has already been stored before this function runs.
 *
 * @param {object} milestone - Recorded milestone data.
 * @returns {Promise<boolean>} True when the ChatMessage was created.
 */
async function postPublicMilestoneMessage(
  milestone
) {
  const chatMessageClass =
    globalThis.ChatMessage;

  if (
    !chatMessageClass ||
    typeof chatMessageClass.create !==
      "function"
  ) {
    reportDiagnostic({
      code:
        "ui.milestone-chat.chat-message-unavailable",
      severity:
        "error",
      message:
        "Public milestone chat could not be created because ChatMessage.create() is unavailable.",
      context:
        createMilestoneDiagnosticContext(
          milestone
        ),
      nextAction:
        "Check Foundry ChatMessage availability; this personal milestone announcement will be skipped."
    });

    return false;
  }

  const content =
    createMilestoneChatCard(
      milestone
    );

  try {
    await chatMessageClass.create({
      speaker: {
        alias:
          milestone.tokenName
      },

      content,

      flags: {
        [MODULE_ID]: {
          [HIDE_STANDARD_CHAT_HEADER_FLAG]:
            true
        }
      }
    });

    return true;
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.milestone-chat.create-failed",
      severity:
        "error",
      message:
        "Public milestone chat creation failed.",
      context:
        createMilestoneDiagnosticContext(
          milestone
        ),
      nextAction:
        "Check ChatMessage creation permissions and milestone card HTML; this personal milestone announcement will be skipped.",
      error
    });

    return false;
  }
}

/**
 * Hide Foundry's standard speaker header for one flagged milestone message.
 *
 * The header element must remain in the DOM. Foundry systems, including D&D
 * 5e, may continue enriching the message after this hook and may query
 * elements inside the standard header. Removing it can therefore interrupt
 * ChatMessage rendering entirely.
 *
 * Foundry v13 and v14 provide an HTMLElement to renderChatMessageHTML. A
 * defensive jQuery-style first-element fallback is retained for compatibility
 * with unusual wrappers supplied by other modules.
 *
 * The persistent ChatMessage flag ensures this runs on every client and when
 * historical chat messages are rendered again. Unflagged messages are never
 * modified.
 *
 * @param {object} message - Foundry ChatMessage document.
 * @param {HTMLElement|object} html - Pending chat-message HTML.
 */
function handleRenderChatMessageHtml(
  message,
  html
) {
  if (
    getMilestoneHeaderFlag(
      message
    ) !==
      true
  ) {
    return;
  }

  const messageElement =
    resolveChatMessageElement(
      html
    );

  if (!messageElement) {
    reportDiagnostic({
      code:
        "ui.milestone-chat.flagged-message-html-missing",
      severity:
        "warn",
      message:
        "A flagged milestone chat message had no customisable HTML element.",
      context: {
        messageId:
          message?.id ?? null
      },
      nextAction:
        "Check the renderChatMessageHTML hook arguments; the standard Foundry chat header will remain visible for this message."
    });

    return;
  }

  messageElement.classList?.add(
    "ambient-critters-chat-message",
    "ambient-critters-milestone-message"
  );

  /**
   * Keep the standard header node available for later Foundry and system
   * enrichment. Hide it visually rather than removing it.
   */
  const standardHeader =
    messageElement.querySelector?.(
      ".message-header"
    );

  if (!standardHeader) {
    return;
  }

  standardHeader.style.display =
    "none";

  standardHeader.setAttribute(
    "aria-hidden",
    "true"
  );
}

/**
 * Read the module-owned header-hiding flag safely.
 *
 * @param {object} message - Foundry ChatMessage document.
 * @returns {boolean} True only for flagged milestone messages.
 */
function getMilestoneHeaderFlag(
  message
) {
  if (
    typeof message?.getFlag ===
      "function"
  ) {
    try {
      return (
        message.getFlag(
          MODULE_ID,
          HIDE_STANDARD_CHAT_HEADER_FLAG
        ) ===
        true
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "ui.milestone-chat.flag-read-failed",
        severity:
          "warn",
        message:
          "Milestone chat flags could not be read through ChatMessage.getFlag().",
        context: {
          messageId:
            message?.id ?? null,
          flagKey:
            HIDE_STANDARD_CHAT_HEADER_FLAG
        },
        nextAction:
          "Check ChatMessage flag access; Ambient Critters will fall back to direct flag data when present.",
        error
      });
    }
  }

  return (
    message
      ?.flags
      ?.[MODULE_ID]
      ?.[HIDE_STANDARD_CHAT_HEADER_FLAG] ===
    true
  );
}

/**
 * Create compact diagnostic context for one milestone payload.
 *
 * @param {object|null} milestone - Milestone payload.
 * @returns {object} Diagnostic context.
 */
function createMilestoneDiagnosticContext(
  milestone
) {
  return {
    sceneId:
      milestone?.sceneId ?? null,
    tokenId:
      milestone?.tokenId ?? null,
    typeId:
      milestone?.typeId ?? null,
    tokenName:
      milestone?.tokenName ?? null,
    allCritterMilestone:
      milestone?.allCritterMilestone ?? null,
    typeMilestone:
      milestone?.typeMilestone ?? null
  };
}

/**
 * Resolve the pending chat-message HTMLElement.
 *
 * @param {HTMLElement|object} html - Hook HTML argument.
 * @returns {HTMLElement|null} Resolved element or null.
 */
function resolveChatMessageElement(
  html
) {
  if (
    html &&
    typeof html.querySelector ===
      "function"
  ) {
    return html;
  }

  if (
    html?.[0] &&
    typeof html[0].querySelector ===
      "function"
  ) {
    return html[0];
  }

  return null;
}

/**
 * Format one milestone as a compact public chat card.
 *
 * Inline Foundry colour variables allow the card to remain readable across
 * light and dark themes without requiring a separate stylesheet.
 *
 * @param {object} milestone - Recorded milestone data.
 * @returns {string} Safe chat-card HTML.
 */
function createMilestoneChatCard(
  milestone
) {
  const title =
    createMilestoneCardTitle(
      milestone
    );

  const message =
    createMilestoneMessage(
      milestone
    );

  const badges =
    createMilestoneBadges(
      milestone
    );

  return [
    '<div class="ambient-critters-milestone-card" ',
    'style="padding:0.55rem 0.65rem;',
    'border-left:4px solid var(--color-warm-1, #9f6b35);',
    'background:color-mix(in srgb, var(--color-bg-option, #000) 8%, transparent);">',
    '<div style="display:flex;align-items:center;gap:0.55rem;">',
    '<i class="fa-solid fa-bug" aria-hidden="true" ',
    'style="font-size:1.4rem;opacity:0.8;"></i>',
    '<div style="min-width:0;">',
    '<div style="font-size:0.7rem;letter-spacing:0.08em;',
    'text-transform:uppercase;opacity:0.65;">Squashing milestone</div>',
    `<div style="font-size:1.05rem;font-weight:700;">${escapeHtml(title)}</div>`,
    '</div>',
    '</div>',
    `<p style="margin:0.5rem 0 0;">${escapeHtml(message)}</p>`,
    badges,
    '</div>'
  ].join("");
}

/**
 * Create the prominent milestone-card title.
 *
 * @param {object} milestone - Recorded milestone data.
 * @returns {string} Concise card title.
 */
function createMilestoneCardTitle(
  milestone
) {
  const typeTitle =
    milestone.typeMilestone ===
      null
      ? null
      : milestone.typeMilestone ===
          1
        ? `First ${milestone.typeLabel}`
        : `${formatOrdinal(milestone.typeMilestone)} ${milestone.typeLabel}`;

  const totalTitle =
    milestone.allCritterMilestone ===
      null
      ? null
      : `${formatOrdinal(milestone.allCritterMilestone)} critter`;

  if (
    typeTitle &&
    totalTitle
  ) {
    return `${typeTitle} + ${totalTitle}`;
  }

  return (
    typeTitle ??
    totalTitle ??
    "Milestone reached"
  );
}

/**
 * Create compact count badges for the milestone card.
 *
 * @param {object} milestone - Recorded milestone data.
 * @returns {string} Badge-row HTML or an empty string.
 */
function createMilestoneBadges(
  milestone
) {
  const badges =
    [];

  if (
    milestone.typeMilestone !==
      null
  ) {
    badges.push(
      createMilestoneBadge(
        `${milestone.typeCount.toLocaleString("en-GB")} ${pluraliseLabel(
          milestone.typeLabel,
          milestone.typeCount,
          milestone.typePluralLabel
        )}`
      )
    );
  }

  if (
    milestone.allCritterMilestone !==
      null
  ) {
    badges.push(
      createMilestoneBadge(
        `${milestone.allCritterCount.toLocaleString("en-GB")} critters total`
      )
    );
  }

  if (
    badges.length ===
      0
  ) {
    return "";
  }

  return (
    '<div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.5rem;">' +
    badges.join("") +
    '</div>'
  );
}

/**
 * Create one small milestone count badge.
 *
 * @param {string} label - Badge label.
 * @returns {string} Safe badge HTML.
 */
function createMilestoneBadge(
  label
) {
  return (
    '<span style="display:inline-block;padding:0.12rem 0.4rem;' +
    'border:1px solid var(--color-border-light-2, currentColor);' +
    'border-radius:999px;font-size:0.75rem;opacity:0.82;">' +
    escapeHtml(label) +
    '</span>'
  );
}

/**
 * Prefer a type-owned plural, retaining the legacy fallback for older payloads.
 *
 * @param {string} label - Singular label.
 * @param {number} count - Associated count.
 * @param {string|null} [pluralLabel=null] - Explicit plural supplied by the type.
 * @returns {string} Singular or plural label.
 */
function pluraliseLabel(
  label,
  count,
  pluralLabel = null
) {
  if (
    count ===
      1
  ) {
    return label;
  }

  if (pluralLabel !== null) {
    return pluralLabel;
  }

  if (
    label.endsWith(
      "s"
    )
  ) {
    return label;
  }

  return `${label}s`;
}

/**
 * Format one positive integer as an English ordinal with grouping separators.
 *
 * Examples:
 *
 * - 1 -> first is handled separately for type milestones.
 * - 10 -> 10th
 * - 100 -> 100th
 * - 1000 -> 1,000th
 *
 * @param {number} value - Positive milestone value.
 * @returns {string} Formatted ordinal.
 */
function formatOrdinal(
  value
) {
  const validValue =
    normalisePositiveInteger(
      value,
      "Milestone"
    );

  const remainderHundred =
    validValue %
    100;

  const suffix =
    remainderHundred >=
      11 &&
    remainderHundred <=
      13
      ? "th"
      : (
          {
            1: "st",
            2: "nd",
            3: "rd"
          }[
            validValue %
            10
          ] ??
          "th"
        );

  return (
    validValue.toLocaleString(
      "en-GB"
    ) +
    suffix
  );
}

/**
 * Escape text for safe insertion into a milestone chat-card HTML.
 *
 * @param {unknown} value - Candidate text.
 * @returns {string} HTML-safe text.
 */
function escapeHtml(
  value
) {
  return String(
    value
  )
    .replaceAll(
      "&",
      "&amp;"
    )
    .replaceAll(
      "<",
      "&lt;"
    )
    .replaceAll(
      ">",
      "&gt;"
    )
    .replaceAll(
      '"',
      "&quot;"
    )
    .replaceAll(
      "'",
      "&#039;"
    );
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
      Object(
        users
      )
  ) {
    return Array.from(
      users
    );
  }

  return [];
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const normalisedValue =
    value.trim();

  return normalisedValue.length >
    0
    ? normalisedValue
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
 * Normalise a positive integer.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error context.
 * @returns {number} Positive integer.
 */
function normalisePositiveInteger(
  value,
  contextLabel
) {
  const numericValue =
    normaliseNonNegativeInteger(
      value,
      contextLabel
    );

  if (
    numericValue <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be positive.`
    );
  }

  return numericValue;
}

