import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

import {
  createStandardMovementContextForUpdate
} from "../../../simulation/movement/MovementResolver.js";

const FULL_ROTATION =
  Math.PI * 2;

export const FIREFLY_MOVEMENT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    HOVERING:
      "hovering"
  });

/**
 * Create or reset one firefly's independent movement state.
 *
 * Firefly state contains no target, orbit, token, actor, or HP fields.
 *
 * @param {object} critter - Mutable firefly runtime state.
 * @param {object} preset - Active firefly preset.
 * @returns {object} The same critter.
 */
export function initialiseFireflyBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableFirefly(
      critter
    )
  ) {
    return critter;
  }

  critter.fireflyMovementState =
    FIREFLY_MOVEMENT_STATES.WANDERING;

  critter.fireflyMovementStateRemainingMs =
    0;

  critter.fireflyFlutterPhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.fireflyFlutterFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.flutterFrequencyHzRange
    );

  critter.fireflyFlutterRotationRadians =
    randomRangeFromTuple(
      critter.random,
      preset.flutterRotationRadiansRange
    );

  critter.fireflyFlutterAppliedRotationRadians =
    0;

  initialiseFireflyGlowPulseState(
    critter,
    preset
  );

  return critter;
}

/**
 * Update one docile firefly.
 *
 * Fireflies wander slowly, keep headings for comparatively long periods,
 * occasionally hover, respect Scene bounds and Region restrictions, and avoid
 * blocking walls. They deliberately ignore every token, actor, HP, and
 * fly-attractor input present in the generic context.
 *
 * @param {object} critter - Mutable firefly runtime state.
 * @param {object} context - Generic CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateFireflyBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableFirefly(
      critter
    )
  ) {
    return null;
  }

  const preset =
    context.preset ??
    critter.preset;

  if (
    !preset ||
    typeof preset !==
      "object"
  ) {
    return null;
  }

  const deltaMS =
    normalisePositiveDeltaMS(
      context.deltaMS ??
      context.frame?.deltaMS
    );

  if (
    deltaMS <=
      0
  ) {
    return null;
  }

  const sceneRect =
    context.sceneRect ??
    context.frame?.sceneRect;

  if (!sceneRect) {
    return null;
  }

  ensureFireflyBehaviourState(
    critter,
    preset
  );

  advanceFireflyMovementState(
    critter,
    preset,
    deltaMS
  );

  applyFireflyMovementTuning(
    critter,
    preset
  );

  applyFireflyFlutterRotation(
    critter,
    deltaMS
  );

  advanceFireflyGlowPulseState(
    critter,
    deltaMS
  );

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      createStandardMovementContextForUpdate(context)
    );

  return movementResult;
}

function ensureFireflyBehaviourState(
  critter,
  preset
) {
  if (
    Object.values(
      FIREFLY_MOVEMENT_STATES
    ).includes(
      critter.fireflyMovementState
    ) &&
    Number.isFinite(
      critter.fireflyFlutterPhaseRadians
    ) &&
    Number.isFinite(
      critter.fireflyFlutterFrequencyHz
    ) &&
    Number.isFinite(
      critter.fireflyFlutterRotationRadians
    ) &&
    Number.isFinite(
      critter.fireflyGlowPulsePhaseRadians
    ) &&
    Number.isFinite(
      critter.fireflyGlowPulseFrequencyHz
    ) &&
    Number.isFinite(
      critter.fireflyGlowPulseWave
    )
  ) {
    return;
  }

  initialiseFireflyBehaviourState(
    critter,
    preset
  );
}

function advanceFireflyMovementState(
  critter,
  preset,
  deltaMS
) {
  if (
    critter.fireflyMovementState ===
      FIREFLY_MOVEMENT_STATES.HOVERING
  ) {
    critter.fireflyMovementStateRemainingMs =
      Math.max(
        0,
        resolveNonNegativeNumber(
          critter.fireflyMovementStateRemainingMs,
          0
        ) -
          deltaMS
      );

    if (
      critter.fireflyMovementStateRemainingMs >
        0
    ) {
      return;
    }

    critter.fireflyMovementState =
      FIREFLY_MOVEMENT_STATES.WANDERING;
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.hoverChancePerSecond,
      deltaMS
    )
  ) {
    critter.fireflyMovementState =
      FIREFLY_MOVEMENT_STATES.HOVERING;

    critter.fireflyMovementStateRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.hoverDurationRangeMs
      );
  }
}

function applyFireflyMovementTuning(
  critter,
  preset
) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        32
      )
    );

  const baseTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        0.8
      )
    );

  if (
    critter.fireflyMovementState ===
      FIREFLY_MOVEMENT_STATES.HOVERING
  ) {
    critter.currentSpeed =
      baseSpeed *
      resolveNonNegativeNumber(
        preset.hoverSpeedMultiplier,
        0.08
      );

    critter.currentTurnRate =
      baseTurnRate;

    return;
  }

  critter.currentSpeed =
    baseSpeed;

  critter.currentTurnRate =
    baseTurnRate;
}

function applyFireflyFlutterRotation(
  critter,
  deltaMS
) {
  const frequencyHz =
    resolveNonNegativeNumber(
      critter.fireflyFlutterFrequencyHz,
      0
    );

  critter.fireflyFlutterPhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.fireflyFlutterPhaseRadians,
        0
      ) +
        frequencyHz *
          FULL_ROTATION *
          deltaMS /
          1000
    );

  const flutterRotation =
    Math.sin(
      critter.fireflyFlutterPhaseRadians
    ) *
    resolveNonNegativeNumber(
      critter.fireflyFlutterRotationRadians,
      0.015
    );

  critter.rotation =
    normaliseRotation(
      critter.rotation +
      flutterRotation -
      resolveFiniteNumber(
        critter.fireflyFlutterAppliedRotationRadians,
        0
      )
    );

  critter.fireflyFlutterAppliedRotationRadians =
    flutterRotation;
}

function initialiseFireflyGlowPulseState(
  critter,
  preset
) {
  const frequencyRange =
    preset?.glow?.pulseFrequencyHzRange;

  critter.fireflyGlowPulsePhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.fireflyGlowPulseFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      frequencyRange
    );

  critter.fireflyGlowPulseWave =
    resolvePulseWave(
      critter.fireflyGlowPulsePhaseRadians
    );
}

function advanceFireflyGlowPulseState(
  critter,
  deltaMS
) {
  const frequencyHz =
    resolveNonNegativeNumber(
      critter.fireflyGlowPulseFrequencyHz,
      0
    );

  critter.fireflyGlowPulsePhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.fireflyGlowPulsePhaseRadians,
        0
      ) +
        frequencyHz *
          FULL_ROTATION *
          deltaMS /
          1000
    );

  critter.fireflyGlowPulseWave =
    resolvePulseWave(
      critter.fireflyGlowPulsePhaseRadians
    );
}

function resolvePulseWave(
  phaseRadians
) {
  return (
    Math.sin(
      resolveFiniteNumber(
        phaseRadians,
        0
      )
    ) +
    1
  ) /
    2;
}

function shouldBeginTimedEvent(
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

function isUsableFirefly(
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

function randomRangeFromTuple(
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

function normalisePositiveDeltaMS(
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

function resolvePositiveNumber(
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

function resolveNonNegativeNumber(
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

function resolveFiniteNumber(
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

function normaliseRotationPositive(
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

