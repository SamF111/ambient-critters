// scripts/critters/species/moths/mothValueUtils.js
// Purpose: retain moth movement helpers and compatible exports for shared perception values.

import {isPointLike, firstPlainObject, firstIdentifier, firstElevationBand, normaliseElevationBand, firstFiniteNumber, normaliseOptionalIdentifier} from "../../../simulation/perception/lightPerceptionValues.js";
export {isPointLike, firstPlainObject, firstIdentifier, firstElevationBand, normaliseElevationBand, firstFiniteNumber, normaliseOptionalIdentifier};

export const FULL_ROTATION =
  Math.PI * 2;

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
      first.x
    ) -
      Number(
        second.x
      ),
    Number(
      first.y
    ) -
      Number(
        second.y
      )
  );
}

export function isUsableMoth(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    ) &&
    Number.isFinite(
      critter.rotation
    ) &&
    typeof critter.random ===
      "function"
  );
}













export function resolveOrbitDirection(
  critter
) {
  const direction =
    Number(
      critter.mothOrbitDirection
    );

  return direction <
    0
    ? -1
    : 1;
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

