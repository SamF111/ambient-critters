// scripts/runtime/walls/WallGeometryRuntimeService.js

import {
  clearWallGeometryRuntimeState,
  ensureWallGeometryRuntimeState,
  getWallGeometrySegmentsForRuntime,
  incrementWallGeometryRuntimeRevision,
  normaliseVisionWallGeometrySegments,
  normaliseWallGeometrySegments,
  storeWallGeometrySegmentsForRuntime
} from "./wallGeometryRuntimeState.js";

import {
  createBaseCritterLevel,
  filterSegmentsForPopulationLevel
} from "../../spatial/levelAwareness.js";

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate
} from "../runtimeReferences.js";

/**
 * Runtime service for local wall-geometry state.
 *
 * The service owns access to runtime.wallGeometry. The lower-level
 * wallGeometryRuntimeState.js module owns plain data validation and state-shape
 * normalisation. This split keeps Foundry lifecycle code, critter behaviour,
 * renderer code, and runtime storage from sharing raw mutable state helpers.
 */
export class WallGeometryRuntimeService {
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
        "Ambient Critters | WallGeometryRuntimeService requires a runtime owner."
      );
    }

    this.runtime =
      options.runtime;

    ensureWallGeometryRuntimeState(
      this.runtime
    );
  }

  /**
   * Return the mutable runtime wall-geometry state container.
   *
   * Callers that only need wall data should prefer the narrower read helpers.
   * This accessor exposes the mutable store for callers that need its metadata.
   *
   * @returns {object} Mutable wall-geometry state.
   */
  getState() {
    return ensureWallGeometryRuntimeState(
      this.runtime
    );
  }

  /**
   * Store movement-blocking wall segments for one active Scene.
   *
   * @param {string} sceneId - Foundry Scene identifier.
   * @param {readonly object[]} segments - Plain movement wall segments.
   * @returns {object} Updated mutable wall-geometry state.
   */
  setSegments(
    sceneId,
    segments
  ) {
    return storeWallGeometrySegmentsForRuntime(
      this.runtime,
      sceneId,
      segments
    );
  }

  /**
   * Return movement-blocking wall segments for one Scene.
   *
   * @param {string} sceneId - Foundry Scene identifier.
   * @returns {ReadonlyArray<Readonly<object>>} Immutable wall segments.
   */
  getSegments(
    sceneId
  ) {
    return getWallGeometrySegmentsForRuntime(
      this.runtime,
      sceneId
    );
  }

  /**
   * Clear all active Scene wall-geometry data.
   *
   * @returns {object} Reset mutable wall-geometry state.
   */
  clear() {
    return clearWallGeometryRuntimeState(
      this.runtime
    );
  }

  /**
   * Increment the wall-geometry revision without replacing segments.
   *
   * @returns {number} New wall-geometry revision.
   */
  incrementRevision() {
    return incrementWallGeometryRuntimeRevision(
      this.runtime
    );
  }

  /**
   * Validate movement wall-segment data without storing it.
   *
   * @param {unknown} segments - Candidate movement wall segments.
   * @returns {ReadonlyArray<Readonly<object>>} Normalised wall segments.
   */
  normaliseSegments(
    segments
  ) {
    return normaliseWallGeometrySegments(
      segments
    );
  }

  /**
   * Validate vision wall-segment data without storing it.
   *
   * @param {unknown} segments - Candidate vision wall segments.
   * @returns {ReadonlyArray<Readonly<object>>} Normalised vision segments.
   */
  normaliseVisionSegments(
    segments
  ) {
    return normaliseVisionWallGeometrySegments(
      segments
    );
  }

  /**
   * Return movement wall segments whose elevation band overlaps a population.
   *
   * @param {string} sceneId - Foundry Scene identifier.
   * @param {object|null} populationLevel - Population level descriptor.
   * @param {number} [levelTolerance=0] - Elevation overlap tolerance.
   * @returns {ReadonlyArray<Readonly<object>>} Eligible wall segments.
   */
  getSegmentsForPopulationLevel(
    sceneId,
    populationLevel = null,
    levelTolerance = 0
  ) {
    return filterSegmentsForPopulationLevel({
      segments:
        this.getSegments(
          sceneId
        ),
      populationLevel:
        populationLevel ??
        createBaseCritterLevel(),
      tolerance:
        levelTolerance
    }).eligibleSegments;
  }

  /**
   * Create a plain diagnostic snapshot of the current wall-geometry state.
   *
   * @returns {Readonly<object>} Frozen wall-geometry diagnostics.
   */
  createDiagnosticSnapshot() {
    const state =
      this.getState();

    return Object.freeze({
      sceneId:
        state.sceneId ??
        null,

      revision:
        Number.isInteger(
          state.revision
        )
          ? state.revision
          : 0,

      segmentCount:
        Array.isArray(
          state.segments
        )
          ? state.segments.length
          : 0,

      visionWallSegmentCount:
        Array.isArray(
          state.visionWallSegments
        )
          ? state.visionWallSegments.length
          : 0,

      builtAt:
        state.builtAt ??
        null,

      rawState:
        createDiagnosticsSnapshot(
          state
        )
    });
  }
}
