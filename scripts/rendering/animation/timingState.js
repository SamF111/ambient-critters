// scripts/rendering/animation/timingState.js

/**
 * Store animation timing separately from the shared runtime object.
 *
 * Logical source-frame timing and PIXI texture-refresh timing remain separate.
 * Dead critters never advance their source animation and use authoritative
 * timestamps for hold and fade timing.
 *
 * Optional hit reactions are also timestamp-driven and use only
 * socket-confirmed interaction metadata. Collision prediction never triggers a
 * visible reaction.
 */
const runtimeTimingStates = new WeakMap();

/**
 * Create and store fresh timing accumulators for one runtime.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Created timing state.
 */
export function initialiseRuntimeTimingState(
  runtime
) {
  const timingState = {
    movementAccumulatorMs: 0,
    logicalAnimationElapsedMs: 0,
    textureRefreshAccumulatorMs: 0,
    trailEcologyAccumulatorMs: 0,
    ecologyUpdateAccumulatorMs: 0,
    tokenMovementSamplingAccumulatorMs: 0,
    populationSchedulingLevelSignature: null,
    populationSchedulingTokenRevision: null,
    renderPerformance: null,
    pausedElapsedMs: 0
  };

  runtimeTimingStates.set(
    runtime,
    timingState
  );

  return timingState;
}

/**
 * Stop tracking timing accumulators for one runtime.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 */
export function deleteRuntimeTimingState(
  runtime
) {
  if (
    runtime &&
    typeof runtime ===
      "object"
  ) {
    runtimeTimingStates.delete(
      runtime
    );
  }
}

/**
 * Return or create timing accumulators for one runtime.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Timing state.
 */
export function getRuntimeTimingState(
  runtime
) {
  let timingState =
    runtimeTimingStates.get(
      runtime
    );

  if (
    timingState
  ) {
    if (
      !Number.isFinite(
        timingState.pausedElapsedMs
      )
    ) {
      timingState.pausedElapsedMs =
        0;
    }

    if (
      !Number.isFinite(
        timingState.logicalAnimationElapsedMs
      )
    ) {
      timingState.logicalAnimationElapsedMs =
        0;
    }

    if (
      !Number.isFinite(
        timingState.textureRefreshAccumulatorMs
      )
    ) {
      timingState.textureRefreshAccumulatorMs =
        0;
    }

    if (
      !Number.isFinite(
        timingState.trailEcologyAccumulatorMs
      )
    ) {
      timingState.trailEcologyAccumulatorMs =
        0;
    }

    if (
      !Number.isFinite(
        timingState.ecologyUpdateAccumulatorMs
      )
    ) {
      timingState.ecologyUpdateAccumulatorMs =
        0;
    }

    if (
      !Number.isFinite(
        timingState.tokenMovementSamplingAccumulatorMs
      )
    ) {
      timingState.tokenMovementSamplingAccumulatorMs =
        0;
    }

    if (
      typeof timingState.populationSchedulingLevelSignature !==
        "string"
    ) {
      timingState.populationSchedulingLevelSignature =
        null;
    }

    if (
      !Number.isFinite(
        Number(
          timingState.populationSchedulingTokenRevision
        )
      )
    ) {
      timingState.populationSchedulingTokenRevision =
        null;
    }


    if (
      timingState.renderPerformance !==
        null &&
      (
        !timingState.renderPerformance ||
        typeof timingState.renderPerformance !==
          "object"
      )
    ) {
      timingState.renderPerformance =
        null;
    }
    return timingState;
  }

  return initialiseRuntimeTimingState(
    runtime
  );
}

