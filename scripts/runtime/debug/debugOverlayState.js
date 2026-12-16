// scripts/runtime/debug/debugOverlayState.js

import {
  normaliseNonNegativeIntegerForRuntime
} from "../state/runtimeStateShared.js";

/**
 * Purpose
 *
 * This module owns the plain local debug overlay runtime state shape. It creates
 * and repairs the mutable state object, normalises trail and wall snapshots,
 * and provides small mutation helpers beneath DebugOverlayRuntimeService.
 */

/**
 * Create empty local debug overlay runtime state.
 *
 * @returns {object} Mutable local debug overlay state.
 */
export function createDebugOverlayRuntimeState() {
  const emptySnapshot =
    Object.freeze(
      []
    );

  return {
    enabled:
      false,

    container:
      null,

    layers:
      Object.create(
        null
      ),

    revision:
      0,

    lastDrawnRevision:
      null,

    trails:
      emptySnapshot,

    trailSnapshot:
      emptySnapshot,

    wallGeometry:
      null,

    wallSnapshot:
      null,

    resourceNodes:
      emptySnapshot,

    trailEcology:
      null,

    trailEcologySummary:
      null,

    showLevelDebug:
      true,

    showRenderDepthDebug:
      true,

    selectedPopulationLevel:
      null,

    activeViewedLevel:
      null,

    activeElevationBand:
      null,

    levelRevision:
      0,

    renderSummary:
      null
  };
}

/**
 * Ensure the runtime has the current local debug overlay state shape.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {object} Mutable debug overlay state.
 */
export function ensureDebugOverlayRuntimeState(
  currentRuntime
) {
  if (
    !currentRuntime.debugOverlay ||
    typeof currentRuntime.debugOverlay !==
      "object"
  ) {
    currentRuntime.debugOverlay =
      createDebugOverlayRuntimeState();
  }

  const debugState =
    currentRuntime.debugOverlay;

  debugState.enabled =
    debugState.enabled ===
      true;

  if (
    !debugState.layers ||
    typeof debugState.layers !==
      "object"
  ) {
    debugState.layers =
      Object.create(
        null
      );
  }

  debugState.revision =
    normaliseNonNegativeIntegerForRuntime(
      debugState.revision
    );

  if (
    !Array.isArray(
      debugState.trails
    )
  ) {
    debugState.trails =
      Object.freeze(
        []
      );
  }

  if (
    !Array.isArray(
      debugState.trailSnapshot
    )
  ) {
    debugState.trailSnapshot =
      debugState.trails;
  }

  if (
    !Array.isArray(
      debugState.resourceNodes
    )
  ) {
    debugState.resourceNodes =
      Object.freeze(
        []
      );
  }

  if (
    debugState.container ===
      undefined
  ) {
    debugState.container =
      null;
  }

  if (
    debugState.lastDrawnRevision ===
      undefined
  ) {
    debugState.lastDrawnRevision =
      null;
  }

  if (
    debugState.wallGeometry ===
      undefined
  ) {
    debugState.wallGeometry =
      null;
  }

  if (
    debugState.wallSnapshot ===
      undefined
  ) {
    debugState.wallSnapshot =
      null;
  }

  if (
    debugState.trailEcology ===
      undefined
  ) {
    debugState.trailEcology =
      null;
  }

  if (
    debugState.trailEcologySummary ===
      undefined
  ) {
    debugState.trailEcologySummary =
      null;
  }

  debugState.showLevelDebug =
    debugState.showLevelDebug !==
      false;

  debugState.showRenderDepthDebug =
    debugState.showRenderDepthDebug !==
      false;

  if (
    debugState.selectedPopulationLevel ===
      undefined
  ) {
    debugState.selectedPopulationLevel =
      null;
  }

  if (
    debugState.activeViewedLevel ===
      undefined
  ) {
    debugState.activeViewedLevel =
      null;
  }

  if (
    debugState.activeElevationBand ===
      undefined
  ) {
    debugState.activeElevationBand =
      null;
  }

  debugState.levelRevision =
    normaliseNonNegativeIntegerForRuntime(
      debugState.levelRevision
    );

  if (
    debugState.renderSummary ===
      undefined
  ) {
    debugState.renderSummary =
      null;
  }

  return debugState;
}

