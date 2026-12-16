// scripts/runtime/trails/TrailEcologyRuntimeService.js

import {
  copyTrailEcologyLevelMetadata,
  clearTrailEcologyStateForRuntime,
  createTrailEcologyRuntimeDiagnostics,
  ensureTrailEcologyRuntimeState,
  incrementTrailEcologyRevisionForRuntime,
  installRuntimeTrailEcologyRevisionBridge,
  refreshTrailEcologyRuntimeSummary,
  setTrailEcologyStateForRuntime,
  setTrailEcologySummaryForRuntime
} from "./trailEcologyRuntimeState.js";

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate
} from "../runtimeReferences.js";

import {
  createEcologicalTrail,
  createTrailEcologyState,
  updateTrailEcologyState
} from "../../simulation/trails/trailEcology.js";

import {bindPopulationTrailEcologyService, getPopulationTrailEcologyService,
  installTrailEcologyCompatibilityView} from './populationTrailEcologyBindings.js';

/**
 * Runtime service for generic trail ecology state.
 *
 * The service owns access to runtime.trailEcology, runtime.trailEcologySummary,
 * and runtime.trailEcologySignature. The lower-level trailEcologyRuntimeState.js
 * module owns plain state creation, repair, revision watching, bridge
 * installation, and diagnostic-shape normalisation. Runtime entrypoints should
 * route bridge installation through this service rather than importing
 * trailEcologyRuntimeState.js directly. Ecology simulation lives in
 * simulation/trails/trailEcology.js; population-level trail movement
 * capabilities live in simulation/trails/TrailService.js.
 */
export class TrailEcologyRuntimeService {
  /**
   * @param {object} options - Service options.
   * @param {object} options.runtime - Ambient Critters runtime owner.
   * @param {Function|null} [options.incrementDebugRevision=null]
   *   Optional debug-overlay revision hook.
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
        "Ambient Critters | TrailEcologyRuntimeService requires a runtime owner."
      );
    }

    this.runtime =
      options.runtime;

    this.incrementDebugRevision =
      typeof options.incrementDebugRevision ===
        "function"
        ? options.incrementDebugRevision
        : null;

    this.stateOwner = this.runtime;
    this.populationServices = new Set();
    this.populationViewInstalled = false;
    this.notifyRevision = () => {
      if (typeof this.incrementDebugRevision === 'function') this.incrementDebugRevision(this.runtime);
    };
  }

  /** Bind a new shared snapshot, retaining its population service during wall repair. */
  bindPopulationState(sharedState, previousSharedState = null) {
    if (!isPlainObjectCandidate(sharedState)) return null;
    let service = getPopulationTrailEcologyService(sharedState, this.runtime) ??
      getPopulationTrailEcologyService(previousSharedState, this.runtime);
    if (!service) {
      service = new TrailEcologyRuntimeService({runtime: {}});
    }
    if (!this.populationServices.has(service)) service.installRevisionBridge(() => this.notifyRevision());
    this.populationServices.add(service);
    bindPopulationTrailEcologyService(sharedState, this.runtime, service);
    return service;
  }

  /** Select the compatibility view without transferring or copying population state. */
  selectPopulationState(sharedState) {
    const service = this.bindPopulationState(sharedState);
    if (!service) return null;
    if (!this.populationViewInstalled) {
      installTrailEcologyCompatibilityView(this.runtime, () => this.stateOwner);
      this.populationViewInstalled = true;
    }
    this.stateOwner = service.runtime;
    return service;
  }

  /** Retire a removed/replaced binding without leaving the selected view stale. */
  releasePopulationState(sharedState) {
    const service = getPopulationTrailEcologyService(sharedState, this.runtime);
    if (!service) return false;
    const populations = Array.from(this.runtime.populations?.values?.() ?? []);
    if (populations.some(population => getPopulationTrailEcologyService(population?.sharedState, this.runtime) === service)) return false;
    if (this.stateOwner === service.runtime) {
      const fallback = populations.slice().reverse().find(population => getPopulationTrailEcologyService(population?.sharedState, this.runtime));
      this.stateOwner = fallback ? getPopulationTrailEcologyService(fallback.sharedState, this.runtime).runtime : this.runtime;
      if (this.runtime.sharedPopulationState === sharedState) this.runtime.sharedPopulationState = fallback?.sharedState ?? null;
      if (!fallback) clearTrailEcologyStateForRuntime(this.runtime);
    }
    service.clear(); service.installRevisionBridge(null); this.populationServices.delete(service);
    this.runtime.trails = populations.flatMap(population => Array.isArray(population?.sharedState?.trails) ? population.sharedState.trails : []);
    return true;
  }

