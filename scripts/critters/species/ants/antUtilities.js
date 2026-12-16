// scripts/critters/species/ants/antUtilities.js

import {
  DEFAULT_WALL_FOLLOW_OFFSET_PX,
  MINIMUM_SPEED_PX_PER_SECOND
} from "./antConstants.js";

/**
 * Normalise a vector.
 *
 * Degenerate vectors fall back to a right-facing unit vector. This keeps
 * wall-following resilient if a malformed tangent or normal reaches ant
 * behaviour during a staged wall-geometry update.
 *
 * @param {unknown} x - Candidate x component.
 * @param {unknown} y - Candidate y component.
 * @returns {{x:number, y:number}} Normalised vector.
 */
export function normaliseVector(
  x,
  y
) {
  const numericX =
    Number(
      x
    );

  const numericY =
    Number(
      y
    );

  const length =
    Math.hypot(
      numericX,
      numericY
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <= 0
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
      numericX /
      length,

    y:
      numericY /
      length
  };
}

/**
 * Normalise an optional vector.
 *
 * @param {unknown} x - Candidate x component.
 * @param {unknown} y - Candidate y component.
 * @returns {{x:number, y:number}|null} Normalised vector or null.
 */
export function normaliseOptionalVector(
  x,
  y
) {
  const numericX =
    Number(
      x
    );

  const numericY =
    Number(
      y
    );

  if (
    !Number.isFinite(
      numericX
    ) ||
    !Number.isFinite(
      numericY
    )
  ) {
    return null;
  }

  return normaliseVector(
    numericX,
    numericY
  );
}

/**
 * Resolve the ant's active movement speed.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number} Movement speed in canvas pixels per second.
 */
export function resolveCritterSpeed(
  critter
) {
  const candidates = [
    critter.currentSpeed,
    critter.speed,
    critter.baseSpeed
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Number.isFinite(
        candidate
      ) &&
      candidate > 0
    ) {
      return candidate;
    }
  }

  return MINIMUM_SPEED_PX_PER_SECOND;
}

/**
 * Estimate the visible half-thickness of one rendered ant sprite.
 *
 * The texture frame gives the source footprint and critter.scale gives the
 * final Scene-composed render scale applied by renderer.js. The shorter sprite
 * axis is used because wall separation should follow the ant's body width, not
 * its full length.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number|null} Estimated rendered half-thickness or null.
 */
export function resolveRenderedAntHalfThicknessPx(
  critter
) {
  const texture =
    critter.sprite?.texture;

  const sourceWidth =
    Number(
      texture?.frame?.width ??
      texture?.orig?.width ??
      texture?.width ??
      texture?.baseTexture?.width
    );

  const sourceHeight =
    Number(
      texture?.frame?.height ??
      texture?.orig?.height ??
      texture?.height ??
      texture?.baseTexture?.height
    );

  const renderedScale =
    Number(
      critter.scale
    );

  if (
    !Number.isFinite(
      sourceWidth
    ) ||
    !Number.isFinite(
      sourceHeight
    ) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0 ||
    !Number.isFinite(
      renderedScale
    ) ||
    renderedScale <= 0
  ) {
    return null;
  }

  return (
    Math.min(
      sourceWidth,
      sourceHeight
    ) *
    renderedScale
  ) / 2;
}

/**
 * Resolve the wall-following separation distance for one ant.
 *
 * wallFollowOffsetPx remains the base offset for a normal-sized ant. The
 * effective offset then scales with the ant's actual rendered footprint. This
 * keeps enlarged ants further away from walls without forcing tiny ants into
 * visibly excessive gaps.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number} Offset distance in canvas pixels.
 */
export function resolveScaledWallFollowOffsetPx(
  critter
) {
  const baseOffsetPx =
    Number.isFinite(
      critter.wallFollowOffsetPx
    )
      ? Math.max(
          0,
          critter.wallFollowOffsetPx
        )
      : DEFAULT_WALL_FOLLOW_OFFSET_PX;

  const renderedHalfThicknessPx =
    resolveRenderedAntHalfThicknessPx(
      critter
    );

  if (
    !Number.isFinite(
      renderedHalfThicknessPx
    ) ||
    renderedHalfThicknessPx <= 0
  ) {
    return baseOffsetPx;
  }

  return Math.max(
    baseOffsetPx,
    renderedHalfThicknessPx
  );
}

/**
 * Resolve a valid ordered two-value numeric range.
 *
 * @param {unknown} candidate - Candidate range.
 * @param {readonly number[]} fallback - Fallback range.
 * @returns {readonly number[]} Valid range.
 */
export function resolveRange(
  candidate,
  fallback
) {
  if (
    Array.isArray(
      candidate
    ) &&
    candidate.length >= 2 &&
    Number.isFinite(
      candidate[0]
    ) &&
    Number.isFinite(
      candidate[1]
    )
  ) {
    return candidate[0] <=
      candidate[1]
      ? candidate
      : [
          candidate[1],
          candidate[0]
        ];
  }

  return fallback;
}

/**
 * Return a random value from one configured range.
 *
 * @param {readonly number[]} range - Two-value numeric range.
 * @param {object} critter - Ant containing a random source.
 * @returns {number} Random value.
 */
export function randomRangeValue(
  range,
  critter
) {
  return randomBetween(
    range[0],
    range[1],
    critter
  );
}

