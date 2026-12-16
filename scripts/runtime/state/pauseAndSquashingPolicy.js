// scripts/runtime/state/pauseAndSquashingPolicy.js

/**
 * Purpose
 *
 * This module owns the resolved pause and squashing policy snapshot kept on the
 * runtime singleton. Settings remain the source of truth, while runtime stores
 * a plain frozen view so animation, interaction, diagnostics, and API code can
 * consume one stable shape without knowing where each setting is defined.
 */

import {
  canHiddenTokensSquashCritters,
  shouldPauseCrittersWhenGamePaused,
  shouldPreventSquashingWhenGamePaused,
  shouldSuppressNpcSquashChatMessages,
  shouldSuppressNpcSquashStatistics
} from "../../config/moduleSettings.js";

/**
 * Create a plain runtime pause and squashing policy snapshot.
 *
 * @returns {Readonly<object>} Resolved policy snapshot.
 */
export function createPauseAndSquashingRuntimePolicy() {
  return Object.freeze({
    pauseCrittersWhenGamePaused:
      shouldPauseCrittersWhenGamePaused(),

    preventSquashingWhenGamePaused:
      shouldPreventSquashingWhenGamePaused(),

    hiddenTokensCanSquashCritters:
      canHiddenTokensSquashCritters(),

    suppressNpcSquashChatMessages:
      shouldSuppressNpcSquashChatMessages(),

    suppressNpcSquashStatistics:
      shouldSuppressNpcSquashStatistics()
  });
}

/**
 * Refresh the pause and squashing fields stored on runtime.
 *
 * @param {object} runtime - Mutable runtime singleton.
 * @returns {Readonly<object>} Resolved policy snapshot.
 */
export function refreshPauseAndSquashingRuntimeState(
  runtime
) {
  runtime.pauseAndSquashingPolicy =
    createPauseAndSquashingRuntimePolicy();

  runtime.gamePaused =
    globalThis.game?.paused ===
      true;

  runtime.pauseCrittersWhenGamePaused =
    runtime
      .pauseAndSquashingPolicy
      .pauseCrittersWhenGamePaused;

  runtime.critterAnimationPaused =
    runtime.gamePaused ===
      true &&
    runtime.pauseCrittersWhenGamePaused ===
      true;

  return runtime.pauseAndSquashingPolicy;
}

/**
 * Create a frozen animation pause diagnostic snapshot.
 *
 * @param {object} values - Pause diagnostic values.
 * @param {boolean} values.gamePaused - Foundry game pause state.
 * @param {boolean} values.pauseCrittersWhenGamePaused - Policy value.
 * @param {boolean} values.critterAnimationPaused - Effective pause state.
 * @returns {Readonly<object>} Normalised pause diagnostic snapshot.
 */
export function createAnimationPauseRuntimeSnapshot({
  gamePaused,
  pauseCrittersWhenGamePaused,
  critterAnimationPaused
}) {
  return Object.freeze({
    gamePaused:
      normaliseBoolean(
        gamePaused
      ),

    pauseCrittersWhenGamePaused:
      normaliseBoolean(
        pauseCrittersWhenGamePaused
      ),

    critterAnimationPaused:
      normaliseBoolean(
        critterAnimationPaused
      )
  });
}

/**
 * Normalise a candidate Boolean.
 *
 * @param {unknown} value - Candidate Boolean.
 * @returns {boolean} True only for literal true.
 */
function normaliseBoolean(
  value
) {
  return value ===
    true;
}
