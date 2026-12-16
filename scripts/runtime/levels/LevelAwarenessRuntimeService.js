// scripts/runtime/levels/LevelAwarenessRuntimeService.js

import {
  createLevelAwarenessSnapshot
} from "../../spatial/levelAwareness.js";

import {
  createLevelAwarenessDiagnosticSnapshot,
  createLevelAwarenessRuntimeState,
  ensureLevelAwarenessRuntimeState,
  incrementLevelAwarenessRevision,
  setActiveViewedLevel,
  setAvailableLevels,
  setPopulationLevel,
  storeLevelAwarenessSnapshot
} from "./levelAwarenessRuntimeState.js";

/**
 * Runtime service for level-awareness state.
 *
 * The service owns access to runtime.levelAwareness. It stores plain runtime
 * metadata only and deliberately avoids species behaviour,
 * decisions, PIXI containers, and Foundry document mutation.
 */
export class LevelAwarenessRuntimeService {
  /**
   * @param {object} options - Service options.
   * @param {object} options.runtime - Ambient Critters runtime owner.
   */
  constructor(
    options = {}
  ) {
    this.runtime =
      options.runtime ??
      null;

    ensureLevelAwarenessRuntimeState(
      this.runtime
    );
  }

  /** @returns {object} Mutable level-awareness state. */
  getState() {
    return ensureLevelAwarenessRuntimeState(
      this.runtime
    );
  }

  /** Reset all level-awareness state to Base Level defaults. */
  clear() {
    if (
      this.runtime &&
      typeof this.runtime === "object"
    ) {
      this.runtime.levelAwareness =
        createLevelAwarenessRuntimeState();
    }
  }

  /** Clear active Scene level-awareness state. */
  clearSceneState() {
    this.clear();
  }

  /**
   * Resolve and store a snapshot for the current scene/provider selection.
   *
   * @param {object} [options={}] - Snapshot options.
   * @returns {object} Stored state.
   */
  resolveAndStoreSnapshot(
    options = {}
  ) {
    return storeLevelAwarenessSnapshot(
      this.runtime,
      createLevelAwarenessSnapshot(
        options
      )
    );
  }

  /**
   * Store a complete level-awareness snapshot.
   *
   * @param {object} snapshot - Level-awareness snapshot.
   * @returns {object} Stored state.
   */
  storeSnapshot(
    snapshot
  ) {
    return storeLevelAwarenessSnapshot(
      this.runtime,
      snapshot
    );
  }

  /**
   * @param {readonly object[]} availableLevels - Level options.
   * @returns {readonly Readonly<object>[]} Stored level options.
   */
  setAvailableLevels(
    availableLevels
  ) {
    return setAvailableLevels(
      this.runtime,
      availableLevels
    );
  }

  /**
   * @param {object|null} activeViewedLevel - Active viewed level.
   * @returns {Readonly<object>|null} Stored active viewed level.
   */
  setActiveViewedLevel(
    activeViewedLevel
  ) {
    return setActiveViewedLevel(
      this.runtime,
      activeViewedLevel
    );
  }

  /**
   * @param {object} populationLevel - Selected population level.
   * @returns {Readonly<object>} Stored selected population level.
   */
  setPopulationLevel(
    populationLevel
  ) {
    return setPopulationLevel(
      this.runtime,
      populationLevel
    );
  }

  /**
   * @param {number|null} [builtAt=null] - Build timestamp.
   * @returns {number} New revision.
   */
  incrementRevision(
    builtAt = null
  ) {
    return incrementLevelAwarenessRevision(
      this.runtime,
      builtAt
    );
  }

  /** @returns {Readonly<object>} Diagnostic snapshot. */
  createDiagnosticSnapshot() {
    return createLevelAwarenessDiagnosticSnapshot(
      this.runtime
    );
  }

  /** @returns {Readonly<object>} Diagnostic snapshot. */
  getDiagnostics() {
    return this.createDiagnosticSnapshot();
  }
}
