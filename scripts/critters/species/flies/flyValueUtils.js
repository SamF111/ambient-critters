// scripts/critters/species/flies/flyValueUtils.js

export const FULL_ROTATION =
  Math.PI * 2;

export function shouldBeginTimedEvent(
  random,
  chancePerSecond,
  deltaMS
) {
  const chance =
    resolveNonNegativeNumber(
      chancePerSecond,
      0
    );

  if (
    typeof random !==
      "function" ||
    chance <=
      0 ||
    deltaMS <=
      0
  ) {
    return false;
  }

  return random() <
    (
      1 -
      Math.exp(
        -chance *
          deltaMS /
          1000
      )
    );
}

export function rotateVector(
  x,
  y,
  rotation
) {
  const cosine =
    Math.cos(
      rotation
    );

  const sine =
    Math.sin(
      rotation
    );

  return {
    x:
      x *
        cosine -
      y *
        sine,

    y:
      x *
        sine +
      y *
        cosine
  };
}

export function distanceBetween(
  first,
  second
) {
  return Math.hypot(
    Number(
      first?.x
    ) -
      Number(
        second?.x
      ),
    Number(
      first?.y
    ) -
      Number(
        second?.y
      )
  );
}

export function isUsableFly(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      Number(
        critter.x
      )
    ) &&
    Number.isFinite(
      Number(
        critter.y
      )
    ) &&
    Number.isFinite(
      Number(
        critter.rotation
      )
    ) &&
    typeof critter.random ===
      "function"
  );
}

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
  for (
    const candidate of
    candidates
  ) {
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
  for (
    const candidate of
    candidates
  ) {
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
  for (
    const candidate of
    candidates
  ) {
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
  for (
    const candidate of
    candidates
  ) {
    if (
      candidate ===
        null ||
      candidate ===
        undefined ||
      (
        typeof candidate ===
          "string" &&
        candidate.trim().length ===
          0
      )
    ) {
      continue;
    }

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

export function resolveFlyOrbitDirection(
  critter
) {
  const direction =
    Number(
      critter?.flyOrbitDirection
    );

  return direction <
    0
    ? -1
    : 1;
}

export function randomRangeFromTuple(
  random,
  range
) {
  if (
    !Array.isArray(
      range
    ) ||
    range.length !==
      2
  ) {
    return 0;
  }

  return randomRange(
    random,
    Number(
      range[0]
    ),
    Number(
      range[1]
    )
  );
}

export function randomRange(
  random,
  minimum,
  maximum
) {
  const safeMinimum =
    Number.isFinite(
      minimum
    )
      ? minimum
      : 0;

  const safeMaximum =
    Number.isFinite(
      maximum
    )
      ? maximum
      : safeMinimum;

  const unit =
    typeof random ===
      "function"
      ? Number(
          random()
        )
      : Math.random();

  return safeMinimum +
    (
      safeMaximum -
      safeMinimum
    ) *
      clamp(
        Number.isFinite(
          unit
        )
          ? unit
          : 0,
        0,
        0.999999999
      );
}

export function normalisePositiveDeltaMS(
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
    : 0;
}

export function resolvePositiveNumber(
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

export function resolveNonNegativeNumber(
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

export function normaliseRotation(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      (
        rotation +
        Math.PI
      ) %
        FULL_ROTATION +
      FULL_ROTATION
    ) %
      FULL_ROTATION
  ) -
    Math.PI;
}

export function normaliseRotationPositive(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      rotation %
        FULL_ROTATION
    ) +
    FULL_ROTATION
  ) %
    FULL_ROTATION;
}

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
