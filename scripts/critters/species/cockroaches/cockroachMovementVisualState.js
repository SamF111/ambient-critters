// Purpose: Resolve movement/idle animation state and bounded idle-twitch timing.

import {
  normaliseFiniteNumber,
  resolveCockroachCurrentTimeMs,
  hasFiniteNonNegativeNumber,
  normaliseFrameCount,
  normaliseFrameIndex
} from "./cockroachMovementValues.js";

import {
  getNonNegativeConfigurationNumber,
  normaliseNonNegativeNumber,
  sampleRange,
  getRandomFunction,
  clamp,
  normalisePositiveNumber
} from "./cockroachUtilities.js";

import {
  COCKROACH_CONFIG,
  COCKROACH_VISUAL_STATES,
  COCKROACH_IDLE_TWITCH_MINIMUM_INTERVAL_MS,
  COCKROACH_IDLE_TWITCH_MAXIMUM_INTERVAL_MS,
  COCKROACH_IDLE_TWITCH_MINIMUM_DURATION_MS,
  COCKROACH_IDLE_TWITCH_MAXIMUM_DURATION_MS,
  COCKROACH_ANIMATION_FRAME_MODES
} from "./cockroachDefinition.js";

/**
 * Capture the position used to decide whether a resolved movement tick was
 * visually meaningful.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {Readonly<{x:number,y:number}>} Start position.
 */
export function createCockroachMovementStart(
  critter
) {
  return Object.freeze({
    x:
      normaliseFiniteNumber(
        critter.x,
        0
      ),

    y:
      normaliseFiniteNumber(
        critter.y,
        0
      )
  });
}

/**
 * Apply the visual frame policy after movement has been resolved.
 *
 * Actual displacement is used rather than movement intent. A cockroach that
 * tried to move but was stopped by a wall should not keep cycling its legs.
 *
 * @param {object} options - Visual-state options.
 * @param {object} options.critter - Mutable cockroach runtime state.
 * @param {object} options.updateContext - Normalised behaviour context.
 * @param {object} options.movementResult - Movement result to return.
 * @param {object} options.movementStart - Position captured before movement.
 * @param {string} options.visualState - Moving visual-state label.
 * @returns {Readonly<object>} Original movement result.
 */
export function applyCockroachMovementVisualState({
  critter,
  updateContext,
  movementResult,
  movementStart,
  visualState
}) {
  const movementDistancePx =
    calculateCockroachMovementDistancePx(
      critter,
      movementStart
    );

  const idleThresholdPx =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "idleMovementThresholdPx",
      COCKROACH_CONFIG.idleMovementThresholdPx ??
        0.25
    );

  if (
    movementDistancePx <=
      idleThresholdPx
  ) {
    applyCockroachHeldVisualState({
      critter,
      updateContext,
      visualState:
        COCKROACH_VISUAL_STATES.IDLE,
      movementDistancePx
    });
  } else {
    setCockroachCyclingVisualState(
      critter,
      visualState
    );

    critter.cockroachLastMovementDistancePx =
      movementDistancePx;
  }

  return movementResult;
}

/**
 * Apply the stationary idle visual state.
 *
 * Most stationary cockroaches hold a neutral frame. At a random interval, this
 * briefly switches the same stationary cockroach into the ordinary walking
 * frame cycle so the legs twitch without changing position, rotation, threat
 * state, or loiter behaviour.
 *
 * @param {object} options - Visual-state options.
 * @param {object} options.critter - Mutable cockroach runtime state.
 * @param {object} options.updateContext - Normalised behaviour context.
 * @param {number} options.movementDistancePx - Actual movement distance.
 */
