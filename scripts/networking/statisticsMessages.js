// scripts/networking/statisticsMessages.js

import {
  getAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {getStoredLifetimeSquashingStatistics} from "../config/moduleSettingsActions.js";

import {
  normaliseNonNegativeInteger,
  normaliseNullableTimestamp,
  normaliseRequiredIdentifier
} from "./socketShared.js";

/**
 * Fatal-squash statistics serialisation and backup-GM synchronisation.
 *
 * Only fatal confirmations mutate statistics. Zero-damage and nonfatal
 * interactions never call recordAuthoritativeSquashStatistics().
 */

const statisticsResetTimes = new WeakMap();

/**
 * Resolve the runtime-owned authoritative statistics state.
 *
 * SquashingRuntimeStateService supplies the authoritative statistics store.
 * This socket module owns serialisation and backup-GM synchronisation, with
 * a direct-store fallback for supplied runtimes without the service method.
 *
 * @returns {object|null} Mutable authoritative statistics state or null.
 */
function getAuthoritativeStatisticsState() {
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
 * Increment cumulative authoritative statistics for one newly confirmed fatal
 * squash.
 *
 * Nonfatal and zero-damage interactions never call this function. Respawns do
 * not decrement or otherwise modify these totals.
 *
 * @param {object} deathRecord - Newly created authoritative death record.
 */
export function recordAuthoritativeSquashStatistics(
  deathRecord
) {
  const statistics =
    getAuthoritativeStatisticsState();

  if (!statistics) {
    return;
  }

  statistics.totalFatalSquashEvents +=
    1;

  incrementCountMap(
    statistics.byScene,
    deathRecord.sceneId
  );

  incrementCountMap(
    statistics.byVariant,
    deathRecord.variantId ??
    deathRecord.presetId
  );

  incrementCountMap(
    statistics.byType,
    deathRecord.typeId
  );

  incrementCountMap(
    statistics.byUser,
    deathRecord.requestingUserId
  );

  if (deathRecord.tokenId) {
    incrementCountMap(
      statistics.byToken,
      `${deathRecord.sceneId}:${deathRecord.tokenId}`
    );

    if (deathRecord.typeId) {
      incrementCountMap(
        statistics.byTokenType,
        `${deathRecord.sceneId}:${deathRecord.tokenId}:${deathRecord.typeId}`
      );
    }
  }

  if (
    statistics.firstFatalSquashAt ===
    null
  ) {
    statistics.firstFatalSquashAt =
      deathRecord.squashedAt;
  }

  statistics.lastFatalSquashAt =
    deathRecord.squashedAt;
}

/**
 * Increment one numeric statistics Map entry.
 *
 * @param {Map<string, number>} countMap - Statistics Map.
 * @param {string|null} key - Category key.
 */
function incrementCountMap(
  countMap,
  key
) {
  if (
    !(countMap instanceof Map) ||
    typeof key !==
      "string" ||
    key.length ===
      0
  ) {
    return;
  }

  countMap.set(
    key,
    (
      Number(
        countMap.get(
          key
        )
      ) ||
      0
    ) + 1
  );
}

/**
 * Serialise authoritative fatal-squash statistics into socket-safe data.
 *
 * @returns {object} Plain statistics snapshot.
 */
export function serialiseAuthoritativeStatistics() {
  const statistics =
    getAuthoritativeStatisticsState();

  if (!statistics) {
    return createEmptyStatisticsSnapshot();
  }

  return {
    totalFatalSquashEvents:
      normaliseNonNegativeInteger(
        statistics.totalFatalSquashEvents
      ),

    byScene:
      serialiseCountMap(
        statistics.byScene
      ),

    byVariant:
      serialiseCountMap(
        statistics.byVariant
      ),

    byType:
      serialiseCountMap(
        statistics.byType
      ),

    byUser:
      serialiseCountMap(
        statistics.byUser
      ),

    byToken:
      serialiseCountMap(
        statistics.byToken
      ),

    byTokenType:
      serialiseCountMap(
        statistics.byTokenType
      ),

    reachedTokenMilestones:
      serialiseIdentifierSet(
        statistics.reachedTokenMilestones
      ),

    reachedTokenTypeMilestones:
      serialiseIdentifierSet(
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

/** Record a reset so an older World setting cannot restore cleared totals. */
export function noteSquashingStatisticsReset(resetAt) {
  const statistics = getAuthoritativeStatisticsState();
  if (statistics) statisticsResetTimes.set(statistics, resetAt);
}

/** Choose a complete statistics snapshot without moving the live tally backwards. */
export function selectRecoveryStatistics(peerSnapshot = null) {
  const current = getAuthoritativeStatisticsState();
  if (!current) return null;

  const resetAt = statisticsResetTimes.get(current);
  const liveTotal = current.totalFatalSquashEvents;
  const peer = peerSnapshot && peerSnapshot.totalFatalSquashEvents >= liveTotal &&
    (resetAt === undefined || peerSnapshot.lastFatalSquashAt > resetAt) ? peerSnapshot : null;
  const stored = getStoredLifetimeSquashingStatistics();
  if (normaliseNonNegativeInteger(stored.totalFatalSquashEvents) > (peer?.totalFatalSquashEvents ?? liveTotal) &&
      (resetAt === undefined || normaliseNullableTimestamp(stored.savedAt) > resetAt)) {
    return normaliseStatisticsSnapshot(stored);
  }
  return peer;
}

/**
 * Serialise a Set of string identifiers.
 *
 * @param {Set<string>} values - Source Set.
 * @returns {string[]} Sorted unique identifiers.
 */
function serialiseIdentifierSet(
  values
) {
  if (!(values instanceof Set)) {
    return [];
  }

  return Array.from(
    values,
    (value) =>
      normaliseRequiredIdentifier(
        value
      )
  )
    .filter(Boolean)
    .sort();
}

/**
 * Apply a fatal-squash statistics snapshot to connected backup-GM state.
 *
 * @param {object} snapshot - Normalised statistics snapshot.
 */
export function applyAuthoritativeStatisticsSnapshot(
  snapshot
) {
  const statistics =
    getAuthoritativeStatisticsState();

  if (
    !statistics ||
    !snapshot
  ) {
    return;
  }

  statistics.totalFatalSquashEvents =
    snapshot.totalFatalSquashEvents;

  replaceCountMap(
    statistics.byScene,
    snapshot.byScene
  );

  replaceCountMap(
    statistics.byVariant,
    snapshot.byVariant
  );

  replaceCountMap(
    statistics.byType,
    snapshot.byType
  );

  replaceCountMap(
    statistics.byUser,
    snapshot.byUser
  );

  replaceCountMap(
    statistics.byToken,
    snapshot.byToken
  );

  replaceCountMap(
    statistics.byTokenType,
    snapshot.byTokenType
  );

  replaceIdentifierSet(
    statistics.reachedTokenMilestones,
    snapshot.reachedTokenMilestones
  );

  replaceIdentifierSet(
    statistics.reachedTokenTypeMilestones,
    snapshot.reachedTokenTypeMilestones
  );

  statistics.firstFatalSquashAt =
    snapshot.firstFatalSquashAt;

  statistics.lastFatalSquashAt =
    snapshot.lastFatalSquashAt;
}

/**
 * Replace one identifier Set from normalised values.
 *
 * @param {Set<string>} target - Destination Set.
 * @param {string[]} values - Normalised identifiers.
 */
function replaceIdentifierSet(
  target,
  values
) {
  if (!(target instanceof Set)) {
    return;
  }

  target.clear();

  for (
    const value of
    values ??
    []
  ) {
    const identifier =
      normaliseRequiredIdentifier(
        value
      );

    if (identifier) {
      target.add(
        identifier
      );
    }
  }
}

/**
 * Serialise one count Map.
 *
 * @param {Map<string, number>} countMap - Source Map.
 * @returns {object} Plain count object.
 */
function serialiseCountMap(countMap) {
  const result =
    {};

  if (!(countMap instanceof Map)) {
    return result;
  }

  for (
    const [
      key,
      value
    ] of countMap
  ) {
    if (
      typeof key !==
        "string" ||
      key.length ===
        0
    ) {
      continue;
    }

    result[key] =
      normaliseNonNegativeInteger(
        value
      );
  }

  return result;
}

/**
 * Replace one count Map from a normalised plain object.
 *
 * @param {Map<string, number>} countMap - Destination Map.
 * @param {object} values - Normalised count data.
 */
function replaceCountMap(
  countMap,
  values
) {
  if (!(countMap instanceof Map)) {
    return;
  }

  countMap.clear();

  for (
    const [
      key,
      value
    ] of Object.entries(
      values ??
      {}
    )
  ) {
    if (
      key.length >
        0 &&
      value >
        0
    ) {
      countMap.set(
        key,
        value
      );
    }
  }
}

/**
 * Normalise one fatal-squash statistics snapshot.
 *
 * @param {unknown} snapshot - Candidate statistics data.
 * @returns {object} Safe statistics snapshot.
 */
export function normaliseStatisticsSnapshot(
  snapshot
) {
  if (
    !snapshot ||
    typeof snapshot !==
      "object"
  ) {
    return createEmptyStatisticsSnapshot();
  }

  return {
    totalFatalSquashEvents:
      normaliseNonNegativeInteger(
        snapshot.totalFatalSquashEvents
      ),

    byScene:
      normaliseCountObject(
        snapshot.byScene
      ),

    byVariant:
      normaliseCountObject(
        snapshot.byVariant
      ),

    byType:
      normaliseCountObject(
        snapshot.byType
      ),

    byUser:
      normaliseCountObject(
        snapshot.byUser
      ),

    byToken:
      normaliseCountObject(
        snapshot.byToken
      ),

    byTokenType:
      normaliseCountObject(
        snapshot.byTokenType
      ),

    reachedTokenMilestones:
      normaliseIdentifierArray(
        snapshot.reachedTokenMilestones
      ),

    reachedTokenTypeMilestones:
      normaliseIdentifierArray(
        snapshot.reachedTokenTypeMilestones
      ),

    firstFatalSquashAt:
      normaliseNullableTimestamp(
        snapshot.firstFatalSquashAt
      ),

    lastFatalSquashAt:
      normaliseNullableTimestamp(
        snapshot.lastFatalSquashAt
      )
  };
}

/**
 * Normalise an array of milestone identifiers.
 *
 * @param {unknown} values - Candidate identifier array.
 * @returns {string[]} Unique identifiers.
 */
function normaliseIdentifierArray(
  values
) {
  if (!Array.isArray(values)) {
    return [];
  }

  return Array.from(
    new Set(
      values
        .map(
          (value) =>
            normaliseRequiredIdentifier(
              value
            )
        )
        .filter(Boolean)
    )
  );
}

/**
 * Return an empty socket-safe fatal-squash statistics snapshot.
 *
 * @returns {object} Empty statistics.
 */
function createEmptyStatisticsSnapshot() {
  return {
    totalFatalSquashEvents: 0,
    byScene: {},
    byVariant: {},
    byType: {},
    byUser: {},
    byToken: {},
    byTokenType: {},
    reachedTokenMilestones: [],
    reachedTokenTypeMilestones: [],
    firstFatalSquashAt: null,
    lastFatalSquashAt: null
  };
}

/**
 * Normalise a plain count object.
 *
 * @param {unknown} values - Candidate count data.
 * @returns {object} Safe count object.
 */
function normaliseCountObject(values) {
  const result =
    {};

  if (
    !values ||
    typeof values !==
      "object" ||
    Array.isArray(
      values
    )
  ) {
    return result;
  }

  for (
    const [
      key,
      value
    ] of Object.entries(
      values
    )
  ) {
    const validKey =
      normaliseRequiredIdentifier(
        key
      );

    const count =
      normaliseNonNegativeInteger(
        value
      );

    if (
      validKey &&
      count >
        0
    ) {
      result[validKey] =
        count;
    }
  }

  return result;
}

