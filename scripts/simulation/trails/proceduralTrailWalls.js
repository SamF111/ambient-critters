// scripts/simulation/trails/proceduralTrailWalls.js
// Purpose: Normalise blocking wall snapshots and conservatively reject trail-wall contacts.

import {
  isFinitePoint
} from "./proceduralTrailValues.js";

import {
  MINIMUM_SEGMENT_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Determine whether all control points are usable with the current wall set.
 *
 * @param {object[]} points - Candidate control points.
 * @param {object[]} wallSegments - Normalised blocking wall segments.
 * @returns {boolean} True when no point lies on a blocking wall.
 */
export function areTrailControlPointsValidForWalls(
  points,
  wallSegments
) {
  if (
    !Array.isArray(
      points
    ) ||
    points.length === 0
  ) {
    return false;
  }

  for (
    const point of
    points
  ) {
    if (
      !isFinitePoint(
        point
      ) ||
      isPointOnAnyWallSegment(
        point,
        wallSegments
      )
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Determine whether sampled trail points avoid all blocking walls.
 *
 * The implementation is deliberately conservative: if any consecutive sample
 * segment intersects a blocking wall segment, the complete trail is rejected.
 *
 * @param {object[]} points - Sampled candidate trail points.
 * @param {object[]} wallSegments - Normalised blocking wall segments.
 * @returns {boolean} True when all samples are wall-safe.
 */
export function areTrailSamplesValidForWalls(
  points,
  wallSegments
) {
  if (
    !Array.isArray(
      points
    ) ||
    points.length < 2
  ) {
    return false;
  }

  if (
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length === 0
  ) {
    return points.every(
      isFinitePoint
    );
  }

  for (
    let pointIndex = 0;
    pointIndex < points.length;
    pointIndex += 1
  ) {
    const point =
      points[
        pointIndex
      ];

    if (
      !isFinitePoint(
        point
      ) ||
      isPointOnAnyWallSegment(
        point,
        wallSegments
      )
    ) {
      return false;
    }

    if (
      pointIndex === 0
    ) {
      continue;
    }

    const previousPoint =
      points[
        pointIndex - 1
      ];

    if (
      doesSegmentCrossAnyWall(
        previousPoint,
        point,
        wallSegments
      )
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Determine whether one candidate movement segment crosses any wall.
 *
 * @param {object} start - Segment start point.
 * @param {object} end - Segment end point.
 * @param {object[]} wallSegments - Normalised blocking wall segments.
 * @returns {boolean} True when the segment intersects a blocking wall.
 */
function doesSegmentCrossAnyWall(
  start,
  end,
  wallSegments
) {
  for (
    const wallSegment of
    wallSegments
  ) {
    if (
      segmentsIntersect(
        start.x,
        start.y,
        end.x,
        end.y,
        wallSegment.x1,
        wallSegment.y1,
        wallSegment.x2,
        wallSegment.y2
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Determine whether one point lies on any blocking wall segment.
 *
 * @param {object} point - Candidate point.
 * @param {object[]} wallSegments - Normalised blocking wall segments.
 * @returns {boolean} True when the point is on a wall.
 */
function isPointOnAnyWallSegment(
  point,
  wallSegments
) {
  if (
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length === 0
  ) {
    return false;
  }

  for (
    const wallSegment of
    wallSegments
  ) {
    if (
      isPointOnSegment(
        point.x,
        point.y,
        wallSegment.x1,
        wallSegment.y1,
        wallSegment.x2,
        wallSegment.y2
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Normalise wall segment data into simple blocking line segments.
 *
 * Supported input shapes include:
 *
 * - { x1, y1, x2, y2 }
 * - { a: { x, y }, b: { x, y } }
 * - { start: { x, y }, end: { x, y } }
 * - { c: [x1, y1, x2, y2] }
 * - [x1, y1, x2, y2]
 *
 * Segments explicitly marked as non-blocking are ignored.
 *
 * @param {unknown} wallSegments - Candidate wall segment collection.
 * @returns {object[]} Normalised blocking wall segments.
 */
export function normaliseWallSegments(
  wallSegments
) {
  if (
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length === 0
  ) {
    return [];
  }

  const normalisedSegments = [];

  for (
    const segment of
    wallSegments
  ) {
    if (
      !isBlockingWallSegmentCandidate(
        segment
      )
    ) {
      continue;
    }

    const normalisedSegment =
      normaliseWallSegment(
        segment
      );

    if (normalisedSegment) {
      normalisedSegments.push(
        normalisedSegment
      );
    }
  }

  return normalisedSegments;
}

/**
 * Determine whether a wall segment candidate should block procedural trails.
 *
 * @param {unknown} segment - Candidate wall segment.
 * @returns {boolean} True when the segment should block trails.
 */
function isBlockingWallSegmentCandidate(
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
    segment.blocking ===
      false ||
    segment.blocksMovement ===
      false ||
    segment.movementBlocked ===
      false ||
    segment.blocksTrails ===
      false
  ) {
    return false;
  }

  if (
    segment.open ===
      true ||
    segment.doorOpen ===
      true
  ) {
    return false;
  }

  return true;
}

/**
 * Normalise one wall segment candidate.
 *
 * @param {unknown} segment - Candidate wall segment.
 * @returns {object|null} Normalised segment or null.
 */
function normaliseWallSegment(
  segment
) {
  let x1;
  let y1;
  let x2;
  let y2;

  if (
    Array.isArray(
      segment
    )
  ) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      segment;
  } else if (
    Array.isArray(
      segment.c
    )
  ) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      segment.c;
  } else if (
    Array.isArray(
      segment.coords
    )
  ) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      segment.coords;
  } else if (
    segment.a &&
    segment.b
  ) {
    x1 =
      segment.a.x;

    y1 =
      segment.a.y;

    x2 =
      segment.b.x;

    y2 =
      segment.b.y;
  } else if (
    segment.start &&
    segment.end
  ) {
    x1 =
      segment.start.x;

    y1 =
      segment.start.y;

    x2 =
      segment.end.x;

    y2 =
      segment.end.y;
  } else if (
    segment.from &&
    segment.to
  ) {
    x1 =
      segment.from.x;

    y1 =
      segment.from.y;

    x2 =
      segment.to.x;

    y2 =
      segment.to.y;
  } else if (
    segment.p1 &&
    segment.p2
  ) {
    x1 =
      segment.p1.x;

    y1 =
      segment.p1.y;

    x2 =
      segment.p2.x;

    y2 =
      segment.p2.y;
  } else {
    x1 =
      segment.x1;

    y1 =
      segment.y1;

    x2 =
      segment.x2;

    y2 =
      segment.y2;
  }

  const numericX1 =
    Number(
      x1
    );

  const numericY1 =
    Number(
      y1
    );

  const numericX2 =
    Number(
      x2
    );

  const numericY2 =
    Number(
      y2
    );

  if (
    !Number.isFinite(
      numericX1
    ) ||
    !Number.isFinite(
      numericY1
    ) ||
    !Number.isFinite(
      numericX2
    ) ||
    !Number.isFinite(
      numericY2
    )
  ) {
    return null;
  }

  if (
    Math.hypot(
      numericX2 -
        numericX1,
      numericY2 -
        numericY1
    ) <=
    MINIMUM_SEGMENT_LENGTH_PX
  ) {
    return null;
  }

  return {
    x1:
      numericX1,

    y1:
      numericY1,

    x2:
      numericX2,

    y2:
      numericY2
  };
}

/**
 * Determine whether two finite line segments intersect.
 *
 * @param {number} aX - First segment start x.
 * @param {number} aY - First segment start y.
 * @param {number} bX - First segment end x.
 * @param {number} bY - First segment end y.
 * @param {number} cX - Second segment start x.
 * @param {number} cY - Second segment start y.
 * @param {number} dX - Second segment end x.
 * @param {number} dY - Second segment end y.
 * @returns {boolean} True when the segments intersect.
 */
function segmentsIntersect(
  aX,
  aY,
  bX,
  bY,
  cX,
  cY,
  dX,
  dY
) {
  const directionOne =
    orientation(
      aX,
      aY,
      bX,
      bY,
      cX,
      cY
    );

  const directionTwo =
    orientation(
      aX,
      aY,
      bX,
      bY,
      dX,
      dY
    );

  const directionThree =
    orientation(
      cX,
      cY,
      dX,
      dY,
      aX,
      aY
    );

  const directionFour =
    orientation(
      cX,
      cY,
      dX,
      dY,
      bX,
      bY
    );

  if (
    directionOne === 0 &&
    isPointOnSegment(
      cX,
      cY,
      aX,
      aY,
      bX,
      bY
    )
  ) {
    return true;
  }

  if (
    directionTwo === 0 &&
    isPointOnSegment(
      dX,
      dY,
      aX,
      aY,
      bX,
      bY
    )
  ) {
    return true;
  }

  if (
    directionThree === 0 &&
    isPointOnSegment(
      aX,
      aY,
      cX,
      cY,
      dX,
      dY
    )
  ) {
    return true;
  }

  if (
    directionFour === 0 &&
    isPointOnSegment(
      bX,
      bY,
      cX,
      cY,
      dX,
      dY
    )
  ) {
    return true;
  }

  return (
    directionOne !==
      directionTwo &&
    directionThree !==
      directionFour
  );
}

/**
 * Resolve the orientation of an ordered point triplet.
 *
 * @param {number} aX - First point x.
 * @param {number} aY - First point y.
 * @param {number} bX - Second point x.
 * @param {number} bY - Second point y.
 * @param {number} cX - Third point x.
 * @param {number} cY - Third point y.
 * @returns {number} 0 for collinear, 1 clockwise, 2 counter-clockwise.
 */
function orientation(
  aX,
  aY,
  bX,
  bY,
  cX,
  cY
) {
  const value =
    (
      bY -
      aY
    ) *
      (
        cX -
        bX
      ) -
    (
      bX -
      aX
    ) *
      (
        cY -
        bY
      );

  if (
    Math.abs(
      value
    ) <=
    MINIMUM_SEGMENT_LENGTH_PX
  ) {
    return 0;
  }

  return value > 0
    ? 1
    : 2;
}

/**
 * Determine whether one point lies on one finite segment.
 *
 * @param {number} pointX - Candidate point x.
 * @param {number} pointY - Candidate point y.
 * @param {number} startX - Segment start x.
 * @param {number} startY - Segment start y.
 * @param {number} endX - Segment end x.
 * @param {number} endY - Segment end y.
 * @returns {boolean} True when the point is on the segment.
 */
function isPointOnSegment(
  pointX,
  pointY,
  startX,
  startY,
  endX,
  endY
) {
  const crossProduct =
    (
      pointY -
      startY
    ) *
      (
        endX -
        startX
      ) -
    (
      pointX -
      startX
    ) *
      (
        endY -
        startY
      );

  if (
    Math.abs(
      crossProduct
    ) >
    MINIMUM_SEGMENT_LENGTH_PX
  ) {
    return false;
  }

  const minimumX =
    Math.min(
      startX,
      endX
    ) -
    MINIMUM_SEGMENT_LENGTH_PX;

  const maximumX =
    Math.max(
      startX,
      endX
    ) +
    MINIMUM_SEGMENT_LENGTH_PX;

  const minimumY =
    Math.min(
      startY,
      endY
    ) -
    MINIMUM_SEGMENT_LENGTH_PX;

  const maximumY =
    Math.max(
      startY,
      endY
    ) +
    MINIMUM_SEGMENT_LENGTH_PX;

  return (
    pointX >= minimumX &&
    pointX <= maximumX &&
    pointY >= minimumY &&
    pointY <= maximumY
  );
}
