// scripts/api/debugOverlayDiagnostics.js

import {
  normaliseNonNegativeInteger
} from "./publicData.js";

/**
 * Create public debug-overlay diagnostics when the service is composed.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Debug-overlay diagnostics or null.
 */
export function createPublicDebugOverlayDiagnostics(
  runtime
) {
  const service =
    typeof runtime.getDebugOverlayRuntimeService ===
      "function"
      ? runtime.getDebugOverlayRuntimeService()
      : null;

  if (
    service &&
    typeof service.createDiagnosticSnapshot ===
      "function"
  ) {
    return service.createDiagnosticSnapshot();
  }

  return runtime.debugOverlay &&
    typeof runtime.debugOverlay ===
      "object"
    ? {
        enabled:
          runtime.debugOverlay.enabled ===
            true,

        revision:
          normaliseNonNegativeInteger(
            runtime.debugOverlay.revision
          ),

        showLevelDebug:
          runtime.debugOverlay.showLevelDebug !==
            false,

        showRenderDepthDebug:
          runtime.debugOverlay.showRenderDepthDebug !==
            false
      }
    : null;
}
