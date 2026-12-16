// scripts/records/squashingStatistics.js

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  getAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  REQUEST_SQUASHING_STATISTICS_REPORT_HOOK,
  shouldSuppressNpcSquashChatMessages,
  shouldSuppressNpcSquashStatistics
} from "../config/moduleSettings.js";

import {
  SQUASHING_RESET_RECEIVED_HOOK
} from "../networking/socketController.js";

/**
 * Hook emitted when an immutable authoritative statistics snapshot is ready
 * for presentation.
 *
 * UI modules may listen to this hook and decide how to present the report.
 */
export const SQUASHING_STATISTICS_REPORT_READY_HOOK =
  `${MODULE_ID}.squashingStatisticsReportReady`;

/**
 * Hook emitted by the presentation layer after a public statistics report has
 * been posted successfully.
 *
 * The constant remains defined here so integrations have one statistics hook
 * namespace even though the UI module owns the actual ChatMessage.
 */
export const SQUASHING_STATISTICS_PRINTED_HOOK =
  `${MODULE_ID}.squashingStatisticsPrinted`;

/**
 * Hook emitted after an authoritative destructive statistics reset has been
 * received and represented as immutable reset metadata.
 */
export const SQUASHING_STATISTICS_RESET_HOOK =
  `${MODULE_ID}.squashingStatisticsReset`;

/**
 * Prevent duplicate Foundry hook registration.
 */
let statisticsHooksRegistered =
  false;

/**
 * Persistent statistics schema version used by the World-setting persistence
 * layer.
 *
 * Increment this only when stored fields require an explicit migration.
 */
const LIFETIME_STATISTICS_SCHEMA_VERSION =
  1;

/**
 * Token-type identifiers that should be treated as NPC-like when the
 * statistics layer has only aggregate token-type data available.
 *
 * Player-owned filtering should happen earlier in the authoritative counting
 * layer when per-event token metadata is available. This aggregate fallback is
 * intentionally conservative and only filters obvious NPC-like token types.
 *
 * This module also resolves live token documents from byToken statistics keys
 * when possible. That lets it suppress unowned or non-player-owned tokens even
 * when their actor type is not literally "npc".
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
 * Register fatal-squash statistics data hooks.
 *
 * This module deliberately contains no ChatMessage creation, user-facing HTML,
 * label formatting, date formatting, notifications, or console tables.
 *
 * It only:
 *
 * - Builds immutable authoritative statistics snapshots.
 * - Emits report-ready hooks for player-facing report data.
 * - Exposes the statistics getter.
 * - Emits immutable reset metadata.
 *
 * NPC or unowned-token generated events may remain available in internal
 * diagnostic fields, but they are not forced into player-facing report data
 * when the World setting suppresses NPC squashing statistics.
 *
 * Registration is idempotent.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerSquashingStatisticsHooks() {
  if (statisticsHooksRegistered) {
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
      `${MODULE_TITLE} | Foundry Hooks are unavailable during statistics registration.`
    );
  }

  statisticsHooksRegistered =
    true;

  hooks.on(
    REQUEST_SQUASHING_STATISTICS_REPORT_HOOK,
    handleStatisticsReportRequested
  );

  hooks.on(
    SQUASHING_RESET_RECEIVED_HOOK,
    handleSquashingResetReceived
  );

  console.log(
    `${MODULE_ID} | Fatal-squash statistics data hooks registered.`
  );

  return true;
}

/**
 * Return a deeply frozen authoritative fatal-squash statistics snapshot.
 *
 * Only the elected authoritative active GM receives a snapshot. Other clients
 * return null even though their runtime uses the same structural fields.
 *
 * Map and Set values are copied into plain serialisable data. No mutable
 * authoritative records are exposed.
 *
 * The top-level report values are player-facing. When NPC squashing statistics
 * are suppressed, obvious NPC or non-player-owned token counts are removed
 * from the public report values. Internal diagnostic values remain available
 * under internal* keys.
 *
 * @returns {Readonly<object>|null} Immutable statistics snapshot or null.
 */
export function getAuthoritativeSquashingStatistics() {
  if (!isAuthoritativeActiveGM()) {
    return null;
  }

  const statistics =
    getStatisticsState();

  if (!statistics) {
    return createEmptyStatisticsSnapshot();
  }

  const suppressionPolicy =
    createStatisticsSuppressionPolicy();

  const internalSnapshot =
    createInternalStatisticsSnapshot(
      statistics
    );

  const publicSnapshot =
    createPlayerFacingStatisticsSnapshot({
      statistics,
      internalSnapshot,
      suppressionPolicy
    });

  return deepFreeze({
    /**
     * Preferred fatal-event terminology.
     *
     * These values are player-facing and may exclude NPC or unowned-token
     * generated events when the World policy suppresses NPC squashing
     * statistics.
     */
    totalFatalSquashEvents:
      publicSnapshot.totalFatalSquashEvents,

    firstFatalSquashAt:
      publicSnapshot.firstFatalSquashAt,

    lastFatalSquashAt:
      publicSnapshot.lastFatalSquashAt,

    byScene:
      publicSnapshot.byScene,

    byVariant:
      publicSnapshot.byVariant,

    byType:
      publicSnapshot.byType,

    byUser:
      publicSnapshot.byUser,

    byToken:
      publicSnapshot.byToken,

    byTokenType:
      publicSnapshot.byTokenType,

    reachedTokenMilestones:
      publicSnapshot.reachedTokenMilestones,

    reachedTokenTypeMilestones:
      publicSnapshot.reachedTokenTypeMilestones,

    /**
     * Diagnostic-only internal totals.
     *
     * These allow debugging and future GM-only diagnostics without forcing NPC
     * or unowned-token events into public chat reports.
     */
    internalTotalFatalSquashEvents:
      internalSnapshot.totalFatalSquashEvents,

    internalFirstFatalSquashAt:
      internalSnapshot.firstFatalSquashAt,

    internalLastFatalSquashAt:
      internalSnapshot.lastFatalSquashAt,

    internalByScene:
      internalSnapshot.byScene,

    internalByVariant:
      internalSnapshot.byVariant,

    internalByType:
      internalSnapshot.byType,

    internalByUser:
      internalSnapshot.byUser,

    internalByToken:
      internalSnapshot.byToken,

    internalByTokenType:
      internalSnapshot.byTokenType,

    suppressedNpcFatalSquashEvents:
      publicSnapshot.suppressedNpcFatalSquashEvents,

    npcSquashStatisticsSuppressed:
      suppressionPolicy.suppressNpcStatistics,

    npcSquashChatMessagesSuppressed:
      suppressionPolicy.suppressNpcChatMessages,

    publicFilteringComplete:
      publicSnapshot.publicFilteringComplete
  });
}

