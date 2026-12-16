// scripts/lifecycle/sceneLifecycle/sceneLifecycleSceneController.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  doesSceneUpdateAffectCritterConfiguration,
  getSceneCritterConfiguration
} from "../../config/sceneCritterConfiguration.js";

import {
  isCanvasUsable
} from "../../foundry/foundryCompatibility.js";

import {
  getRuntime
} from "./sceneLifecycleRuntimeBinding.js";

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

/**
 * Coordinate module readiness independently of canvas readiness.
 *
 * @param {object} services - Scene controller services.
 */
export function handleFoundryReady(
  services
) {
  services.installRuntimeWallGeometryRebuildHook();

  services.scheduleAuthorityReconciliation(
    "foundry-ready"
  );
}

/**
 * Handle Foundry's canvasReady hook.
 *
 * @param {object} services - Scene controller services.
 */
export function handleCanvasReady(
  services
) {
  const scene =
    globalThis.canvas?.scene;

  const sceneId =
    normaliseIdentifier(
      scene?.id
    );

  if (
    scene &&
    sceneId
  ) {
    try {
      const configuration =
        getSceneCritterConfiguration(
          scene
        );

      if (configuration.enabled) {
        services.requestLifecycleStateForScene(
          sceneId
        );
      }
    } catch (error) {
      reportDiagnostic({
        code:
          "scene.configuration-resolve-failed",
        severity:
          "warn",
        message:
          `Could not resolve Ambient Critters configuration for Scene ${sceneId}.`,
        context: {
          sceneId,
          phase:
            "canvas-ready"
        },
        nextAction:
          "Open Scene Configuration and save Ambient Critters settings again. If this persists, capture the Scene flags and original error stack.",
        error
      });
    }
  }

  services.installRuntimeWallGeometryRebuildHook();

  services.scheduleAuthorityReconciliation(
    "canvas-ready"
  );

  void services.renderConfiguredSceneCritters();
}

/**
 * Rebuild only when Ambient Critters flags change on the active Scene.
 *
 * @param {object} scene - Updated Scene document.
 * @param {object} changed - Differential Scene update data.
 * @param {object} services - Scene controller services.
 */
export function handleSceneUpdated(
  scene,
  changed,
  services
) {
  const activeSceneId =
    normaliseIdentifier(
      globalThis.canvas?.scene?.id
    );

  if (
    !activeSceneId ||
    scene?.id !==
      activeSceneId
  ) {
    return;
  }

  if (
    !doesSceneUpdateAffectCritterConfiguration(
      changed
    )
  ) {
    return;
  }

  try {
    const configuration =
      getSceneCritterConfiguration(
        scene
      );

    if (configuration.enabled) {
      services.requestLifecycleStateForScene(
        activeSceneId
      );

      console.log(
        `${MODULE_ID} | Active Scene Ambient Critters populations changed. Rebuilding ${configuration.populationEntries.length} configured population${configuration.populationEntries.length === 1 ? "" : "s"}.`
      );
    } else {
      console.log(
        `${MODULE_ID} | The active Scene now has no Ambient Critters populations. Removing the local population.`
      );
    }
  } catch (error) {
    reportDiagnostic({
      code:
        "scene.flags-invalid-after-update",
      message:
        "Updated Ambient Critters Scene flags are invalid.",
      context: {
        sceneId:
          activeSceneId,
        changed
      },
      nextAction:
        "Open Scene Configuration and save Ambient Critters settings again. If this persists, inspect the changed Scene flag payload.",
      error
    });
  }

  /**
   * renderConfiguredSceneCritters() rebuilds the active wall snapshot as part
   * of the normal Scene rebuild. Scheduling a separate wall rebuild here can
   * duplicate renderer work and multiply wall-configuration warnings.
   */
  void services.renderConfiguredSceneCritters();
}

/**
 * Rebuild the current population when the World level-provider mode changes.
 *
 * The provider setting is World-scoped rather than Scene-owned, so Foundry will
 * not emit an updateScene event when it changes. Rebuilding here keeps critter
 * elevation, visibility, token interactions, and wall filtering aligned with
 * the new provider choice.
 *
 * @param {string} providerMode - New provider mode.
 * @param {object} services - Scene controller services.
 */
export function handleLevelAwarenessProviderModeChanged(
  providerMode,
  services
) {
  const scene =
    globalThis.canvas?.scene ??
    null;

  if (!scene) {
    return;
  }

  try {
    const configuration =
      getSceneCritterConfiguration(
        scene
      );

    if (!configuration.enabled) {
      return;
    }

    console.log(
      `${MODULE_ID} | Level-awareness provider changed to ${String(providerMode)}. Rebuilding the active critter population.`
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "scene.configuration-invalid-after-level-provider-change",
      severity:
        "warn",
      message:
        "Could not validate Scene critter configuration after level-provider change.",
      context: {
        sceneId:
          scene?.id ?? null,
        providerMode
      },
      nextAction:
        "Re-save Scene Configuration after changing the level-awareness provider. Capture this diagnostic if rebuilds remain disabled.",
      error
    });
  }

  void services.renderConfiguredSceneCritters();
}

/**
 * Handle Foundry's canvasTearDown hook.
 *
 * @param {object} services - Scene controller services.
 */
export function handleCanvasTearDown(
  services
) {
  const runtime =
    getRuntime();

  services.destroyDebugOverlaySafely(
    runtime,
    "canvas-teardown",
    {
      preserveEnabled:
        true
    }
  );

  services.destroyCritterPopulation({
    refreshDebugOverlayAfterDestroy:
      false
  });
}

/**
 * Handle deletion of the currently displayed Scene.
 *
 * @param {object} scene - Deleted Foundry Scene document.
 * @param {object} services - Scene controller services.
 */
export function handleDeleteScene(
  scene,
  services
) {
  const runtime =
    getRuntime();

  const runtimeSceneId =
    normaliseIdentifier(
      runtime?.sceneId
    );

  if (
    !scene?.id ||
    scene.id !==
      runtimeSceneId
  ) {
    return;
  }

  services.destroyCritterPopulation({
    refreshDebugOverlayAfterDestroy:
      false
  });
}

/**
 * Rebuild a configured population after this client changes its local
 * population cap.
 *
 * @param {number} maximumCritters - New normalised client limit.
 * @param {object} services - Scene controller services.
 */
export function handleMaximumCrittersChanged(
  maximumCritters,
  services
) {
  const runtime =
    getRuntime();

  if (
    !runtime ||
    runtime.ready !==
      true ||
    !runtime.sceneId ||
    runtime.activeSceneConfiguration?.enabled !==
      true ||
    !isCanvasUsable()
  ) {
    return;
  }

  console.log(
    `${MODULE_ID} | Local maximum critter count changed to ${maximumCritters}. Rebuilding the local population.`
  );

  void services.renderConfiguredSceneCritters();
}

/**
 * Rebuild the active population after an authoritative destructive reset.
 *
 * @param {object} reset - Authoritative reset metadata.
 * @param {object} services - Scene controller services.
 */
export function handleSquashingResetReceived(
  reset,
  services
) {
  const runtime =
    getRuntime();

  if (
    !runtime ||
    runtime.ready !==
      true ||
    !runtime.sceneId ||
    runtime.activeSceneConfiguration?.enabled !==
      true ||
    !isCanvasUsable()
  ) {
    return;
  }

  console.log(
    `${MODULE_ID} | Squashing and critter lifecycle state was reset by user ${reset?.resetByUserId ?? "unknown"}. Rebuilding the local population.`
  );

  void services.renderConfiguredSceneCritters();
}


