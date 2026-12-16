// scripts/lifecycle/sceneLifecycle/sceneLifecycleWallUpdates.js

import {
  doesWallUpdateAffectCritters
} from "../../config/wallBehaviourConfiguration.js";

import {
  objectContainsPathPrefix
} from "./sceneLifecycleUpdatePaths.js";

/**
 * Determine whether a WallDocument update changes wall navigation.
 *
 * @param {unknown} changed - updateWall differential data.
 * @returns {boolean} True when the wall snapshot should be rebuilt.
 */
export function doesWallUpdateAffectWallNavigation(
  changed
) {
  return createWallNavigationRebuildPlan(
    changed
  ).affectsNavigation ===
    true;
}

/**
 * Create a wall-navigation rebuild plan for one WallDocument update.
 *
 * Relevant changes refresh live wall data. Derived trails are maintained
 * separately; wall edits never require replacing the rendered population.
 *
 * @param {unknown} changed - updateWall differential data.
 * @returns {Readonly<{ affectsNavigation: boolean, rebuildPopulation: boolean, reason: string }>} Rebuild plan.
 */
export function createWallNavigationRebuildPlan(
  changed
) {
  if (
    doesWallUpdateAffectCritters(
      changed
    )
  ) {
    return Object.freeze({
      affectsNavigation:
        true,

      rebuildPopulation:
        false,

      reason:
        "update-wall-critter-config"
    });
  }

  if (
    objectContainsPathPrefix({
      value:
        changed,

      pathPrefixes:
        createWallGeometryUpdatePrefixes()
    })
  ) {
    return Object.freeze({
      affectsNavigation:
        true,

      rebuildPopulation:
        false,

      reason:
        "update-wall-geometry"
    });
  }

  if (
    objectContainsPathPrefix({
      value:
        changed,

      pathPrefixes:
        createWallSnapshotOnlyUpdatePrefixes()
    })
  ) {
    return Object.freeze({
      affectsNavigation:
        true,

      rebuildPopulation:
        false,

      reason:
        "update-wall-snapshot"
    });
  }

  return Object.freeze({
    affectsNavigation:
      false,

    rebuildPopulation:
      false,

    reason:
      "update-wall-ignored"
  });
}

/**
 * Create WallDocument update prefixes that alter geometry.
 *
 * @returns {ReadonlySet<string>} Relevant update path prefixes.
 */
function createWallGeometryUpdatePrefixes() {
  return new Set([
    "c",
    "coords",
    "coordinates",
    "x1",
    "y1",
    "x2",
    "y2"
  ]);
}

/**
 * Create WallDocument update prefixes that only require a live wall snapshot
 * refresh.
 *
 * @returns {ReadonlySet<string>} Relevant update path prefixes.
 */
function createWallSnapshotOnlyUpdatePrefixes() {
  return new Set([
    "move",
    "movement",
    "movementRestriction",
    "sight",
    "vision",
    "sightRestriction",
    "visionRestriction",
    "light",
    "lightRestriction",
    "sound",
    "soundRestriction",
    "door",
    "doorType",
    "ds",
    "doorState"
  ]);
}
