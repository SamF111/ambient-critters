// scripts/simulation/perception/tokenMovementGeometry.js
// Purpose: Measure token movement relative to an observer without applying avoidance policy.
import {clamp} from "./perceptionValues.js";

// Return the unbounded projection; callers retain their own degenerate-segment
// and non-finite fallback rules. Scalar arguments let prepared movement queries
// reuse cached deltas without allocating a result for every candidate.
export function segmentProjectionFraction(pointX, pointY, startX, startY, segmentX, segmentY, lengthSquared) {
  return ((pointX - startX) * segmentX + (pointY - startY) * segmentY) / lengthSquared;
}

/**
 * Calculate approach alignment for a token movement segment.
 *
 * 1 means movement points directly from the previous token centre to the
 * observer. 0 means perpendicular. Negative values mean the token is moving
 * away from the observer.
 *
 * @param {object} options - Alignment options.
 * @returns {number} Alignment between -1 and 1.
 */
export function calculateApproachAlignment({
  critter,
  segment
}) {
  const movementLength =
    Math.hypot(
      segment.deltaX,
      segment.deltaY
    );

  if (
    movementLength <=
      0
  ) {
    return -1;
  }

  const movementX =
    segment.deltaX /
    movementLength;

  const movementY =
    segment.deltaY /
    movementLength;

  const toObserverX =
    critter.x -
    segment.previousCenterX;

  const toObserverY =
    critter.y -
    segment.previousCenterY;

  const toObserverLength =
    Math.hypot(
      toObserverX,
      toObserverY
    );

  if (
    toObserverLength <=
      0
  ) {
    return 1;
  }

  return clamp(
    movementX *
      (
        toObserverX /
        toObserverLength
      ) +
      movementY *
        (
          toObserverY /
          toObserverLength
        ),
    -1,
    1,
    0
  );
}

/**
 * Find the closest point on a segment to a point.
 *
 * @param {object} options - Segment and point values.
 * @returns {Readonly<{x:number,y:number,t:number}>} Closest point.
 */
export function closestPointOnSegment({
  pointX,
  pointY,
  startX,
  startY,
  endX,
  endY
}) {
  const segmentX =
    endX -
    startX;

  const segmentY =
    endY -
    startY;

  const lengthSquared =
    segmentX *
      segmentX +
    segmentY *
      segmentY;

  if (
    lengthSquared <=
      0
  ) {
    return Object.freeze({
      x:
        startX,
      y:
        startY,
      t:
        0
    });
  }

  const t = clamp(segmentProjectionFraction(
    pointX, pointY, startX, startY, segmentX, segmentY, lengthSquared
  ), 0, 1, 0);

  return Object.freeze({
    x:
      startX +
      segmentX *
        t,

    y:
      startY +
      segmentY *
        t,

    t
  });
}

/**
 * Determine whether a token movement segment has the fields behaviour needs.
 *
 * @param {unknown} segment - Candidate segment.
 * @returns {boolean} True when usable.
 */
export function isUsableTokenMovementSegment(
  segment
) {
  return Boolean(
    segment &&
    typeof segment ===
      "object" &&
    Number.isFinite(
      Number(
        segment.previousCenterX
      )
    ) &&
    Number.isFinite(
      Number(
        segment.previousCenterY
      )
    ) &&
    Number.isFinite(
      Number(
        segment.centerX
      )
    ) &&
    Number.isFinite(
      Number(
        segment.centerY
      )
    ) &&
    Number.isFinite(
      Number(
        segment.deltaX
      )
    ) &&
    Number.isFinite(
      Number(
        segment.deltaY
      )
    ) &&
    Number.isFinite(
      Number(
        segment.distancePx
      )
    ) &&
    Number.isFinite(
      Number(
        segment.speedPxPerSecond
      )
    )
  );
}
