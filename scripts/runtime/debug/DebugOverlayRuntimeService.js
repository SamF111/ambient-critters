// scripts/runtime/debug/DebugOverlayRuntimeService.js

import {
  clearDebugOverlayContainerForRuntime,
  clearDebugTrailSnapshotForRuntime,
  clearRuntimeDebugOverlaySceneState,
  ensureDebugOverlayRuntimeState,
  incrementDebugOverlayRevisionForRuntime,
  isDebugOverlayEnabledForRuntime,
  setDebugLevelAndRenderSnapshotForRuntime,
  setDebugLevelDebugEnabledForRuntime,
  setDebugOverlayContainerForRuntime,
  setDebugOverlayEnabledForRuntime,
  setDebugRenderDepthDebugEnabledForRuntime,
  setDebugTrailSnapshotForRuntime,
  updateRuntimeDebugWallSnapshot
} from "./debugOverlayState.js";

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate
} from "../runtimeReferences.js";

/**
 * Runtime service for local debug overlay state.
 *
 * This service owns access to runtime.debugOverlay and its revision counter.
 * The lower-level debugOverlayState.js module remains a plain state-shape and
 * mutation-helper layer. Singleton-facing callers should use
 * debugOverlayRuntimeApi.js, while composition-root callers can use this
 * service directly through AmbientCrittersRuntime.
 */
export class DebugOverlayRuntimeService {
  /**
   * @param {object} options - Service options.
   * @param {object} options.runtime - Ambient Critters runtime owner.
   */
  constructor(
    options = {}
  ) {
    if (
      !isPlainObjectCandidate(
        options
      ) ||
      !isPlainObjectCandidate(
        options.runtime
      )
    ) {
      throw new TypeError(
        "Ambient Critters | DebugOverlayRuntimeService requires a runtime owner."
      );
    }

    this.runtime =
      options.runtime;
  }

  /**
   * Return the mutable local debug overlay runtime state.
   *
   * @returns {object} Mutable debug overlay state.
   */
  getState() {
    return ensureDebugOverlayRuntimeState(
      this.runtime
    );
  }

  /**
   * Return whether the local debug overlay is currently enabled.
   *
   * @returns {boolean} True when the local overlay is enabled.
   */
  isEnabled() {
    return isDebugOverlayEnabledForRuntime(
      this.runtime
    );
  }

  /**
   * Set whether the local debug overlay is enabled.
   *
   * The previous API incremented the debug revision every time this setter was
   * called. That behaviour is preserved here so debug rendering remains
   * conservative after UI toggles.
   *
   * @param {boolean} enabled - Requested enabled state.
   * @returns {boolean} Stored enabled state.
   */
  setEnabled(
    enabled
  ) {
    const debugOverlayEnabled =
      setDebugOverlayEnabledForRuntime(
        this.runtime,
        enabled
      );

    this.incrementRevision();

    return debugOverlayEnabled;
  }

  /**
   * Store the local debug overlay PIXI container reference.
   *
   * Container assignment itself does not bump the revision. This preserves the
   * previous API behaviour and keeps draw scheduling owned by the overlay
   * renderer.
   *
   * @param {object|null} container - PIXI container or null.
   * @returns {object|null} Stored container reference.
   */
  setContainer(
    container
  ) {
    return setDebugOverlayContainerForRuntime(
      this.runtime,
      container
    );
  }

  /**
   * Clear the local debug overlay PIXI container reference.
   *
   * @returns {null} Always null.
   */
  clearContainer() {
    clearDebugOverlayContainerForRuntime(
      this.runtime
    );

    this.incrementRevision();

    return null;
  }

  /**
   * Store a local immutable snapshot of generated procedural trails.
   *
   * @param {readonly object[]} trails - Generated trail collection.
   * @returns {ReadonlyArray<object>} Stored trail snapshot.
   */
  setTrailSnapshot(
    trails
  ) {
    const trailSnapshot =
      setDebugTrailSnapshotForRuntime(
        this.runtime,
        trails
      );

    this.incrementRevision();

    return trailSnapshot;
  }

  /**
   * Clear the local generated trail snapshot used by the debug overlay.
   *
   * @returns {ReadonlyArray<object>} Empty trail snapshot.
   */
  clearTrailSnapshot() {
    const emptySnapshot =
      clearDebugTrailSnapshotForRuntime(
        this.runtime
      );

    this.incrementRevision();

    return emptySnapshot;
  }

  /**
   * Store the current runtime-owned wall snapshot in local debug state.
   *
   * Wall geometry remains owned by WallGeometryRuntimeService. This method only
   * mirrors the already-built plain snapshot for local debug drawing.
   *
   * @param {object} [options={}] - Update options.
   * @param {boolean} [options.incrementRevision=false] - Whether to bump debug revision.
   * @returns {Readonly<object>|null} Stored wall snapshot or null.
   */
  updateWallSnapshot(
    options = {}
  ) {
    const wallSnapshot =
      updateRuntimeDebugWallSnapshot(
        this.runtime
      );

    if (
      options?.incrementRevision ===
        true
    ) {
      this.incrementRevision();
    }

    return wallSnapshot;
  }

