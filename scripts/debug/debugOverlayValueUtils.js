// scripts/debug/debugOverlayValueUtils.js

import {
  TRAIL_ENDPOINT_KINDS,
  TRAIL_ENDPOINT_PLACEMENTS
} from "../simulation/trails/trailEcology.js";
/**
 * Resolve points from every supported trail shape.
 *
 * @param {object} trail - Candidate trail.
 * @returns {{x:number,y:number}[]} Normalised points.
 */
export function resolveTrailPoints(
  trail
) {
  const rawPoints =
    firstArray(
      trail?.points,
      trail?.samples,
      trail?.path,
      trail?.vertices
    );

  const points = [];

  for (
    const point of
    rawPoints
  ) {
    const normalisedPoint =
      normalisePointSnapshot(
        point
      );

    if (normalisedPoint) {
      points.push(
        normalisedPoint
      );
    }
  }

  return points;
}

/**
 * Normalise one wall segment snapshot.
 *
 * @param {object} segment - Candidate segment.
 * @returns {{x1:number,y1:number,x2:number,y2:number}|null} Normalised segment.
 */
export function normaliseSegmentSnapshot(
  segment
) {
  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return null;
  }

  const arrayCoordinates =
    Array.isArray(
      segment.c
    )
      ? segment.c
      : Array.isArray(
          segment.coordinates
        )
        ? segment.coordinates
        : null;

  const x1 =
    Number(
      segment.x1 ??
      segment.a?.x ??
      segment.start?.x ??
      arrayCoordinates?.[0]
    );

  const y1 =
    Number(
      segment.y1 ??
      segment.a?.y ??
      segment.start?.y ??
      arrayCoordinates?.[1]
    );

  const x2 =
    Number(
      segment.x2 ??
      segment.b?.x ??
      segment.end?.x ??
      arrayCoordinates?.[2]
    );

  const y2 =
    Number(
      segment.y2 ??
      segment.b?.y ??
      segment.end?.y ??
      arrayCoordinates?.[3]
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

  return {
    x1,
    y1,
    x2,
    y2
  };
}

/**
 * Normalise one point snapshot.
 *
 * @param {object} point - Candidate point.
 * @returns {{x:number,y:number}|null} Normalised point.
 */
export function normalisePointSnapshot(
  point
) {
  const x =
    Number(
      point?.x ??
      point?.[0]
    );

  const y =
    Number(
      point?.y ??
      point?.[1]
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
 * Normalise one trail endpoint snapshot.
 *
 * @param {object|null} endpoint - Candidate endpoint.
 * @param {object} fallbackPoint - Fallback point.
 * @param {string} fallbackKind - Fallback kind.
 * @returns {object|null} Endpoint snapshot or null.
 */
export function normaliseTrailEndpointSnapshot(
  endpoint,
  fallbackPoint,
  fallbackKind
) {
  const point =
    normalisePointSnapshot(
      endpoint
    ) ??
    normalisePointSnapshot(
      fallbackPoint
    );

  if (!point) {
    return null;
  }

  const kind =
    normaliseOptionalString(
      endpoint?.kind
    ) === TRAIL_ENDPOINT_KINDS.SINK ||
    fallbackKind ===
      TRAIL_ENDPOINT_KINDS.SINK
      ? TRAIL_ENDPOINT_KINDS.SINK
      : TRAIL_ENDPOINT_KINDS.SOURCE;

  const placement =
    normaliseOptionalString(
      endpoint?.placement
    ) === TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE ||
    endpoint?.offScene ===
      true
      ? TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE
      : TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE;

  return {
    kind,

    placement,

    offScene:
      placement ===
        TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE,

    x:
      point.x,

    y:
      point.y,

    label:
      normaliseOptionalString(
        endpoint?.label
      )
  };
}

/**
 * Resolve a segment's normal vector.
 *
 * @param {object} segment - Normalised segment.
 * @returns {{x:number,y:number}|null} Unit normal or null.
 */
export function resolveSegmentNormal(
  segment
) {
  const deltaX =
    segment.x2 -
    segment.x1;

  const deltaY =
    segment.y2 -
    segment.y1;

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
      0
  ) {
    return null;
  }

  return {
    x:
      -deltaY /
      length,

    y:
      deltaX /
      length
  };
}

/**
 * Return the first array from a list of candidates.
 *
 * @param {...unknown} candidates - Candidate arrays.
 * @returns {readonly object[]} First array or empty array.
 */
export function firstArray(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return [];
}

/**
 * Return the first non-empty array from a list of candidates.
 *
 * Empty debug snapshots are common while the overlay is enabled before a live
 * ecology node is added. Returning the first empty array would hide later live
 * ecology nodes, so this helper only falls back to an empty array when every
 * candidate is empty or missing.
 *
 * @param {...unknown} candidates - Candidate arrays.
 * @returns {readonly object[]} First non-empty array, first empty array, or [].
 */
export function firstNonEmptyArray(
  ...candidates
) {
  let firstEmptyArray =
    null;

  for (
    const candidate of
    candidates
  ) {
    if (
      !Array.isArray(
        candidate
      )
    ) {
      continue;
    }

    if (
      candidate.length >
        0
    ) {
      return candidate;
    }

    if (
      firstEmptyArray ===
        null
    ) {
      firstEmptyArray =
        candidate;
    }
  }

  return firstEmptyArray ??
    [];
}

/**
 * Normalise an optional string.
 *
 * @param {unknown} value - Candidate string.
 * @returns {string|null} Trimmed string or null.
 */
export function normaliseOptionalString(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length > 0
    ? trimmedValue
    : null;
}

/**
 * Resolve a positive finite number with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive finite number or fallback.
 */
export function resolveNullablePositiveFiniteNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : null;
}

export function resolveNullableNonNegativeFiniteNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}

/**
 * Resolve a nullable non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Non-negative integer or null.
 */
export function resolveNullableNonNegativeInteger(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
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

  return Math.max(
    0,
    Number.isInteger(
      fallback
    )
      ? fallback
      : 0
  );
}

export function resolvePositiveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : fallback;
}

/**
 * Resolve an optional positive finite number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Positive finite number or null.
 */
export function resolveOptionalPositiveFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : null;
}

/**
 * Resolve a non-negative finite number with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative finite number or fallback.
 */
export function resolveNonNegativeFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

/**
 * Resolve a nullable finite number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
export function resolveNullableFiniteNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * Format a number for compact debug text.
 *
 * @param {number} value - Numeric value.
 * @param {number} digits - Fraction digits.
 * @returns {string} Formatted number.
 */
export function formatDebugNumber(
  value,
  digits
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return "n/a";
  }

  return numericValue.toFixed(
    Math.max(
      0,
      Number.isInteger(
        digits
      )
        ? digits
        : 0
    )
  );
}

/**
 * Format a duration in a compact debug-friendly form.
 *
 * @param {number} durationMs - Duration in milliseconds.
 * @returns {string} Formatted duration.
 */
export function formatDurationMs(
  durationMs
) {
  const seconds =
    Math.max(
      0,
      Math.round(
        durationMs /
          1000
      )
    );

  if (
    seconds < 60
  ) {
    return `${seconds}s`;
  }

  const minutes =
    Math.floor(
      seconds /
        60
    );

  const remainingSeconds =
    seconds %
      60;

  return `${minutes}m${remainingSeconds}s`;
}
