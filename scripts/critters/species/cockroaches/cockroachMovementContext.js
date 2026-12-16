// Purpose: Adapt movement context/configuration and restore temporary movement values.

import {
  normaliseNonNegativeNumber
} from "./cockroachUtilities.js";

import {
  resolveMovementService,
  resolveMovementEnvironment
} from "../../../simulation/movement/MovementResolver.js";

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

/**
 * Create the generic movement context passed to movement.js.
 *
 * Cockroach behaviour keeps this object plain and render-local. It contains no
 * Foundry documents and no PIXI objects.
 *
 * @param {object} updateContext - Normalised cockroach update context.
 * @returns {Readonly<object>} Generic movement context.
 */
export function createMovementContext(
  updateContext,
  options = {}
) {
  const frame =
    updateContext.frame ?? null;

  const deltaMS =
    resolveMovementContextDeltaMS(
      updateContext,
      frame,
      options
    );

  return Object.freeze({
    runtime:
      frame?.runtime ??
      updateContext.runtime,

    population:
      frame?.population ??
      updateContext.population,

    environment:
      frame?.environment ??
      updateContext.environment,

    services:
      frame?.services ??
      updateContext.services,

    sceneRect:
      frame?.sceneRect ??
      updateContext.sceneRect,

    deltaMS:
      deltaMS,
    deltaSeconds:
      deltaMS / 1000,
    frame,

    wallSegments:
      updateContext.wallSegments,

    wallPolicy:
      updateContext.wallPolicy,

    wallGeometryRevision:
      updateContext.wallGeometryRevision,

    preset:
      updateContext.preset,

    movementConfiguration:
      updateContext.movementConfiguration,

    currentTime:
      frame?.currentTime ??
      updateContext.currentTime,

    warmup:
      frame?.warmup === true ||
      updateContext.warmup === true,

    tokenMovementContext:
      frame?.tokenMovementContext ??
      updateContext.tokenMovementContext
  });
}

function resolveMovementContextDeltaMS(
  updateContext,
  frame,
  options
) {
  const overrideDeltaMS =
    Number(
      options?.deltaMS
    );

  if (
    Number.isFinite(
      overrideDeltaMS
    ) &&
    overrideDeltaMS >=
      0
  ) {
    return overrideDeltaMS;
  }

  const frameDeltaMS =
    Number(
      frame?.deltaMS
    );

  if (
    Number.isFinite(
      frameDeltaMS
    ) &&
    frameDeltaMS >=
      0
  ) {
    return frameDeltaMS;
  }

  return normaliseNonNegativeNumber(
    updateContext.deltaMS,
    0
  );
}

export function resolveCockroachLoiterMovementDeltaMS(
  critter,
  updateContext
) {
  const deltaMS =
    normaliseNonNegativeNumber(
      updateContext?.deltaMS,
      0
    );

  if (
    updateContext?.warmup !==
      true &&
    updateContext?.frame?.warmup !==
      true
  ) {
    return deltaMS;
  }

  const remainingMs =
    normaliseNonNegativeNumber(
      critter?.cockroachLoiterRemainingMs,
      deltaMS
    );

  return Math.min(
    deltaMS,
    remainingMs
  );
}

/**
 * Create a movement configuration for the current cockroach movement mode.
 *
 * Skittering disables generic random steering because this behaviour module has
 * already chosen a species-specific escape heading. Ordinary loiter bursts use
 * low steering strength so cockroaches do not constantly move in circles.
 *
 * @param {object} options - Configuration options.
 * @param {object} options.updateContext - Normalised behaviour context.
 * @param {string} options.movingMode - Movement mode.
 * @returns {Readonly<object>} Movement configuration.
 */
export function createCockroachMovementConfiguration({
  updateContext,
  movingMode
}) {
  const baseConfiguration =
    updateContext.movementConfiguration;

  if (
    movingMode ===
      "skitter"
  ) {
    return Object.freeze({
      ...baseConfiguration,

      pauseChancePerSecond:
        0,

      pauseRangeMs:
        [
          0,
          0
        ],

      steeringStrengthRange:
        [
          0,
          0
        ],

      steeringDurationRangeMs:
        [
          250,
          250
        ]
    });
  }

  if (
    movingMode ===
      "crowding" ||
    movingMode ===
      "darkness" ||
    movingMode ===
      "harbourage"
  ) {
    return Object.freeze({
      ...baseConfiguration,

      pauseChancePerSecond:
        0,

      pauseRangeMs:
        [
          0,
          0
        ],

      steeringStrengthRange:
        [
          0,
          0
        ],

      steeringDurationRangeMs:
        [
          350,
          350
        ]
    });
  }

  return Object.freeze({
    ...baseConfiguration,

    pauseChancePerSecond:
      0,

    pauseRangeMs:
      [
        0,
        0
      ],

    steeringStrengthRange:
      [
        0,
        0.1
      ],

    steeringDurationRangeMs:
      [
        450,
        1400
      ]
  });
}

/**
 * Temporarily override movement speed and turn rate for a movement call.
 *
 * movement.js deliberately resolves currentSpeed/currentTurnRate first. This
 * lets species behaviour apply temporary effects without altering baseSpeed,
 * speed, movementSpeedMultiplier, visual scale, or any persistent generic
 * movement contract.
 *
 * @param {object} options - Temporary movement values.
 * @returns {Readonly<object>} Movement result.
 */
export function runMovementWithTemporaryValues({
  critter,
  currentSpeed,
  currentTurnRate,
  movementConfiguration,
  movementContext
}) {
  const temporarySpeed =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        currentSpeed,
        0
      )
    );

  const temporaryTurnRate =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        currentTurnRate,
        0
      )
    );

  const hadCurrentSpeed =
    Object.prototype.hasOwnProperty.call(
      critter,
      "currentSpeed"
    );

  const previousCurrentSpeed =
    critter.currentSpeed;

  const hadCurrentTurnRate =
    Object.prototype.hasOwnProperty.call(
      critter,
      "currentTurnRate"
    );

  const previousCurrentTurnRate =
    critter.currentTurnRate;

  const hadSpeed =
    Object.prototype.hasOwnProperty.call(
      critter,
      "speed"
    );

  const previousSpeed =
    critter.speed;

  const hadTurnRate =
    Object.prototype.hasOwnProperty.call(
      critter,
      "turnRate"
    );

  const previousTurnRate =
    critter.turnRate;

  critter.currentSpeed =
    temporarySpeed;

  critter.currentTurnRate =
    temporaryTurnRate;

  critter.speed =
    temporarySpeed;

  critter.turnRate =
    temporaryTurnRate;

  try {
    const movementService =
      resolveMovementService(
        movementContext
      );

    if (
      typeof movementService?.resolve ===
        "function"
    ) {
      return movementService.resolve(
        critter,
        {
          ...movementContext,

          movementConfiguration,
          configuration:
            movementConfiguration
        },
        resolveMovementEnvironment(
          movementContext
        )
      );
    }

    return updateCritterMovement(
      critter,
      movementConfiguration,
      movementContext
    );
  } finally {
    if (hadCurrentSpeed) {
      critter.currentSpeed =
        previousCurrentSpeed;
    } else {
      delete critter.currentSpeed;
    }

    if (hadCurrentTurnRate) {
      critter.currentTurnRate =
        previousCurrentTurnRate;
    } else {
      delete critter.currentTurnRate;
    }

    if (hadSpeed) {
      critter.speed =
        previousSpeed;
    } else {
      delete critter.speed;
    }

    if (hadTurnRate) {
      critter.turnRate =
        previousTurnRate;
    } else {
      delete critter.turnRate;
    }
  }
}
