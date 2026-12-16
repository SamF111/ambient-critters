// scripts/spatial/regionRestrictionValues.js
// Purpose: Shared numeric/random normalization and cycle-safe freezing of module-owned data.

/**
 * Clamp a number to a finite range.
 *
 * @param {number} value - Candidate value.
 * @param {number} minimum - Inclusive lower limit.
 * @param {number} maximum - Inclusive upper limit.
 * @returns {number} Clamped value.
 */
export function clampNumber(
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
 * Normalise a random source.
 *
 * @param {unknown} value - Candidate random source.
 * @returns {Function} Function returning [0, 1).
 */
export function normaliseRandomSource(
  value
) {
  if (
    typeof value ===
      "function"
  ) {
    return () =>
      clampUnitInterval(
        Number(
          value()
        )
      );
  }

  if (
    value &&
    typeof value ===
      "object" &&
    typeof value.random ===
      "function"
  ) {
    return () =>
      clampUnitInterval(
        Number(
          value.random()
        )
      );
  }

  return () =>
    Math.random();
}

/**
 * Clamp one value to the practical random interval.
 *
 * @param {number} value - Candidate value.
 * @returns {number} Clamped value.
 */
function clampUnitInterval(
  value
) {
  return Number.isFinite(
    value
  )
    ? Math.min(
        0.999999999,
        Math.max(
          0,
          value
        )
      )
    : 0;
}

/**
 * Normalise a positive integer with a capped fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @param {number} maximum - Maximum accepted value.
 * @returns {number} Normalised value.
 */
export function normalisePositiveIntegerWithFallback(
  value,
  fallback,
  maximum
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
      1
  ) {
    return Math.min(
      maximum,
      numericValue
    );
  }

  return fallback;
}

/**
 * Normalise an optional finite number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
export function normaliseOptionalFiniteNumber(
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
 * Normalise an optional positive finite number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Positive finite number or null.
 */
export function normaliseOptionalPositiveFiniteNumber(
  value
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
    : null;
}

/**
 * Normalise finite point coordinates.
 *
 * @param {unknown} x - X coordinate.
 * @param {unknown} y - Y coordinate.
 * @returns {{x:number,y:number}|null} Point or null.
 */
export function normalisePointCoordinates(
  x,
  y
) {
  const pointX =
    Number(
      x
    );

  const pointY =
    Number(
      y
    );

  if (
    !Number.isFinite(
      pointX
    ) ||
    !Number.isFinite(
      pointY
    )
  ) {
    return null;
  }

  return {
    x:
      pointX,
    y:
      pointY
  };
}

/**
 * Normalise optional strings.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Trimmed string or null.
 */
export function normaliseOptionalString(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

/**
 * Deeply freeze module-owned arrays and plain objects.
 *
 * Region records deliberately retain a reference to the original Foundry
 * RegionDocument so point-in-region tests can ask Foundry's shape APIs. Foundry
 * documents can contain circular references and should not be recursively
 * frozen by Ambient Critters. This helper therefore freezes only module-owned
 * plain objects and arrays, skips class instances, and tracks visited values.
 *
 * @param {unknown} value - Candidate value.
 * @param {WeakSet<object>} [seen=new WeakSet()] - Visited object guard.
 * @returns {unknown} Frozen value where safe.
 */
export function deepFreeze(
  value,
  seen = new WeakSet()
) {
  if (
    value === null ||
    typeof value !== "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  if (
    seen.has(
      value
    )
  ) {
    return value;
  }

  seen.add(
    value
  );

  if (
    !Array.isArray(
      value
    ) &&
    !isPlainObjectForFreeze(
      value
    )
  ) {
    return value;
  }

  for (
    const child of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      child,
      seen
    );
  }

  return Object.freeze(
    value
  );
}

/**
 * Determine whether a value is a module-owned plain object that is safe to
 * recursively freeze. Class instances, Maps, Sets, and Foundry documents are
 * skipped so external runtime objects remain untouched.
 *
 * @param {unknown} value - Candidate object.
 * @returns {boolean} True when plain object-like.
 */
function isPlainObjectForFreeze(
  value
) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(
      value
    )
  ) {
    return false;
  }

  const prototype =
    Object.getPrototypeOf(
      value
    );

  return prototype ===
    Object.prototype ||
    prototype ===
      null;
}