/**
 * Build and emit one immutable authoritative statistics report.
 *
 * Presentation is performed by ui/statisticsChat.js after receiving
 * SQUASHING_STATISTICS_REPORT_READY_HOOK.
 *
 * If the public report would contain only NPC or unowned-token generated
 * events and NPC statistics suppression is enabled, the snapshot is returned
 * for diagnostics but no report-ready hook is emitted. This prevents NPC-only
 * or unowned-token-only statistics from producing player-facing chat output.
 *
 * @returns {Readonly<object>|null} Snapshot or null.
 */
export function requestSquashingStatisticsReport() {
  const snapshot =
    getAuthoritativeSquashingStatistics();

  if (!snapshot) {
    return null;
  }

  if (
    shouldSuppressPlayerFacingStatisticsReport(
      snapshot
    )
  ) {
    return snapshot;
  }

  globalThis.Hooks?.callAll?.(
    SQUASHING_STATISTICS_REPORT_READY_HOOK,
    snapshot
  );

  return snapshot;
}

/**
 * Create a serialisable lifetime-statistics snapshot for persistence.
 *
 * This returns plain JSON-safe data for the World setting. The persistence
 * module owns scheduling and setting writes; this reporting/statistics module
 * owns the shape of the statistics snapshot and the mutable runtime statistics
 * state that feeds it.
 *
 * @returns {object} Serialisable statistics snapshot.
 */
export function createLifetimeSquashingStatisticsPersistenceSnapshot() {
  const statistics =
    requireStatisticsState();

  return {
    schemaVersion:
      LIFETIME_STATISTICS_SCHEMA_VERSION,

    savedAt:
      Date.now(),

    totalFatalSquashEvents:
      normaliseNonNegativeInteger(
        statistics.totalFatalSquashEvents
      ),

    byScene:
      copyCountMap(
        statistics.byScene
      ),

    byVariant:
      copyCountMap(
        statistics.byVariant
      ),

    byType:
      copyCountMap(
        statistics.byType
      ),

    byUser:
      copyCountMap(
        statistics.byUser
      ),

    byToken:
      copyCountMap(
        statistics.byToken
      ),

    byTokenType:
      copyCountMap(
        statistics.byTokenType
      ),

    reachedTokenMilestones:
      copyStringSet(
        statistics.reachedTokenMilestones
      ),

    reachedTokenTypeMilestones:
      copyStringSet(
        statistics.reachedTokenTypeMilestones
      ),

    firstFatalSquashAt:
      normaliseNullableTimestamp(
        statistics.firstFatalSquashAt
      ),

    lastFatalSquashAt:
      normaliseNullableTimestamp(
        statistics.lastFatalSquashAt
      )
  };
}

/**
 * Normalise and apply one persisted lifetime-statistics snapshot.
 *
 * Unknown or malformed fields fall back independently rather than discarding
 * an otherwise usable lifetime snapshot. Runtime Map and Set mutation remains
 * inside this statistics owner rather than inside the persistence module.
 *
 * @param {unknown} value - Stored World-setting value.
 * @returns {Readonly<object>} Normalised restored snapshot.
 */
export function restoreLifetimeSquashingStatisticsFromPersistence(
  value
) {
  const snapshot =
    normaliseLifetimeStatisticsPersistenceSnapshot(
      value
    );

  applyLifetimeStatisticsSnapshot(
    snapshot
  );

  return deepFreezeClone(
    snapshot
  );
}

/**
 * Detect and record personal milestone state for one already-counted fatal
 * squash.
 *
 * The reporting/milestone module owns announcement policy and presentation
 * payloads. This statistics owner keeps the authoritative count maps,
 * reached-milestone Set shape, and duplicate-prevention mutation in one place.
 *
 * @param {object} options - Milestone detection values.
 * @param {string} options.sceneId - Scene identifier.
 * @param {string} options.tokenId - Token identifier.
 * @param {string} options.typeId - Critter type identifier.
 * @param {readonly number[]} options.allCritterMilestones - Token-wide milestones.
 * @param {readonly number[]} options.critterTypeMilestones - Token/type milestones.
 * @returns {Readonly<object>|null} Recorded milestone state or null.
 */