export function applyCockroachStationaryIdleVisualState({
  critter,
  updateContext,
  movementDistancePx
}) {
  const currentTimeMs =
    resolveCockroachCurrentTimeMs(
      updateContext
    );

  if (
    isCockroachIdleTwitchEnabled(
      updateContext
    ) !==
      true
  ) {
    clearCockroachIdleTwitchState(
      critter
    );

    applyCockroachHeldVisualState({
      critter,
      updateContext,
      visualState:
        COCKROACH_VISUAL_STATES.IDLE,
      movementDistancePx,
      clearIdleTwitch:
        false
    });

    return;
  }

  if (
    hasFiniteNonNegativeNumber(
      critter.cockroachIdleTwitchDueAtMs
    ) !==
      true &&
    critter.cockroachIdleTwitchActive !==
      true
  ) {
    scheduleNextCockroachIdleTwitch({
      critter,
      updateContext,
      currentTimeMs
    });
  }

  if (
    critter.cockroachIdleTwitchActive ===
      true
  ) {
    if (
      currentTimeMs <
      normaliseNonNegativeNumber(
        critter.cockroachIdleTwitchUntilMs,
        0
      )
    ) {
      setCockroachCyclingVisualState(
        critter,
        COCKROACH_VISUAL_STATES.IDLE_TWITCH
      );

      critter.cockroachLastMovementDistancePx =
        normaliseNonNegativeNumber(
          movementDistancePx,
          0
        );

      return;
    }

    critter.cockroachIdleTwitchActive =
      false;

    critter.cockroachIdleTwitchUntilMs =
      null;

    scheduleNextCockroachIdleTwitch({
      critter,
      updateContext,
      currentTimeMs
    });
  }

  if (
    currentTimeMs >=
    normaliseNonNegativeNumber(
      critter.cockroachIdleTwitchDueAtMs,
      Number.POSITIVE_INFINITY
    )
  ) {
    beginCockroachIdleTwitch({
      critter,
      updateContext,
      currentTimeMs,
      movementDistancePx
    });

    return;
  }

  applyCockroachHeldVisualState({
    critter,
    updateContext,
    visualState:
      COCKROACH_VISUAL_STATES.IDLE,
    movementDistancePx,
    clearIdleTwitch:
      false
  });
}

/**
 * Begin one render-only idle twitch.
 *
 * @param {object} options - Twitch options.
 */
function beginCockroachIdleTwitch({
  critter,
  updateContext,
  currentTimeMs,
  movementDistancePx
}) {
  const heldFrameIndex =
    resolveCockroachIdleFrameIndex(
      updateContext.preset
    );

  const durationMs =
    resolveCockroachIdleTwitchDurationMs(
      updateContext
    );

  if (
    durationMs <=
      0
  ) {
    clearCockroachIdleTwitchState(
      critter
    );

    applyCockroachHeldVisualState({
      critter,
      updateContext,
      visualState:
        COCKROACH_VISUAL_STATES.IDLE,
      movementDistancePx,
      clearIdleTwitch:
        false
    });

    return;
  }

  critter.cockroachIdleTwitchActive =
    true;

  critter.cockroachIdleTwitchDueAtMs =
    null;

  critter.cockroachIdleTwitchUntilMs =
    currentTimeMs +
    durationMs;

  critter.animationFrame =
    heldFrameIndex;

  critter.currentFrame =
    heldFrameIndex;

  critter.displayedFrameIndex =
    heldFrameIndex;

  critter.animationElapsedMs =
    0;

  setCockroachCyclingVisualState(
    critter,
    COCKROACH_VISUAL_STATES.IDLE_TWITCH
  );

  critter.cockroachLastMovementDistancePx =
    normaliseNonNegativeNumber(
      movementDistancePx,
      0
    );
}

/**
 * Schedule the next stationary idle twitch.
 *
 * @param {object} options - Scheduling options.
 */
function scheduleNextCockroachIdleTwitch({
  critter,
  updateContext,
  currentTimeMs
}) {
  const intervalRangeMs =
    resolveCockroachIdleTwitchIntervalRangeMs(
      updateContext
    );

  if (
    intervalRangeMs[1] <=
      0
  ) {
    critter.cockroachIdleTwitchDueAtMs =
      null;

    return;
  }

  critter.cockroachIdleTwitchDueAtMs =
    currentTimeMs +
    sampleRange(
      intervalRangeMs,
      getRandomFunction(
        critter.random
      )
    );
}

