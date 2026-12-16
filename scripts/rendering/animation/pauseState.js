// scripts/rendering/animation/pauseState.js

import {
  shouldPauseCrittersWhenGamePaused
} from "../../config/moduleSettings.js";

import {
  normaliseElapsedTime
} from "./numberUtils.js";

/**
 * Determine whether critter animation and behaviour should be frozen by the
 * Foundry game pause state.
 *
 * When true, this function deliberately leaves the existing render state
 * untouched. It does not advance animation frames, movement accumulators,
 * trail ecology decay, species fade timers, death fade
 * timestamps, hit reactions, or offscreen simulation. It also does not destroy
 * or rebuild the population.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} timingState - Runtime timing accumulators.
 * @param {number} deltaMS - Safe elapsed time in milliseconds.
 * @returns {boolean} True when this tick should be skipped.
 */
export function isCritterAnimationPausedByGamePause(
  runtime,
  timingState,
  deltaMS
) {
  const gamePaused =
    isFoundryGamePaused();

  const pauseCritters =
    resolvePauseCrittersWhenGamePaused();

  runtime.gamePaused =
    gamePaused;

  runtime.pauseCrittersWhenGamePaused =
    pauseCritters;

  runtime.critterAnimationPaused =
    gamePaused &&
    pauseCritters;

  if (
    runtime.critterAnimationPaused !==
      true
  ) {
    timingState.pausedElapsedMs =
      0;

    return false;
  }

  timingState.pausedElapsedMs =
    normaliseElapsedTime(
      timingState.pausedElapsedMs
    ) +
    normaliseElapsedTime(
      deltaMS
    );

  return true;
}

/**
 * Return whether Foundry currently considers the game paused.
 *
 * @returns {boolean} True when the game is paused.
 */
export function isFoundryGamePaused() {
  return globalThis.game?.paused ===
    true;
}

/**
 * Return whether module settings should pause critters while Foundry is paused.
 *
 * @returns {boolean} True when critters should pause with the game.
 */
export function resolvePauseCrittersWhenGamePaused() {
  return shouldPauseCrittersWhenGamePaused();
}
