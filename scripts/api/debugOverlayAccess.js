// scripts/api/debugOverlayAccess.js

import {
  refreshDebugOverlay
} from "../debug/debugOverlayRenderer.js";

/**
 * Refresh the local GM debug overlay after a public API mutation.
 *
 * @param {object} runtime - Ambient Critters runtime.
 */
export function refreshPublicDebugOverlay(
  runtime
) {
  try {
    refreshDebugOverlay(
      runtime,
      {
        force:
          true
      }
    );
  } catch (_error) {
    // The debug overlay is optional, local, and GM-only. Public API mutations
    // must remain usable when the canvas is not ready or the overlay is hidden.
  }
}
