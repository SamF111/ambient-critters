// scripts/runtime/AmbientCrittersRuntime.js

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate
} from "./runtimeReferences.js";

import {
  RuntimeLifecycleService
} from "./lifecycle/RuntimeLifecycleService.js";

import {
  ActiveSceneRuntimeService
} from "./activeScene/ActiveSceneRuntimeService.js";

import {
  DebugOverlayRuntimeService
} from "./debug/DebugOverlayRuntimeService.js";

import {
  WallGeometryRuntimeService
} from "./walls/WallGeometryRuntimeService.js";

import {
  LevelAwarenessRuntimeService
} from "./levels/LevelAwarenessRuntimeService.js";

import {
  TrailEcologyRuntimeService
} from "./trails/TrailEcologyRuntimeService.js";

import {
  EcologyRuntimeService
} from "./ecology/EcologyRuntimeService.js";

import {
  SquashingRuntimeStateService
} from "./squashing/SquashingRuntimeStateService.js";

/**
 * Class-shaped owner for the Ambient Critters runtime singleton.
 *
 * The class adopts the existing mutable runtime state. Focused runtime services
 * own stateful runtime boundaries, so callers have a stable owner without a
 * broad runtime facade.
 */
export class AmbientCrittersRuntime {
  /**
   * @param {object} [options={}] - Runtime values.
   * @param {object|null} [options.initialState=null] - Initial runtime state.
   * @param {object|null} [options.scene=null] - Active Scene reference/snapshot.
   * @param {object|null} [options.services=null] - Runtime services.
   * @param {RuntimeLifecycleService|null} [options.runtimeLifecycleService=null]
   *   Runtime lifecycle service override.
   * @param {DebugOverlayRuntimeService|null} [options.debugOverlayService=null]
   *   Debug overlay service override.
   * @param {Map|null} [options.populations=null] - Populations.
   * @param {object|null} [options.activePopulation=null] - Active population.
   */
  constructor(
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    const initialState =
      isPlainObjectCandidate(
        safeOptions.initialState
      )
        ? safeOptions.initialState
        : {};

    Object.assign(
      this,
      initialState
    );

    this.runtimeOwnerType =
      "AmbientCrittersRuntime";

    this.runtimeLifecycleService =
      safeOptions.runtimeLifecycleService instanceof RuntimeLifecycleService
        ? safeOptions.runtimeLifecycleService
        : new RuntimeLifecycleService({
          runtime:
            this
        });

    this.activeSceneService =
      safeOptions.activeSceneService instanceof ActiveSceneRuntimeService
        ? safeOptions.activeSceneService
        : new ActiveSceneRuntimeService({
          runtime:
            this
        });

    this.debugOverlayService =
      safeOptions.debugOverlayService instanceof DebugOverlayRuntimeService
        ? safeOptions.debugOverlayService
        : new DebugOverlayRuntimeService({
          runtime:
            this
        });

    this.wallGeometryService =
      safeOptions.wallGeometryService instanceof WallGeometryRuntimeService
        ? safeOptions.wallGeometryService
        : new WallGeometryRuntimeService({
          runtime:
            this
        });

    this.levelAwarenessService =
      safeOptions.levelAwarenessService instanceof LevelAwarenessRuntimeService
        ? safeOptions.levelAwarenessService
        : new LevelAwarenessRuntimeService({
          runtime:
            this
        });

    this.trailEcologyService =
      safeOptions.trailEcologyService instanceof TrailEcologyRuntimeService
        ? safeOptions.trailEcologyService
        : new TrailEcologyRuntimeService({
          runtime:
            this
        });

    this.ecologyService =
      safeOptions.ecologyService instanceof EcologyRuntimeService
        ? safeOptions.ecologyService
        : new EcologyRuntimeService({
          runtime:
            this
        });

    this.squashingStateService =
      safeOptions.squashingStateService instanceof SquashingRuntimeStateService
        ? safeOptions.squashingStateService
        : new SquashingRuntimeStateService({
          runtime:
            this
        });

    this.scene =
      safeOptions.scene ??
      this.scene ??
      null;

    this.services =
      safeOptions.services ??
      this.services ??
      null;

    this.populations =
      normalisePopulationMap(
        safeOptions.populations ??
          this.populations ??
          null
      );

    this.activePopulation =
      safeOptions.activePopulation ??
      this.activePopulation ??
      null;

    if (this.activePopulation) {
      this.setActivePopulation(
        this.activePopulation
      );
    }
  }

  /**
   * Install runtime bridges that need the final runtime instance.
   *
   * @param {object} bridges - Bridge callbacks.
   */
  installRevisionBridges(
    bridges = {}
  ) {
    if (
      !isPlainObjectCandidate(
        bridges
      )
    ) {
      return;
    }

    const incrementDebugRevision =
      typeof bridges.incrementDebugRevision ===
        "function"
        ? bridges.incrementDebugRevision
        : () => this
          .getDebugOverlayRuntimeService()
          .incrementRevision();

    this
      .getTrailEcologyService()
      .installRevisionBridge(
        incrementDebugRevision
      );

    this
      .getEcologyRuntimeService()
      .installRevisionBridge(
        incrementDebugRevision
      );
  }

