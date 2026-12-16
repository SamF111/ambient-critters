// Purpose: Advance calm loiter phases, environmental movement and blocked-darkness acceptance.

import {
  normaliseNonNegativeNumber,
  sampleRange,
  getLoiterPauseRangeMs,
  getLoiterMoveBurstRangeMs,
  resolveBaseMovementSpeed,
  resolveBaseTurnRate,
  getNonNegativeConfigurationNumber,
  getRandomFunction
} from "./cockroachUtilities.js";

import {
  createCockroachMovementStart,
  setCockroachCyclingVisualState,
  applyCockroachMovementVisualState,
  applyCockroachStationaryIdleVisualState
} from "./cockroachMovementVisualState.js";

import {
  COCKROACH_VISUAL_STATES,
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

import {
  applyCockroachEnvironmentalMovementBias,
  resolveCockroachCalmMovementMode,
  resolveCockroachEnvironmentalSpeedMultiplier,
  isCockroachDarknessTrapAccepted,
  isCockroachDarknessSeekingActive,
  getDarknessTrapAcceptanceDelayMs,
  getDarknessTrapAcceptanceDurationMs,
  isCockroachCrowdingMovementActive,
  isCockroachHarbourageReturnActive
} from "./cockroachEnvironment.js";

import {
  writeCockroachMovementDebugState
} from "./cockroachDebugDiagnostics.js";

import {
  runMovementWithTemporaryValues,
  createCockroachMovementConfiguration,
  createMovementContext,
  resolveCockroachLoiterMovementDeltaMS
} from "./cockroachMovementContext.js";

import {
  isMovementBlockedByWall,
  resolveCockroachCurrentTimeMs
} from "./cockroachMovementValues.js";

/**
 * Advance loiter timer and switch between pause and movement burst.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function advanceCockroachLoiterState(
  critter,
  updateContext
) {
  critter.cockroachLoiterRemainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachLoiterRemainingMs,
        0
      ) -
        updateContext.deltaMS
    );

  if (
    critter.cockroachLoiterMode ===
      "burst" &&
    shouldBeginLoiterPause(
      critter,
      updateContext
    )
  ) {
    beginCockroachLoiterPause(
      critter,
      updateContext
    );

    return;
  }

  if (
    critter.cockroachLoiterRemainingMs >
      0
  ) {
    return;
  }

  if (
    critter.cockroachLoiterMode ===
      "burst"
  ) {
    beginCockroachLoiterPause(
      critter,
      updateContext
    );

    return;
  }

  beginCockroachLoiterBurst(
    critter,
    updateContext
  );
}

/**
 * Start a stationary loiter pause.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function beginCockroachLoiterPause(
  critter,
  updateContext
) {
  critter.cockroachLoiterMode =
    "pause";

  critter.cockroachLoiterRemainingMs =
    sampleRange(
      getLoiterPauseRangeMs(
        updateContext.preset
      ),
      critter.random
    );
}

/**
 * Start a short ordinary movement burst.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function beginCockroachLoiterBurst(
  critter,
  updateContext
) {
  critter.cockroachLoiterMode =
    "burst";

  critter.cockroachLoiterRemainingMs =
    sampleRange(
      getLoiterMoveBurstRangeMs(
        updateContext.preset
      ),
      critter.random
    );

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;
}

/**
 * Apply ordinary short-burst cockroach movement.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Movement result.
 */
export function updateCockroachLoiterMovement(
  critter,
  updateContext
) {
  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  const movementStart =
    createCockroachMovementStart(
      critter
    );

  setCockroachCyclingVisualState(
    critter,
    COCKROACH_VISUAL_STATES.MOVING
  );

  applyCockroachEnvironmentalMovementBias(
    critter,
    updateContext
  );

  const movementMode =
    resolveCockroachCalmMovementMode(
      critter
    );

  suppressCockroachGenericSteeringForEnvironmentalMovement(
    critter,
    movementMode
  );

  writeCockroachMovementDebugState(
    critter,
    updateContext,
    movementMode
  );

  const movementResult =
    runMovementWithTemporaryValues({
      critter,
      currentSpeed:
        resolveBaseMovementSpeed(
          critter,
          updateContext.preset
        ) *
        resolveCockroachEnvironmentalSpeedMultiplier(
          critter
        ),
      currentTurnRate:
        resolveBaseTurnRate(
          critter,
          updateContext.preset
        ),
      movementConfiguration:
        createCockroachMovementConfiguration({
          updateContext,
          movingMode:
            movementMode
        }),
      movementContext:
        createMovementContext(
          updateContext,
          {
            deltaMS:
              resolveCockroachLoiterMovementDeltaMS(
                critter,
                updateContext
              )
          }
        )
    });

  updateCockroachDarknessTrapAcceptance({
    critter,
    updateContext,
    movementMode,
    movementResult
  });

  return applyCockroachMovementVisualState({
    critter,
    updateContext,
    movementResult,
    movementStart,
    visualState:
      COCKROACH_VISUAL_STATES.MOVING
  });
}

function suppressCockroachGenericSteeringForEnvironmentalMovement(
  critter,
  movementMode
) {
  if (
    movementMode !==
      "crowding" &&
    movementMode !==
      "darkness" &&
    movementMode !==
      "harbourage"
  ) {
    return;
  }

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;
}

export function updateCockroachDarknessTrapAcceptance({
  critter,
  updateContext,
  movementMode,
  movementResult
}) {
  if (
    isCockroachDarknessTrapAccepted(
      critter,
      updateContext
    )
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      0;

    return;
  }

  if (
    movementMode !==
      "darkness" ||
    isCockroachDarknessSeekingActive(
      critter
    ) !==
      true
  ) {
    return;
  }

  if (
    isMovementBlockedByWall(
      movementResult
    ) !==
      true
  ) {
    resetCockroachDarknessBlockedTime(
      critter
    );

    return;
  }

  const blockedMs =
    normaliseNonNegativeNumber(
      critter.cockroachDarknessBlockedMs,
      0
    ) +
    normaliseNonNegativeNumber(
      updateContext.deltaMS,
      0
    );

  critter.cockroachDarknessBlockedMs =
    blockedMs;

  if (
    blockedMs <
      getDarknessTrapAcceptanceDelayMs(
        updateContext.preset
      )
  ) {
    return;
  }

  const currentTimeMs =
    resolveCockroachCurrentTimeMs(
      updateContext
    );

  critter.cockroachDarknessAcceptedUntilMs =
    currentTimeMs +
    getDarknessTrapAcceptanceDurationMs(
      updateContext.preset
    );

  critter.cockroachDarknessAcceptedLightId =
    resolveAcceptedDarknessLightId(
      critter
    );

  critter.cockroachDarknessSeekRemainingMs =
    0;

  critter.cockroachLoiterMode =
    "pause";

  critter.cockroachLoiterRemainingMs =
    0;
}

function resetCockroachDarknessBlockedTime(
  critter
) {
  if (critter) {
    critter.cockroachDarknessBlockedMs =
      0;
  }
}

function resolveAcceptedDarknessLightId(
  critter
) {
  const value =
    critter?.cockroachDebugDarknessNearestLightId;

  if (
    value ===
      null ||
    value ===
      undefined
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
 * Keep the cockroach stationary for a loiter tick.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Stationary result.
 */
export function applyCockroachStationaryLoiter(
  critter,
  updateContext
) {
  if (
    isCockroachCrowdingMovementActive(
      critter
    ) ||
    isCockroachDarknessSeekingActive(
      critter
    ) ||
    isCockroachHarbourageReturnActive(
      critter
    )
  ) {
    critter.cockroachLoiterMode =
      "burst";

    critter.cockroachLoiterRemainingMs =
      Math.max(
        normaliseNonNegativeNumber(
          critter.cockroachLoiterRemainingMs,
          0
        ),
        updateContext.deltaMS
      );

    return updateCockroachLoiterMovement(
      critter,
      updateContext
    );
  }

  critter.paused =
    true;

  critter.pauseRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.pauseRemainingMs,
        0
      ),
      Math.max(
        updateContext.deltaMS,
        1
      )
    );

  critter.steeringRate =
    0;

  applyCockroachStationaryIdleVisualState({
    critter,
    updateContext,
    movementDistancePx:
      0
  });

  writeCockroachMovementDebugState(
    critter,
    updateContext,
    "stationary"
  );

  return Object.freeze({
    moved:
      false,

    paused:
      true,

    loitering:
      true
  });
}

/**
 * Determine whether the cockroach is in a loiter movement burst.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {boolean} True when ordinary loiter movement should run.
 */
export function isCockroachLoiterMoving(
  critter
) {
  return critter.cockroachLoiterMode ===
    "burst";
}

/**
 * Determine whether a loitering cockroach should begin a pause early.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {boolean} True when a pause should begin.
 */
export function shouldBeginLoiterPause(
  critter,
  updateContext
) {
  if (
    isCockroachCrowdingMovementActive(
      critter
    ) ||
    isCockroachHarbourageReturnActive(
      critter
    )
  ) {
    return false;
  }

  const chancePerSecond =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "loiterPauseChancePerSecond",
      COCKROACH_CONFIG.loiterPauseChancePerSecond
    );

  if (
    chancePerSecond <=
      0
  ) {
    return false;
  }

  const random =
    getRandomFunction(
      critter.random
    );

  const deltaSeconds =
    updateContext.deltaMS /
    1000;

  const probability =
    1 -
    Math.exp(
      -chancePerSecond *
        deltaSeconds
    );

  return random() <
    probability;
}
