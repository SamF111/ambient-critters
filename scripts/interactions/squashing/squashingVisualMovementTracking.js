// scripts/interactions/squashing/squashingVisualMovementTracking.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  isCritterSquashingEnabled
} from "../../config/moduleSettings.js";

import {
  VISUAL_MOVEMENT_MAXIMUM_AGE_MS
} from "./squashingConstants.js";

import {
  getRenderedTokenCenter,
  getTokenPlaceable,
  hasRenderedTokenArrived,
  resolveCurrentTokenDocument
} from "./squashingTokenAccess.js";

import {
  isTokenEligibleForLocalSquashing
} from "./squashingTokenPolicy.js";

import {
  getRuntime
} from "./squashingRuntimeAccess.js";

import {
  createMovementSnapshotKey,
  getCurrentSceneId
} from "./squashingValueUtils.js";

let visualMovementTickerCallback = null;

/**
 * Active rendered movement trackers processed by one shared ticker callback.
 * Keys use the form sceneId:tokenId.
 */
const visualMovementTrackers = new Map();

let visualMovementTrackingCallbacks = Object.freeze({});

/**
 * Configure controller-owned orchestration callbacks used by movement tracking.
 *
 * @param {object} callbacks - Callback collection.
 */
export function setVisualMovementTrackingCallbacks(callbacks) {
  visualMovementTrackingCallbacks =
    callbacks &&
    typeof callbacks === "object"
      ? Object.freeze({ ...callbacks })
      : Object.freeze({});
}

function isLocalSquashingBlockedByGamePause() {
  return visualMovementTrackingCallbacks
    .isLocalSquashingBlockedByGamePause?.() === true;
}

function clearInteractionTrackingForPausedGame() {
  visualMovementTrackingCallbacks
    .clearInteractionTrackingForPausedGame?.();
}

function isConfiguredPopulationRunning(runtime, expectedSceneId = null) {
  return visualMovementTrackingCallbacks
    .isConfiguredPopulationRunning?.(
      runtime,
      expectedSceneId
    ) === true;
}

function clearInteractionTrackingForUnavailablePopulation(runtime) {
  visualMovementTrackingCallbacks
    .clearInteractionTrackingForUnavailablePopulation?.(
      runtime
    );
}

function clearInteractionTrackingForToken(sceneId, tokenId) {
  visualMovementTrackingCallbacks
    .clearInteractionTrackingForToken?.(
      sceneId,
      tokenId
    );
}

function detectCritterContactsAlongSegment(options) {
  visualMovementTrackingCallbacks
    .detectCritterContactsAlongSegment?.(
      options
    );
}

/**
 * Start tracking one rendered token movement.
 *
 * A previous tracker for the same token is replaced. If no rendered placeable
 * or ticker exists, the movement is treated as instantaneous and checked once.
 *
 * @param {object} movementSnapshot - Captured TokenDocument movement.
 * @param {object} runtime - Active Ambient Critters runtime.
 */
export function startVisualMovementTracker(movementSnapshot, runtime) {
  if (isLocalSquashingBlockedByGamePause()) {
    clearInteractionTrackingForPausedGame();

    return;
  }

  const trackerKey = createMovementSnapshotKey(
    movementSnapshot.sceneId,
    movementSnapshot.tokenId
  );

  stopVisualMovementTracker(trackerKey);

  const tokenPlaceable =
    getTokenPlaceable(
      movementSnapshot.tokenId
    );

  const tokenDocument =
    resolveCurrentTokenDocument({
      sceneId:
        movementSnapshot.sceneId,

      tokenId:
        movementSnapshot.tokenId,

      tokenPlaceable
    });

  if (
    !isTokenEligibleForLocalSquashing(
      tokenDocument
    )
  ) {
    clearInteractionTrackingForToken(
      movementSnapshot.sceneId,
      movementSnapshot.tokenId
    );

    return;
  }

  const ticker =
    globalThis.canvas?.app?.ticker;

  if (
    !tokenPlaceable ||
    !ticker ||
    typeof ticker.add !== "function" ||
    typeof ticker.remove !== "function"
  ) {
    detectCritterContactsAlongSegment({
      movementSnapshot,
      runtime,
      startX: movementSnapshot.fromCenterX,
      startY: movementSnapshot.fromCenterY,
      endX: movementSnapshot.toCenterX,
      endY: movementSnapshot.toCenterY
    });

    return;
  }

  visualMovementTrackers.set(trackerKey, {
    movementSnapshot,
    previousCenterX: movementSnapshot.fromCenterX,
    previousCenterY: movementSnapshot.fromCenterY,
    startedAt: Date.now()
  });

  ensureVisualMovementTicker();
}