  /** @returns {number|string|null} New generation identifier. */
  advanceGeneration() {
    return this
      .getRuntimeLifecycleService()
      .advanceGeneration();
  }

  /**
   * @param {number|string|null} generationId - Generation identifier.
   * @param {string|null} sceneId - Scene identifier.
   * @returns {boolean} True when current.
   */
  isGenerationCurrent(
    generationId,
    sceneId
  ) {
    return this
      .getRuntimeLifecycleService()
      .isGenerationCurrent(
        generationId,
        sceneId
      );
  }

  /** Clear cached texture and frame references. */
  clearAssetCaches() {
    this
      .getRuntimeLifecycleService()
      .clearAssetCaches();
  }

  /**
   * Reset Scene-owned runtime state through focused runtime services.
   *
   * @returns {string|null} Previous Scene identifier.
   */
  resetState() {
    const previousSceneId =
      this
        .getRuntimeLifecycleService()
        .clearSceneLifecycleState();

    this
      .getActiveSceneRuntimeService()
      .clear();

    this
      .getDebugOverlayRuntimeService()
      .clearSceneState();

    this
      .getWallGeometryService()
      .clear();

    this
      .getLevelAwarenessService()
      .clearSceneState();

    this
      .getEcologyRuntimeService()
      .clear();

    if (previousSceneId) {
      this
        .getSquashingStateService()
        .clearTransientSceneState(
          previousSceneId
        );
    }

    this.clearPopulations();

    return previousSceneId ??
      null;
  }

  /**
   * Return the object that owns runtime lifecycle state operations.
   *
   * New consumers should prefer this service over direct mutation of runtime
   * generation, local asset-cache references, or Scene lifecycle fields.
   *
   * @returns {RuntimeLifecycleService} Runtime lifecycle service.
   */
  getRuntimeLifecycleService() {
    return this.runtimeLifecycleService;
  }

  /**
   * Return the object that owns active Scene selection and population metadata.
   *
   * New consumers should prefer this service over direct mutation of
   * runtime.activeSceneConfiguration, runtime.activePreset,
   * runtime.populationContext, runtime.requestedPopulation, or
   * runtime.renderedPopulation.
   *
   * @returns {ActiveSceneRuntimeService} Runtime active Scene service.
   */
  getActiveSceneRuntimeService() {
    return this.activeSceneService;
  }

  /**
   * Return the object that owns local debug overlay state operations.
   *
   * New consumers should prefer this service over direct mutation of
   * runtime.debugOverlay or its revision counter.
   *
   * @returns {DebugOverlayRuntimeService} Runtime debug overlay service.
   */
  getDebugOverlayRuntimeService() {
    return this.debugOverlayService;
  }

  /**
   * Return the object that owns wall-geometry state operations.
   *
   * New consumers should prefer this service over adding more pass-through
   * methods to AmbientCrittersRuntime.
   *
   * @returns {WallGeometryRuntimeService} Runtime wall-geometry service.
   */
  getWallGeometryService() {
    return this.wallGeometryService;
  }

  /**
   * Return the object that owns level-awareness state operations.
   *
   * New consumers should prefer this service over direct mutation of
   * runtime.levelAwareness or adding broad pass-through methods.
   *
   * @returns {LevelAwarenessRuntimeService} Runtime level-awareness service.
   */
  getLevelAwarenessService() {
    return this.levelAwarenessService;
  }

  /**
   * Return the object that owns runtime trail ecology state operations.
   *
   * New consumers should prefer this service over direct mutation of
   * runtime.trailEcology, runtime.trailEcologySummary, or
   * runtime.trailEcologySignature.
   *
   * @returns {TrailEcologyRuntimeService} Runtime trail ecology service.
   */
  getTrailEcologyService() {
    return this.trailEcologyService;
  }


  /**
   * Return the object that owns generic invisible ecology runtime state.
   *
   * New consumers should prefer this service over direct mutation of
   * runtime.ecology, runtime.ecologyNodes, or runtime.resourceNodes.
   *
   * @returns {EcologyRuntimeService} Runtime ecology service.
   */
  getEcologyRuntimeService() {
    return this.ecologyService;
  }

  /**
   * Return the object that owns squashing/lifecycle/death/progress/request
   * state operations.
   *
   * New consumers should prefer this service over adding more pass-through
   * methods to AmbientCrittersRuntime.
   *
   * @returns {SquashingRuntimeStateService} Runtime squashing state service.
   */
  getSquashingStateService() {
    return this.squashingStateService;
  }


