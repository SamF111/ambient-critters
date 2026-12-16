// scripts/spatial/regionRestrictionCandidates.js
// Purpose: Create weighted sampling candidates and estimate their geometric areas.

import {
  resolveRegionDocumentShapes
} from "../foundry/foundryCompatibility.js";

import {
  normaliseSamplingBoundsFromShape,
  intersectSamplingBounds
} from "./regionRestrictionBounds.js";

import {
  normaliseOptionalString
} from "./regionRestrictionValues.js";

/**
 * Estimate one sampling candidate's area.
 *
 * @param {object|null} candidate - Sampling candidate.
 * @returns {number} Area estimate.
 */
export function estimateSamplingCandidateArea(
  candidate
) {
  const boundsArea =
    estimateSamplingBoundsArea(
      candidate?.bounds
    );

  if (
    !Number.isFinite(
      boundsArea
    )
  ) {
    return 0;
  }

  const type =
    normaliseOptionalString(
      candidate?.shape?.type
    ) ??
    "rectangle";

  if (
    type ===
      "ellipse"
  ) {
    return Math.min(
      boundsArea,
      Math.PI *
        candidate.bounds.width *
        candidate.bounds.height /
        4
    );
  }

  if (
    type ===
      "circle"
  ) {
    const radius =
      Math.min(
        candidate.bounds.width,
        candidate.bounds.height
      ) /
      2;

    return Math.min(
      boundsArea,
      Math.PI *
        radius *
        radius
    );
  }

  const polygonArea =
    estimatePolygonShapeArea(
      candidate?.shape
    );

  if (
    Number.isFinite(
      polygonArea
    ) &&
    polygonArea >
      0
  ) {
    return Math.min(
      boundsArea,
      polygonArea
    );
  }

  return boundsArea;
}

/**
 * Estimate polygon area from absolute point coordinates.
 *
 * @param {object|null} shape - Region shape.
 * @returns {number|null} Polygon area or null.
 */
function estimatePolygonShapeArea(
  shape
) {
  const points =
    Array.isArray(
      shape?.points
    )
      ? shape.points
      : [];

  if (
    points.length <
      3
  ) {
    return null;
  }

  let area =
    0;

  for (
    let index = 0;
    index < points.length;
    index += 1
  ) {
    const current =
      normaliseShapePoint(
        points[index]
      );

    const next =
      normaliseShapePoint(
        points[
          (
            index +
            1
          ) %
          points.length
        ]
      );

    if (
      !current ||
      !next
    ) {
      return null;
    }

    area +=
      current.x *
        next.y -
      next.x *
        current.y;
  }

  return Math.abs(
    area
  ) /
    2;
}

/**
 * Normalise one shape point.
 *
 * @param {unknown} point - Candidate point.
 * @returns {{x:number,y:number}|null} Point or null.
 */
function normaliseShapePoint(
  point
) {
  const x =
    Number(
      Array.isArray(
        point
      )
        ? point[0]
        : point?.x
    );

  const y =
    Number(
      Array.isArray(
        point
      )
        ? point[1]
        : point?.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return {
    x,
    y
  };
}

/**
 * Estimate rectangle bounds area.
 *
 * @param {object|null} bounds - Bounds.
 * @returns {number|null} Area or null.
 */
export function estimateSamplingBoundsArea(
  bounds
) {
  if (!bounds) {
    return null;
  }

  const area =
    Number(
      bounds.width
    ) *
    Number(
      bounds.height
    );

  return Number.isFinite(
    area
  ) &&
  area >=
    0
    ? area
    : null;
}

/**
 * Create local Region sampling candidates from matching Region records.
 *
 * @param {object} options - Candidate options.
 * @returns {readonly Readonly<object>[]} Sampling candidates.
 */
export function createRegionRestrictionSamplingCandidates({
  regions,
  sceneBounds
}) {
  const candidates = [];

  for (
    const region of
    Array.isArray(
      regions
    )
      ? regions
      : []
  ) {
    const shapes =
      resolveRegionDocumentShapes(
        region?.regionDocument
      );

    for (
      const shape of
      shapes
    ) {
      const bounds =
        intersectSamplingBounds(
          normaliseSamplingBoundsFromShape(
            shape
          ),
          sceneBounds
        );

      if (!bounds) {
        continue;
      }

      const area =
        bounds.width *
        bounds.height;

      if (
        !Number.isFinite(
          area
        ) ||
        area <=
          0
      ) {
        continue;
      }

      candidates.push(
        Object.freeze({
          region,
          shape,
          bounds,
          area,
          weight:
            area
        })
      );
    }
  }

  return Object.freeze(
    candidates
  );
}

/**
 * Choose a weighted Region sampling candidate.
 *
 * @param {readonly object[]} candidates - Sampling candidates.
 * @param {Function} random - Random source.
 * @returns {object|null} Chosen candidate or null.
 */
export function chooseWeightedSamplingCandidate(
  candidates,
  random
) {
  if (
    !Array.isArray(
      candidates
    ) ||
    candidates.length ===
      0
  ) {
    return null;
  }

  const totalWeight =
    candidates.reduce(
      (
        total,
        candidate
      ) =>
        total +
        Math.max(
          0,
          Number(
            candidate?.weight
          ) ||
          0
        ),
      0
    );

  if (
    !Number.isFinite(
      totalWeight
    ) ||
    totalWeight <=
      0
  ) {
    return candidates[
      Math.floor(
        random() *
        candidates.length
      )
    ] ??
      null;
  }

  let roll =
    random() *
    totalWeight;

  for (
    const candidate of
    candidates
  ) {
    roll -=
      Math.max(
        0,
        Number(
          candidate?.weight
        ) ||
        0
      );

    if (
      roll <=
        0
    ) {
      return candidate;
    }
  }

  return candidates[
    candidates.length -
      1
  ] ??
    null;
}

/**
 * Sample one point from a Region shape candidate.
 *
 * @param {object|null} candidate - Sampling candidate.
 * @param {Function} random - Random source.
 * @returns {{x:number,y:number}|null} Sampled point or null.
 */
export function samplePointFromSamplingCandidate(
  candidate,
  random
) {
  const bounds =
    candidate?.bounds;

  if (!bounds) {
    return null;
  }

  const type =
    normaliseOptionalString(
      candidate?.shape?.type
    ) ??
    "rectangle";

  if (
    type ===
      "ellipse"
  ) {
    const angle =
      random() *
      Math.PI *
      2;

    const radiusScale =
      Math.sqrt(
        random()
      );

    return {
      x:
        bounds.x +
        bounds.width /
          2 +
        Math.cos(
          angle
        ) *
        bounds.width /
          2 *
        radiusScale,
      y:
        bounds.y +
        bounds.height /
          2 +
        Math.sin(
          angle
        ) *
        bounds.height /
          2 *
        radiusScale
    };
  }

  return samplePointInsideSamplingBounds(
    bounds,
    random
  );
}

/**
 * Sample one point inside a rectangle.
 *
 * @param {object|null} bounds - Bounds.
 * @param {Function} random - Random source.
 * @returns {{x:number,y:number}|null} Sampled point or null.
 */
export function samplePointInsideSamplingBounds(
  bounds,
  random
) {
  if (!bounds) {
    return null;
  }

  return {
    x:
      bounds.x +
      random() *
      bounds.width,
    y:
      bounds.y +
      random() *
      bounds.height
  };
}
