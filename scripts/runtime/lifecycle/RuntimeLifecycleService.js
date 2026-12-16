// scripts/runtime/lifecycle/RuntimeLifecycleService.js

import {
  advanceRuntimeGenerationForRuntime,
  clearRuntimeAssetCacheState,
  clearSceneRuntimeLifecycleState,
  isRuntimeGenerationCurrentForRuntime
} from "./runtimeLifecycleState.js";

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate
} from "../runtimeReferences.js";

/**
 * Runtime service for small lifecycle-owned runtime state.
 *
 * This service owns access to runtime generation guards, local asset-cache
 * handles, and Scene-specific renderer/population lifecycle references. The
 * lower-level runtimeLifecycleState.js module remains a plain mutation helper
 * layer, while singleton-facing callers should use runtimeLifecycleApi.js and
 * composition-root callers should use this service directly.
 */
export class RuntimeLifecycleService {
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
        "Ambient Critters | RuntimeLifecycleService requires a runtime owner."
      );
    }

    this.runtime =
      options.runtime;
  }

  /**
   * Advance and return the runtime generation identifier.
   *
   * @returns {number} New generation identifier.
   */
  advanceGeneration() {
    return advanceRuntimeGenerationForRuntime(
      this.runtime
    );
  }

  /**
   * Return the current runtime generation identifier.
   *
   * @returns {number|null} Current generation identifier or null.
   */
  getGenerationId() {
    return Number.isInteger(
      this.runtime.generationId
    )
      ? this.runtime.generationId
      : null;
  }

  /**
   * Determine whether an async operation still belongs to this runtime.
   *
   * @param {number} generationId - Captured runtime generation.
   * @param {string|null} sceneId - Captured Scene identifier.
   * @returns {boolean} True when the operation is still current.
   */
  isGenerationCurrent(
    generationId,
    sceneId
  ) {
    return isRuntimeGenerationCurrentForRuntime(
      this.runtime,
      generationId,
      sceneId
    );
  }

  /**
   * Clear all cached asset references.
   */
  clearAssetCaches() {
    clearRuntimeAssetCacheState(
      this.runtime
    );
  }

  /**
   * Clear Scene-specific renderer and population lifecycle references.
   *
   * Texture and frame caches are deliberately preserved here. Asset-cache
   * clearing remains an explicit separate operation.
   *
   * @returns {string|null} Previous Scene identifier, if one was active.
   */
  clearSceneLifecycleState() {
    return clearSceneRuntimeLifecycleState(
      this.runtime
    );
  }

  /**
   * Create a plain diagnostic snapshot for lifecycle-owned runtime state.
   *
   * @returns {Readonly<object>} Frozen lifecycle diagnostics.
   */
  createDiagnosticSnapshot() {
    const populationCount =
      this.runtime.populations instanceof
        Map
        ? this.runtime.populations.size
        : 0;

    return Object.freeze({
      generationId:
        this.getGenerationId(),

      sceneId:
        typeof this.runtime.sceneId ===
          "string" &&
        this.runtime.sceneId.length >
          0
          ? this.runtime.sceneId
          : null,

      running:
        this.runtime.running ===
          true,

      hasContainer:
        hasLiveRenderLayerContainer(
          this.runtime
        ),

      hasTickerCallback:
        typeof this.runtime.tickerCallback ===
          "function",

      textureRefreshRequested:
        this.runtime.textureRefreshRequested ===
          true,

      critterCount:
        Array.isArray(
          this.runtime.critters
        )
          ? this.runtime.critters.length
          : 0,

      trailCount:
        Array.isArray(
          this.runtime.trails
        )
          ? this.runtime.trails.length
          : 0,

      populationCount,

      hasPopulation:
        populationCount >
          0 ||
        (
          this.runtime.activePopulation !==
            null &&
          this.runtime.activePopulation !==
            undefined
        ),

      textureCache:
        createDiagnosticsSnapshot(
          this.runtime.textures instanceof
            Map
            ? {
              size:
                this.runtime.textures.size
            }
            : null
        ),

      frameCache:
        createDiagnosticsSnapshot(
          this.runtime.frames instanceof
            Map
            ? {
              size:
                this.runtime.frames.size
            }
            : null
        )
    });
  }
}

/**
 * @param {object} runtime - Runtime owner.
 * @returns {boolean} True when a keyed render-layer container is live.
 */
function hasLiveRenderLayerContainer(
  runtime
) {
  const containers =
    runtime?.renderLayerContainers;

  if (
    !containers ||
    typeof containers !==
      "object" ||
    Array.isArray(
      containers
    )
  ) {
    return false;
  }

  return Object.values(
    containers
  ).some(
    (
      container
    ) =>
      container &&
      container.destroyed !==
        true
  );
}
