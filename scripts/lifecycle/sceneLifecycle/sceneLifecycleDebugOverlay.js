// scripts/lifecycle/sceneLifecycle/sceneLifecycleDebugOverlay.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  destroyDebugOverlay,
  refreshDebugOverlay
} from "../../debug/debugOverlayRenderer.js";

/**
 * Refresh the local GM debug overlay without allowing overlay failures to break
 * lifecycle, rendering, wall rebuilding, or population cleanup.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @param {string} reason - Diagnostic refresh reason.
 */
export function refreshDebugOverlaySafely(
  runtime,
  reason
) {
  if (!runtime) {
    return;
  }

  try {
    refreshDebugOverlay(
      runtime
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "lifecycle.debug-overlay-refresh-failed",
      severity:
        "warn",
      message:
        `Debug overlay refresh failed during ${reason}.`,
      context: {
        reason,
        sceneId:
          runtime?.sceneId ??
          null
      },
      nextAction:
        "Disable and re-enable the debug overlay, then inspect the original error stack if refresh continues to fail.",
      error
    });
  }
}

/**
 * Destroy the local GM debug overlay without allowing overlay failures to break
 * lifecycle, rendering, canvas teardown, or population cleanup.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @param {string} reason - Diagnostic destruction reason.
 * @param {object} [options={}] - Debug overlay destruction options.
 */
export function destroyDebugOverlaySafely(
  runtime,
  reason,
  options = {}
) {
  if (!runtime) {
    return;
  }

  try {
    destroyDebugOverlay(
      runtime,
      options
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "lifecycle.debug-overlay-cleanup-failed",
      severity:
        "warn",
      message:
        `Debug overlay cleanup failed during ${reason}.`,
      context: {
        reason,
        sceneId:
          runtime?.sceneId ??
          null
      },
      nextAction:
        "Reload the Scene if debug overlay graphics remain visible after cleanup.",
      error
    });
  }
}
