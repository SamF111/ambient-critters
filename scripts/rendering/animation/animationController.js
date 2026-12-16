// scripts/rendering/animation/animationController.js

import {
  startAnimationTicker as startAnimationTickerImplementation,
  stopAnimationTicker as stopAnimationTickerImplementation
} from "./ticker.js";

import {
  updateAllCritters as updateAllCrittersImplementation
} from "./mainLoop.js";

import {
  createEmptyTokenMovementContext as createEmptyTokenMovementContextImplementation
} from "./tokenMovementContextBuilder.js";

import {
  createCritterTypeUpdateContext as createCritterTypeUpdateContextImplementation
} from "./critterTypeContext.js";

/**
 * Purpose
 *
 * This file is the public animation facade for the module. It keeps the
 * original animation.js exports stable while the ticker, main loop, token
 * movement, and CritterType context builders live in smaller focused modules.
 * It does not own animation scheduling or species behaviour directly.
 */

/**
 * Start the one shared Ambient Critters canvas ticker.
 *
 * This public facade preserves the original animation.js export while the
 * ticker lifecycle implementation now lives in animationTicker.js.
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @param {object} preset - Active critter preset.
 */
export function startAnimationTicker(
  runtime,
  preset
) {
  return startAnimationTickerImplementation(
    runtime,
    preset
  );
}

/**
 * Stop the module-owned animation ticker callback.
 *
 * This public facade preserves the original animation.js export while the
 * ticker lifecycle implementation now lives in animationTicker.js.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 */
export function stopAnimationTicker(
  runtime
) {
  return stopAnimationTickerImplementation(
    runtime
  );
}

/**
 * Update lifecycle state, movement, source animation, viewport membership,
 * alpha, and PIXI transforms for the complete local population.
 *
 * This public facade preserves the original animation.js export while the main
 * per-frame orchestration now lives in animationMainLoop.js.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} preset - Active critter preset.
 * @param {object[]} frames - Active preset frame textures.
 * @param {number} deltaMS - Safe elapsed time in milliseconds.
 */
export function updateAllCritters(
  runtime,
  preset,
  frames,
  deltaMS
) {
  return updateAllCrittersImplementation(
    runtime,
    preset,
    frames,
    deltaMS
  );
}

/**
 * Create an empty token movement context through the focused helper.
 *
 * The public animation.js export is retained for existing callers while the
 * implementation lives in animationTokenMovementContext.js.
 *
 * @param {number} currentTime - Current timestamp.
 * @returns {Readonly<object>} Empty token movement context.
 */
export function createEmptyTokenMovementContext(
  currentTime
) {
  return createEmptyTokenMovementContextImplementation(
    currentTime
  );
}

/**
 * Create one CritterType update context through the focused helper.
 *
 * The public animation.js export is retained for existing callers while the
 * implementation lives in animationCritterTypeContext.js.
 *
 * @param {object} options - Context creation values.
 * @returns {Readonly<object>} Generic CritterType update context.
 */
export function createCritterTypeUpdateContext(
  options
) {
  return createCritterTypeUpdateContextImplementation(
    options
  );
}
