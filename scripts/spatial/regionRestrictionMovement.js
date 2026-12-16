// scripts/spatial/regionRestrictionMovement.js
// Purpose: Conservatively determine whether movement requires detailed Region point probes.

import {
  isMovementInsideRegionInterior
} from "./regionMovementInterior.js";

import {
  isRegionRestrictionIndexCandidate,
  hierarchyCaches
} from "./regionRestrictionBuilder.js";

import {
  isPointAllowedByRegionRestriction
} from "./regionRestrictionQueries.js";

/**
 * Determine whether local navigation must run detailed Region point probes for
 * one lookahead segment.
 *
 * This is deliberately conservative:
 *
 * - Confine restrictions skip probing only through cells proven to have constant
 *   native Region membership and an allowed hierarchy result. Native movement
 *   may verify several cells. Boundary cells and unavailable geometry retain probes.
 * - Exclude-only restrictions can bypass detailed probes when the movement
 *   segment's axis-aligned bounds do not overlap the cached containment bounds
 *   of any level-compatible excluded Region.
 * - Missing indexes or unknown Region bounds fall back to detailed probing.
 *
 * Certificates belong to immutable indexes built here and expire on replacement.
 * No result is reused on the basis of elapsed time or critter species.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} startX - Segment start X coordinate.
 * @param {number} startY - Segment start Y coordinate.
 * @param {number} endX - Segment end X coordinate.
 * @param {number} endY - Segment end Y coordinate.
 * @param {boolean} [allowMultipleCells=false] - The point predicate is the native rule for this index.
 * @returns {boolean} True when detailed point probes remain necessary.
 */
export function doesRegionRestrictionSegmentRequireDetailedProbing(
  index,
  startX,
  startY,
  endX,
  endY,
  allowMultipleCells = false
) {
  if (
    !isRegionRestrictionIndexCandidate(
      index
    )
  ) {
    return true;
  }

  if (
    index.active !==
      true
  ) {
    return false;
  }

  if (
    Array.isArray(
      index.confineTags
    ) &&
    index.confineTags.length >
      0
  ) {
    return !hierarchyCaches.has(index) || !isMovementInsideRegionInterior(
      index, startX, startY, endX, endY, isPointAllowedByRegionRestriction, allowMultipleCells
    );
  }

  if (
    !Array.isArray(
      index.excludeTags
    ) ||
    index.excludeTags.length ===
      0
  ) {
    return false;
  }

  const numericStartX =
    Number(
      startX
    );

  const numericStartY =
    Number(
      startY
    );

  const numericEndX =
    Number(
      endX
    );

  const numericEndY =
    Number(
      endY
    );

  if (
    !Number.isFinite(
      numericStartX
    ) ||
    !Number.isFinite(
      numericStartY
    ) ||
    !Number.isFinite(
      numericEndX
    ) ||
    !Number.isFinite(
      numericEndY
    )
  ) {
    return true;
  }

  const segmentLeft =
    Math.min(
      numericStartX,
      numericEndX
    );

  const segmentTop =
    Math.min(
      numericStartY,
      numericEndY
    );

  const segmentRight =
    Math.max(
      numericStartX,
      numericEndX
    );

  const segmentBottom =
    Math.max(
      numericStartY,
      numericEndY
    );

  const excludeRegions =
    Array.isArray(
      index.excludeRegions
    )
      ? index.excludeRegions
      : [];

  if (
    excludeRegions.length ===
      0
  ) {
    return false;
  }

  for (
    const region of
    excludeRegions
  ) {
    if (
      region?.levelCompatible !==
        true
    ) {
      continue;
    }

    const boundsList =
      Array.isArray(
        region.containmentBounds
      )
        ? region.containmentBounds
        : [];

    if (
      boundsList.length ===
        0
    ) {
      return true;
    }

    for (
      const bounds of
      boundsList
    ) {
      if (
        doMovementSegmentBoundsOverlapRegionBounds(
          segmentLeft,
          segmentTop,
          segmentRight,
          segmentBottom,
          bounds
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Determine whether a movement AABB overlaps one cached Region bounds record.
 *
 * Inclusive comparisons preserve detailed probing for movements that merely
 * touch a Region boundary.
 *
 * @param {number} segmentLeft - Movement AABB left edge.
 * @param {number} segmentTop - Movement AABB top edge.
 * @param {number} segmentRight - Movement AABB right edge.
 * @param {number} segmentBottom - Movement AABB bottom edge.
 * @param {object} regionBounds - Cached Region bounds.
 * @returns {boolean} True when the bounds overlap or Region bounds are unknown.
 */
function doMovementSegmentBoundsOverlapRegionBounds(
  segmentLeft,
  segmentTop,
  segmentRight,
  segmentBottom,
  regionBounds
) {
  const left =
    Number(
      regionBounds?.left ??
      regionBounds?.x
    );

  const top =
    Number(
      regionBounds?.top ??
      regionBounds?.y
    );

  const right =
    Number(
      regionBounds?.right ??
      (
        Number.isFinite(
          Number(
            regionBounds?.width
          )
        )
          ? left +
            Number(
              regionBounds.width
            )
          : Number.NaN
      )
    );

  const bottom =
    Number(
      regionBounds?.bottom ??
      (
        Number.isFinite(
          Number(
            regionBounds?.height
          )
        )
          ? top +
            Number(
              regionBounds.height
            )
          : Number.NaN
      )
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    right <
      left ||
    bottom <
      top
  ) {
    return true;
  }

  return (
    segmentRight >=
      left &&
    segmentLeft <=
      right &&
    segmentBottom >=
      top &&
    segmentTop <=
      bottom
  );
}