export function detectAndRecordAuthoritativePersonalSquashMilestones(
  options
) {
  const sceneId =
    requirePersonalMilestoneIdentifier(
      options?.sceneId,
      "Scene"
    );

  const tokenId =
    requirePersonalMilestoneIdentifier(
      options?.tokenId,
      "Token"
    );

  const typeId =
    requirePersonalMilestoneIdentifier(
      options?.typeId,
      "Critter type"
    );

  const allCritterMilestones =
    normalisePersonalMilestoneList(
      options?.allCritterMilestones
    );

  const critterTypeMilestones =
    normalisePersonalMilestoneList(
      options?.critterTypeMilestones
    );

  const statistics =
    requireStatisticsState();

  const tokenKey =
    createPersonalTokenStatisticsKey(
      sceneId,
      tokenId
    );

  const tokenTypeKey =
    createPersonalTokenTypeStatisticsKey(
      sceneId,
      tokenId,
      typeId
    );

  const allCritterCount =
    normaliseNonNegativeInteger(
      statistics.byToken.get(
        tokenKey
      ) ??
        0
    );

  const typeCount =
    normaliseNonNegativeInteger(
      statistics.byTokenType.get(
        tokenTypeKey
      ) ??
        0
    );

  const allCritterMilestone =
    resolveCurrentPersonalMilestone(
      allCritterMilestones,
      allCritterCount
    );

  const typeMilestone =
    resolveCurrentPersonalMilestone(
      critterTypeMilestones,
      typeCount
    );

  const allCritterMilestoneKey =
    allCritterMilestone ===
      null
      ? null
      : createPersonalTokenMilestoneKey(
          sceneId,
          tokenId,
          allCritterMilestone
        );

  const typeMilestoneKey =
    typeMilestone ===
      null
      ? null
      : createPersonalTokenTypeMilestoneKey(
          sceneId,
          tokenId,
          typeId,
          typeMilestone
        );

  const reachedAllCritterMilestone =
    Boolean(
      allCritterMilestoneKey &&
      !statistics
        .reachedTokenMilestones
        .has(
          allCritterMilestoneKey
        )
    );

  const reachedTypeMilestone =
    Boolean(
      typeMilestoneKey &&
      !statistics
        .reachedTokenTypeMilestones
        .has(
          typeMilestoneKey
        )
    );

  if (
    !reachedAllCritterMilestone &&
    !reachedTypeMilestone
  ) {
    return null;
  }

  if (
    reachedAllCritterMilestone
  ) {
    statistics
      .reachedTokenMilestones
      .add(
        allCritterMilestoneKey
      );
  }

  if (
    reachedTypeMilestone
  ) {
    statistics
      .reachedTokenTypeMilestones
      .add(
        typeMilestoneKey
      );
  }

  return deepFreezeClone({
    sceneId,
    tokenId,
    typeId,

    tokenKey,
    tokenTypeKey,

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

    reachedAllCritterMilestone,
    reachedTypeMilestone
  });
}

/**
 * Handle the GM-facing statistics action emitted by settings.js.
 */
function handleStatisticsReportRequested() {
  requestSquashingStatisticsReport();
}

/**
 * Emit immutable metadata after an authoritative destructive reset.
 *
 * The destructive-reset flow has already cleared durability, lifecycle,
 * respawn, statistics, requests, contacts, and reached milestones before this
 * hook runs.
 *
 * @param {object} reset - Authoritative reset metadata.
 */
function handleSquashingResetReceived(
  reset
) {
  if (!isAuthoritativeActiveGM()) {
    return;
  }

  const resetSnapshot =
    deepFreeze({
      resetAt:
        normaliseTimestamp(
          reset?.resetAt
        ),

      resetByUserId:
        normaliseIdentifier(
          reset?.resetByUserId
        )
    });

  globalThis.Hooks?.callAll?.(
    SQUASHING_STATISTICS_RESET_HOOK,
    resetSnapshot
  );
}

/**
 * Return the live authoritative statistics object.
 *
 * This private helper never exposes the object outside this module.
 *
 * @returns {object|null} Mutable authoritative statistics state.
 */
function getStatisticsState() {
  const runtime =
    getAmbientCrittersRuntime();

  const squashingStateService =
    typeof runtime?.getSquashingStateService ===
      "function"
      ? runtime.getSquashingStateService()
      : null;

  if (
    typeof squashingStateService?.getAuthoritativeStatisticsState ===
      "function"
  ) {
    return squashingStateService.getAuthoritativeStatisticsState();
  }

  return (
    runtime
      ?.squashing
      ?.authoritative
      ?.statistics ??
    null
  );
}

/**
 * Create the current public suppression policy.
 *
 * @returns {Readonly<object>} Suppression policy.
 */
function createStatisticsSuppressionPolicy() {
  return Object.freeze({
    suppressNpcStatistics:
      shouldSuppressNpcSquashStatistics(),

    suppressNpcChatMessages:
      shouldSuppressNpcSquashChatMessages()
  });
}

/**
 * Create a full internal statistics snapshot.
 *
 * This keeps all authoritative counts available for diagnostics. It is not the
 * player-facing report data when NPC statistics suppression is enabled.
 *
 * @param {object} statistics - Mutable authoritative statistics state.
 * @returns {Readonly<object>} Internal snapshot.
 */
function createInternalStatisticsSnapshot(
  statistics
) {
  const totalFatalSquashEvents =
    normaliseNonNegativeInteger(
      statistics.totalFatalSquashEvents
    );

  const firstFatalSquashAt =
    normaliseNullableTimestamp(
      statistics.firstFatalSquashAt
    );

  const lastFatalSquashAt =
    normaliseNullableTimestamp(
      statistics.lastFatalSquashAt
    );

  return Object.freeze({
    totalFatalSquashEvents,
    firstFatalSquashAt,
    lastFatalSquashAt,

    byScene:
      copyCountMap(
        statistics.byScene
      ),

    byVariant:
      copyCountMap(
        statistics.byVariant
      ),

    byType:
      copyCountMap(
        statistics.byType
      ),

    byUser:
      copyCountMap(
        statistics.byUser
      ),

    byToken:
      copyCountMap(
        statistics.byToken
      ),

    byTokenType:
      copyCountMap(
        statistics.byTokenType
      ),

    reachedTokenMilestones:
      copyStringSet(
        statistics
          .reachedTokenMilestones
      ),

    reachedTokenTypeMilestones:
      copyStringSet(
        statistics
          .reachedTokenTypeMilestones
      )
  });
}

