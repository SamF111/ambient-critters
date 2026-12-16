// scripts/interactions/squashing/squashingInteractionTracking.js

import {
  resolveSquashingServiceOrDefault
} from "./SquashingService.js";

import {
  clearAllTokenMovementSnapshots,
  clearTokenMovementSnapshot
} from "./squashingMovementSnapshotStore.js";

import {
  clearContactLatchesForToken
} from "./squashingContactLatches.js";

import {
  clearActiveCritterContactsForScene,
  clearAllActiveCritterContacts,
  getRuntime
} from "./squashingRuntimeAccess.js";

import {
  isTokenEligibleForLocalSquashing
} from "./squashingTokenPolicy.js";

import {
  createMovementSnapshotKey,
  getCurrentSceneId,
  normaliseIdentifier
} from "./squashingValueUtils.js";

import {
  stopAllVisualMovementTrackers,
  stopVisualMovementTracker
} from "./squashingVisualMovementTracking.js";

/**
 * Determine whether a configured local population is available for collision
 * and interaction processing.
 *
 * Scene configuration, semantic intensity, requested population resolution,
 * and CritterType limits are owned by lifecycle and rendering code. This
 * helper consumes only their resolved runtime result.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @param {string|null} [expectedSceneId=null] - Optional expected Scene ID.
 * @returns {boolean} True when local interaction may proceed.
 */
export function isConfiguredPopulationRunning(
  runtime,
  expectedSceneId = null
) {
  if (
    !runtime ||
    typeof runtime !==
      "object" ||
    runtime.running !==
      true ||
    runtime
      .activeSceneConfiguration
      ?.enabled !==
        true ||
    !runtime.activePreset ||
    typeof runtime.activePreset !==
      "object" ||
    !Number.isInteger(
      runtime.requestedPopulation
    ) ||
    runtime.requestedPopulation <=
      0 ||
    !Number.isInteger(
      runtime.renderedPopulation
    ) ||
    runtime.renderedPopulation <=
      0 ||
    !Array.isArray(
      runtime.critters
    ) ||
    runtime.critters.length !==
      runtime.renderedPopulation
  ) {
    return false;
  }

  const runtimeSceneId =
    normaliseIdentifier(
      runtime.sceneId
    );

  if (!runtimeSceneId) {
    return false;
  }

  const normalisedExpectedSceneId =
    normaliseIdentifier(
      expectedSceneId
    );

  if (
    normalisedExpectedSceneId &&
    normalisedExpectedSceneId !==
      runtimeSceneId
  ) {
    return false;
  }

  return true;
}

/**
 * Determine whether local squashing is currently blocked by Foundry's pause
 * state.
 *
 * @returns {boolean} True when squashing should not be processed.
 */
export function isLocalSquashingBlockedByGamePause() {
  return resolveSquashingServiceOrDefault(
    getRuntime()
  ).isBlockedByPause();
}

/**
 * Clear transient squashing state when a paused game blocks interaction.
 *
 * The current movement must not be remembered and then applied after unpause.
 * This keeps paused scenes free from delayed squashing side effects.
 */
export function clearInteractionTrackingForPausedGame() {
  clearAllTokenMovementSnapshots();
  stopAllVisualMovementTrackers();
}

/**
 * Remove stale local tracking after the configured population disappears.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 */
export function clearInteractionTrackingForUnavailablePopulation(
  runtime
) {
  clearAllTokenMovementSnapshots();

  stopAllVisualMovementTrackers();

  const sceneId =
    normaliseIdentifier(
      runtime?.sceneId
    ) ??
    getCurrentSceneId();

  if (sceneId) {
    clearActiveCritterContactsForScene(
      sceneId
    );
  }
}

/**
 * Handle an applied placed-token opt-out change.
 *
 * Disabling squashing immediately removes the token's pending movement
 * snapshot, visual tracker, and contact latches. Enabling squashing does not
 * manufacture a contact while the token is already overlapping a critter.
 *
 * @param {object} options - Token update values.
 * @param {object} options.tokenDocument - Updated TokenDocument.
 * @param {string} options.sceneId - Parent Scene ID.
 * @param {string} options.tokenId - Token ID.
 */
export function handleTokenSquashingConfigurationChange({
  tokenDocument,
  sceneId,
  tokenId
}) {
  if (
    isTokenEligibleForLocalSquashing(
      tokenDocument
    )
  ) {
    return;
  }

  clearInteractionTrackingForToken(
    sceneId,
    tokenId
  );
}

/**
 * Remove all local tracking and contact state for one placed Token.
 *
 * @param {string} sceneId - Scene ID.
 * @param {string} tokenId - Token ID.
 */
export function clearInteractionTrackingForToken(
  sceneId,
  tokenId
) {
  const trackerKey =
    createMovementSnapshotKey(
      sceneId,
      tokenId
    );

  clearTokenMovementSnapshot(
    sceneId,
    tokenId
  );

  stopVisualMovementTracker(
    trackerKey
  );

  clearContactLatchesForToken(
    sceneId,
    tokenId
  );
}

/** Clear every transient movement, visual tracker, and contact latch. */
export function clearAllInteractionTracking() {
  clearAllTokenMovementSnapshots();
  stopAllVisualMovementTrackers();
  clearAllActiveCritterContacts();
}