/**
 * Increment and return the local debug overlay revision.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {number} New debug revision.
 */
export function incrementDebugOverlayRevisionForRuntime(
  currentRuntime
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.revision =
    normaliseNonNegativeIntegerForRuntime(
      debugState.revision
    ) +
    1;

  return debugState.revision;
}

/**
 * Return whether the local debug overlay is currently enabled.
 *
 * @param {object} currentRuntime - Runtime to inspect.
 * @returns {boolean} True when the local overlay is enabled.
 */
export function isDebugOverlayEnabledForRuntime(
  currentRuntime
) {
  return ensureDebugOverlayRuntimeState(
    currentRuntime
  ).enabled ===
    true;
}

/**
 * Set whether the local debug overlay is enabled.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {boolean} enabled - Requested enabled state.
 * @returns {boolean} Stored enabled state.
 */
export function setDebugOverlayEnabledForRuntime(
  currentRuntime,
  enabled
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.enabled =
    enabled ===
      true;

  return debugState.enabled;
}

/**
 * Store the local debug overlay PIXI container reference.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {object|null} container - PIXI container or null.
 * @returns {object|null} Stored container reference.
 */
export function setDebugOverlayContainerForRuntime(
  currentRuntime,
  container
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.container =
    container ??
    null;

  return debugState.container;
}

/**
 * Clear the local debug overlay PIXI container reference.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {null} Always null.
 */
export function clearDebugOverlayContainerForRuntime(
  currentRuntime
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.container =
    null;

  debugState.layers =
    Object.create(
      null
    );

  debugState.lastDrawnRevision =
    null;

  return null;
}

/**
 * Store a local immutable snapshot of generated procedural trails.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {readonly object[]} trails - Generated trail collection.
 * @returns {ReadonlyArray<object>} Stored trail snapshot.
 */
export function setDebugTrailSnapshotForRuntime(
  currentRuntime,
  trails
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  const trailSnapshot =
    normaliseDebugTrailSnapshot(
      trails
    );

  debugState.trails =
    trailSnapshot;

  debugState.trailSnapshot =
    trailSnapshot;

  return trailSnapshot;
}

/**
 * Clear the local generated trail snapshot used by the debug overlay.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {ReadonlyArray<object>} Empty trail snapshot.
 */
export function clearDebugTrailSnapshotForRuntime(
  currentRuntime
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  const emptySnapshot =
    Object.freeze(
      []
    );

  debugState.trails =
    emptySnapshot;

  debugState.trailSnapshot =
    emptySnapshot;

  return emptySnapshot;
}

/**
 * Store the current wall snapshot reference in local debug state.
 *
 * Runtime wall geometry remains the source of truth. The debug snapshot stores
 * only plain references to already-derived immutable wall data for the overlay.
 *
 * This helper mutates only the local debug overlay state.
 * DebugOverlayRuntimeService decides when callers should also bump the debug
 * revision.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {Readonly<object>|null} Stored wall snapshot or null.
 */
export function updateRuntimeDebugWallSnapshot(
  currentRuntime
) {
  if (
    !currentRuntime ||
    typeof currentRuntime !==
      "object"
  ) {
    return null;
  }

  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  const wallGeometry =
    currentRuntime.wallGeometry &&
    typeof currentRuntime.wallGeometry ===
      "object"
      ? currentRuntime.wallGeometry
      : null;

  if (!wallGeometry) {
    debugState.wallGeometry =
      null;

    debugState.wallSnapshot =
      null;

    return null;
  }

  const segments =
    Array.isArray(
      wallGeometry.segments
    )
      ? wallGeometry.segments
      : Object.freeze(
          []
        );

  const wallSnapshot =
    Object.freeze({
      sceneId:
        typeof wallGeometry.sceneId ===
          "string"
          ? wallGeometry.sceneId
          : null,

      revision:
        normaliseNonNegativeIntegerForRuntime(
          wallGeometry.revision
        ),

      builtAt:
        normaliseNullableTimestamp(
          wallGeometry.builtAt
        ),

      segments
    });

  debugState.wallGeometry =
    wallGeometry;

  debugState.wallSnapshot =
    wallSnapshot;

  return wallSnapshot;
}