/**
 * Create the player-facing statistics snapshot.
 *
 * If the authoritative counting layer provides explicit player-facing maps,
 * those are preferred. Otherwise the module falls back to aggregate internal
 * counts and applies conservative token filtering:
 *
 * - byToken is resolved back to live TokenDocuments when possible.
 * - Non-player-owned tokens are suppressed.
 * - Obvious NPC-like token-type rows are suppressed.
 *
 * This prevents the chat presentation layer from being forced to display
 * obvious NPC or unowned-token-only statistics.
 *
 * @param {object} options - Snapshot values.
 * @returns {Readonly<object>} Player-facing snapshot.
 */
function createPlayerFacingStatisticsSnapshot({
  statistics,
  internalSnapshot,
  suppressionPolicy
}) {
  if (
    suppressionPolicy.suppressNpcStatistics !==
      true
  ) {
    return Object.freeze({
      ...internalSnapshot,

      suppressedNpcFatalSquashEvents:
        0,

      publicFilteringComplete:
        true
    });
  }

  const explicitPublicSnapshot =
    createExplicitPublicStatisticsSnapshot(
      statistics
    );

  if (explicitPublicSnapshot) {
    return explicitPublicSnapshot;
  }

  const suppressedNpcFatalSquashEvents =
    countSuppressedNpcOrUnownedTokenEvents({
      byToken:
        statistics.byToken,

      byTokenType:
        statistics.byTokenType,

      totalFatalSquashEvents:
        internalSnapshot.totalFatalSquashEvents
    });

  const publicTotalFatalSquashEvents =
    Math.max(
      0,
      internalSnapshot.totalFatalSquashEvents -
        suppressedNpcFatalSquashEvents
    );

  const allEventsSuppressed =
    suppressedNpcFatalSquashEvents >=
      internalSnapshot.totalFatalSquashEvents;

  return Object.freeze({
    totalFatalSquashEvents:
      publicTotalFatalSquashEvents,

    firstFatalSquashAt:
      publicTotalFatalSquashEvents > 0
        ? internalSnapshot.firstFatalSquashAt
        : null,

    lastFatalSquashAt:
      publicTotalFatalSquashEvents > 0
        ? internalSnapshot.lastFatalSquashAt
        : null,

    /**
     * Without per-event source records, byScene/byVariant/byType/byUser cannot
     * be perfectly filtered here. The authoritative counting layer can provide
     * explicit public maps later. Until then, complete suppression is applied
     * when every event is known to be NPC or non-player-owned. Partial maps are
     * kept diagnostic-compatible but marked as incomplete.
     */
    byScene:
      allEventsSuppressed
        ? {}
        : internalSnapshot.byScene,

    byVariant:
      allEventsSuppressed
        ? {}
        : internalSnapshot.byVariant,

    byType:
      allEventsSuppressed
        ? {}
        : internalSnapshot.byType,

    byUser:
      allEventsSuppressed
        ? {}
        : internalSnapshot.byUser,

    byToken:
      allEventsSuppressed
        ? {}
        : copyCountMapExcludingSuppressedTokens(
            statistics.byToken
          ),

    byTokenType:
      copyCountMapExcludingNpcTokenTypes(
        statistics.byTokenType
      ),

    reachedTokenMilestones:
      allEventsSuppressed
        ? []
        : internalSnapshot.reachedTokenMilestones,

    reachedTokenTypeMilestones:
      allEventsSuppressed
        ? []
        : internalSnapshot.reachedTokenTypeMilestones,

    suppressedNpcFatalSquashEvents,

    publicFilteringComplete:
      suppressedNpcFatalSquashEvents ===
        0 ||
      allEventsSuppressed
  });
}

/**
 * Create a public snapshot from explicit player-facing authoritative maps.
 *
 * This supports a later runtime/statistics counter that stores NPC events
 * internally while maintaining separate player-facing aggregates.
 *
 * @param {object} statistics - Mutable authoritative statistics state.
 * @returns {Readonly<object>|null} Explicit public snapshot or null.
 */
function createExplicitPublicStatisticsSnapshot(
  statistics
) {
  const publicStatistics =
    statistics.playerFacing ??
    statistics.public ??
    statistics.visible ??
    null;

  if (
    !publicStatistics ||
    typeof publicStatistics !==
      "object"
  ) {
    return null;
  }

  const totalFatalSquashEvents =
    normaliseNonNegativeInteger(
      publicStatistics.totalFatalSquashEvents
    );

  return Object.freeze({
    totalFatalSquashEvents,

    firstFatalSquashAt:
      normaliseNullableTimestamp(
        publicStatistics.firstFatalSquashAt
      ),

    lastFatalSquashAt:
      normaliseNullableTimestamp(
        publicStatistics.lastFatalSquashAt
      ),

    byScene:
      copyCountMap(
        publicStatistics.byScene
      ),

    byVariant:
      copyCountMap(
        publicStatistics.byVariant
      ),

    byType:
      copyCountMap(
        publicStatistics.byType
      ),

    byUser:
      copyCountMap(
        publicStatistics.byUser
      ),

    byToken:
      copyCountMap(
        publicStatistics.byToken
      ),

    byTokenType:
      copyCountMap(
        publicStatistics.byTokenType
      ),

    reachedTokenMilestones:
      copyStringSet(
        publicStatistics.reachedTokenMilestones
      ),

    reachedTokenTypeMilestones:
      copyStringSet(
        publicStatistics.reachedTokenTypeMilestones
      ),

    suppressedNpcFatalSquashEvents:
      normaliseNonNegativeInteger(
        publicStatistics.suppressedNpcFatalSquashEvents ??
        statistics.suppressedNpcFatalSquashEvents
      ),

    publicFilteringComplete:
      true
  });
}

/**
 * Determine whether the report-ready hook should be suppressed.
 *
 * @param {Readonly<object>} snapshot - Authoritative report snapshot.
 * @returns {boolean} True when no player-facing report should be emitted.
 */
