// scripts/lifecycle/sceneLifecycle/sceneLifecycleClientUnload.js

import {
  releaseOwnedFrameTextures
} from "../../rendering/assets/textureAssets.js";

import {
  releaseSharedFireflyGlowTexture
} from "../../critters/species/fireflies/fireflyGlow.js";

import {
  clearAuthoritativeRespawnOwnership
} from "./sceneLifecycleAuthority.js";

import {
  clearPendingWallNavigationRebuild
} from "./sceneLifecycleWallNavigationController.js";

/**
 * Register browser unload handlers that stop authoritative monitoring.
 */
export function registerClientUnloadHandlers() {
  if (
    typeof globalThis.addEventListener !==
      "function"
  ) {
    return;
  }

  globalThis.addEventListener(
    "beforeunload",
    handleClientUnload
  );

  globalThis.addEventListener(
    "pagehide",
    handleClientUnload
  );
}

/**
 * Stop authoritative timers as this browser client unloads.
 */
function handleClientUnload() {
  clearAuthoritativeRespawnOwnership();
  clearPendingWallNavigationRebuild();
  releaseSharedFireflyGlowTexture();
  releaseOwnedFrameTextures();
}