/**
 * Return a random value within a numeric range.
 *
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Practical exclusive maximum.
 * @param {object} critter - Ant containing a random source.
 * @returns {number} Random value.
 */
export function randomBetween(
  minimum,
  maximum,
  critter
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
    maximum <= minimum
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
      critter
    )
  );
}

/**
 * Read a unit random value from an ant's local seeded source.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number} Value from zero up to but excluding one.
 */
export function randomUnit(
  critter
) {
  const sources = [
    critter.random,
    critter.randomSource,
    critter.randomState
  ];

  for (
    const source of
    sources
  ) {
    let value;

    if (
      typeof source ===
        "function"
    ) {
      value =
        source();
    } else if (
      typeof source?.next ===
        "function"
    ) {
      value =
        source.next();
    } else if (
      typeof source?.random ===
        "function"
    ) {
      value =
        source.random();
    } else if (
      typeof source?.float ===
        "function"
    ) {
      value =
        source.float();
    } else if (
      typeof source?.value ===
        "function"
    ) {
      value =
        source.value();
    } else {
      continue;
    }

    const numericValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return (
        (
          numericValue % 1
        ) + 1
      ) % 1;
    }
  }

  return Math.random();
}

/**
 * Rotate one angle towards another by a capped amount.
 *
 * @param {number} current - Current rotation in radians.
 * @param {number} target - Target rotation in radians.
 * @param {number} maximumChange - Maximum change in radians.
 * @returns {number} Updated normalised rotation.
 */
export function rotateTowards(
  current,
  target,
  maximumChange
) {
  const difference =
    shortestAngleDifference(
      current,
      target
    );

  if (
    Math.abs(
      difference
    ) <= maximumChange
  ) {
    return normaliseAngle(
      target
    );
  }

  return normaliseAngle(
    current +
    Math.sign(
      difference
    ) *
    maximumChange
  );
}

/**
 * Interpolate between two angles through the shortest rotational path.
 *
 * @param {number} start - Starting angle.
 * @param {number} end - Target angle.
 * @param {number} amount - Interpolation amount from zero to one.
 * @returns {number} Interpolated normalised angle.
 */
export function interpolateAngle(
  start,
  end,
  amount
) {
  return normaliseAngle(
    start +
    shortestAngleDifference(
      start,
      end
    ) *
    amount
  );
}

/**
 * Return the shortest signed angular difference.
 *
 * @param {number} current - Current angle.
 * @param {number} target - Target angle.
 * @returns {number} Signed angular difference.
 */
export function shortestAngleDifference(
  current,
  target
) {
  return Math.atan2(
    Math.sin(
      target -
      current
    ),
    Math.cos(
      target -
      current
    )
  );
}

/**
 * Normalise an angle to negative pi through positive pi.
 *
 * @param {number} angle - Candidate angle.
 * @returns {number} Normalised angle.
 */
export function normaliseAngle(
  angle
) {
  return Math.atan2(
    Math.sin(
      angle
    ),
    Math.cos(
      angle
    )
  );
}

/**
 * Interpolate between two finite numbers.
 *
 * @param {number} start - Starting value.
 * @param {number} end - Target value.
 * @param {number} amount - Interpolation amount from zero to one.
 * @returns {number} Interpolated value.
 */
export function interpolateNumber(
  start,
  end,
  amount
) {
  return (
    start +
    (
      end -
      start
    ) *
    amount
  );
}

/**
 * Apply smoothstep easing to a zero-to-one value.
 *
 * @param {number} value - Clamped interpolation value.
 * @returns {number} Eased value.
 */
export function smoothstep(
  value
) {
  return (
    value *
    value *
    (
      3 -
      2 * value
    )
  );
}

/**
 * Resolve a positive finite number or use its fallback.
 *
 * @param {unknown} candidate - Candidate value.
 * @param {number} fallback - Positive fallback.
 * @returns {number} Positive value.
 */
export function resolvePositiveNumber(
  candidate,
  fallback
) {
  return (
    Number.isFinite(
      candidate
    ) &&
    candidate > 0
  )
    ? candidate
    : fallback;
}

/**
 * Return the distance between two finite points.
 *
 * @param {number} ax - First point x coordinate.
 * @param {number} ay - First point y coordinate.
 * @param {number} bx - Second point x coordinate.
 * @param {number} by - Second point y coordinate.
 * @returns {number|null} Distance in pixels, or null for invalid input.
 */
export function distanceBetweenPoints(
  ax,
  ay,
  bx,
  by
) {
  if (
    !Number.isFinite(
      ax
    ) ||
    !Number.isFinite(
      ay
    ) ||
    !Number.isFinite(
      bx
    ) ||
    !Number.isFinite(
      by
    )
  ) {
    return null;
  }

  return Math.hypot(
    ax -
      bx,
    ay -
      by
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

/**
 * Resolve a probability with fallback.
 *
 * @param {unknown} candidate - Candidate probability.
 * @param {number} fallback - Fallback probability.
 * @returns {number} Clamped probability.
 */
export function resolveProbability(
  candidate,
  fallback
) {
  const numericValue =
    Number(
      candidate
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return clamp(
      fallback,
      0,
      1
    );
  }

  return clamp(
    numericValue,
    0,
    1
  );
}

/**
 * Normalise an optional string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Normalised identifier or null.
 */
export function normaliseOptionalIdentifier(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier.length > 0
    ? identifier
    : null;
}
