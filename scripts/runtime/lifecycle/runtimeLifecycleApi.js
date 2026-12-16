// scripts/runtime/lifecycle/runtimeLifecycleApi.js

/**
 * Purpose
 *
 * This module owns singleton-facing lifecycle utility APIs for the runtime. It
 * resolves the current runtime through runtimeRegistry.js and delegates runtime
 * generation, cache, and Scene lifecycle state work to RuntimeLifecycleService.
 * The API remains as the stable adapter used by lifecycle.js.
 */

import {
  RuntimeLifecycleService
} from "./RuntimeLifecycleService.js";

import {
  getAmbientCrittersRuntime,
  requireAmbientCrittersRuntime
} from "../runtimeRegistry.js";

/**
 * Resolve the runtime lifecycle service for a runtime owner.
 *
 * Runtime owners must expose their composed lifecycle service through the
 * canonical method.
 *
 * @param {object|null} [targetRuntime=null] - Runtime owner or null.
 * @returns {RuntimeLifecycleService|null} Runtime lifecycle service or null.
 */
export function resolveRuntimeLifecycleService(
  targetRuntime = null
) {
  const currentRuntime =
    targetRuntime ??
    getAmbientCrittersRuntime();

  if (!currentRuntime) {
    return null;
  }

  const serviceCandidate =
    typeof currentRuntime.getRuntimeLifecycleService ===
      "function"
      ? currentRuntime.getRuntimeLifecycleService()
      : null;

  if (
    serviceCandidate instanceof
      RuntimeLifecycleService
  ) {
    return serviceCandidate;
  }

  if (
    isRuntimeLifecycleServiceCandidate(
      serviceCandidate
    )
  ) {
    return serviceCandidate;
  }

  return null;
}

/**
 * Advance and return the runtime generation identifier.
 *
 * @returns {number} New generation identifier.
 */
export function advanceRuntimeGeneration() {
  return requireRuntimeLifecycleService()
    .advanceGeneration();
}

/**
 * Determine whether an asynchronous operation still belongs to the active
 * runtime generation and Scene.
 *
 * @param {number} generationId - Captured runtime generation.
 * @param {string|null} sceneId - Captured Scene identifier.
 * @returns {boolean} True when the operation is still current.
 */
export function isRuntimeGenerationCurrent(
  generationId,
  sceneId
) {
  const lifecycleService =
    resolveRuntimeLifecycleService(
      getAmbientCrittersRuntime()
    );

  return lifecycleService
    ? lifecycleService.isGenerationCurrent(
      generationId,
      sceneId
    )
    : false;
}

/**
 * Resolve the runtime lifecycle service or throw a clear error.
 *
 * @returns {RuntimeLifecycleService|object} Runtime lifecycle service.
 */
function requireRuntimeLifecycleService() {
  const lifecycleService =
    resolveRuntimeLifecycleService(
      requireAmbientCrittersRuntime()
    );

  if (
    !isRuntimeLifecycleServiceCandidate(
      lifecycleService
    )
  ) {
    throw new Error(
      "Ambient Critters | Runtime lifecycle service is unavailable."
    );
  }

  return lifecycleService;
}

/**
 * Determine whether a value exposes the runtime lifecycle service surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when the value can act as the service.
 */
function isRuntimeLifecycleServiceCandidate(
  candidate
) {
  return !!candidate &&
    typeof candidate ===
      "object" &&
    typeof candidate.advanceGeneration ===
      "function" &&
    typeof candidate.isGenerationCurrent ===
      "function" &&
    typeof candidate.clearAssetCaches ===
      "function";
}