function shouldSuppressPlayerFacingStatisticsReport(
  snapshot
) {
  return (
    snapshot?.npcSquashStatisticsSuppressed ===
      true &&
    normaliseNonNegativeInteger(
      snapshot.totalFatalSquashEvents
    ) ===
      0 &&
    normaliseNonNegativeInteger(
      snapshot.internalTotalFatalSquashEvents
    ) >
      0 &&
    normaliseNonNegativeInteger(
      snapshot.suppressedNpcFatalSquashEvents
    ) >
      0
  );
}

/**
 * Count events that should be suppressed from player-facing statistics.
 *
 * Token-document ownership is the best available fallback because byToken keys
 * can be resolved back to the live Scene. Token-type aggregate filtering is
 * retained as a fallback for stale or non-resolvable tokens. The maximum of
 * both counts is used so the same event is not double-counted when both maps
 * describe the same NPC token.
 *
 * @param {object} options - Suppression count inputs.
 * @param {Map<string, number>} options.byToken - Token count Map.
 * @param {Map<string, number>} options.byTokenType - Token-type count Map.
 * @param {number} options.totalFatalSquashEvents - Internal total.
 * @returns {number} Suppressed event count.
 */
function countSuppressedNpcOrUnownedTokenEvents({
  byToken,
  byTokenType,
  totalFatalSquashEvents
}) {
  const tokenOwnershipCount =
    countSuppressibleTokenEvents(
      byToken
    );

  const tokenTypeCount =
    countNpcLikeTokenTypeEvents(
      byTokenType
    );

  return Math.min(
    normaliseNonNegativeInteger(
      totalFatalSquashEvents
    ),
    Math.max(
      tokenOwnershipCount,
      tokenTypeCount
    )
  );
}

/**
 * Count token events whose live token is NPC-like or not player-owned.
 *
 * @param {Map<string, number>} byToken - Token count Map.
 * @returns {number} Suppressed token event count.
 */
function countSuppressibleTokenEvents(
  byToken
) {
  if (
    !(byToken instanceof Map)
  ) {
    return 0;
  }

  let count =
    0;

  for (
    const [
      tokenKey,
      tokenCount
    ] of byToken
  ) {
    if (
      shouldSuppressTokenStatisticsKey(
        tokenKey
      )
    ) {
      count +=
        normaliseNonNegativeInteger(
          tokenCount
        );
    }
  }

  return count;
}

/**
 * Count aggregate NPC-like token-type events.
 *
 * @param {Map<string, number>} byTokenType - Token-type count Map.
 * @returns {number} Count assigned to NPC-like token types.
 */
function countNpcLikeTokenTypeEvents(
  byTokenType
) {
  if (
    !(byTokenType instanceof Map)
  ) {
    return 0;
  }

  let count =
    0;

  for (
    const [
      tokenType,
      tokenTypeCount
    ] of byTokenType
  ) {
    if (
      isNpcLikeTokenTypeIdentifier(
        tokenType
      )
    ) {
      count +=
        normaliseNonNegativeInteger(
          tokenTypeCount
        );
    }
  }

  return count;
}

/**
 * Copy one count Map into a plain object.
 *
 * @param {Map<string, number>} countMap - Source count Map.
 * @returns {object} Plain count object.
 */
function copyCountMap(
  countMap
) {
  const result =
    {};

  if (
    !(countMap instanceof Map)
  ) {
    return result;
  }

  for (
    const [
      identifier,
      count
    ] of countMap
  ) {
    const validIdentifier =
      normaliseIdentifier(
        identifier
      );

    const validCount =
      normaliseNonNegativeInteger(
        count
      );

    if (
      validIdentifier &&
      validCount >
        0
    ) {
      result[
        validIdentifier
      ] =
        validCount;
    }
  }

  return result;
}

/**
 * Copy a count Map, excluding live tokens that are NPC-like or unowned.
 *
 * @param {Map<string, number>} countMap - Source count Map.
 * @returns {object} Plain count object.
 */
function copyCountMapExcludingSuppressedTokens(
  countMap
) {
  const result =
    {};

  if (
    !(countMap instanceof Map)
  ) {
    return result;
  }

  for (
    const [
      identifier,
      count
    ] of countMap
  ) {
    if (
      shouldSuppressTokenStatisticsKey(
        identifier
      )
    ) {
      continue;
    }

    const validIdentifier =
      normaliseIdentifier(
        identifier
      );

    const validCount =
      normaliseNonNegativeInteger(
        count
      );

    if (
      validIdentifier &&
      validCount >
        0
    ) {
      result[
        validIdentifier
      ] =
        validCount;
    }
  }

  return result;
}

/**
 * Copy a count Map, excluding NPC-like token-type identifiers.
 *
 * @param {Map<string, number>} countMap - Source count Map.
 * @returns {object} Plain count object.
 */
function copyCountMapExcludingNpcTokenTypes(
  countMap
) {
  const result =
    {};

  if (
    !(countMap instanceof Map)
  ) {
    return result;
  }

  for (
    const [
      identifier,
      count
    ] of countMap
  ) {
    if (
      isNpcLikeTokenTypeIdentifier(
        identifier
      )
    ) {
      continue;
    }

    const validIdentifier =
      normaliseIdentifier(
        identifier
      );

    const validCount =
      normaliseNonNegativeInteger(
        count
      );

    if (
      validIdentifier &&
      validCount >
        0
    ) {
      result[
        validIdentifier
      ] =
        validCount;
    }
  }

  return result;
}

/**
 * Determine whether one Scene-qualified token statistics key should be hidden
 * from player-facing statistics.
 *
 * Unknown or stale token keys are not suppressed here because the report layer
 * cannot prove ownership. NPC-like token-type aggregate filtering still covers
 * the common stale NPC case through byTokenType.
 *
 * @param {unknown} tokenKey - Candidate "sceneId:tokenId" key.
 * @returns {boolean} True when the token is NPC-like or not player-owned.
 */
