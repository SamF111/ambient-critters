// scripts/api/motivationMutationApi.js

import {
  addCritterFear as applyCritterFearStimulus,
  addCritterFatigue as applyCritterFatigueStimulus,
  markCritterFed as markRuntimeCritterFed,
  recoverCritterFatigue as applyCritterFatigueRecovery,
  reduceCritterFear as applyCritterFearReduction,
  setCritterMotivation as setRuntimeCritterMotivation
} from "../critterState/critterMotivation.js";

import {
  validateRuntime
} from "./publicData.js";

import {
  requireCurrentUserIsGM
} from "./foundryAccess.js";

import {
  createPublicMotivationOptions
} from "./motivationOptions.js";

import {
  createPublicMotivationMutationResult
} from "./motivationResults.js";

import {
  requireRuntimeCritterForMotivation
} from "./motivationTargetApi.js";

/**
 * Set one critter's generic motivation values.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {object} options - Motivation values.
 * @returns {Readonly<object>} Mutation result.
 */
export function setPublicCritterMotivation(
  runtime,
  target,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  const motivation =
    setRuntimeCritterMotivation(
      critter,
      createPublicMotivationOptions(
        target,
        options
      )
    );

  return createPublicMotivationMutationResult({
    runtime,
    action:
      "set-critter-motivation",
    critter,
    motivation
  });
}

/**
 * Mark one critter as fed.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {object} options - Feeding options.
 * @returns {Readonly<object>} Mutation result.
 */
export function markPublicCritterFed(
  runtime,
  target,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  const motivation =
    markRuntimeCritterFed(
      critter,
      createPublicMotivationOptions(
        target,
        options
      )
    );

  return createPublicMotivationMutationResult({
    runtime,
    action:
      "mark-critter-fed",
    critter,
    motivation
  });
}

/**
 * Add fear to one critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {number|object} options - Amount or options.
 * @returns {Readonly<object>} Mutation result.
 */
export function addPublicCritterFear(
  runtime,
  target,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  const motivation =
    applyCritterFearStimulus(
      critter,
      createPublicMotivationOptions(
        target,
        options
      )
    );

  return createPublicMotivationMutationResult({
    runtime,
    action:
      "add-critter-fear",
    critter,
    motivation
  });
}

/**
 * Reduce fear on one critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {number|object} options - Amount or options.
 * @returns {Readonly<object>} Mutation result.
 */
export function reducePublicCritterFear(
  runtime,
  target,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  const motivation =
    applyCritterFearReduction(
      critter,
      createPublicMotivationOptions(
        target,
        options
      )
    );

  return createPublicMotivationMutationResult({
    runtime,
    action:
      "reduce-critter-fear",
    critter,
    motivation
  });
}

/**
 * Add fatigue to one critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {number|object} options - Amount or options.
 * @returns {Readonly<object>} Mutation result.
 */
export function addPublicCritterFatigue(
  runtime,
  target,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  const motivation =
    applyCritterFatigueStimulus(
      critter,
      createPublicMotivationOptions(
        target,
        options
      )
    );

  return createPublicMotivationMutationResult({
    runtime,
    action:
      "add-critter-fatigue",
    critter,
    motivation
  });
}

/**
 * Recover fatigue on one critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {number|object} options - Amount or options.
 * @returns {Readonly<object>} Mutation result.
 */
export function recoverPublicCritterFatigue(
  runtime,
  target,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  const motivation =
    applyCritterFatigueRecovery(
      critter,
      createPublicMotivationOptions(
        target,
        options
      )
    );

  return createPublicMotivationMutationResult({
    runtime,
    action:
      "recover-critter-fatigue",
    critter,
    motivation
  });
}
