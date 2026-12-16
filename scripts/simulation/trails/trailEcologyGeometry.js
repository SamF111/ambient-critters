// Purpose: Project disturbance points onto trail polylines and segments.

import {
  normalisePoint,
  clampNumber
} from "./trailEcologyValues.js";

/**
 * Find the closest point on a trail to a world-space point.
 *
 * @param {object} trail - Ecological trail.
 * @param {object} point - Query point.
 * @returns {object|null} Closest point result.
 */
export function findClosestPointOnTrail(
  trail,
  point
) {
  const points =
    Array.isArray(
      trail.points
    )
      ? trail.points
      : [];

  if (
    points.length <
      2
  ) {
    return null;
  }

  let bestResult =
    null;

  let distanceBeforeSegmentPx =
    0;

  for (
    let pointIndex = 1;
    pointIndex <
      points.length;
    pointIndex +=
      1
  ) {
    const startPoint =
      normalisePoint(
        points[
          pointIndex -
            1
        ]
      );

    const endPoint =
      normalisePoint(
        points[
          pointIndex
        ]
      );

    if (
      !startPoint ||
      !endPoint
    ) {
      continue;
    }

    const segmentLengthPx =
      Math.hypot(
        endPoint.x -
          startPoint.x,
        endPoint.y -
          startPoint.y
      );

    if (
      segmentLengthPx <=
        0
    ) {
      continue;
    }

    const segmentResult =
      findClosestPointOnSegment({
        point,
        startPoint,
        endPoint
      });

    const distanceAlongTrailPx =
      distanceBeforeSegmentPx +
      segmentResult.progress *
        segmentLengthPx;

    const candidateResult = {
      point:
        segmentResult.point,

      distancePx:
        segmentResult.distancePx,

      distanceAlongTrailPx,

      segmentIndex:
        pointIndex -
          1,

      segmentProgress:
        segmentResult.progress
    };

    if (
      !bestResult ||
      candidateResult.distancePx <
        bestResult.distancePx
    ) {
      bestResult =
        candidateResult;
    }

    distanceBeforeSegmentPx +=
      segmentLengthPx;
  }

  return bestResult;
}

/**
 * Find the closest point on a finite line segment.
 *
 * @param {object} options - Projection values.
 * @returns {object} Projection result.
 */
function findClosestPointOnSegment({
  point,
  startPoint,
  endPoint
}) {
  const segmentX =
    endPoint.x -
    startPoint.x;

  const segmentY =
    endPoint.y -
    startPoint.y;

  const segmentLengthSquared =
    segmentX *
      segmentX +
    segmentY *
      segmentY;

  const rawProgress =
    segmentLengthSquared >
      0
      ? (
          (
            point.x -
            startPoint.x
          ) *
            segmentX +
          (
            point.y -
            startPoint.y
          ) *
            segmentY
        ) /
        segmentLengthSquared
      : 0;

  const progress =
    clampNumber(
      rawProgress,
      0,
      1,
      0
    );

  const x =
    startPoint.x +
    segmentX *
      progress;

  const y =
    startPoint.y +
    segmentY *
      progress;

  return {
    point:
      Object.freeze({
        x,
        y
      }),

    progress,

    distancePx:
      Math.hypot(
        point.x -
          x,
        point.y -
          y
      )
  };
}
