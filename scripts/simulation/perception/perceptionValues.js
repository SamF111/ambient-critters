// scripts/simulation/perception/perceptionValues.js
// Purpose: Normalize primitive perception values without choosing a species response.
export function isPointLike(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    Number.isFinite(
      Number(
        value.x
      )
    ) &&
    Number.isFinite(
      Number(
        value.y
      )
    )
  );
}

export function firstPlainObject(
  ...candidates
) {
  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      !Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

export function firstIdentifier(
  ...candidates
) {
  for (const candidate of candidates) {
    const identifier =
      normaliseOptionalIdentifier(
        candidate
      );

    if (identifier) {
      return identifier;
    }
  }

  return null;
}

export function firstElevationBand(
  ...candidates
) {
  for (const candidate of candidates) {
    const elevationBand =
      normaliseElevationBand(
        candidate
      );

    if (elevationBand) {
      return elevationBand;
    }
  }

  return null;
}

export function normaliseElevationBand(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  const bottom =
    firstFiniteNumber(
      value.bottom,
      value.min,
      value.minimum,
      value.rangeBottom,
      value.elevation
    );

  const top =
    firstFiniteNumber(
      value.top,
      value.max,
      value.maximum,
      value.rangeTop,
      value.elevation
    );

  if (
    bottom ===
      null ||
    top ===
      null
  ) {
    return null;
  }

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

export function firstFiniteNumber(
  ...candidates
) {
  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return numericValue;
    }
  }

  return null;
}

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

  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

export function normaliseNonNegativeNumber(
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

export function clamp(
  value,
  minimum,
  maximum,
  fallback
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
    return fallback;
  }

  return Math.min(
    maximum,
    Math.max(
      minimum,
      numericValue
    )
  );
}

/**
 * Normalise an optional string.
 *
 * @param {unknown} value - Candidate value.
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

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}
