// scripts/lifecycle/sceneLifecycle/sceneLifecycleRenderedState.js

import {
  stopAnimationTicker
} from "../../rendering/animation/animationController.js";

import {
  destroyRenderedCritters
} from "../../rendering/renderer/population/disposal.js";

import {
  clearActiveRuntimeSceneConfiguration
} from "./sceneLifecycleRuntimeBinding.js";

import {
  clearRuntimeContactsForScene
} from "./sceneLifecycleSquashingState.js";

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

/**
 * Remove all current local render-layer objects without advancing the runtime
 * generation.
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @param {Function} refreshDebugOverlaySafely - Safe debug overlay refresh helper.
 */
export function clearRenderedState(
  runtime,
  refreshDebugOverlaySafely
) {
  const sceneId =
    normaliseIdentifier(
      runtime.sceneId
    );

  if (sceneId) {
    clearRuntimeContactsForScene(
      runtime,
      sceneId
    );
  }

  stopAnimationTicker(
    runtime
  );

  destroyRenderedCritters(
    runtime
  );

  runtime.running =
    false;

  clearActiveRuntimeSceneConfiguration(
    runtime
  );

  runtime.trails =
    [];

  if (
    typeof refreshDebugOverlaySafely ===
      "function"
  ) {
    refreshDebugOverlaySafely(
      runtime,
      "clear-rendered-state"
    );
  }
}