  /**
   * @param {object|null} population - Population object.
   * @returns {object|null} Attached active population.
   */
  setActivePopulation(
    population
  ) {
    this.activePopulation =
      population ??
      null;

    const populationId =
      resolvePopulationId(
        population
      );

    if (
      population &&
      populationId
    ) {
      this.populations.set(
        populationId,
        population
      );
    }

    return this.activePopulation;
  }

  /** @returns {object|null} Active population or null. */
  getActivePopulation() {
    return this.activePopulation ??
      null;
  }

  /**
   * @param {object} population - Population object.
   * @returns {object|null} Attached population or null.
   */
  addPopulation(
    population
  ) {
    const populationId =
      resolvePopulationId(
        population
      );

    if (
      !population ||
      !populationId
    ) {
      return null;
    }

    const previousPopulation = this.populations.get(populationId);
    this.populations.set(
      populationId,
      population
    );
    if (previousPopulation && previousPopulation !== population) this.trailEcologyService.releasePopulationState(previousPopulation.sharedState);

    return population;
  }

  /**
   * @param {string|null} populationId - Population identifier.
   * @returns {object|null} Population or null.
   */
  getPopulation(
    populationId
  ) {
    const normalisedId =
      normaliseOptionalIdentifier(
        populationId
      );

    if (!normalisedId) {
      return null;
    }

    return this.populations.get(
      normalisedId
    ) ??
      null;
  }

  /**
   * @param {string|null} populationId - Population identifier.
   * @returns {boolean} True when removed.
   */
  removePopulation(
    populationId
  ) {
    const normalisedId =
      normaliseOptionalIdentifier(
        populationId
      );

    if (!normalisedId) {
      return false;
    }

    const population =
      this.populations.get(
        normalisedId
      ) ??
      null;

    const removed =
      this.populations.delete(
        normalisedId
      );

    if (removed && population) this.trailEcologyService.releasePopulationState(population.sharedState);

    if (
      removed &&
      population &&
      this.activePopulation === population
    ) {
      this.activePopulation =
        null;
    }

    return removed;
  }

  /** Clear runtime-owned population references. */
  clearPopulations() {
    this.activePopulation =
      null;

    this.populations.clear();
    this.trailEcologyService.clear();
    this.sharedPopulationState = null;
    this.trails = [];
  }

  /**
   * @param {object|null} services - Services object.
   * @returns {object|null} Attached services.
   */
  setServices(
    services
  ) {
    this.services =
      services ??
      null;

    return this.services;
  }

  /** @returns {object|null} Runtime services or null. */
  getServices() {
    return this.services ??
      null;
  }

  /**
   * @param {object|null} scene - Scene reference or snapshot.
   * @returns {object|null} Attached scene.
   */
  setScene(
    scene
  ) {
    this.scene =
      scene ??
      null;

    return this.scene;
  }

  /**
   * Update every population that exposes update().
   *
   * @param {object} frame - Frame timing/context object.
   */
  update(
    frame
  ) {
    for (
      const population of
      this.populations.values()
    ) {
      if (
        typeof population?.update ===
          "function"
      ) {
        population.update(
          frame
        );
      }
    }
  }

  /**
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      runtimeOwnerType:
        this.runtimeOwnerType,

      populationCount:
        this.populations.size,

      activePopulation:
        createDiagnosticsSnapshot(
          this.getActivePopulation()
        ),

      services:
        createDiagnosticsSnapshot(
          this.services
        ),

      scene:
        createDiagnosticsSnapshot(
          this.scene
        ),

      lifecycle:
        this
          .getRuntimeLifecycleService()
          .createDiagnosticSnapshot(),

      activeScene:
        this
          .getActiveSceneRuntimeService()
          .createDiagnosticSnapshot(),

      debugOverlay:
        this
          .getDebugOverlayRuntimeService()
          .createDiagnosticSnapshot(),

      levelAwareness:
        this
          .getLevelAwarenessService()
          .createDiagnosticSnapshot(),

      ecology:
        this
          .getEcologyRuntimeService()
          .createDiagnosticSnapshot()
    });
  }
}

/**
 * @param {Map|null} value - Candidate population collection.
 * @returns {Map<string, object>} Population map.
 */
function normalisePopulationMap(
  value
) {
  if (
    value instanceof Map
  ) {
    return new Map(
      value
    );
  }

  return new Map();
}

/**
 * @param {object|null} population - Population candidate.
 * @returns {string|null} Population identifier or null.
 */
function resolvePopulationId(
  population
) {
  if (
    !isPlainObjectCandidate(
      population
    )
  ) {
    return null;
  }

  return normaliseOptionalIdentifier(
    population.id ??
      population.populationId ??
      population.presetId ??
      population.typeId ??
      null
  );
}

/**
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed =
    value.trim();

  return trimmed.length > 0
    ? trimmed
    : null;
}