/**
 * Clear Scene-specific debug overlay data during runtime reset.
 *
 * The enabled flag is intentionally preserved so a GM who enabled the overlay
 * can keep it enabled across Scene rebuilds. PIXI destruction remains owned by
 * debugOverlay.js and lifecycle.js.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 */
export function clearRuntimeDebugOverlaySceneState(
  currentRuntime,
  incrementDebugRevision = null
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  const emptySnapshot =
    Object.freeze(
      []
    );

  debugState.container =
    null;

  debugState.layers =
    Object.create(
      null
    );

  debugState.trails =
    emptySnapshot;

  debugState.trailSnapshot =
    emptySnapshot;

  debugState.wallGeometry =
    null;

  debugState.wallSnapshot =
    null;

  debugState.resourceNodes =
    emptySnapshot;

  debugState.trailEcology =
    null;

  debugState.trailEcologySummary =
    null;

  debugState.selectedPopulationLevel =
    null;

  debugState.activeViewedLevel =
    null;

  debugState.activeElevationBand =
    null;

  debugState.levelRevision =
    0;

  debugState.renderSummary =
    null;

  debugState.lastDrawnRevision =
    null;

  if (
    typeof incrementDebugRevision ===
      "function"
  ) {
    incrementDebugRevision(
      currentRuntime
    );
  }
}


/**
 * Store level and render debug metadata.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {object} [metadata={}] - Plain level/render metadata.
 * @returns {Readonly<object>} Stored debug metadata snapshot.
 */
export function setDebugLevelAndRenderSnapshotForRuntime(
  currentRuntime,
  metadata = {}
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.selectedPopulationLevel =
    normaliseDebugLevelDescriptor(
      metadata.populationLevel ??
      metadata.selectedPopulationLevel
    );

  debugState.activeViewedLevel =
    normaliseDebugLevelDescriptor(
      metadata.activeViewedLevel
    );

  debugState.activeElevationBand =
    normaliseDebugElevationBand(
      metadata.activeElevationBand ??
      metadata.activeViewedLevel?.elevationBand
    );

  debugState.levelRevision =
    normaliseNonNegativeIntegerForRuntime(
      metadata.levelRevision
    );

  debugState.renderSummary =
    normaliseDebugRenderSummary(
      metadata.renderSummary ??
      metadata.rendering ??
      metadata.renderPolicy
    );

  return Object.freeze({
    selectedPopulationLevel:
      debugState.selectedPopulationLevel,

    activeViewedLevel:
      debugState.activeViewedLevel,

    activeElevationBand:
      debugState.activeElevationBand,

    levelRevision:
      debugState.levelRevision,

    renderSummary:
      debugState.renderSummary
  });
}

/**
 * Set whether level-debug labels should be drawn by the existing overlay.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {boolean} enabled - Requested state.
 * @returns {boolean} Stored state.
 */
export function setDebugLevelDebugEnabledForRuntime(
  currentRuntime,
  enabled
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.showLevelDebug =
    enabled !==
      false;

  return debugState.showLevelDebug;
}

/**
 * Set whether render-depth labels should be drawn by the existing overlay.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {boolean} enabled - Requested state.
 * @returns {boolean} Stored state.
 */
export function setDebugRenderDepthDebugEnabledForRuntime(
  currentRuntime,
  enabled
) {
  const debugState =
    ensureDebugOverlayRuntimeState(
      currentRuntime
    );

  debugState.showRenderDepthDebug =
    enabled !==
      false;

  return debugState.showRenderDepthDebug;
}


