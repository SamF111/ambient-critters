// scripts/spatial/regionRestrictionBounds.js
// Purpose: Normalize, derive, and intersect shape/rectangle bounds for Region sampling.

import {
  normaliseOptionalFiniteNumber,
  normaliseOptionalPositiveFiniteNumber
} from "./regionRestrictionValues.js";

/**
 * Resolve bounds from a normalised Region shape.
 *
 * @param {object|null} shape - Region shape.
 * @returns {Readonly<object>|null} Bounds or null.
 */
export function normaliseSamplingBoundsFromShape(
  shape
) {
  const bounds =
    normaliseOptionalSamplingBounds(
      shape?.bounds
    );

  if (bounds) {
    return bounds;
  }

  const pointBounds =
    normaliseSamplingBoundsFromPoints(
      shape?.points
    );

  if (pointBounds) {
    return pointBounds;
  }

  return normaliseOptionalSamplingBounds(
    shape
  );
}

/**
 * Resolve bounds from polygon points.
 *
 * @param {unknown} points - Polygon point collection.
 * @returns {Readonly<object>|null} Bounds or null.
 */
function normaliseSamplingBoundsFromPoints(
  points
) {
  if (
    !Array.isArray(
      points
    ) ||
    points.length ===
      0
  ) {
    return null;
  }

  const xs = [];
  const ys = [];

  for (
    const point of
    points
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
      Number.isFinite(
        x
      ) &&
      Number.isFinite(
        y
      )
    ) {
      xs.push(
        x
      );

      ys.push(
        y
      );
    }
  }

  if (
    xs.length ===
      0 ||
    ys.length ===
      0
  ) {
    return null;
  }

  const left =
    Math.min(
      ...xs
    );

  const top =
    Math.min(
      ...ys
    );

  const right =
    Math.max(
      ...xs
    );

  const bottom =
    Math.max(
      ...ys
    );

  return normaliseOptionalSamplingBounds({
    left,
    top,
    right,
    bottom
  });
}

/**
 * Normalise rectangle-like bounds.
 *
 * @param {unknown} value - Candidate bounds.
 * @returns {Readonly<object>|null} Bounds or null.
 */
export function normaliseOptionalSamplingBounds(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  const x =
    normaliseOptionalFiniteNumber(
      value.x ??
      value.left
    );

  const y =
    normaliseOptionalFiniteNumber(
      value.y ??
      value.top
    );

  const width =
    normaliseOptionalPositiveFiniteNumber(
      value.width ??
      (
        Number.isFinite(
          Number(
            value.right
          )
        ) &&
        x !==
          null
          ? Number(
              value.right
            ) -
            x
          : null
      )
    );

  const height =
    normaliseOptionalPositiveFiniteNumber(
      value.height ??
      (
        Number.isFinite(
          Number(
            value.bottom
          )
        ) &&
        y !==
          null
          ? Number(
              value.bottom
            ) -
            y
          : null
      )
    );

  if (
    x ===
      null ||
    y ===
      null ||
    width ===
      null ||
    height ===
      null
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y,
    width,
    height,
    left:
      x,
    top:
      y,
    right:
      x +
      width,
    bottom:
      y +
      height
  });
}

/**
 * Intersect two optional rectangles.
 *
 * @param {object|null} first - Required bounds.
 * @param {object|null} second - Optional bounds.
 * @returns {Readonly<object>|null} Intersection or first bounds.
 */
export function intersectSamplingBounds(
  first,
  second
) {
  if (!first) {
    return null;
  }

  if (!second) {
    return first;
  }

  const left =
    Math.max(
      first.left,
      second.left
    );

  const top =
    Math.max(
      first.top,
      second.top
    );

  const right =
    Math.min(
      first.right,
      second.right
    );

  const bottom =
    Math.min(
      first.bottom,
      second.bottom
    );

  if (
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return normaliseOptionalSamplingBounds({
    left,
    top,
    right,
    bottom
  });
}
