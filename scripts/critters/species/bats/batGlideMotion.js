// scripts/critters/species/bats/batGlideMotion.js

const FULL_ROTATION =
  Math.PI * 2;

/**
 * Update the momentum-smoothed movement heading used by bat gliding.
 *
 * @param {object} options - Heading update options.
 * @returns {number} Movement heading in radians.
 */
export function updateBatGlideMovementHeading({
  critter,
  preset,
  desiredMovementRotation,
  turnRate,
  deltaSeconds
}) {
  const currentHeading =
    Number.isFinite(
      critter.batGlideHeadingRadians
    )
      ? normaliseRotation(
          critter.batGlideHeadingRadians
        )
      : desiredMovementRotation;

  const momentumTurnRate =
    resolvePositiveNumber(
      turnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        3.6
      )
    ) *
    resolveNonNegativeNumber(
      preset.glideMomentumTurnRateMultiplier,
      0.45
    );

  const movementHeading =
    momentumTurnRate <=
      0
      ? currentHeading
      : rotateTowards(
          currentHeading,
          desiredMovementRotation,
          momentumTurnRate *
            deltaSeconds
        );

  critter.batGlideHeadingRadians =
    movementHeading;

  return movementHeading;
}

export function initialiseBatGlideMotionState(
  critter,
  preset
) {
  critter.batGlideFlutterPhaseRadians =
    randomRange(
      critter.random,
      -Math.PI,
      Math.PI
    );

  critter.batGlideFlutterFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.glideFlutterFrequencyHzRange,
      [2.8, 4.8]
    );

  clearBatGlideDartState(
    critter
  );
}

export function clearBatGlideDartState(
  critter
) {
  critter.batGlideDartRemainingMs =
    0;

  critter.batGlideDartSpeedMultiplier =
    1;

  critter.batGlideDartHeadingOffsetRadians =
    0;
}

export function updateBatGlideMotionProfile({
  critter,
  preset,
  deltaMS,
  deltaSeconds,
  distance
}) {
  ensureBatGlideMotionState(
    critter,
    preset
  );

  const frequencyHz =
    resolveNonNegativeNumber(
      critter.batGlideFlutterFrequencyHz,
      3.4
    );

  critter.batGlideFlutterPhaseRadians =
    normaliseRotation(
      resolveFiniteNumber(
        critter.batGlideFlutterPhaseRadians,
        0
      ) +
        frequencyHz *
        FULL_ROTATION *
        deltaSeconds
    );

  const arrivalFade =
    resolveBatGlideArrivalFade(
      distance,
      preset
    );

  const flutterWave =
    Math.sin(
      critter.batGlideFlutterPhaseRadians
    );

  const speedWave =
    Math.sin(
      critter.batGlideFlutterPhaseRadians *
        2
    );

  const flutterHeadingOffset =
    flutterWave *
    resolveNonNegativeNumber(
      preset.glideFlutterAngleRadians,
      0.16
    ) *
    arrivalFade;

  const flutterSpeedMultiplier =
    Math.max(
      0.1,
      1 +
        speedWave *
        resolveNonNegativeNumber(
          preset.glideFlutterSpeedVariation,
          0.08
        ) *
        arrivalFade
    );

  const dartProfile =
    updateBatGlideDartProfile({
      critter,
      preset,
      deltaMS,
      deltaSeconds,
      arrivalFade
    });

  return Object.freeze({
    headingOffset:
      flutterHeadingOffset +
      dartProfile.headingOffset,
    bankOffset:
      Math.cos(
        critter.batGlideFlutterPhaseRadians
      ) *
      resolveNonNegativeNumber(
        preset.glideBankAngleRadians,
        0.12
      ) *
      arrivalFade,
    speedMultiplier:
      flutterSpeedMultiplier *
      dartProfile.speedMultiplier,
    darting:
      dartProfile.darting
  });
}

export function ensureBatGlideMotionState(
  critter,
  preset
) {
  if (
    Number.isFinite(
      critter.batGlideFlutterPhaseRadians
    ) &&
    Number.isFinite(
      critter.batGlideFlutterFrequencyHz
    )
  ) {
    return;
  }

  initialiseBatGlideMotionState(
    critter,
    preset
  );
}

function resolveBatGlideArrivalFade(
  distance,
  preset
) {
  const fadeDistance =
    resolveNonNegativeNumber(
      preset.glideFlutterFadeDistancePx,
      90
    );

  if (
    fadeDistance <=
      0
  ) {
    return 1;
  }

  return clamp(
    distance /
      fadeDistance,
    0,
    1
  );
}

function updateBatGlideDartProfile({
  critter,
  preset,
  deltaMS,
  deltaSeconds,
  arrivalFade
}) {
  const remainingMs =
    Math.max(
      0,
      resolveNonNegativeNumber(
        critter.batGlideDartRemainingMs,
        0
      ) -
        deltaMS
    );

  critter.batGlideDartRemainingMs =
    remainingMs;

  if (
    remainingMs >
      0
  ) {
    return Object.freeze({
      darting:
        true,
      headingOffset:
        resolveFiniteNumber(
          critter.batGlideDartHeadingOffsetRadians,
          0
        ) *
        arrivalFade,
      speedMultiplier:
        resolvePositiveNumber(
          critter.batGlideDartSpeedMultiplier,
          1
        )
    });
  }

  clearBatGlideDartState(
    critter
  );

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.glideDartChancePerSecond,
      deltaSeconds
    ) !==
      true
  ) {
    return Object.freeze({
      darting:
        false,
      headingOffset:
        0,
      speedMultiplier:
        1
    });
  }

  critter.batGlideDartRemainingMs =
    randomRangeFromTuple(
      critter.random,
      preset.glideDartDurationRangeMs,
      [120, 260]
    );

  critter.batGlideDartSpeedMultiplier =
    randomRangeFromTuple(
      critter.random,
      preset.glideDartSpeedMultiplierRange,
      [1.35, 1.75]
    );

  critter.batGlideDartHeadingOffsetRadians =
    randomRangeFromTuple(
      critter.random,
      preset.glideDartHeadingJitterRadiansRange,
      [-0.22, 0.22]
    );

  return Object.freeze({
    darting:
      true,
    headingOffset:
      critter.batGlideDartHeadingOffsetRadians *
      arrivalFade,
    speedMultiplier:
      critter.batGlideDartSpeedMultiplier
  });
}

function randomRangeFromTuple(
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

function shouldBeginTimedEvent(
  random,
  chancePerSecond,
  deltaSeconds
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
    deltaSeconds <=
      0
  ) {
    return false;
  }

  return random() <
    clamp(
      chance *
        deltaSeconds,
      0,
      1
    );
}

function rotateTowards(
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

function normaliseRotation(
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

function resolveFiniteNumber(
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

function resolvePositiveNumber(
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

function resolveNonNegativeNumber(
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

function clamp(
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
