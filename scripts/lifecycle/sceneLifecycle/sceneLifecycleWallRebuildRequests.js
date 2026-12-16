// scripts/lifecycle/sceneLifecycle/sceneLifecycleWallRebuildRequests.js

import {
  normaliseOptionalIdentifier
} from "./sceneLifecycleValues.js";

/**
 * Create one debounced wall-snapshot rebuild request.
 *
 * @param {object} options - Request options.
 * @param {string} options.reason - Diagnostic rebuild reason.
 * @param {boolean} options.rebuildPopulation - Whether the population must be rebuilt.
 * @returns {Readonly<{ reason: string, rebuildPopulation: boolean }>} Rebuild request.
 */
export function createWallSnapshotRebuildRequest({
  reason,
  rebuildPopulation
}) {
  return Object.freeze({
    reason:
      normaliseOptionalIdentifier(
        reason
      ) ??
      "wall-navigation",

    rebuildPopulation:
      rebuildPopulation ===
        true
  });
}

/**
 * Merge two debounced wall-snapshot rebuild requests.
 *
 * Any population-rebuild request upgrades the merged request. This prevents a
 * quick sequence such as "open door, then move wall" from being incorrectly
 * downgraded to a snapshot-only refresh.
 *
 * @param {object|null} currentRequest - Existing pending request.
 * @param {object} nextRequest - New request.
 * @returns {Readonly<{ reason: string, rebuildPopulation: boolean }>} Merged request.
 */
export function mergeWallSnapshotRebuildRequests(
  currentRequest,
  nextRequest
) {
  if (!currentRequest) {
    return nextRequest;
  }

  const currentReason =
    normaliseOptionalIdentifier(
      currentRequest.reason
    ) ??
    "wall-navigation";

  const nextReason =
    normaliseOptionalIdentifier(
      nextRequest.reason
    ) ??
    "wall-navigation";

  const reason =
    currentReason ===
      nextReason
      ? currentReason
      : `${currentReason}+${nextReason}`;

  return Object.freeze({
    reason,

    rebuildPopulation:
      currentRequest.rebuildPopulation ===
        true ||
      nextRequest.rebuildPopulation ===
        true
  });
}
