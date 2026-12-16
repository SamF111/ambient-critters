// scripts/simulation/perception/tokenVisibility.js
// Purpose: Query token sight obstruction while preserving dedicated vision-wall and service-based query contracts.
import {selectWallSegmentCandidates} from "../../spatial/wallSegmentCandidates.js";
import {prepareImmutableWallSnapshot} from "./preparedWallSnapshots.js";
const visionSnapshots = new WeakMap();
import {normaliseOptionalString} from "./perceptionValues.js";
import {
  resolveStandardVisionWallSegments
} from "../movement/MovementResolver.js";

import {
  isLineBlockedByWallSegments
} from "./WallOcclusionService.js";

export function resolveTokenTargetOcclusionWalls(
  context
) {
  return resolveStandardVisionWallSegments(
    context,
    {
      fallbackToMovementWalls:
        true,
      requireNonEmpty:
        true
    }
  );
}

export function isTokenTargetBlockedByWalls({
  critter,
  tokenTarget,
  wallSegments,
  occlusionService = null
}) {
  const query = {
    startX:
      critter?.x,
    startY:
      critter?.y,
    endX:
      tokenTarget?.x,
    endY:
      tokenTarget?.y,
    wallSegments
  };

  if (
    typeof occlusionService?.isLineBlocked ===
      "function"
  ) {
    return occlusionService.isLineBlocked(
      query
    );
  }

  return isLineBlockedByWallSegments(
    query
  );
}

/**
 * Find the nearest vision-wall occlusion between an observer and a token.
 *
 * This deliberately uses only visionWallSegments. It must not fall back to
 * movement wall segments, because movement blocking and threat perception are
 * separate rules.
 *
 * @param {object} options - Occlusion options.
 * @returns {Readonly<object>|null} Nearest occlusion or null.
 */
export function findTokenVisionOcclusion({
  startX,
  startY,
  endX,
  endY,
  visionWallSegments
}) {
  const segments =
    normaliseVisionWallSegments(
      visionWallSegments
    );

  if (
    segments.length ===
      0
  ) {
    return null;
  }

  if (
    !Number.isFinite(
      Number(
        startX
      )
    ) ||
    !Number.isFinite(
      Number(
        startY
      )
    ) ||
    !Number.isFinite(
      Number(
        endX
      )
    ) ||
    !Number.isFinite(
      Number(
        endY
      )
    )
  ) {
    return null;
  }

  let nearestOcclusion =
    null;

  const candidates = visionSnapshots.has(segments)
    ? selectWallSegmentCandidates(segments, Number(startX), Number(startY), Number(endX), Number(endY))
    : segments;
  for (const segment of candidates) {
    const occlusion =
      findSegmentIntersection({
        startX:
          Number(
            startX
          ),
        startY:
          Number(
            startY
          ),
        endX:
          Number(
            endX
          ),
        endY:
          Number(
            endY
          ),
        wallX1:
          segment.x1,
        wallY1:
          segment.y1,
        wallX2:
          segment.x2,
        wallY2:
          segment.y2
      });

    if (!occlusion) {
      continue;
    }

    if (
      !nearestOcclusion ||
      occlusion.t <
        nearestOcclusion.t
    ) {
      nearestOcclusion =
        Object.freeze({
          ...occlusion,
          wallId:
            segment.wallId,
          segment
        });
    }
  }

  return nearestOcclusion;
}

/**
 * Normalise the dedicated vision-wall segment collection.
 *
 * This helper intentionally refuses to infer from movement-wall collections.
 * If no dedicated vision collection exists, no threat occlusion is applied.
 *
 * @param {unknown} value - Candidate vision-wall collection.
 * @returns {readonly object[]} Plain vision-wall segments.
 */
export function normaliseVisionWallSegments(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      []
    );
  }

  const prepared = prepareImmutableWallSnapshot(value, normaliseVisionWallSegment, visionSnapshots);
  if (prepared) return prepared;

  const segments = [];

  for (const candidate of value) {
    const segment =
      normaliseVisionWallSegment(
        candidate
      );

    if (segment) {
      segments.push(
        segment
      );
    }
  }

  return Object.freeze(
    segments
  );
}

/**
 * Normalise one dedicated vision-wall segment.
 *
 * @param {unknown} value - Candidate segment.
 * @returns {Readonly<object>|null} Normalised segment or null.
 */
function normaliseVisionWallSegment(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    ) ||
    value.blocksVision ===
      false ||
    value.isOpenDoor ===
      true
  ) {
    return null;
  }

  const x1 =
    Number(
      value.x1
    );

  const y1 =
    Number(
      value.y1
    );

  const x2 =
    Number(
      value.x2
    );

  const y2 =
    Number(
      value.y2
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    ) ||
    (
      x1 ===
        x2 &&
      y1 ===
        y2
    )
  ) {
    return null;
  }

  return Object.freeze({
    wallId:
      normaliseOptionalString(
        value.wallId
      ),
    x1,
    y1,
    x2,
    y2,
    blocksVision:
      true
  });
}

/**
 * Find one intersection between a perception ray and a vision wall.
 *
 * @param {object} options - Segment values.
 * @returns {Readonly<object>|null} Intersection or null.
 */
function findSegmentIntersection({
  startX,
  startY,
  endX,
  endY,
  wallX1,
  wallY1,
  wallX2,
  wallY2
}) {
  const rayX =
    endX -
    startX;

  const rayY =
    endY -
    startY;

  const wallX =
    wallX2 -
    wallX1;

  const wallY =
    wallY2 -
    wallY1;

  const denominator =
    crossProduct(
      rayX,
      rayY,
      wallX,
      wallY
    );

  if (
    Math.abs(
      denominator
    ) <=
      0.000001
  ) {
    return null;
  }

  const originDeltaX =
    wallX1 -
    startX;

  const originDeltaY =
    wallY1 -
    startY;

  const rayT =
    crossProduct(
      originDeltaX,
      originDeltaY,
      wallX,
      wallY
    ) /
    denominator;

  const wallT =
    crossProduct(
      originDeltaX,
      originDeltaY,
      rayX,
      rayY
    ) /
    denominator;

  if (
    rayT <=
      0.000001 ||
    rayT >=
      1 -
        0.000001 ||
    wallT <
      -0.000001 ||
    wallT >
      1 +
        0.000001
  ) {
    return null;
  }

  return Object.freeze({
    t:
      rayT,
    wallT,
    x:
      startX +
      rayX *
        rayT,
    y:
      startY +
      rayY *
        rayT
  });
}

/**
 * Return the 2D cross product of two vectors.
 *
 * @param {number} ax - First vector x.
 * @param {number} ay - First vector y.
 * @param {number} bx - Second vector x.
 * @param {number} by - Second vector y.
 * @returns {number} Scalar cross product.
 */
function crossProduct(
  ax,
  ay,
  bx,
  by
) {
  return (
    ax *
      by
  ) -
  (
    ay *
      bx
  );
}