/**
 * Clear pending and active idle twitch state.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
function clearCockroachIdleTwitchState(
  critter
) {
  critter.cockroachIdleTwitchActive =
    false;

  critter.cockroachIdleTwitchDueAtMs =
    null;

  critter.cockroachIdleTwitchUntilMs =
    null;
}

/**
 * Determine whether idle twitching is enabled for this preset.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {boolean} True when stationary twitches may occur.
 */
function isCockroachIdleTwitchEnabled(
  updateContext
) {
  const intervalRangeMs =
    resolveCockroachIdleTwitchIntervalRangeMs(
      updateContext
    );

  return intervalRangeMs[1] >
    0 &&
    resolveCockroachIdleTwitchDurationMs(
      updateContext
    ) >
      0;
}

/**
 * Resolve the random interval range for stationary idle twitches.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {readonly [number, number]} Ordered interval range.
 */
function resolveCockroachIdleTwitchIntervalRangeMs(
  updateContext
) {
  const minimumIntervalMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "idleTwitchMinimumIntervalMs",
      COCKROACH_CONFIG.idleTwitchMinimumIntervalMs ??
        COCKROACH_IDLE_TWITCH_MINIMUM_INTERVAL_MS
    );

  const maximumIntervalMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "idleTwitchMaximumIntervalMs",
      COCKROACH_CONFIG.idleTwitchMaximumIntervalMs ??
        COCKROACH_IDLE_TWITCH_MAXIMUM_INTERVAL_MS
    );

  const orderedMinimum =
    Math.min(
      minimumIntervalMs,
      maximumIntervalMs
    );

  const orderedMaximum =
    Math.max(
      minimumIntervalMs,
      maximumIntervalMs
    );

  return Object.freeze([
    orderedMinimum,
    orderedMaximum
  ]);
}

/**
 * Resolve the duration of one stationary idle twitch.
 *
 * The preferred duration is one complete walking-frame cycle, clamped by
 * cockroach-specific visual tuning. This keeps the occasional twitch tied to
 * the active spritesheet rather than hard-coding a frame count elsewhere.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {number} Duration in milliseconds.
 */
function resolveCockroachIdleTwitchDurationMs(
  updateContext
) {
  const minimumDurationMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "idleTwitchMinimumDurationMs",
      COCKROACH_CONFIG.idleTwitchMinimumDurationMs ??
        COCKROACH_IDLE_TWITCH_MINIMUM_DURATION_MS
    );

  const maximumDurationMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "idleTwitchMaximumDurationMs",
      COCKROACH_CONFIG.idleTwitchMaximumDurationMs ??
        COCKROACH_IDLE_TWITCH_MAXIMUM_DURATION_MS
    );

  const animationFps =
    resolveDefaultCockroachAnimationFrameSetFps(
      updateContext.preset,
      COCKROACH_CONFIG.animation.frameSets.walk.fps
    );

  const walkingFrameCount =
    resolveCockroachWalkingFrameCount(
      updateContext.preset
    );

  const cycleDurationMs =
    animationFps >
      0
      ? walkingFrameCount /
        animationFps *
        1000
      : 0;

  return clamp(
    cycleDurationMs,
    Math.min(
      minimumDurationMs,
      maximumDurationMs
    ),
    Math.max(
      minimumDurationMs,
      maximumDurationMs
    ),
    0
  );
}

function resolveDefaultCockroachAnimationFrameSetFps(
  preset,
  fallbackFps
) {
  const frameSets =
    preset?.animation?.frameSets;

  const defaultFrameSetId =
    typeof preset?.animation?.defaultFrameSetId ===
      "string" &&
    preset.animation.defaultFrameSetId.trim().length >
      0
      ? preset.animation.defaultFrameSetId.trim()
      : null;

  const frameSet =
    defaultFrameSetId &&
    frameSets &&
    typeof frameSets ===
      "object"
      ? frameSets[defaultFrameSetId]
      : null;

  const frameSetFps =
    Number(
      frameSet?.fps
    );

  if (
    Number.isFinite(
      frameSetFps
    ) &&
    frameSetFps >
      0
  ) {
    return frameSetFps;
  }

  return normalisePositiveNumber(
    fallbackFps,
    COCKROACH_CONFIG.animation.frameSets.walk.fps
  );
}

