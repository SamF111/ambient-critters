// Purpose: Normalize spider values, random events, angles and web preference snapshots.

import {
  FULL_ROTATION
} from "./spiderBehaviourConstants.js";

export function createSpiderWebPreferenceSnapshot({
  webId,
  perchId,
  x,
  y,
  wallX,
  wallY,
  webX,
  webY,
  webDistanceToWallPx,
  distance
}) {
  return Object.freeze({
    kind:
      "web-wall",
    webId:
      normaliseOptionalIdentifier(
        webId
      ),
    perchId:
      normaliseOptionalIdentifier(
        perchId
      ),
    distance:
      resolveNonNegativeNumber(
        distance,
        0
      ),
    x:
      resolveFiniteNumber(
        x,
        0
      ),
    y:
      resolveFiniteNumber(
        y,
        0
      ),
    wallX:
      resolveFiniteNumber(
        wallX,
        x
      ),
    wallY:
      resolveFiniteNumber(
        wallY,
        y
      ),
    webX:
      resolveFiniteNumber(
        webX,
        wallX ??
          x
      ),
    webY:
      resolveFiniteNumber(
        webY,
        wallY ??
          y
      ),
    webDistanceToWallPx:
      resolveNonNegativeNumber(
        webDistanceToWallPx,
        0
      )
  });
}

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
      ? random()
      : Math.random();

  return safeMinimum +
    (
      safeMaximum -
      safeMinimum
    ) *
    clamp(
      unit,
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

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return resolvePositiveNumber(
    fallback,
    1
  );
}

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

  const fallbackValue =
    Number(
      fallback
    );

  return Number.isFinite(
    fallbackValue
  ) &&
    fallbackValue >=
      0
    ? fallbackValue
    : 0;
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

  const identifier =
    String(
      value
    ).trim();

  return identifier ||
    null;
}

export function distanceBetween(
  first,
  second
) {
  return Math.hypot(
    Number(
      second?.x
    ) -
      Number(
        first?.x
      ),
    Number(
      second?.y
    ) -
      Number(
        first?.y
      )
  );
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