/**
 * Normalise one level descriptor for local debug state.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>|null} Frozen level descriptor or null.
 */
function normaliseDebugLevelDescriptor(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  return Object.freeze({
    provider:
      normaliseDebugOptionalString(
        value.provider ??
        value.levelProvider
      ),

    levelId:
      normaliseDebugOptionalString(
        value.levelId ??
        value.id
      ),

    levelLabel:
      normaliseDebugOptionalString(
        value.levelLabel ??
        value.label ??
        value.name
      ),

    elevationBand:
      normaliseDebugElevationBand(
        value.elevationBand
      )
  });
}

/**
 * Normalise a render summary for local debug state.
 *
 * @param {unknown} value - Candidate render summary.
 * @returns {Readonly<object>|null} Frozen render summary or null.
 */
function normaliseDebugRenderSummary(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  return Object.freeze({
    renderLayerMode:
      normaliseDebugOptionalString(
        value.renderLayerMode ??
        value.layerMode
      ),

    renderDepthBand:
      normaliseDebugOptionalString(
        value.renderDepthBand ??
        value.depthBand
      ),

    baseZIndex:
      normaliseDebugOptionalFiniteNumber(
        value.baseZIndex ??
        value.zIndex
      )
  });
}

/**
 * Normalise an elevation band for local debug state.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<object>|null} Frozen band or null.
 */
function normaliseDebugElevationBand(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  const bottom =
    normaliseDebugOptionalFiniteNumber(
      value.bottom ??
      value.min ??
      value.minimum
    );

  const top =
    normaliseDebugOptionalFiniteNumber(
      value.top ??
      value.max ??
      value.maximum
    );

  return bottom ===
    null &&
    top ===
      null
    ? null
    : Object.freeze({
        bottom,
        top
      });
}

/**
 * Normalise an optional string for local debug metadata.
 *
 * @param {unknown} value - Candidate string.
 * @returns {string|null} String or null.
 */
function normaliseDebugOptionalString(
  value
) {
  return typeof value ===
    "string" &&
    value.trim().length >
      0
    ? value.trim()
    : null;
}

/**
 * Normalise an optional finite number for local debug metadata.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Finite number or null.
 */
function normaliseDebugOptionalFiniteNumber(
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

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * Normalise one generated trail collection for local debug drawing.
 *
 * @param {unknown} trails - Candidate generated trail array.
 * @returns {ReadonlyArray<object>} Frozen shallow trail snapshot.
 */
export function normaliseDebugTrailSnapshot(
  trails
) {
  if (
    !Array.isArray(
      trails
    )
  ) {
    return Object.freeze(
      []
    );
  }

  return Object.freeze(
    trails.map(
      normaliseDebugTrail
    )
  );
}

/**
 * Normalise one generated trail for local debug drawing.
 *
 * @param {unknown} trail - Candidate trail.
 * @returns {Readonly<object>} Frozen trail snapshot.
 */
function normaliseDebugTrail(
  trail
) {
  if (
    !trail ||
    typeof trail !==
      "object" ||
    Array.isArray(
      trail
    )
  ) {
    return Object.freeze({
      id:
        null,

      points:
        Object.freeze(
          []
        )
    });
  }

  const points =
    Array.isArray(
      trail.points
    )
      ? trail.points.map(
          normaliseDebugPoint
        ).filter(
          Boolean
        )
      : [];

  return Object.freeze({
    ...trail,

    points:
      Object.freeze(
        points
      )
  });
}

/**
 * Normalise one trail point for local debug drawing.
 *
 * @param {unknown} point - Candidate point.
 * @returns {Readonly<object>|null} Frozen point or null.
 */
function normaliseDebugPoint(
  point
) {
  const x =
    Number(
      point?.x ??
      point?.[0]
    );

  const y =
    Number(
      point?.y ??
      point?.[1]
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y
  });
}

/**
 * Normalise a nullable timestamp for debug snapshots.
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

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}
