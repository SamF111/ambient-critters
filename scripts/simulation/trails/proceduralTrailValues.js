// scripts/simulation/trails/proceduralTrailValues.js
// Purpose: Numeric, bounds, random-source, and vector operations shared by trail generation and queries.

import {
  MINIMUM_SEGMENT_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Determine whether one point is inside normalised bounds.
 *
 * @param {object} point - Candidate point.
 * @param {object} bounds - Normalised bounds.
 * @returns {boolean} True when inside.
 */
export function isPointInsideBounds(
  point,
  bounds
) {
  return (
    isFinitePoint(
      point
    ) &&
    point.x >=
      bounds.left &&
    point.x <=
      bounds.right &&
    point.y >=
      bounds.top &&
    point.y <=
      bounds.bottom
  );
}

/**
 * Clamp one point into normalised bounds.
 *
 * @param {object} point - Candidate point.
 * @param {object} bounds - Normalised bounds.
 * @returns {object} Clamped point.
 */
export function clampPointToBounds(
  point,
  bounds
) {
  return {
    x:
      clamp(
        point.x,
        bounds.left,
        bounds.right
      ),

    y:
      clamp(
        point.y,
        bounds.top,
        bounds.bottom
      )
  };
}

/**
 * Resolve a non-negative finite number with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative finite number.
 */
export function resolveNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Resolve a non-negative integer with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative integer.
 */
export function resolveNonNegativeInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Determine whether one point is finite.
 *
 * @param {object|null} point - Candidate point.
 * @returns {boolean} True when the point has finite x and y values.
 */
export function isFinitePoint(
  point
) {
  return Boolean(
    point &&
    Number.isFinite(
      point.x
    ) &&
    Number.isFinite(
      point.y
    )
  );
}

/**
 * Resolve supplied bounds into explicit Scene-style edges.
 *
 * Supported input shapes:
 *
 * - x, y, width, height
 * - left, top, right, bottom
 * - A mixture containing enough values to derive the missing edges
 *
 * @param {object} bounds - Candidate bounds.
 * @returns {object|null} Normalised bounds or null.
 */
export function normaliseBounds(
  bounds
) {
  if (
    !bounds ||
    typeof bounds !==
      "object"
  ) {
    return null;
  }

  const left =
    Number(
      bounds.left ??
      bounds.x
    );

  const top =
    Number(
      bounds.top ??
      bounds.y
    );

  const explicitWidth =
    Number(
      bounds.width
    );

  const explicitHeight =
    Number(
      bounds.height
    );

  const right =
    Number(
      bounds.right ??
      (
        left +
        explicitWidth
      )
    );

  const bottom =
    Number(
      bounds.bottom ??
      (
        top +
        explicitHeight
      )
    );

  const width =
    Number.isFinite(
      explicitWidth
    )
      ? explicitWidth
      : right -
        left;

  const height =
    Number.isFinite(
      explicitHeight
    )
      ? explicitHeight
      : bottom -
        top;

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
    !Number.isFinite(
      width
    ) ||
    !Number.isFinite(
      height
    ) ||
    width <= 0 ||
    height <= 0 ||
    right <= left ||
    bottom <= top
  ) {
    return null;
  }

  return {
    x:
      left,

    y:
      top,

    width,
    height,
    left,
    top,
    right,
    bottom
  };
}

/**
 * Resolve a boolean with fallback.
 *
 * @param {unknown} value - Candidate boolean.
 * @param {boolean} fallback - Fallback boolean.
 * @returns {boolean} Resolved boolean.
 */
export function resolveBoolean(
  value,
  fallback
) {
  if (
    typeof value ===
      "boolean"
  ) {
    return value;
  }

  return fallback;
}

/**
 * Resolve a positive finite number with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive finite number.
 */
export function resolvePositiveNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Resolve a finite number with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
export function resolveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * Read one deterministic unit value from a supplied random source.
 *
 * Supported sources include:
 *
 * - A random function.
 * - An object exposing next().
 * - An object exposing random().
 * - An object exposing float().
 * - An object exposing value().
 *
 * Math.random is used only as a defensive fallback.
 *
 * @param {Function|object} randomSource - Candidate random source.
 * @returns {number} Unit value from zero to one.
 */
export function randomUnit(
  randomSource
) {
  let value;

  if (
    typeof randomSource ===
      "function"
  ) {
    value =
      randomSource();
  } else if (
    typeof randomSource?.next ===
      "function"
  ) {
    value =
      randomSource.next();
  } else if (
    typeof randomSource?.random ===
      "function"
  ) {
    value =
      randomSource.random();
  } else if (
    typeof randomSource?.float ===
      "function"
  ) {
    value =
      randomSource.float();
  } else if (
    typeof randomSource?.value ===
      "function"
  ) {
    value =
      randomSource.value();
  } else {
    value =
      Math.random();
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return Math.random();
  }

  return (
    (
      numericValue %
      1
    ) +
    1
  ) %
  1;
}

/**
 * Return a random value within a numeric range.
 *
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Practical exclusive maximum.
 * @param {Function|object} randomSource - Random source.
 * @returns {number} Random range value.
 */
export function randomBetween(
  minimum,
  maximum,
  randomSource
) {
  if (
    !Number.isFinite(
      minimum
    ) ||
    !Number.isFinite(
      maximum
    )
  ) {
    return 0;
  }

  if (
    maximum <=
    minimum
  ) {
    return minimum;
  }

  return (
    minimum +
    (
      maximum -
      minimum
    ) *
    randomUnit(
      randomSource
    )
  );
}

/**
 * Normalise a two-dimensional vector.
 *
 * @param {number} x - Vector x component.
 * @param {number} y - Vector y component.
 * @returns {object} Normalised vector.
 */
export function normaliseVector(
  x,
  y
) {
  const length =
    Math.hypot(
      x,
      y
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      MINIMUM_SEGMENT_LENGTH_PX
  ) {
    return {
      x:
        1,

      y:
        0
    };
  }

  return {
    x:
      x /
      length,

    y:
      y /
      length
  };
}

/**
 * Resolve a positive integer with a fallback.
 *
 * @param {unknown} value - Candidate integer.
 * @param {number} fallback - Fallback integer.
 * @returns {number} Positive integer.
 */
export function resolvePositiveInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue > 0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Resolve an integer meeting an inclusive minimum.
 *
 * @param {unknown} value - Candidate integer.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} fallback - Fallback integer.
 * @returns {number} Safe integer.
 */
export function resolveIntegerAtLeast(
  value,
  minimum,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      minimum
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Linearly interpolate between two numeric values.
 *
 * @param {number} start - Starting value.
 * @param {number} end - Ending value.
 * @param {number} progress - Interpolation amount.
 * @returns {number} Interpolated value.
 */
export function interpolate(
  start,
  end,
  progress
) {
  return (
    start +
    (
      end -
      start
    ) *
    progress
  );
}

/**
 * Clamp a numeric value between inclusive limits.
 *
 * @param {number} value - Candidate value.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @returns {number} Clamped value.
 */
export function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
