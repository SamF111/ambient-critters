// scripts/api/wallRuntimeApi.js

import {
  resolvePopulationEnvironmentReference
} from "../runtime/runtimeReferences.js";

import {
  normaliseWallPolicyIdentifier
} from "./wallData.js";

/**
 * Resolve the runtime's effective Scene wall policy.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {string} Supported wall policy identifier.
 */
export function resolveRuntimeWallPolicy(
  runtime
) {
  return normaliseWallPolicyIdentifier(
    runtime.wallGeometry?.policy ??
    runtime.wallPolicy ??
    runtime.activeSceneConfiguration?.wallPolicy
  );
}

/**
 * Resolve wall segments from any supported runtime wall-geometry shape.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Runtime wall segment array.
 */
export function resolveWallSegments(
  runtime
) {
  const environment =
    resolvePopulationEnvironmentReference(
      runtime
    );

  const candidates = [
    typeof environment?.getMovementWalls ===
      "function"
      ? environment.getMovementWalls()
      : null,
    runtime.wallGeometry?.blockingWallSegments,
    runtime.wallGeometry?.blockingSegments,
    runtime.wallGeometry?.segments,
    runtime.wallGeometry?.walls,
    runtime.wallSegments
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return [];
}

/**
 * Resolve vision and threat-occlusion wall segments from any supported runtime
 * wall-geometry shape.
 *
 * These segments are deliberately separate from movement-blocking wall
 * segments. They represent line-of-sight occlusion used by critter perception
 * diagnostics and cockroach threat checks.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Runtime vision wall segment array.
 */
export function resolveVisionWallSegments(
  runtime
) {
  const environment =
    resolvePopulationEnvironmentReference(
      runtime
    );

  const candidates = [
    typeof environment?.getVisionWalls ===
      "function"
      ? environment.getVisionWalls()
      : null,
    typeof environment?.getThreatOcclusionWalls ===
      "function"
      ? environment.getThreatOcclusionWalls()
      : null,
    runtime.wallGeometry?.visionWallSegments,
    runtime.wallGeometry?.threatOcclusionWallSegments,
    runtime.wallGeometry?.sightWallSegments,
    runtime.wallGeometry?.occlusionWallSegments,
    runtime.visionWallSegments,
    runtime.threatOcclusionWallSegments,
    runtime.wallState?.visionWallSegments,
    runtime.wallState?.threatOcclusionWallSegments,
    runtime.wallState?.sightWallSegments
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return [];
}

/**
 * Count wall segments that block critter movement.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {number} Blocking wall segment count.
 */
export function getBlockingWallCount(
  runtime
) {
  const explicitCount =
    Number(
      runtime.wallGeometry?.blockingWallCount ??
      runtime.wallGeometry?.blockingCount
    );

  if (
    Number.isInteger(
      explicitCount
    ) &&
    explicitCount >= 0
  ) {
    return explicitCount;
  }

  const segments =
    resolveWallSegments(
      runtime
    );

  return segments
    .filter(
      isBlockingWallSegment
    )
    .length;
}

/**
 * Count vision and threat-occlusion wall segments.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {number} Vision wall segment count.
 */
export function getVisionWallCount(
  runtime
) {
  const explicitCount =
    Number(
      runtime.wallGeometry?.visionWallCount ??
      runtime.wallGeometry?.threatOcclusionWallCount ??
      runtime.wallGeometry?.sightWallCount ??
      runtime.wallGeometry?.occlusionWallCount
    );

  if (
    Number.isInteger(
      explicitCount
    ) &&
    explicitCount >= 0
  ) {
    return explicitCount;
  }

  return resolveVisionWallSegments(
    runtime
  ).length;
}

/**
 * Normalise one wall-geometry revision for public diagnostics.
 *
 * @param {unknown} value - Candidate revision.
 * @returns {number|string|null} Revision or null.
 */
export function normaliseWallGeometryRevision(
  value
) {
  if (
    typeof value ===
      "string" &&
    value.trim().length > 0
  ) {
    return value.trim();
  }

  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    )
  ) {
    return numericValue;
  }

  return null;
}

/**
 * Normalise one wall-geometry build timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|string|null} Timestamp or null.
 */
export function normaliseWallGeometryBuiltAt(
  value
) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value === "string" &&
      value.trim().length === 0
    )
  ) {
    return null;
  }

  if (
    typeof value ===
      "string" &&
    value.trim().length > 0
  ) {
    return value.trim();
  }

  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >= 0
  ) {
    return numericValue;
  }

  return null;
}

/**
 * Determine whether one runtime segment blocks critters.
 *
 * @param {object|null} segment - Runtime wall segment.
 * @returns {boolean} True when the segment is blocking.
 */
function isBlockingWallSegment(
  segment
) {
  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return false;
  }

  if (
    segment.blocksCritters ===
      true ||
    segment.blocksMovement ===
      true ||
    segment.blocking ===
      true ||
    segment.isBlocking ===
      true
  ) {
    return true;
  }

  const policyCandidates = [
    segment.wallPolicy,
    segment.policy,
    segment.behaviour,
    segment.behavior,
    segment.wallBehaviour,
    segment.wallBehavior,
    segment.mode
  ];

  return policyCandidates
    .some(
      (
        value
      ) =>
        normaliseWallPolicyIdentifier(
          value
        ) ===
          "respect"
    );
}