function shouldSuppressTokenStatisticsKey(
  tokenKey
) {
  const tokenDocument =
    resolveTokenDocumentFromStatisticsKey(
      tokenKey
    );

  if (!tokenDocument) {
    return false;
  }

  return shouldSuppressTokenDocumentStatistics(
    tokenDocument
  );
}

/**
 * Determine whether one TokenDocument should be suppressed from public
 * statistics.
 *
 * Actor type is checked first for obvious NPC-like values. Ownership is then
 * checked so unowned character-like or custom actor types are also suppressed.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or token-like object.
 * @returns {boolean} True when token statistics should be suppressed.
 */
function shouldSuppressTokenDocumentStatistics(
  tokenDocument
) {
  const actor =
    resolveTokenActor(
      tokenDocument
    );

  if (!actor) {
    return true;
  }

  if (
    isNpcLikeTokenTypeIdentifier(
      actor.type
    )
  ) {
    return true;
  }

  return !doesActorHaveAnyNonGmOwner(
    actor
  );
}

/**
 * Resolve one live TokenDocument from a Scene-qualified statistics key.
 *
 * Statistics keys are expected to be "sceneId:tokenId". Malformed keys resolve
 * to null.
 *
 * @param {unknown} tokenKey - Candidate token statistics key.
 * @returns {object|null} TokenDocument or null.
 */
function resolveTokenDocumentFromStatisticsKey(
  tokenKey
) {
  const normalisedTokenKey =
    normaliseIdentifier(
      tokenKey
    );

  if (!normalisedTokenKey) {
    return null;
  }

  const [
    sceneId,
    tokenId
  ] =
    normalisedTokenKey.split(
      ":"
    );

  if (
    !sceneId ||
    !tokenId
  ) {
    return null;
  }

  const scene =
    resolveSceneDocument(
      sceneId
    );

  if (!scene) {
    return null;
  }

  return resolveDocumentFromCollection(
    scene.tokens,
    tokenId
  );
}

/**
 * Resolve one live Scene document.
 *
 * @param {string} sceneId - Foundry Scene ID.
 * @returns {object|null} Scene document or null.
 */
function resolveSceneDocument(
  sceneId
) {
  const scenes =
    globalThis.game?.scenes;

  if (
    typeof scenes?.get ===
      "function"
  ) {
    const scene =
      scenes.get(
        sceneId
      );

    if (scene) {
      return scene;
    }
  }

  const sceneCollection =
    Array.isArray(
      scenes?.contents
    )
      ? scenes.contents
      : Array.isArray(
          scenes
        )
        ? scenes
        : [];

  return sceneCollection.find(
    (scene) =>
      scene?.id ===
      sceneId
  ) ??
    null;
}

/**
 * Resolve one document from a Foundry Collection, document array, or Map-like
 * object.
 *
 * @param {unknown} collection - Candidate collection.
 * @param {string} documentId - Document ID.
 * @returns {object|null} Matching document or null.
 */
function resolveDocumentFromCollection(
  collection,
  documentId
) {
  if (
    typeof collection?.get ===
      "function"
  ) {
    const document =
      collection.get(
        documentId
      );

    if (document) {
      return document;
    }
  }

  const documents =
    Array.isArray(
      collection?.contents
    )
      ? collection.contents
      : Array.isArray(
          collection
        )
        ? collection
        : [];

  return documents.find(
    (document) =>
      document?.id ===
      documentId
  ) ??
    null;
}

/**
 * Resolve the actor represented by one token.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or token-like object.
 * @returns {object|null} Actor document or null.
 */
function resolveTokenActor(
  tokenDocument
) {
  return (
    tokenDocument?.actor ??
    tokenDocument?.object?.actor ??
    null
  );
}

/**
 * Determine whether an actor has at least one non-GM owner.
 *
 * This captures the "unowned token" case: if no player user has owner
 * permission over the actor, its squashing statistics should be treated like
 * NPC-generated statistics for public reporting purposes.
 *
 * @param {object} actor - Foundry Actor document or actor-like object.
 * @returns {boolean} True when a non-GM user owns the actor.
 */
function doesActorHaveAnyNonGmOwner(
  actor
) {
  const playerUsers =
    getWorldUsers()
      .filter(
        (user) =>
          user &&
          user.isGM !==
            true &&
          typeof user.id ===
            "string"
      );

  if (
    playerUsers.length ===
      0
  ) {
    return false;
  }

  return playerUsers.some(
    (user) =>
      doesActorGrantOwnerPermission(
        actor,
        user
      )
  );
}

/**
 * Determine whether one actor grants owner permission to one user.
 *
 * Foundry systems expose ownership through both modern ownership data and
 * older permission data. testUserPermission is preferred when available, with
 * direct ownership object checks retained as a fallback.
 *
 * @param {object} actor - Actor document or actor-like object.
 * @param {object} user - User document or user-like object.
 * @returns {boolean} True when the user owns the actor.
 */
function doesActorGrantOwnerPermission(
  actor,
  user
) {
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
      logDebug(
        `${MODULE_ID} | Actor ownership test failed while filtering squashing statistics.`,
        error
      );
    }
  }

  const ownerLevel =
    globalThis.CONST
      ?.DOCUMENT_OWNERSHIP_LEVELS
      ?.OWNER ??
    3;

  const ownership =
    actor?.ownership ??
    actor?.permission ??
    {};

  const directValue =
    Number(
      ownership?.[
        user.id
      ]
    );

  if (
    Number.isFinite(
      directValue
    ) &&
    directValue >=
      ownerLevel
  ) {
    return true;
  }

  const defaultValue =
    Number(
      ownership?.default
    );

  return Number.isFinite(
    defaultValue
  ) &&
    defaultValue >=
      ownerLevel;
}

/**
 * Determine whether a token-type identifier is NPC-like.
 *
 * @param {unknown} identifier - Candidate token-type identifier.
 * @returns {boolean} True when NPC-like.
 */