  /**
   * Install the assignment/revision bridge used by the debug overlay.
   *
   * This is called after the runtime singleton has been created and the debug
   * revision API is available. The bridge lives in trailEcologyRuntimeState.js
   * because that module owns the low-level property descriptor details.
   *
   * @param {Function|null} [incrementDebugRevision=null]
   *   Debug-overlay revision hook.
   * @returns {object} Mutable trail ecology state.
   */
  installRevisionBridge(
    incrementDebugRevision = null
  ) {
    this.incrementDebugRevision =
      typeof incrementDebugRevision ===
        "function"
        ? incrementDebugRevision
        : null;

    installRuntimeTrailEcologyRevisionBridge(
      this.stateOwner,
      this.notifyRevision
    );

    return this.getState();
  }

  /**
   * Return the mutable runtime trail ecology state container, creating it when
   * needed.
   *
   * Callers that only need public information should prefer
   * createDiagnosticSnapshot(). Callers that must preserve the historical
   * "absent state means no update" behaviour should use getExistingState().
   *
   * @returns {object} Mutable trail ecology state.
   */
  getState() {
    return ensureTrailEcologyRuntimeState(
      this.stateOwner,
      this.notifyRevision
    );
  }

  /**
   * Return the current runtime trail ecology state only when one already
   * exists.
   *
   * This deliberately does not create an empty state. Animation scheduling uses
   * this form so that an absent ecology cache simply skips maintenance rather
   * than making the animation layer initialise runtime state by accident.
   *
   * @returns {object|null} Existing mutable trail ecology state or null.
   */
  getExistingState() {
    const trailEcology =
      this.stateOwner?.trailEcology;

    return isPlainObjectCandidate(
      trailEcology
    )
      ? trailEcology
      : null;
  }

  /**
   * Determine whether a runtime trail ecology state currently exists.
   *
   * @returns {boolean} True when a state exists.
   */
  hasState() {
    return this.getExistingState() !==
      null;
  }

  /**
   * Replace the runtime's generic trail ecology state.
   *
   * @param {object|null} trailEcologyState - New trail ecology state.
   * @returns {object} Stored mutable trail ecology state.
   */
  setState(
    trailEcologyState
  ) {
    return setTrailEcologyStateForRuntime(
      this.stateOwner,
      trailEcologyState,
      this.notifyRevision
    );
  }

  /**
   * Reconcile a published wall repair without resetting unrelated ecology.
   * Retained geometry keeps its live record; replaced geometry receives a new
   * record. Spatial influences, options and maintenance timestamps remain live.
   * All data is applied before the revision watcher notifies diagnostics.
   *
   * @param {object} [options={}] - Previous/current trails and level metadata.
   * @returns {object} Current mutable trail ecology state.
   */
  reconcileTrails(options = {}) {
    const safeOptions = isPlainObjectCandidate(options) ? options : {};
    const state = this.getState();
    Object.assign(state.options, createTrailEcologyState({options: state.options}).options);
    const previousTrails = Array.isArray(safeOptions.previousTrails) ? safeOptions.previousTrails : [];
    const trails = Array.isArray(safeOptions.trails) ? safeOptions.trails : [];
    const previousById = new Map(previousTrails.map(trail => [trail?.id, trail]));
    const recordsById = new Map(state.trails.map(trail => [trail?.id, trail]));
    const currentTime = Date.now();
    const nextRecords = [];
    for (const trail of trails) {
      if (!trail || typeof trail !== 'object') continue;
      const record = previousById.get(trail?.id) === trail && recordsById.has(trail?.id)
        ? recordsById.get(trail.id)
        : createEcologicalTrail(trail, {options: state.options, currentTime});
      if (record) nextRecords.push(record);
    }
    if (state.trails.length !== nextRecords.length || state.trails.some((trail, index) => trail !== nextRecords[index])) {
      state.trails = nextRecords;
    }
    const levelMetadata = copyTrailEcologyLevelMetadata(safeOptions.levelMetadata ?? {});
    if (levelMetadata) Object.assign(state, levelMetadata, {metadata: levelMetadata});
    state.revision += 1;
    return state;
  }

  /**
   * Clear the runtime's generic trail ecology state and cache metadata.
   *
   * @returns {object} Empty mutable trail ecology state.
   */
  clear() {
    for (const service of this.populationServices) {service.clear(); service.installRevisionBridge(null);}
    this.populationServices.clear();
    this.stateOwner = this.runtime;
    return clearTrailEcologyStateForRuntime(
      this.stateOwner
    );
  }

