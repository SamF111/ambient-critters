// scripts/simulation/trails/proceduralTrailQueries.js
// Purpose: Nearest-point, distance-position, advance, and identifier queries over sampled trails.

import {
  selectNearbyTrailSegments
} from "./trailNearbyGeometry.js";

import {
  normaliseVector,
  interpolate,
  clamp
} from "./proceduralTrailValues.js";

import {
  MINIMUM_SEGMENT_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Find the closest point on any available trail.
 *
 * The returned result identifies:
 *
 * - The matching trail.
 * - The nearest world-space point.
 * - The local tangent and rotation.
 * - The corresponding distance along the trail.
 * - The normalised progress through the trail.
 *
 * A maximum search distance may be supplied to prevent a critter from
 * selecting an excessively distant route.
 *
 * @param {object[]} trails - Generated trail collection.
 * @param {number} x - Critter world-space x coordinate.
 * @param {number} y - Critter world-space y coordinate.
 * @param {number} [maximumDistancePx=Infinity] - Maximum accepted distance.
 * @returns {object|null} Nearest trail result or null.
 */
export function findNearestTrailPoint(
  trails,
  x,
  y,
  maximumDistancePx = Infinity
) {
  if (
    !Array.isArray(
      trails
    ) ||
    trails.length === 0 ||
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  const safeMaximumDistancePx =
    Number.isFinite(
      maximumDistancePx
    ) &&
    maximumDistancePx >= 0
      ? maximumDistancePx
      : Infinity;

  const maximumDistanceSquared =
    safeMaximumDistancePx ===
      Infinity
      ? Infinity
      : safeMaximumDistancePx *
        safeMaximumDistancePx;

  let nearestResult =
    null;

  let nearestDistanceSquared =
    maximumDistanceSquared;

  for (
    const trail of
    trails
  ) {
    if (
      !isUsableTrail(
        trail
      )
    ) {
      continue;
    }

    const points =
      trail.points;

    const cumulativeLengths =
      trail.cumulativeLengthsPx;

    const nearbySegments = points.length >= 257
      ? selectNearbyTrailSegments(points, x, y, safeMaximumDistancePx) : null;
    const segmentCount = nearbySegments ? nearbySegments.length : points.length - 1;
    for (let candidateIndex = 0; candidateIndex < segmentCount; candidateIndex++) {
      const segmentIndex = nearbySegments ? nearbySegments[candidateIndex].segmentIndex : candidateIndex;
      const start =
        points[
          segmentIndex
        ];

      const end =
        points[
          segmentIndex + 1
        ];

      const projection =
        projectPointOntoSegment(
          x,
          y,
          start.x,
          start.y,
          end.x,
          end.y
        );

      if (
        projection.distanceSquared >
        nearestDistanceSquared
      ) {
        continue;
      }

      const segmentLength =
        cumulativeLengths[
          segmentIndex + 1
        ] -
        cumulativeLengths[
          segmentIndex
        ];

      const distanceAlongTrailPx =
        cumulativeLengths[
          segmentIndex
        ] +
        segmentLength *
          projection.segmentProgress;

      const tangent =
        normaliseVector(
          end.x - start.x,
          end.y - start.y
        );

      nearestDistanceSquared =
        projection.distanceSquared;

      nearestResult = {
        trail,

        trailId:
          trail.id,

        segmentIndex,

        x:
          projection.x,

        y:
          projection.y,

        tangentX:
          tangent.x,

        tangentY:
          tangent.y,

        rotation:
          Math.atan2(
            tangent.y,
            tangent.x
          ),

        distancePx:
          Math.sqrt(
            projection.distanceSquared
          ),

        distanceAlongTrailPx,

        progress:
          trail.totalLengthPx > 0
            ? distanceAlongTrailPx /
              trail.totalLengthPx
            : 0
      };
    }
  }

  return nearestResult;
}

/**
 * Return a world-space position and tangent at a distance along a trail.
 *
 * A lateral offset may be applied perpendicular to the trail. Different
 * critters can therefore follow the same route without occupying a perfectly
 * identical line.
 *
 * Distances are clamped to the start and end of the trail.
 *
 * @param {object} trail - Generated procedural trail.
 * @param {number} distanceAlongTrailPx - Distance from the trail start.
 * @param {number} [lateralOffsetPx=0] - Perpendicular path offset.
 * @returns {object|null} Sampled trail position or null.
 */
export function getTrailPosition(
  trail,
  distanceAlongTrailPx,
  lateralOffsetPx = 0
) {
  if (
    !isUsableTrail(
      trail
    )
  ) {
    return null;
  }

  const safeDistancePx =
    clamp(
      Number(
        distanceAlongTrailPx
      ) || 0,
      0,
      trail.totalLengthPx
    );

  const safeLateralOffsetPx =
    Number.isFinite(
      lateralOffsetPx
    )
      ? lateralOffsetPx
      : 0;

  const segmentIndex =
    findSegmentForDistance(
      trail.cumulativeLengthsPx,
      safeDistancePx
    );

  const start =
    trail.points[
      segmentIndex
    ];

  const end =
    trail.points[
      segmentIndex + 1
    ];

  const segmentStartDistancePx =
    trail.cumulativeLengthsPx[
      segmentIndex
    ];

  const segmentEndDistancePx =
    trail.cumulativeLengthsPx[
      segmentIndex + 1
    ];

  const segmentLengthPx =
    segmentEndDistancePx -
    segmentStartDistancePx;

  const segmentProgress =
    segmentLengthPx >
      MINIMUM_SEGMENT_LENGTH_PX
      ? (
          safeDistancePx -
          segmentStartDistancePx
        ) /
        segmentLengthPx
      : 0;

  const baseX =
    interpolate(
      start.x,
      end.x,
      segmentProgress
    );

  const baseY =
    interpolate(
      start.y,
      end.y,
      segmentProgress
    );

  const tangent =
    normaliseVector(
      end.x - start.x,
      end.y - start.y
    );

  const normalX =
    -tangent.y;

  const normalY =
    tangent.x;

  return {
    trail,

    trailId:
      trail.id,

    segmentIndex,

    x:
      baseX +
      normalX *
        safeLateralOffsetPx,

    y:
      baseY +
      normalY *
        safeLateralOffsetPx,

    baseX,
    baseY,

    tangentX:
      tangent.x,

    tangentY:
      tangent.y,

    normalX,
    normalY,

    rotation:
      Math.atan2(
        tangent.y,
        tangent.x
      ),

    distanceAlongTrailPx:
      safeDistancePx,

    progress:
      trail.totalLengthPx > 0
        ? safeDistancePx /
          trail.totalLengthPx
        : 0
  };
}

/**
 * Advance a distance value along a trail.
 *
 * This helper clamps at trail endpoints and reports whether an endpoint was
 * reached. It does not decide whether the owning critter should reverse,
 * pause, leave the trail, or choose another trail.
 *
 * @param {object} trail - Generated procedural trail.
 * @param {number} currentDistancePx - Current distance along the trail.
 * @param {number} travelDistancePx - Positive distance travelled this update.
 * @param {number} [direction=1] - Travel direction, either 1 or -1.
 * @returns {object} Updated distance and endpoint information.
 */
export function advanceAlongTrail(
  trail,
  currentDistancePx,
  travelDistancePx,
  direction = 1
) {
  const safeDirection =
    direction < 0
      ? -1
      : 1;

  if (
    !isUsableTrail(
      trail
    )
  ) {
    return {
      distanceAlongTrailPx:
        0,

      direction:
        safeDirection,

      reachedStart:
        false,

      reachedEnd:
        false,

      reachedEndpoint:
        false
    };
  }

  const safeCurrentDistancePx =
    clamp(
      Number(
        currentDistancePx
      ) || 0,
      0,
      trail.totalLengthPx
    );

  const safeTravelDistancePx =
    Number.isFinite(
      travelDistancePx
    )
      ? Math.max(
          0,
          travelDistancePx
        )
      : 0;

  const requestedDistancePx =
    safeCurrentDistancePx +
    safeTravelDistancePx *
      safeDirection;

  const distanceAlongTrailPx =
    clamp(
      requestedDistancePx,
      0,
      trail.totalLengthPx
    );

  const reachedStart =
    safeDirection < 0 &&
    requestedDistancePx <= 0;

  const reachedEnd =
    safeDirection > 0 &&
    requestedDistancePx >=
      trail.totalLengthPx;

  return {
    distanceAlongTrailPx,
    direction:
      safeDirection,
    reachedStart,
    reachedEnd,

    reachedEndpoint:
      reachedStart ||
      reachedEnd
  };
}

/**
 * Find a trail by its stable runtime identifier.
 *
 * @param {object[]} trails - Generated trail collection.
 * @param {string|null} trailId - Requested trail identifier.
 * @returns {object|null} Matching trail or null.
 */
export function getTrailById(
  trails,
  trailId
) {
  if (
    !Array.isArray(
      trails
    ) ||
    typeof trailId !==
      "string"
  ) {
    return null;
  }

  return (
    trails.find(
      (trail) =>
        trail?.id ===
        trailId
    ) ??
    null
  );
}

/**
 * Find the sampled trail segment containing a requested distance.
 *
 * Binary search avoids scanning every sampled point for each movement update.
 *
 * @param {number[]} cumulativeLengthsPx - Cumulative trail lengths.
 * @param {number} distancePx - Requested distance along the trail.
 * @returns {number} Segment start index.
 */
function findSegmentForDistance(
  cumulativeLengthsPx,
  distancePx
) {
  const finalSegmentIndex =
    cumulativeLengthsPx.length -
    2;

  if (
    distancePx <= 0
  ) {
    return 0;
  }

  const totalLengthPx =
    cumulativeLengthsPx[
      cumulativeLengthsPx.length -
      1
    ];

  if (
    distancePx >=
    totalLengthPx
  ) {
    return finalSegmentIndex;
  }

  let lowerIndex = 0;

  let upperIndex =
    cumulativeLengthsPx.length -
    1;

  while (
    lowerIndex + 1 <
    upperIndex
  ) {
    const middleIndex =
      Math.floor(
        (
          lowerIndex +
          upperIndex
        ) /
        2
      );

    if (
      cumulativeLengthsPx[
        middleIndex
      ] <= distancePx
    ) {
      lowerIndex =
        middleIndex;
    } else {
      upperIndex =
        middleIndex;
    }
  }

  return Math.min(
    lowerIndex,
    finalSegmentIndex
  );
}

/**
 * Project one point onto a finite line segment.
 *
 * @param {number} pointX - Query point x.
 * @param {number} pointY - Query point y.
 * @param {number} startX - Segment start x.
 * @param {number} startY - Segment start y.
 * @param {number} endX - Segment end x.
 * @param {number} endY - Segment end y.
 * @returns {object} Projection, progress, and squared distance.
 */
function projectPointOntoSegment(
  pointX,
  pointY,
  startX,
  startY,
  endX,
  endY
) {
  const segmentX =
    endX -
    startX;

  const segmentY =
    endY -
    startY;

  const segmentLengthSquared =
    segmentX *
      segmentX +
    segmentY *
      segmentY;

  if (
    segmentLengthSquared <=
    MINIMUM_SEGMENT_LENGTH_PX
  ) {
    const differenceX =
      pointX -
      startX;

    const differenceY =
      pointY -
      startY;

    return {
      x:
        startX,

      y:
        startY,

      segmentProgress:
        0,

      distanceSquared:
        differenceX *
          differenceX +
        differenceY *
          differenceY
    };
  }

  const segmentProgress =
    clamp(
      (
        (
          pointX -
          startX
        ) *
          segmentX +
        (
          pointY -
          startY
        ) *
          segmentY
      ) /
      segmentLengthSquared,
      0,
      1
    );

  const x =
    startX +
    segmentX *
      segmentProgress;

  const y =
    startY +
    segmentY *
      segmentProgress;

  const differenceX =
    pointX -
    x;

  const differenceY =
    pointY -
    y;

  return {
    x,
    y,
    segmentProgress,

    distanceSquared:
      differenceX *
        differenceX +
      differenceY *
        differenceY
  };
}

/**
 * Determine whether a trail contains the data required by trail queries.
 *
 * @param {object|null} trail - Candidate trail.
 * @returns {boolean} True when the trail is usable.
 */
function isUsableTrail(
  trail
) {
  return Boolean(
    trail &&
    typeof trail ===
      "object" &&
    typeof trail.id ===
      "string" &&
    trail.id.length > 0 &&
    Array.isArray(
      trail.points
    ) &&
    trail.points.length >= 2 &&
    Array.isArray(
      trail.cumulativeLengthsPx
    ) &&
    trail.cumulativeLengthsPx.length ===
      trail.points.length &&
    Number.isFinite(
      trail.totalLengthPx
    ) &&
    trail.totalLengthPx > 0
  );
}
