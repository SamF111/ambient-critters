// scripts/api/wallStateApi.js

import {
  deepFreezeClone,
  normaliseOptionalIdentifier,
  validateRuntime
} from "./publicData.js";

import {
  getBlockingWallCount,
  getVisionWallCount,
  normaliseWallGeometryBuiltAt,
  normaliseWallGeometryRevision,
  resolveRuntimeWallPolicy,
  resolveVisionWallSegments,
  resolveWallSegments
} from "./wallRuntimeApi.js";

/**
 * Return a read-only diagnostic snapshot of the current wall subsystem state.
 *
 * This exposes only plain values useful for console testing and integration
 * checks. Wall documents, Wall instances, and mutable segment objects are not
 * returned.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Frozen wall diagnostic snapshot.
 */
export function getPublicWallState(
  runtime
) {
  validateRuntime(
    runtime
  );

  return deepFreezeClone(
    createWallDiagnosticSnapshot(
      runtime
    )
  );
}

/**
 * Create a plain wall diagnostic snapshot from runtime-owned wall state.
 *
 * Public diagnostics use the simplified wall-policy vocabulary.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Plain wall diagnostic snapshot.
 */
export function createWallDiagnosticSnapshot(
  runtime
) {
  const wallSegments =
    resolveWallSegments(
      runtime
    );

  const visionWallSegments =
    resolveVisionWallSegments(
      runtime
    );

  const builtAt =
    normaliseWallGeometryBuiltAt(
      runtime.wallGeometry?.builtAt
    );

  const currentTime =
    Date.now();

  const wallGeometryAgeMs =
    typeof builtAt ===
      "number" &&
    Number.isFinite(
      builtAt
    )
      ? Math.max(
          0,
          currentTime -
            builtAt
        )
      : null;

  return {
    sceneId:
      normaliseOptionalIdentifier(
        runtime.sceneId
      ),

    wallPolicy:
      resolveRuntimeWallPolicy(
        runtime
      ),

    blockingWallCount:
      getBlockingWallCount(
        runtime
      ),

    visionWallCount:
      getVisionWallCount(
        runtime
      ),

    threatOcclusionWallCount:
      getVisionWallCount(
        runtime
      ),

    wallSegmentCount:
      wallSegments.length,

    visionWallSegmentCount:
      visionWallSegments.length,

    threatOcclusionWallSegmentCount:
      visionWallSegments.length,

    wallGeometryRevision:
      normaliseWallGeometryRevision(
        runtime.wallGeometry?.revision
      ),

    wallGeometryBuiltAt:
      builtAt,

    wallGeometryAgeMs,

    trailWallRevision:
      normaliseWallGeometryRevision(
        runtime.trailWallRevision
      ),

    hasWallGeometry:
      Boolean(
        runtime.wallGeometry &&
        typeof runtime.wallGeometry ===
          "object"
      )
  };
}
