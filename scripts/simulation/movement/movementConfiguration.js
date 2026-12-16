// scripts/simulation/movement/movementConfiguration.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

const DEFAULT_STEERING_DURATION_RANGE_MS =
  Object.freeze([
    400,
    1800
  ]);

const DEFAULT_STEERING_STRENGTH_RANGE =
  Object.freeze([
    0.2,
    1.0
  ]);

const DEFAULT_BOUNDARY_AVOIDANCE_RADIUS_PX =
  96;

const DEFAULT_BOUNDARY_AVOIDANCE_STRENGTH =
  0.85;

const DEFAULT_BOUNDARY_AVOIDANCE_MINIMUM_INWARD_ALIGNMENT =
  0.25;

const DEFAULT_LOCAL_NAVIGATION_RETENTION_MS =
  550;

const DEFAULT_LOCAL_NAVIGATION_COLLISION_RETENTION_MS =
  900;

const DEFAULT_LOCAL_NAVIGATION_MINIMUM_COLLISION_LOOKAHEAD_PX =
  32;

const DEFAULT_LOCAL_NAVIGATION_MAXIMUM_LOOKAHEAD_PX =
  240;

export const MOVEMENT_BOUNDARY_MODES =
  Object.freeze({
    WRAP:
      "wrap",

    CLAMP:
      "clamp"
  });

export const MOVEMENT_LOCAL_NAVIGATION_MODES =
  Object.freeze({
    STANDARD:
      "standard",

    WALL_FOLLOW:
      "wall-follow",

    INTENTIONAL_WALL_CONTACT:
      "intentional-wall-contact"
  });

