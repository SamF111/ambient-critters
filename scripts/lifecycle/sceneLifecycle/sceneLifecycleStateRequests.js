// scripts/lifecycle/sceneLifecycle/sceneLifecycleStateRequests.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  requestSquashingSceneState
} from "../../networking/socketController.js";

/**
 * Request complete authoritative lifecycle state for one enabled Scene.
 *
 * @param {string} sceneId - Active Scene identifier.
 */
export function requestLifecycleStateForScene(
  sceneId
) {
  try {
    requestSquashingSceneState(
      sceneId
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "lifecycle.state-request-failed",
      severity:
        "warn",
      message:
        `Could not request authoritative lifecycle state for Scene ${sceneId}.`,
      context: {
        sceneId
      },
      nextAction:
        "Check socket connectivity and active GM authority; local lifecycle state may remain stale until the next successful sync.",
      error
    });
  }
}
