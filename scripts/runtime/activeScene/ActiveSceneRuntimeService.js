// scripts/runtime/activeScene/ActiveSceneRuntimeService.js

import {
  clearActiveSceneRuntimeState,
  storeActiveSceneRuntimeConfiguration,
  storeRenderedRuntimePopulation
} from "./activeSceneState.js";

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate
} from "../runtimeReferences.js";

/**
 * Runtime service for active Scene selection and population metadata.
 *
 * The service owns access to runtime.activeSceneConfiguration,
 * runtime.activePreset, runtime.populationContext, runtime.requestedPopulation,
 * runtime.renderedPopulation, and runtime.populationDiagnostics. The lower-level
 * activeSceneState.js module owns the plain mutation helpers and
 * validation-heavy snapshot creation.
 */
export class ActiveSceneRuntimeService {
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
        "Ambient Critters | ActiveSceneRuntimeService requires a runtime owner."
      );
    }

    this.runtime =
      options.runtime;
  }

  /**
   * Store the active Scene-owned critter selection as immutable runtime data.
   *
   * @param {object} configurationState - Active selection values.
   * @returns {Readonly<object>} Stored immutable configuration snapshot.
   */
  storeConfiguration(
    configurationState
  ) {
    return storeActiveSceneRuntimeConfiguration(
      this.runtime,
      configurationState
    );
  }

  /**
   * Store the number of critters actually rendered by this client.
   *
   * @param {number} renderedPopulation - Locally rendered population.
   * @returns {number} Stored rendered population.
   */
  setRenderedPopulation(
    renderedPopulation
  ) {
    return storeRenderedRuntimePopulation(
      this.runtime,
      renderedPopulation
    );
  }

  /**
   * Clear active Scene selection and population metadata.
   */
  clear() {
    clearActiveSceneRuntimeState(
      this.runtime
    );
  }

  /**
   * @returns {Readonly<object>|null} Active Scene configuration snapshot or null.
   */
  getConfiguration() {
    return this.runtime.activeSceneConfiguration ??
      null;
  }

  /**
   * @returns {Readonly<object>|null} Active registered preset or null.
   */
  getPreset() {
    return this.runtime.activePreset ??
      null;
  }

  /**
   * @returns {Readonly<object>|null} Scene population context or null.
   */
  getPopulationContext() {
    return this.runtime.populationContext ??
      this.runtime.activeSceneConfiguration?.populationContext ??
      null;
  }

  /**
   * @returns {number} Requested Scene population.
   */
  getRequestedPopulation() {
    return Number.isInteger(
      this.runtime.requestedPopulation
    ) &&
      this.runtime.requestedPopulation >= 0
      ? this.runtime.requestedPopulation
      : 0;
  }

  /**
   * @returns {number} Locally rendered population.
   */
  getRenderedPopulation() {
    return Number.isInteger(
      this.runtime.renderedPopulation
    ) &&
      this.runtime.renderedPopulation >= 0
      ? this.runtime.renderedPopulation
      : 0;
  }

  /**
   * @returns {boolean} True when an active Scene configuration is stored.
   */
  hasConfiguration() {
    return isPlainObjectCandidate(
      this.runtime.activeSceneConfiguration
    );
  }

  /**
   * Create a plain diagnostic snapshot of active Scene runtime state.
   *
   * @returns {Readonly<object>} Frozen active Scene diagnostics.
   */
  createDiagnosticSnapshot() {
    return Object.freeze({
      activeSceneConfiguration:
        createDiagnosticsSnapshot(
          this.runtime.activeSceneConfiguration ??
            null
        ),

      activePreset:
        createDiagnosticsSnapshot(
          this.runtime.activePreset ??
            null
        ),

      populationContext:
        createDiagnosticsSnapshot(
          this.getPopulationContext()
        ),

      requestedPopulation:
        this.getRequestedPopulation(),

      renderedPopulation:
        this.getRenderedPopulation(),

      populationDiagnostics:
        createDiagnosticsSnapshot(
          this.runtime.populationDiagnostics ??
            null
        )
    });
  }
}