export function normaliseMovementConfiguration(
  configuration
) {
  if (
    !configuration ||
    typeof configuration !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A movement configuration object is required.`
    );
  }

  const pauseChancePerSecond =
    Number(
      configuration.pauseChancePerSecond ??
      0
    );

  if (
    !Number.isFinite(
      pauseChancePerSecond
    ) ||
    pauseChancePerSecond < 0
  ) {
    throw new TypeError(
      `${MODULE_ID} | pauseChancePerSecond must be a non-negative finite number.`
    );
  }

  const boundaryMode =
    normaliseBoundaryMode(
      configuration.boundaryMode
    );

  const boundaryAvoidance =
    normaliseBoundaryAvoidanceConfiguration(
      configuration
    );

  return Object.freeze({
    pauseChancePerSecond,

    pauseRangeMs:
      normaliseNumericRange(
        configuration.pauseRangeMs,
        [0, 0],
        "pauseRangeMs",
        0
      ),

    steeringDurationRangeMs:
      normaliseNumericRange(
        configuration.steeringDurationRangeMs,
        DEFAULT_STEERING_DURATION_RANGE_MS,
        "steeringDurationRangeMs",
        Number.MIN_VALUE
      ),

    steeringStrengthRange:
      normaliseNumericRange(
        configuration.steeringStrengthRange,
        DEFAULT_STEERING_STRENGTH_RANGE,
        "steeringStrengthRange",
        0
      ),

    scaleSpeed:
      normaliseScaleSpeedConfiguration(
        configuration.scaleSpeed
      ),

    boundaryAvoidance,

    localNavigation:
      normaliseLocalNavigationConfiguration(
        configuration,
        boundaryAvoidance
      ),

    boundaryMode
  });
}

export function resolveCritterSpeed(
  critter,
  configuration = {}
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
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >=
        0
    ) {
      return (
        numericValue *
        resolveScaleSpeedMultiplier(
          critter,
          configuration
        ) *
        resolveMovementSpeedMultiplier(
          critter
        )
      );
    }
  }

  throw new TypeError(
    `${MODULE_ID} | The critter has no valid movement speed.`
  );
}

export function resolveCritterTurnRate(
  critter
) {
  const candidates = [
    critter.currentTurnRate,
    critter.turnRate,
    critter.baseTurnRate
  ];

  for (
    const candidate of
    candidates
  ) {
    const numericValue =
      Number(
        candidate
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
  }

  throw new TypeError(
    `${MODULE_ID} | The critter has no valid turn rate.`
  );
}

export function resolveScaleSpeedMultiplier(
  critter,
  configuration
) {
  const scaleSpeed =
    configuration?.scaleSpeed ??
    {};

  const exponent =
    resolveFiniteNumber(
      scaleSpeed.exponent,
      0.5
    );

  const minimumMultiplier =
    resolveFiniteNumber(
      scaleSpeed.minimumMultiplier,
      0.35
    );

  const maximumMultiplier =
    resolveFiniteNumber(
      scaleSpeed.maximumMultiplier,
      2.5
    );

  const visualScale =
    resolveFiniteNumber(
      critter.scale,
      1
    );

  const rawMultiplier =
    Math.pow(
      Math.max(
        visualScale,
        0.001
      ),
      exponent
    );

  return clamp(
    rawMultiplier,
    minimumMultiplier,
    maximumMultiplier
  );
}

function resolveMovementSpeedMultiplier(
  critter
) {
  const multiplier =
    Number(
      critter?.movementSpeedMultiplier
    );

  if (
    Number.isFinite(
      multiplier
    ) &&
    multiplier >
      0
  ) {
    return multiplier;
  }

  return 1;
}

function normaliseBoundaryAvoidanceConfiguration(
  configuration
) {
  const nested =
    configuration?.movement?.boundaryAvoidance &&
    typeof configuration.movement.boundaryAvoidance ===
      "object" &&
    !Array.isArray(
      configuration.movement.boundaryAvoidance
    )
      ? configuration.movement.boundaryAvoidance
      : {};

  const radiusPx =
    resolveNonNegativeFiniteNumber(
      configuration.boundaryAvoidanceRadiusPx ??
      nested.radiusPx ??
      nested.radius ??
      DEFAULT_BOUNDARY_AVOIDANCE_RADIUS_PX,
      "boundaryAvoidanceRadiusPx"
    );

  const strength =
    clamp(
      resolveNonNegativeFiniteNumber(
        configuration.boundaryAvoidanceStrength ??
        nested.strength ??
        DEFAULT_BOUNDARY_AVOIDANCE_STRENGTH,
        "boundaryAvoidanceStrength"
      ),
      0,
      1
    );

  const minimumInwardAlignment =
    clamp(
      resolveFiniteNumber(
        configuration.boundaryAvoidanceMinimumInwardAlignment ??
        nested.minimumInwardAlignment ??
        DEFAULT_BOUNDARY_AVOIDANCE_MINIMUM_INWARD_ALIGNMENT,
        DEFAULT_BOUNDARY_AVOIDANCE_MINIMUM_INWARD_ALIGNMENT
      ),
      -1,
      1
    );

  const durationMs =
    resolveNonNegativeFiniteNumber(
      configuration.boundaryAvoidanceDurationMs ??
      nested.durationMs ??
      450,
      "boundaryAvoidanceDurationMs"
    );

  return Object.freeze({
    enabled:
      configuration.boundaryAvoidanceEnabled ===
        false ||
      nested.enabled ===
        false
        ? false
        : true,
    radiusPx,
    strength,
    minimumInwardAlignment,
    durationMs
  });
}

function normaliseLocalNavigationConfiguration(
  configuration,
  boundaryAvoidance
) {
  const movement =
    configuration?.movement &&
    typeof configuration.movement ===
      "object" &&
    !Array.isArray(
      configuration.movement
    )
      ? configuration.movement
      : {};

  const nested =
    movement.localNavigation &&
    typeof movement.localNavigation ===
      "object" &&
    !Array.isArray(
      movement.localNavigation
    )
      ? movement.localNavigation
      : {};

  const wallAvoidanceRadiusPx =
    resolveNonNegativeFiniteNumber(
      configuration.wallAvoidanceRadiusPx ??
      nested.wallAvoidanceRadiusPx ??
      nested.wallRadiusPx ??
      0,
      "wallAvoidanceRadiusPx"
    );

  const rawWallStrength =
    resolveNonNegativeFiniteNumber(
      configuration.wallAvoidanceStrength ??
      nested.wallAvoidanceStrength ??
      nested.wallStrength ??
      (
        wallAvoidanceRadiusPx >
          0
          ? 1
          : 0
      ),
      "wallAvoidanceStrength"
    );

  const regionAvoidanceRadiusPx =
    resolveNonNegativeFiniteNumber(
      configuration.regionBoundaryAvoidanceRadiusPx ??
      nested.regionAvoidanceRadiusPx ??
      nested.regionRadiusPx ??
      boundaryAvoidance.radiusPx,
      "regionBoundaryAvoidanceRadiusPx"
    );

  const rawRegionStrength =
    resolveNonNegativeFiniteNumber(
      configuration.regionBoundaryAvoidanceStrength ??
      nested.regionAvoidanceStrength ??
      nested.regionStrength ??
      boundaryAvoidance.strength,
      "regionBoundaryAvoidanceStrength"
    );

  const wallStrength =
    normaliseUnboundedAvoidanceStrength(
      rawWallStrength
    );

  const regionStrength =
    normaliseUnboundedAvoidanceStrength(
      rawRegionStrength
    );

  const boundaryStrength =
    boundaryAvoidance.strength;

  const minimumCollisionLookaheadPx =
    resolveNonNegativeFiniteNumber(
      configuration.localNavigationMinimumCollisionLookaheadPx ??
      nested.minimumCollisionLookaheadPx ??
      DEFAULT_LOCAL_NAVIGATION_MINIMUM_COLLISION_LOOKAHEAD_PX,
      "localNavigationMinimumCollisionLookaheadPx"
    );

  const maximumLookaheadPx =
    resolveNonNegativeFiniteNumber(
      configuration.localNavigationMaximumLookaheadPx ??
      nested.maximumLookaheadPx ??
      DEFAULT_LOCAL_NAVIGATION_MAXIMUM_LOOKAHEAD_PX,
      "localNavigationMaximumLookaheadPx"
    );

  if (
    maximumLookaheadPx <
    minimumCollisionLookaheadPx
  ) {
    throw new RangeError(
      `${MODULE_ID} | localNavigationMaximumLookaheadPx cannot be lower than localNavigationMinimumCollisionLookaheadPx.`
    );
  }

  return Object.freeze({
    enabled:
      configuration.localNavigationEnabled ===
        false ||
      nested.enabled ===
        false
        ? false
        : true,
    wallAvoidanceRadiusPx,
    wallStrength,
    regionAvoidanceRadiusPx,
    regionStrength,
    boundaryStrength,
    retentionMs:
      resolveNonNegativeFiniteNumber(
        configuration.localNavigationRetentionMs ??
        nested.retentionMs ??
        DEFAULT_LOCAL_NAVIGATION_RETENTION_MS,
        "localNavigationRetentionMs"
      ),
    collisionRetentionMs:
      resolveNonNegativeFiniteNumber(
        configuration.localNavigationCollisionRetentionMs ??
        nested.collisionRetentionMs ??
        DEFAULT_LOCAL_NAVIGATION_COLLISION_RETENTION_MS,
        "localNavigationCollisionRetentionMs"
      ),
    minimumCollisionLookaheadPx,
    maximumLookaheadPx
  });
}

function normaliseUnboundedAvoidanceStrength(
  value
) {
  const strength =
    Math.max(
      Number(
        value
      ),
      0
    );

  if (
    strength <=
      1
  ) {
    return strength;
  }

  return 1 -
    Math.exp(
      -strength
    );
}

function normaliseScaleSpeedConfiguration(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const exponent =
    resolveFiniteNumber(
      candidate.exponent,
      0.5
    );

  const minimumMultiplier =
    resolveFiniteNumber(
      candidate.minimumMultiplier,
      0.35
    );

  const maximumMultiplier =
    resolveFiniteNumber(
      candidate.maximumMultiplier,
      2.5
    );

  if (
    minimumMultiplier < 0 ||
    maximumMultiplier < 0
  ) {
    throw new RangeError(
      `${MODULE_ID} | scaleSpeed multipliers must be non-negative.`
    );
  }

  if (
    maximumMultiplier <
    minimumMultiplier
  ) {
    throw new RangeError(
      `${MODULE_ID} | scaleSpeed maximumMultiplier cannot be lower than minimumMultiplier.`
    );
  }

  return Object.freeze({
    exponent,
    minimumMultiplier,
    maximumMultiplier
  });
}

function normaliseBoundaryMode(
  value
) {
  const boundaryMode =
    typeof value ===
      "string"
      ? value.trim().toLowerCase()
      : MOVEMENT_BOUNDARY_MODES.WRAP;

  if (
    boundaryMode ===
      MOVEMENT_BOUNDARY_MODES.WRAP ||
    boundaryMode ===
      MOVEMENT_BOUNDARY_MODES.CLAMP
  ) {
    return boundaryMode;
  }

  throw new Error(
    `${MODULE_ID} | Unsupported movement boundary mode: ${String(value)}`
  );
}

function normaliseNumericRange(
  value,
  fallback,
  label,
  minimumAllowed
) {
  const candidate =
    Array.isArray(
      value
    ) &&
    value.length ===
      2
      ? value
      : fallback;

  const firstValue =
    Number(
      candidate[0]
    );

  const secondValue =
    Number(
      candidate[1]
    );

  if (
    !Number.isFinite(
      firstValue
    ) ||
    !Number.isFinite(
      secondValue
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | ${label} must contain two finite numbers.`
    );
  }

  const minimum =
    Math.min(
      firstValue,
      secondValue
    );

  const maximum =
    Math.max(
      firstValue,
      secondValue
    );

  if (
    minimum <
    minimumAllowed
  ) {
    throw new RangeError(
      `${MODULE_ID} | ${label} contains a value below ${minimumAllowed}.`
    );
  }

  return Object.freeze([
    minimum,
    maximum
  ]);
}

function resolveFiniteNumber(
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
    )
  ) {
    return numericValue;
  }

  return fallback;
}

function resolveNonNegativeFiniteNumber(
  value,
  label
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

  throw new RangeError(
    `${MODULE_ID} | ${label} must be a non-negative finite number.`
  );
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