function isNpcLikeTokenTypeIdentifier(
  identifier
) {
  const normalisedIdentifier =
    normaliseIdentifier(
      identifier
    );

  if (!normalisedIdentifier) {
    return false;
  }

  const lowerIdentifier =
    normalisedIdentifier.toLowerCase();

  return NPC_TOKEN_TYPE_IDENTIFIERS.includes(
    lowerIdentifier
  );
}

/**
 * Copy one string Set into a sorted plain array.
 *
 * @param {Set<string>} sourceSet - Source Set.
 * @returns {string[]} Sorted copied values.
 */
function copyStringSet(
  sourceSet
) {
  if (
    !(sourceSet instanceof Set)
  ) {
    return [];
  }

  return Array.from(
    sourceSet,
    (value) =>
      normaliseIdentifier(
        value
      )
  )
    .filter(
      Boolean
    )
    .sort();
}

/**
 * Apply one normalised persistent snapshot to authoritative statistics Maps and
 * Sets.
 *
 * @param {object} snapshot - Normalised persistent snapshot.
 */
function applyLifetimeStatisticsSnapshot(
  snapshot
) {
  const statistics =
    requireStatisticsState();

  statistics.totalFatalSquashEvents =
    snapshot.totalFatalSquashEvents;

  replaceStatisticsCountMap(
    statistics.byScene,
    snapshot.byScene
  );

  replaceStatisticsCountMap(
    statistics.byVariant,
    snapshot.byVariant
  );

  replaceStatisticsCountMap(
    statistics.byType,
    snapshot.byType
  );

  replaceStatisticsCountMap(
    statistics.byUser,
    snapshot.byUser
  );

  replaceStatisticsCountMap(
    statistics.byToken,
    snapshot.byToken
  );

  replaceStatisticsCountMap(
    statistics.byTokenType,
    snapshot.byTokenType
  );

  replaceStatisticsIdentifierSet(
    statistics.reachedTokenMilestones,
    snapshot.reachedTokenMilestones
  );

  replaceStatisticsIdentifierSet(
    statistics.reachedTokenTypeMilestones,
    snapshot.reachedTokenTypeMilestones
  );

  statistics.firstFatalSquashAt =
    snapshot.firstFatalSquashAt;

  statistics.lastFatalSquashAt =
    snapshot.lastFatalSquashAt;
}

/**
 * Normalise one untrusted persistent lifetime-statistics snapshot.
 *
 * @param {unknown} value - Stored setting value.
 * @returns {object} Normalised statistics snapshot.
 */
function normaliseLifetimeStatisticsPersistenceSnapshot(
  value
) {
  const source =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  return {
    schemaVersion:
      LIFETIME_STATISTICS_SCHEMA_VERSION,

    savedAt:
      normaliseNullableTimestamp(
        source.savedAt
      ),

    totalFatalSquashEvents:
      normaliseNonNegativeInteger(
        source.totalFatalSquashEvents
      ),

    byScene:
      normaliseStatisticsCountObject(
        source.byScene
      ),

    byVariant:
      normaliseStatisticsCountObject(
        source.byVariant
      ),

    byType:
      normaliseStatisticsCountObject(
        source.byType
      ),

    byUser:
      normaliseStatisticsCountObject(
        source.byUser
      ),

    byToken:
      normaliseStatisticsCountObject(
        source.byToken
      ),

    byTokenType:
      normaliseStatisticsCountObject(
        source.byTokenType
      ),

    reachedTokenMilestones:
      normaliseStatisticsIdentifierArray(
        source.reachedTokenMilestones
      ),

    reachedTokenTypeMilestones:
      normaliseStatisticsIdentifierArray(
        source.reachedTokenTypeMilestones
      ),

    firstFatalSquashAt:
      normaliseNullableTimestamp(
        source.firstFatalSquashAt
      ),

    lastFatalSquashAt:
      normaliseNullableTimestamp(
        source.lastFatalSquashAt
      )
  };
}

/**
 * Require a non-empty identifier for personal milestone state.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable field label.
 * @returns {string} Trimmed identifier.
 */
function requirePersonalMilestoneIdentifier(
  value,
  label
) {
  const identifier =
    normaliseIdentifier(
      value
    );

  if (!identifier) {
    throw new Error(
      `${MODULE_TITLE} | ${label} identifier is required for personal milestone statistics.`
    );
  }

  return identifier;
}

/**
 * Normalise an ordered personal milestone list.
 *
 * @param {unknown} value - Candidate milestone list.
 * @returns {readonly number[]} Positive integer milestones.
 */
function normalisePersonalMilestoneList(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze([]);
  }

  const milestones =
    Array.from(
      new Set(
        value
          .map(
            (entry) =>
              Number(
                entry
              )
          )
          .filter(
            (entry) =>
              Number.isInteger(
                entry
              ) &&
              entry >
                0
          )
      )
    ).sort(
      (first, second) =>
        first -
        second
    );

  return Object.freeze(
    milestones
  );
}

/**
 * Return a personal milestone only when the already-counted total exactly
 * reaches it.
 *
 * @param {readonly number[]} milestones - Milestone values.
 * @param {number} count - Already-incremented count.
 * @returns {number|null} Current milestone or null.
 */
function resolveCurrentPersonalMilestone(
  milestones,
  count
) {
  return milestones.includes(
    count
  )
    ? count
    : null;
}

/**
 * Create a Scene-qualified token statistics key.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @returns {string} "sceneId:tokenId" key.
 */
function createPersonalTokenStatisticsKey(
  sceneId,
  tokenId
) {
  return `${sceneId}:${tokenId}`;
}

/**
 * Create a Scene, token, and type statistics key.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @param {string} typeId - Critter type identifier.
 * @returns {string} "sceneId:tokenId:typeId" key.
 */
function createPersonalTokenTypeStatisticsKey(
  sceneId,
  tokenId,
  typeId
) {
  return (
    `${sceneId}:` +
    `${tokenId}:` +
    `${typeId}`
  );
}