/**
 * Register the one shared ticker callback used by all active token movements.
 */
export function ensureVisualMovementTicker() {
  if (visualMovementTickerCallback) return;

  const ticker = globalThis.canvas?.app?.ticker;

  if (!ticker || typeof ticker.add !== "function") return;

  visualMovementTickerCallback = updateVisualMovementTrackers;
  ticker.add(visualMovementTickerCallback);
}

/**
 * Advance every rendered token movement tracker.
 *
 * Each tick sweeps only the distance travelled by the visible token since the
 * previous tick. Fast frames remain safe because every short segment uses the
 * same continuous segment-versus-rectangle collision calculation.
 */
export function updateVisualMovementTrackers() {
  if (isLocalSquashingBlockedByGamePause()) {
    clearInteractionTrackingForPausedGame();

    return;
  }

  const runtime =
    getRuntime();

  if (
    !isConfiguredPopulationRunning(
      runtime
    )
  ) {
    clearInteractionTrackingForUnavailablePopulation(
      runtime
    );

    return;
  }

  for (
    const [
      trackerKey,
      tracker
    ] of
    visualMovementTrackers
  ) {
    const movementSnapshot =
      tracker.movementSnapshot;

    if (
      !isCritterSquashingEnabled() ||
      !isConfiguredPopulationRunning(
        runtime,
        movementSnapshot.sceneId
      ) ||
      getCurrentSceneId() !==
        movementSnapshot.sceneId
    ) {
      stopVisualMovementTracker(
        trackerKey
      );

      continue;
    }

    const tokenPlaceable =
      getTokenPlaceable(
        movementSnapshot.tokenId
      );

    const tokenDocument =
      resolveCurrentTokenDocument({
        sceneId:
          movementSnapshot.sceneId,

        tokenId:
          movementSnapshot.tokenId,

        tokenPlaceable
      });

    if (
      !isTokenEligibleForLocalSquashing(
        tokenDocument
      )
    ) {
      clearInteractionTrackingForToken(
        movementSnapshot.sceneId,
        movementSnapshot.tokenId
      );

      continue;
    }

    const renderedCenter =
      getRenderedTokenCenter(
        tokenPlaceable,
        movementSnapshot
      );

    if (!renderedCenter) {
      if (
        Date.now() -
        tracker.startedAt >=
        VISUAL_MOVEMENT_MAXIMUM_AGE_MS
      ) {
        stopVisualMovementTracker(
          trackerKey
        );
      }

      continue;
    }

    detectCritterContactsAlongSegment({
      movementSnapshot,
      runtime,

      startX:
        tracker.previousCenterX,

      startY:
        tracker.previousCenterY,

      endX:
        renderedCenter.x,

      endY:
        renderedCenter.y
    });

    tracker.previousCenterX =
      renderedCenter.x;

    tracker.previousCenterY =
      renderedCenter.y;

    const movementExpired =
      Date.now() -
      tracker.startedAt >=
      VISUAL_MOVEMENT_MAXIMUM_AGE_MS;

    if (
      hasRenderedTokenArrived(
        movementSnapshot,
        renderedCenter
      ) ||
      movementExpired
    ) {
      stopVisualMovementTracker(
        trackerKey
      );
    }
  }
}

/**
 * Stop one rendered movement tracker and remove the shared ticker when idle.
 *
 * @param {string} trackerKey - Composite Scene and Token key.
 */
export function stopVisualMovementTracker(trackerKey) {
  visualMovementTrackers.delete(trackerKey);

  if (
    visualMovementTrackers.size > 0 ||
    !visualMovementTickerCallback
  ) {
    return;
  }

  removeVisualMovementTicker();
}

/**
 * Stop all rendered movement trackers.
 */
export function stopAllVisualMovementTrackers() {
  visualMovementTrackers.clear();
  removeVisualMovementTicker();
}

/**
 * Remove the shared rendered movement ticker callback.
 */
export function removeVisualMovementTicker() {
  if (!visualMovementTickerCallback) return;

  const ticker = globalThis.canvas?.app?.ticker;

  if (ticker && typeof ticker.remove === "function") {
    try {
      ticker.remove(visualMovementTickerCallback);
    } catch (error) {
      reportDiagnostic({
        code:
          "squashing.visual-movement-ticker-remove-failed",
        severity:
          "warn",
        message:
          "The visual squashing ticker could not be removed cleanly.",
        context: {
          trackerCount:
            visualMovementTrackers.size
        },
        nextAction:
          "Reload the Scene if visual squashing tracking continues after it should stop.",
        error
      });
    }
  }

  visualMovementTickerCallback = null;
}