  /**
   * Store plain level/render metadata for the debug overlay.
   *
   * @param {object} [metadata={}] - Level/render metadata.
   * @returns {Readonly<object>} Stored snapshot.
   */
  setLevelAndRenderSnapshot(
    metadata = {}
  ) {
    const snapshot =
      setDebugLevelAndRenderSnapshotForRuntime(
        this.runtime,
        metadata
      );

    this.incrementRevision();

    return snapshot;
  }

  /**
   * Enable or disable level labels in the existing debug overlay.
   *
   * @param {boolean} enabled - Requested state.
   * @returns {boolean} Stored state.
   */
  setLevelDebugEnabled(
    enabled
  ) {
    const stored =
      setDebugLevelDebugEnabledForRuntime(
        this.runtime,
        enabled
      );

    this.incrementRevision();

    return stored;
  }

  /**
   * Enable or disable render-depth labels in the existing debug overlay.
   *
   * @param {boolean} enabled - Requested state.
   * @returns {boolean} Stored state.
   */
  setRenderDepthDebugEnabled(
    enabled
  ) {
    const stored =
      setDebugRenderDepthDebugEnabledForRuntime(
        this.runtime,
        enabled
      );

    this.incrementRevision();

    return stored;
  }

  /**
   * Clear Scene-specific debug overlay data during runtime reset.
   *
   * The enabled flag is intentionally preserved so a GM who enabled the overlay
   * can keep it enabled across Scene rebuilds.
   */
  clearSceneState() {
    clearRuntimeDebugOverlaySceneState(
      this.runtime,
      () => this.incrementRevision()
    );
  }

  /**
   * Increment and return the local debug overlay revision.
   *
   * @returns {number} New debug revision.
   */
  incrementRevision() {
    return incrementDebugOverlayRevisionForRuntime(
      this.runtime
    );
  }

  /**
   * Create a plain diagnostic snapshot for local debug overlay state.
   *
   * @returns {Readonly<object>} Frozen debug overlay diagnostics.
   */
  createDiagnosticSnapshot() {
    const debugState =
      this.getState();

    return Object.freeze({
      enabled:
        debugState.enabled ===
          true,

      revision:
        normaliseNonNegativeInteger(
          debugState.revision
        ),

      lastDrawnRevision:
        debugState.lastDrawnRevision ===
          null ||
        debugState.lastDrawnRevision ===
          undefined
          ? null
          : normaliseNonNegativeInteger(
            debugState.lastDrawnRevision
          ),

      hasContainer:
        debugState.container !==
          null &&
        debugState.container !==
          undefined,

      layerCount:
        debugState.layers &&
        typeof debugState.layers ===
          "object"
          ? Object.keys(
            debugState.layers
          ).length
          : 0,

      trailCount:
        Array.isArray(
          debugState.trailSnapshot
        )
          ? debugState.trailSnapshot.length
          : Array.isArray(
            debugState.trails
          )
            ? debugState.trails.length
            : 0,

      hasWallSnapshot:
        debugState.wallSnapshot !==
          null &&
        debugState.wallSnapshot !==
          undefined,

      wallSnapshot:
        createDiagnosticsSnapshot(
          debugState.wallSnapshot ??
            null
        ),

      resourceNodeCount:
        Array.isArray(
          debugState.resourceNodes
        )
          ? debugState.resourceNodes.length
          : 0,

      hasTrailEcologySnapshot:
        debugState.trailEcology !==
          null &&
        debugState.trailEcology !==
          undefined,

      trailEcologySummary:
        createDiagnosticsSnapshot(
          debugState.trailEcologySummary ??
            null
        ),

      showLevelDebug:
        debugState.showLevelDebug !==
          false,

      showRenderDepthDebug:
        debugState.showRenderDepthDebug !==
          false,

      selectedPopulationLevel:
        createDiagnosticsSnapshot(
          debugState.selectedPopulationLevel ??
            null
        ),

      activeViewedLevel:
        createDiagnosticsSnapshot(
          debugState.activeViewedLevel ??
            null
        ),

      activeElevationBand:
        createDiagnosticsSnapshot(
          debugState.activeElevationBand ??
            null
        ),

      levelRevision:
        normaliseNonNegativeInteger(
          debugState.levelRevision
        ),

      renderSummary:
        createDiagnosticsSnapshot(
          debugState.renderSummary ??
            null
        )
    });
  }
}

/**
 * Normalise a non-negative integer for diagnostics.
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

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}