/**
 * Resolve the number of frames in the cockroach walking cycle.
 *
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Positive frame count.
 */
function resolveCockroachWalkingFrameCount(
  preset
) {
  const walkingFrames =
    Array.isArray(
      preset?.walkingFrames
    )
      ? preset.walkingFrames
      : COCKROACH_CONFIG.walkingFrames;

  if (
    Array.isArray(
      walkingFrames
    ) &&
    walkingFrames.length >
      0
  ) {
    return walkingFrames.length;
  }

  return Math.max(
    1,
    normaliseFrameCount(
      preset?.frameCount ??
        COCKROACH_CONFIG.frameCount
    )
  );
}

/**
 * Hold the configured idle frame for a living stationary cockroach.
 *
 * @param {object} options - Visual-state options.
 * @param {object} options.critter - Mutable cockroach runtime state.
 * @param {object} options.updateContext - Normalised behaviour context.
 * @param {string} options.visualState - Visual-state label.
 * @param {number} options.movementDistancePx - Actual movement distance.
 * @param {boolean} [options.clearIdleTwitch=true] - Whether to clear idle twitch timers.
 */
function applyCockroachHeldVisualState({
  critter,
  updateContext,
  visualState,
  movementDistancePx,
  clearIdleTwitch = true
}) {
  const heldFrameIndex =
    resolveCockroachIdleFrameIndex(
      updateContext.preset
    );

  if (
    clearIdleTwitch ===
      true
  ) {
    clearCockroachIdleTwitchState(
      critter
    );
  }

  critter.animationFrameMode =
    COCKROACH_ANIMATION_FRAME_MODES.HOLD;

  critter.animationHeldFrameIndex =
    heldFrameIndex;

  critter.animationFrame =
    heldFrameIndex;

  critter.currentFrame =
    heldFrameIndex;

  critter.displayedFrameIndex =
    heldFrameIndex;

  critter.animationElapsedMs =
    0;

  critter.cockroachVisualState =
    visualState;

  critter.cockroachLastMovementDistancePx =
    normaliseNonNegativeNumber(
      movementDistancePx,
      0
    );
}

/**
 * Mark a cockroach as using its ordinary walking cycle.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {string} visualState - Visual-state label.
 */
export function setCockroachCyclingVisualState(
  critter,
  visualState
) {
  if (
    visualState !==
      COCKROACH_VISUAL_STATES.IDLE_TWITCH
  ) {
    clearCockroachIdleTwitchState(
      critter
    );
  }

  critter.animationFrameMode =
    COCKROACH_ANIMATION_FRAME_MODES.CYCLE;

  critter.animationHeldFrameIndex =
    normaliseFrameIndex(
      critter.animationHeldFrameIndex,
      critter.preset?.frameCount ??
        COCKROACH_CONFIG.frameCount
    );

  critter.cockroachVisualState =
    visualState;
}

/**
 * Calculate actual displacement after movement resolution.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} movementStart - Position captured before movement.
 * @returns {number} Non-negative movement distance.
 */
function calculateCockroachMovementDistancePx(
  critter,
  movementStart
) {
  const deltaX =
    normaliseFiniteNumber(
      critter.x,
      movementStart.x
    ) -
    movementStart.x;

  const deltaY =
    normaliseFiniteNumber(
      critter.y,
      movementStart.y
    ) -
    movementStart.y;

  const distance =
    Math.hypot(
      deltaX,
      deltaY
    );

  return Number.isFinite(
    distance
  )
    ? distance
    : 0;
}

/**
 * Resolve the configured idle frame.
 *
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Safe frame index.
 */
function resolveCockroachIdleFrameIndex(
  preset
) {
  return normaliseFrameIndex(
    preset?.idleFrameIndex ??
      COCKROACH_CONFIG.idleFrameIndex ??
      0,
    preset?.frameCount ??
      COCKROACH_CONFIG.frameCount
  );
}
