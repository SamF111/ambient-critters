// scripts/interactions/squashing/squashingMovementSnapshotStore.js

import {
  MOVEMENT_SNAPSHOT_MAXIMUM_AGE_MS
} from "./squashingConstants.js";

import {
  createMovementSnapshotKey
} from "./squashingValueUtils.js";

/**
 * Movement snapshots captured by preUpdateToken and consumed by updateToken.
 * Keys use the form sceneId:tokenId.
 */
const tokenMovementSnapshots = new Map();

/**
 * Store one captured token movement snapshot.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @param {object} movementSnapshot - Captured movement snapshot.
 */
export function storeTokenMovementSnapshot(
  sceneId,
  tokenId,
  movementSnapshot
) {
  pruneExpiredTokenMovementSnapshots();

  tokenMovementSnapshots.set(
    createMovementSnapshotKey(
      sceneId,
      tokenId
    ),
    movementSnapshot
  );
}

/**
 * Return and remove a captured movement snapshot.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @returns {object|null} Captured movement snapshot or null.
 */
export function consumeTokenMovementSnapshot(
  sceneId,
  tokenId
) {
  const snapshotKey =
    createMovementSnapshotKey(
      sceneId,
      tokenId
    );

  const movementSnapshot =
    tokenMovementSnapshots.get(
      snapshotKey
    ) ??
    null;

  tokenMovementSnapshots.delete(
    snapshotKey
  );

  return movementSnapshot;
}

/**
 * Remove one captured movement snapshot.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 */
export function clearTokenMovementSnapshot(
  sceneId,
  tokenId
) {
  tokenMovementSnapshots.delete(
    createMovementSnapshotKey(
      sceneId,
      tokenId
    )
  );
}

/** Clear all captured movement snapshots. */
export function clearAllTokenMovementSnapshots() {
  tokenMovementSnapshots.clear();
}

/** Remove movement snapshots that never received a matching update hook. */
export function pruneExpiredTokenMovementSnapshots() {
  const oldestAllowedTimestamp =
    Date.now() -
    MOVEMENT_SNAPSHOT_MAXIMUM_AGE_MS;

  for (const [snapshotKey, snapshot] of tokenMovementSnapshots) {
    if (Number(snapshot?.capturedAt) < oldestAllowedTimestamp) {
      tokenMovementSnapshots.delete(snapshotKey);
    }
  }
}
