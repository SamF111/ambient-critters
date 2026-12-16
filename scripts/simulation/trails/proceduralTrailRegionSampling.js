// scripts/simulation/trails/proceduralTrailRegionSampling.js
// Purpose: Validate sampled trail segments and obtain points within permitted Region habitat.

import {
  isFinitePoint,
  resolvePositiveNumber,
  randomBetween,
  resolveIntegerAtLeast,
  interpolate
} from "./proceduralTrailValues.js";

import {
  DEFAULT_REGION_POINT_SAMPLE_ATTEMPTS,
  DEFAULT_REGION_SEGMENT_SAMPLE_SPACING_PX,
  MINIMUM_TRAIL_LENGTH_PX,
  MINIMUM_SEGMENT_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Determine whether sampled trail points respect active Region restrictions.
 *
 * @param {object[]} points - Sampled trail points.
 * @param {object|null} regionConstraint - Region constraint.
 * @returns {boolean} True when all sampled points and subsegments are allowed.
 */
export function areTrailSamplesValidForRegion(
  points,
  regionConstraint
) {
  if (
    regionConstraint?.active !==
      true
  ) {
    return true;
  }

  if (
    !Array.isArray(
      points
    ) ||
    points.length < 2
  ) {
    return false;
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
      !isTrailPointAllowedByRegionConstraint(
        point,
        regionConstraint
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
      !isTrailSegmentAllowedByRegionConstraint(
        previousPoint,
        point,
        regionConstraint
      )
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Determine whether a point is permitted by active Region restrictions.
 *
 * @param {object} point - Candidate point.
 * @param {object|null} regionConstraint - Region constraint.
 * @returns {boolean} True when permitted.
 */
function isTrailPointAllowedByRegionConstraint(
  point,
  regionConstraint
) {
  if (
    regionConstraint?.active !==
      true
  ) {
    return true;
  }

  if (
    !isFinitePoint(
      point
    ) ||
    typeof regionConstraint.pointAllowed !==
      "function"
  ) {
    return false;
  }

  try {
    return regionConstraint.pointAllowed(
      point.x,
      point.y,
      point
    ) !==
      false;
  } catch (_error) {
    try {
      return regionConstraint.pointAllowed(
        point
      ) !==
        false;
    } catch (__error) {
      return false;
    }
  }
}

/**
 * Determine whether the straight segment between two samples stays allowed.
 *
 * @param {object} start - Start point.
 * @param {object} end - End point.
 * @param {object|null} regionConstraint - Region constraint.
 * @returns {boolean} True when segment samples are allowed.
 */
function isTrailSegmentAllowedByRegionConstraint(
  start,
  end,
  regionConstraint
) {
  if (
    regionConstraint?.active !==
      true
  ) {
    return true;
  }

  if (
    !isFinitePoint(
      start
    ) ||
    !isFinitePoint(
      end
    )
  ) {
    return false;
  }

  const deltaX =
    end.x -
    start.x;

  const deltaY =
    end.y -
    start.y;

  const length =
    Math.hypot(
      deltaX,
      deltaY
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      MINIMUM_SEGMENT_LENGTH_PX
  ) {
    return true;
  }

  const spacing =
    resolvePositiveNumber(
      regionConstraint.segmentSampleSpacingPx,
      DEFAULT_REGION_SEGMENT_SAMPLE_SPACING_PX
    );

  const sampleCount =
    Math.max(
      1,
      Math.ceil(
        length /
          spacing
      ) -
        1
    );

  for (
    let sampleIndex = 1;
    sampleIndex <= sampleCount;
    sampleIndex += 1
  ) {
    const progress =
      sampleIndex /
      (
        sampleCount +
        1
      );

    const point = {
      x:
        interpolate(
          start.x,
          end.x,
          progress
        ),

      y:
        interpolate(
          start.y,
          end.y,
          progress
        )
    };

    if (
      !isTrailPointAllowedByRegionConstraint(
        point,
        regionConstraint
      )
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Sample an allowed point for a Region-bound procedural trail.
 *
 * @param {object} options - Sampling options.
 * @returns {object|null} Sampled point or null.
 */
export function sampleAllowedTrailRegionPoint({
  bounds,
  randomSource,
  regionConstraint
}) {
  const sampledPoint =
    sampleAllowedTrailRegionPointFromSampler({
      bounds,
      randomSource,
      regionConstraint
    }) ??
    sampleAllowedTrailRegionPointFromBounds({
      bounds,
      randomSource,
      regionConstraint
    });

  return sampledPoint &&
    isTrailPointAllowedByRegionConstraint(
      sampledPoint,
      regionConstraint
    )
    ? sampledPoint
    : null;
}

/**
 * Sample a distinct Region point far enough from the supplied start.
 *
 * @param {object} options - Sampling options.
 * @returns {object|null} Sampled point or null.
 */
export function sampleDistinctAllowedTrailRegionPoint({
  bounds,
  randomSource,
  regionConstraint,
  start
}) {
  const maximumAttempts =
    resolveIntegerAtLeast(
      regionConstraint?.maximumSampleAttempts,
      1,
      DEFAULT_REGION_POINT_SAMPLE_ATTEMPTS
    );

  for (
    let attempt = 0;
    attempt < maximumAttempts;
    attempt += 1
  ) {
    const point =
      sampleAllowedTrailRegionPoint({
        bounds,
        randomSource,
        regionConstraint
      });

    if (!point) {
      continue;
    }

    const distance =
      Math.hypot(
        point.x -
          start.x,
        point.y -
          start.y
      );

    if (
      Number.isFinite(
        distance
      ) &&
      distance >=
        MINIMUM_TRAIL_LENGTH_PX
    ) {
      return point;
    }
  }

  return null;
}

/**
 * Sample an allowed point using an injected Region sampler.
 *
 * @param {object} options - Sampling options.
 * @returns {object|null} Sampled point or null.
 */
function sampleAllowedTrailRegionPointFromSampler({
  bounds,
  randomSource,
  regionConstraint
}) {
  if (
    typeof regionConstraint?.samplePoint !==
      "function"
  ) {
    return null;
  }

  try {
    const point =
      regionConstraint.samplePoint({
        random:
          randomSource,
        sceneRect:
          bounds,
        bounds,
        maximumAttempts:
          regionConstraint.maximumSampleAttempts
      });

    return isFinitePoint(
      point
    )
      ? {
          x:
            Number(
              point.x
            ),

          y:
            Number(
              point.y
            )
        }
      : null;
  } catch (_error) {
    return null;
  }
}

/**
 * Sample an allowed point from Scene bounds using the Region predicate.
 *
 * @param {object} options - Sampling options.
 * @returns {object|null} Sampled point or null.
 */
function sampleAllowedTrailRegionPointFromBounds({
  bounds,
  randomSource,
  regionConstraint
}) {
  const maximumAttempts =
    resolveIntegerAtLeast(
      regionConstraint?.maximumSampleAttempts,
      1,
      DEFAULT_REGION_POINT_SAMPLE_ATTEMPTS
    );

  for (
    let attempt = 0;
    attempt < maximumAttempts;
    attempt += 1
  ) {
    const point = {
      x:
        randomBetween(
          bounds.left,
          bounds.right,
          randomSource
        ),

      y:
        randomBetween(
          bounds.top,
          bounds.bottom,
          randomSource
        )
    };

    if (
      isTrailPointAllowedByRegionConstraint(
        point,
        regionConstraint
      )
    ) {
      return point;
    }
  }

  return null;
}

/**
 * Determine whether endpoints must be sampled from allowed habitat.
 *
 * @param {object|null} regionConstraint - Region constraint.
 * @returns {boolean} True when endpoints should stay in allowed Regions.
 */
export function shouldUseRegionBoundTrailEndpoints(
  regionConstraint
) {
  return (
    regionConstraint?.active ===
      true &&
    regionConstraint.restrictsToHabitat ===
      true
  );
}

/**
 * Determine whether ordinary off-scene endpoints are safe to generate.
 *
 * @param {object|null} regionConstraint - Region constraint.
 * @returns {boolean} True when off-scene endpoints are allowed.
 */
export function shouldAllowOffSceneTrailEndpoints(
  regionConstraint
) {
  return (
    regionConstraint?.active !==
      true ||
    regionConstraint.restrictsToHabitat !==
      true
  );
}
