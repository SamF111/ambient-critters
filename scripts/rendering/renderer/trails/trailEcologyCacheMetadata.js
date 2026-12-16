// scripts/rendering/renderer/trails/trailEcologyCacheMetadata.js

/**
 * Purpose
 *
 * This renderer helper owns trail cache metadata stored on runtime. It records
 * wall revisions, wall signatures, preset identity, and Scene rectangle keys
 * so trail ecology state creation can use stable
 * cache inputs without knowing how PopulationEnvironment exposes wall data.
 */

import {
  resolveFiniteNumber
} from "../support/rendererNumberUtils.js";

/**
 * Record the trail cache metadata for the current generated trail snapshot.
 *
 * @param {object} options - Trail cache metadata values.
 */
export function recordTrailCacheMetadata({
  runtime,
  preset,
  sceneRect,
  environment = null
}) {
  const metadata =
    resolveTrailCacheWallMetadata(
      environment
    );

  runtime.trailWallRevision =
    metadata.wallGeometryRevision;

  runtime.trailWallSegmentCount =
    metadata.wallSegmentCount;

  runtime.trailWallSignature =
    metadata.wallSignature;

  runtime.trailPresetId =
    preset.id;

  runtime.trailSceneRectKey =
    createTrailSceneRectKey(
      sceneRect
    );
}

/**
 * Clear trail cache metadata.
 *
 * @param {object} runtime - Ambient Critters runtime.
 */
export function clearTrailCacheMetadata(
  runtime
) {
  runtime.trailWallRevision =
    null;

  runtime.trailWallSegmentCount =
    null;

  runtime.trailWallSignature =
    null;

  runtime.trailPresetId =
    null;

  runtime.trailSceneRectKey =
    null;

  runtime.trailEcologySignature =
    null;
}

/**
 * Resolve wall metadata for trail cache signatures.
 *
 * PopulationEnvironment is the authoritative source for new renderer paths.
 *
 * @param {object|null} environment - Population environment.
 * @returns {Readonly<object>} Trail cache wall metadata.
 */
function resolveTrailCacheWallMetadata(
  environment
) {
  if (
    environment &&
    typeof environment ===
      "object"
  ) {
    const movementWalls =
      typeof environment.getMovementWalls ===
        "function"
        ? environment.getMovementWalls()
        : environment.walls?.movement;

    return Object.freeze({
      wallGeometryRevision:
        environment.wallGeometryRevision ??
        0,

      wallSegmentCount:
        Array.isArray(
          movementWalls
        )
          ? movementWalls.length
          : 0,

      wallSignature:
        environment
          .signatures
          ?.movementWalls ??
        "none"
    });
  }

  return Object.freeze({
    wallGeometryRevision:
      0,

    wallSegmentCount:
      0,

    wallSignature:
      "none"
  });
}

/**
 * Create a stable cache key for the active Scene rectangle.
 *
 * @param {object} sceneRect - Active Scene rectangle.
 * @returns {string} Stable Scene rectangle cache key.
 */
function createTrailSceneRectKey(
  sceneRect
) {
  return [
    resolveFiniteNumber(
      sceneRect?.x,
      0
    ),
    resolveFiniteNumber(
      sceneRect?.y,
      0
    ),
    resolveFiniteNumber(
      sceneRect?.width,
      0
    ),
    resolveFiniteNumber(
      sceneRect?.height,
      0
    )
  ].join(
    ":"
  );
}
