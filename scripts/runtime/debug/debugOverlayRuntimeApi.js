// scripts/runtime/debug/debugOverlayRuntimeApi.js

/**
 * Purpose
 *
 * This module owns the singleton-facing debug overlay runtime API. It resolves
 * the current runtime through runtimeRegistry.js and delegates debug overlay
 * state work to DebugOverlayRuntimeService. The API remains the stable adapter
 * used by animation, renderer, and debug overlay modules.
 */

import {
  DebugOverlayRuntimeService
} from "./DebugOverlayRuntimeService.js";

import {
  getAmbientCrittersRuntime,
  requireAmbientCrittersRuntime
} from "../runtimeRegistry.js";

/**
 * Resolve the debug overlay service for a runtime owner.
 *
 * Runtime owners must expose their composed debug overlay service through the
 * canonical method.
 *
 * @param {object|null} [targetRuntime=null] - Runtime owner or null.
 * @returns {DebugOverlayRuntimeService|object|null} Debug overlay service or null.
 */
export function resolveRuntimeDebugOverlayService(
  targetRuntime = null
) {
  const currentRuntime =
    targetRuntime ??
    getAmbientCrittersRuntime();

  if (!currentRuntime) {
    return null;
  }

  const serviceCandidate =
    typeof currentRuntime.getDebugOverlayRuntimeService ===
      "function"
      ? currentRuntime.getDebugOverlayRuntimeService()
      : null;

  if (
    serviceCandidate instanceof
      DebugOverlayRuntimeService
  ) {
    return serviceCandidate;
  }

  if (
    isDebugOverlayRuntimeServiceCandidate(
      serviceCandidate
    )
  ) {
    return serviceCandidate;
  }

  return null;
}

/**
 * Return whether the local debug overlay is currently enabled.
 *
 * @param {object|null} [targetRuntime=null] - Runtime to inspect.
 * @returns {boolean} True when the local overlay is enabled.
 */
export function isRuntimeDebugOverlayEnabled(
  targetRuntime = null
) {
  const debugOverlayService =
    resolveRuntimeDebugOverlayService(
      targetRuntime
    );

  return debugOverlayService
    ? debugOverlayService.isEnabled()
    : false;
}

/**
 * Return the mutable local debug overlay runtime state.
 *
 * @param {object|null} [targetRuntime=null] - Runtime to inspect.
 * @returns {object} Mutable debug overlay state.
 */
export function getRuntimeDebugOverlayState(
  targetRuntime = null
) {
  return requireRuntimeDebugOverlayService(
    targetRuntime
  ).getState();
}

/**
 * Store a local immutable snapshot of generated procedural trails.
 *
 * @param {object} targetRuntime - Ambient Critters runtime.
 * @param {readonly object[]} trails - Generated trail collection.
 * @returns {ReadonlyArray<object>} Stored trail snapshot.
 */
export function setRuntimeDebugTrailSnapshot(
  targetRuntime,
  trails
) {
  return requireRuntimeDebugOverlayService(
    targetRuntime
  ).setTrailSnapshot(
    trails
  );
}

/**
 * Clear the local generated trail snapshot used by the debug overlay.
 *
 * @param {object|null} [targetRuntime=null] - Runtime to update.
 * @returns {ReadonlyArray<object>} Empty trail snapshot.
 */
export function clearRuntimeDebugTrailSnapshot(
  targetRuntime = null
) {
  return requireRuntimeDebugOverlayService(
    targetRuntime
  ).clearTrailSnapshot();
}

/**
 * Increment and return the local debug overlay revision.
 *
 * @param {object|null} [targetRuntime=null] - Runtime to update.
 * @returns {number} New debug revision.
 */
export function incrementRuntimeDebugRevision(
  targetRuntime = null
) {
  return requireRuntimeDebugOverlayService(
    targetRuntime
  ).incrementRevision();
}

/**
 * Resolve the runtime debug overlay service or throw a clear error.
 *
 * @param {object|null} [targetRuntime=null] - Runtime owner or null.
 * @returns {DebugOverlayRuntimeService|object} Debug overlay runtime service.
 */
function requireRuntimeDebugOverlayService(
  targetRuntime = null
) {
  const debugOverlayService =
    resolveRuntimeDebugOverlayService(
      targetRuntime ??
        requireAmbientCrittersRuntime()
    );

  if (
    !isDebugOverlayRuntimeServiceCandidate(
      debugOverlayService
    )
  ) {
    throw new Error(
      "Ambient Critters | Debug overlay runtime service is unavailable."
    );
  }

  return debugOverlayService;
}

/**
 * Determine whether a value exposes the debug overlay service surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when the value can act as the service.
 */
function isDebugOverlayRuntimeServiceCandidate(
  candidate
) {
  return !!candidate &&
    typeof candidate ===
      "object" &&
    typeof candidate.getState ===
      "function" &&
    typeof candidate.isEnabled ===
      "function" &&
    typeof candidate.setEnabled ===
      "function" &&
    typeof candidate.setContainer ===
      "function" &&
    typeof candidate.clearContainer ===
      "function" &&
    typeof candidate.setTrailSnapshot ===
      "function" &&
    typeof candidate.clearTrailSnapshot ===
      "function" &&
    typeof candidate.incrementRevision ===
      "function";
}