  /**
   * Increment the generic trail ecology revision.
   *
   * @returns {number} New trail ecology revision.
   */
  incrementRevision() {
    return incrementTrailEcologyRevisionForRuntime(
      this.stateOwner,
      this.notifyRevision
    );
  }

  /**
   * Return the current generic trail ecology revision.
   *
   * @returns {number} Non-negative trail ecology revision.
   */
  getRevision() {
    return normaliseNonNegativeInteger(
      this.getExistingState()?.revision
    );
  }

  /**
   * Return the current generic trail ecology options.
   *
   * @returns {object|null} Trail ecology options or null.
   */
  getOptions() {
    const options =
      this.getExistingState()?.options;

    return isPlainObjectCandidate(
      options
    )
      ? options
      : null;
  }

  /**
   * Return the current generic trail influence records.
   *
   * @returns {readonly object[]} Trail influence array.
   */
  getInfluences() {
    const influences =
      this.getExistingState()?.influences;

    return Array.isArray(
      influences
    )
      ? influences
      : [];
  }

  /**
   * Advance generic trail ecology maintenance for the current runtime state.
   *
   * The animation layer owns the low-frequency cadence. This service owns the
   * state lookup, behaviour-level update call, summary refresh, and cache
   * bookkeeping for that tick.
   *
   * @param {object} [options={}] - Update options.
   * @param {number|null} [options.currentTime=null] - Current timestamp.
   * @returns {Readonly<object>} Update result.
   */
  updateState(
    options = {}
  ) {
    const trailEcology =
      this.getExistingState();

    if (!trailEcology) {
      return Object.freeze({
        state:
          null,

        changed:
          false,

        updateSummary:
          null,

        summary:
          null
      });
    }

    const updateSummary =
      updateTrailEcologyState(
        trailEcology,
        {
          currentTime:
            isPlainObjectCandidate(
              options
            )
              ? options.currentTime
              : null
        }
      );

    const summary =
      this.refreshSummary();

    return Object.freeze({
      state:
        trailEcology,

      changed:
        updateSummary?.changed ===
          true,

      updateSummary:
        updateSummary ??
        null,

      summary:
        summary ??
        null
    });
  }

  /**
   * Refresh and cache the current trail ecology debug summary.
   *
   * @returns {object|null} Stored summary or null.
   */
  refreshSummary() {
    return refreshTrailEcologyRuntimeSummary(
      this.stateOwner,
      this.notifyRevision
    );
  }

  /**
   * Store an externally produced trail ecology summary.
   *
   * @param {object|null} summary - Plain summary or null.
   * @returns {object|null} Stored summary or null.
   */
  setSummary(
    summary
  ) {
    const storedSummary =
      setTrailEcologySummaryForRuntime(
        this.stateOwner,
        summary
      );

    if (
      typeof this.incrementDebugRevision ===
        "function"
    ) {
      this.incrementDebugRevision(
        this.runtime
      );
    }

    return storedSummary;
  }

  /**
   * Store a cache signature for the current trail ecology data.
   *
   * @param {string|null} signature - Cache signature or null.
   * @returns {string|null} Stored signature or null.
   */
  setSignature(
    signature
  ) {
    this.stateOwner.trailEcologySignature =
      typeof signature ===
        "string" &&
      signature.trim().length > 0
        ? signature.trim()
        : null;

    return this.stateOwner.trailEcologySignature;
  }

  /**
   * Return the current cache signature.
   *
   * @returns {string|null} Cache signature or null.
   */
  getSignature() {
    return typeof this.stateOwner.trailEcologySignature ===
      "string" &&
      this.stateOwner.trailEcologySignature.trim().length > 0
      ? this.stateOwner.trailEcologySignature.trim()
      : null;
  }

  /**
   * Create a plain diagnostic snapshot of runtime trail ecology state.
   *
   * @returns {Readonly<object>} Frozen trail ecology diagnostics.
   */
  createDiagnosticSnapshot() {
    const diagnostics =
      createTrailEcologyRuntimeDiagnostics(
        this.stateOwner
      );

    return Object.freeze({
      ...diagnostics,

      rawState:
        createDiagnosticsSnapshot(
          this.stateOwner.trailEcology ??
            null
        )
    });
  }
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numberValue =
    Number(
      value
    );

  return Number.isFinite(
    numberValue
  ) &&
    numberValue >= 0
    ? Math.floor(
      numberValue
    )
    : 0;
}
