// scripts/lifecycle/sceneLifecycle/sceneLifecycleRegionController.js
// Purpose: Refresh affected Region masks or rebuild the local population when required.

import { reportDiagnostic } from "../../diagnostics/diagnosticReporter.js";

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  ACTIVE_SCENE_REGION_CHANGE_ACTIONS,
  doesRegionBelongToActiveScene,
  resolveActiveSceneRegionChangeAction
} from "./sceneLifecycleRegionRestrictions.js";

import {
  refreshActiveSceneRegionOcclusionMasks
} from "./sceneLifecycleRegionOcclusionRefresh.js";

/**
 * Handle creation of an active Scene RegionDocument.
 *
 * @param {object} regionDocument - Created RegionDocument.
 * @param {object} services - Region controller services.
 */
export function handleRegionCreated(
  regionDocument,
  services
) {
  handleActiveSceneRegionChange({
    regionDocument,
    operation:
      "create",
    services
  });
}

/**
 * Handle RegionDocument updates that may affect Region restrictions.
 *
 * @param {object} regionDocument - Updated RegionDocument.
 * @param {object} changed - Differential Region update data.
 * @param {object} services - Region controller services.
 */
export function handleRegionUpdated(
  regionDocument,
  changed,
  services
) {
  handleActiveSceneRegionChange({
    regionDocument,
    changed,
    operation:
      "update",
    services
  });
}

/**
 * Handle deletion of an active Scene RegionDocument.
 *
 * @param {object} regionDocument - Deleted RegionDocument.
 * @param {object} services - Region controller services.
 */
export function handleRegionDeleted(
  regionDocument,
  services
) {
  handleActiveSceneRegionChange({
    regionDocument,
    operation:
      "delete",
    services
  });
}

function handleActiveSceneRegionChange({
  regionDocument,
  changed = null,
  operation,
  services
}) {
  if (
    !doesRegionBelongToActiveScene(
      regionDocument
    )
  ) {
    return;
  }

  const action =
    resolveRegionChangeAction({
      regionDocument,
      changed,
      operation,
      services
    });

  if (
    action ===
      ACTIVE_SCENE_REGION_CHANGE_ACTIONS.NONE
  ) {
    return;
  }

  clearRegionOcclusionShapeCache(
    services
  );

  if (
    action ===
      ACTIVE_SCENE_REGION_CHANGE_ACTIONS.REFRESH_OCCLUSION_MASKS
  ) {
    const refreshResult =
      refreshRegionOcclusionMasks(
        services,
        {
          regionDocument
        }
      );

    if (
      refreshResult?.success ===
        true
    ) {
      console.log(
        `${MODULE_ID} | Active Scene Occluded Region data changed during ${operation}-region. Refreshed ${refreshResult.refreshedPopulationCount} static population mask${refreshResult.refreshedPopulationCount === 1 ? "" : "s"} in place without rebuilding critters.`
      );

      return;
    }

    reportDiagnostic({
      code: "rendering.region-mask-refresh-failed",
      severity: "warn",
      message: "Static Region mask refresh failed; rebuilding the local population.",
      context: {operation, regionId: regionDocument?.id ?? null, reason: refreshResult?.reason ?? "unknown"},
      nextAction: "No action is normally required. Inspect Region geometry if refresh failures recur."
    });
  }

  rebuildActiveRegionRestrictedPopulation(
    `${operation}-region`,
    services
  );
}

function resolveRegionChangeAction({
  regionDocument,
  changed,
  operation,
  services
}) {
  if (
    typeof services?.resolveActiveSceneRegionChangeAction ===
      "function"
  ) {
    return services.resolveActiveSceneRegionChangeAction({
      regionDocument,
      changed,
      operation
    });
  }

  return resolveActiveSceneRegionChangeAction({
    regionDocument,
    changed,
    operation
  });
}

function refreshRegionOcclusionMasks(
  services,
  options
) {
  if (
    typeof services?.refreshActiveSceneRegionOcclusionMasks ===
      "function"
  ) {
    return services.refreshActiveSceneRegionOcclusionMasks(
      options
    );
  }

  return refreshActiveSceneRegionOcclusionMasks(
    options
  );
}

function clearRegionOcclusionShapeCache(
  services
) {
  if (
    typeof services?.clearRegionOcclusionShapeCache ===
      "function"
  ) {
    services.clearRegionOcclusionShapeCache();
  }
}

/**
 * Rebuild an enabled population when structural Region-dependent rules changed.
 *
 * @param {string} reason - Diagnostic rebuild reason.
 * @param {object} services - Region controller services.
 */
function rebuildActiveRegionRestrictedPopulation(
  reason,
  services
) {
  // The change was already classified as relevant, including occlusion-only Regions.

  console.log(
    `${MODULE_ID} | Active Scene structural Region data changed during ${reason}. Rebuilding the local Ambient Critters population.`
  );

  void services.renderConfiguredSceneCritters();
}
