// Purpose: Normalize bat behavior inputs, angles, timing and movement results.

import {
  normaliseFiniteNumberOrNull
} from "./batValueUtils.js";

import {
  FULL_ROTATION
} from "./batBehaviourConstants.js";

export function createBatMovementResult(
  values
) {
  return Object.freeze({
    blocked:
      false,
    blockedByWall:
      false,
    blockedByRegion:
      false,
    regionRestricted:
      false,
    ...values
  });
}

export function isUsableBat(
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

export function normaliseSceneRectangleOrNull(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    return null;
  }

  const left =
    normaliseFiniteNumberOrNull(
      sceneRect.left ??
        sceneRect.x
    );

  const top =
    normaliseFiniteNumberOrNull(
      sceneRect.top ??
        sceneRect.y
    );

  const right =
    normaliseFiniteNumberOrNull(
      sceneRect.right ??
        (
          left !==
            null
            ? left +
              Number(
                sceneRect.width
              )
            : null
        )
    );

  const bottom =
    normaliseFiniteNumberOrNull(
      sceneRect.bottom ??
        (
          top !==
            null
            ? top +
              Number(
                sceneRect.height
              )
            : null
        )
    );

  if (
    left ===
      null ||
    top ===
      null ||
    right ===
      null ||
    bottom ===
      null ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

export function randomRangeFromTuple(
  random,
  range,
  fallback
) {
  const candidate =
    Array.isArray(
      range
    ) &&
    range.length ===
      2
      ? range
      : fallback;

  return randomRange(
    random,
    Number(
      candidate[0]
    ),
    Number(
      candidate[1]
    )
  );
}

function randomRange(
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

export function shouldBeginChance(
  random,
  chance
) {
  return (
    typeof random ===
      "function" &&
    random() <
      clamp(
        normaliseNonNegativeNumber(
          chance,
          0
        ),
        0,
        1
      )
  );
}



export function rotateTowards(
  currentRotation,
  targetRotation,
  maximumStep
) {
  const rotationDelta =
    normaliseRotation(
      targetRotation -
        currentRotation
    );

  const safeMaximumStep =
    Math.max(
      0,
      Number(
        maximumStep
      ) || 0
    );

  if (
    Math.abs(
      rotationDelta
    ) <=
      safeMaximumStep
  ) {
    return normaliseRotation(
      targetRotation
    );
  }

  return normaliseRotation(
    currentRotation +
      Math.sign(
        rotationDelta
      ) *
        safeMaximumStep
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

export function normaliseFiniteNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : fallback;
}

export function resolveFiniteNumber(
  value,
  fallback
) {
  return normaliseFiniteNumber(
    value,
    fallback
  );
}

export function resolvePositiveNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >
      0
    ? number
    : fallback;
}

export function resolveNonNegativeNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >=
      0
    ? number
    : fallback;
}

export function normaliseNonNegativeNumber(
  value,
  fallback
) {
  return resolveNonNegativeNumber(
    value,
    fallback
  );
}

export function normaliseNonNegativeInteger(
  value,
  fallback
) {
  const number =
    Math.floor(
      Number(
        value
      )
    );

  return Number.isFinite(
    number
  ) &&
    number >=
      0
    ? number
    : fallback;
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