/**
 * Create one personal all-critter milestone key.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @param {number} milestone - Reached milestone.
 * @returns {string} "sceneId:tokenId:milestone" key.
 */
function createPersonalTokenMilestoneKey(
  sceneId,
  tokenId,
  milestone
) {
  return (
    `${sceneId}:` +
    `${tokenId}:` +
    `${milestone}`
  );
}

/**
 * Create one personal critter-type milestone key.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @param {string} typeId - Critter type identifier.
 * @param {number} milestone - Reached milestone.
 * @returns {string} "sceneId:tokenId:typeId:milestone" key.
 */
function createPersonalTokenTypeMilestoneKey(
  sceneId,
  tokenId,
  typeId,
  milestone
) {
  return (
    `${sceneId}:` +
    `${tokenId}:` +
    `${typeId}:` +
    `${milestone}`
  );
}

/**
 * Require the live authoritative statistics state.
 *
 * @returns {object} Mutable authoritative statistics state.
 */
function requireStatisticsState() {
  const statistics =
    getStatisticsState();

  if (!isStatisticsStateCandidate(
    statistics
  )) {
    throw new Error(
      `${MODULE_TITLE} | Authoritative lifetime squash-statistics state is unavailable.`
    );
  }

  return statistics;
}

/**
 * Determine whether one object exposes the statistics Map and Set surface.
 *
 * @param {unknown} statistics - Candidate statistics state.
 * @returns {boolean} True when usable.
 */
function isStatisticsStateCandidate(
  statistics
) {
  return (
    Boolean(
      statistics
    ) &&
    statistics.byScene instanceof Map &&
    statistics.byVariant instanceof Map &&
    statistics.byType instanceof Map &&
    statistics.byUser instanceof Map &&
    statistics.byToken instanceof Map &&
    statistics.byTokenType instanceof Map &&
    statistics.reachedTokenMilestones instanceof Set &&
    statistics.reachedTokenTypeMilestones instanceof Set
  );
}

/**
 * Replace one count Map from normalised plain data.
 *
 * @param {Map<string, number>} target - Mutable target Map.
 * @param {object} source - Plain count object.
 */
function replaceStatisticsCountMap(
  target,
  source
) {
  target.clear();

  for (
    const [
      key,
      count
    ] of Object.entries(
      source
    )
  ) {
    target.set(
      key,
      count
    );
  }
}

/**
 * Replace one identifier Set from normalised plain data.
 *
 * @param {Set<string>} target - Mutable target Set.
 * @param {string[]} source - Identifier values.
 */
function replaceStatisticsIdentifierSet(
  target,
  source
) {
  target.clear();

  for (
    const value of
    source
  ) {
    target.add(
      value
    );
  }
}

/**
 * Normalise one plain count object.
 *
 * @param {unknown} value - Candidate object.
 * @returns {object} Safe count object.
 */
function normaliseStatisticsCountObject(
  value
) {
  const result =
    {};

  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return result;
  }

  for (
    const [
      key,
      count
    ] of Object.entries(
      value
    )
  ) {
    const validKey =
      normaliseIdentifier(
        key
      );

    const validCount =
      normaliseNonNegativeInteger(
        count
      );

    if (
      validKey &&
      validCount >
        0
    ) {
      result[
        validKey
      ] =
        validCount;
    }
  }

  return result;
}

/**
 * Normalise an array of unique non-empty identifiers.
 *
 * @param {unknown} value - Candidate array.
 * @returns {string[]} Sorted unique identifiers.
 */
function normaliseStatisticsIdentifierArray(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .map(
          normaliseIdentifier
        )
        .filter(
          Boolean
        )
    )
  ).sort();
}

/**
 * Create a deeply frozen plain clone.
 *
 * @param {unknown} value - Candidate plain value.
 * @returns {unknown} Frozen clone.
 */
function deepFreezeClone(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object"
  ) {
    return value;
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      value.map(
        deepFreezeClone
      )
    );
  }

  const clone =
    {};

  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    clone[
      key
    ] =
      deepFreezeClone(
        child
      );
  }

  return Object.freeze(
    clone
  );
}

/**
 * Create an immutable empty statistics snapshot.
 *
 * @returns {Readonly<object>} Empty statistics snapshot.
 */
function createEmptyStatisticsSnapshot() {
  return deepFreeze({
    totalFatalSquashEvents: 0,
    firstFatalSquashAt: null,
    lastFatalSquashAt: null,

    byScene: {},
    byVariant: {},
    byType: {},
    byUser: {},
    byToken: {},
    byTokenType: {},

    reachedTokenMilestones: [],
    reachedTokenTypeMilestones: [],

    internalTotalFatalSquashEvents: 0,
    internalFirstFatalSquashAt: null,
    internalLastFatalSquashAt: null,

    internalByScene: {},
    internalByVariant: {},
    internalByType: {},
    internalByUser: {},
    internalByToken: {},
    internalByTokenType: {},

    suppressedNpcFatalSquashEvents: 0,

    npcSquashStatisticsSuppressed:
      shouldSuppressNpcSquashStatistics(),

    npcSquashChatMessagesSuppressed:
      shouldSuppressNpcSquashChatMessages(),

    publicFilteringComplete: true
  });
}

/**
 * Determine whether the current client is the elected authoritative active GM.
 *
 * The active GM with the lexicographically lowest stable user ID owns report
 * data emission.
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
 * Normalise a non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}

/**
 * Normalise a timestamp, falling back to the current time.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Safe non-negative timestamp.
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
 * Normalise a nullable timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
function normaliseNullableTimestamp(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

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
      : null
  );
}

/**
 * Normalise a non-negative whole number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Safe non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    return 0;
  }

  return Math.floor(
    numericValue
  );
}

/**
 * Recursively freeze one plain snapshot.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Deeply frozen value.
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
