// scripts/api/motivationReadApi.js

import {
  createCritterPerceptionSnapshot
} from "../critterState/critterPerception.js";

import {
  validateRuntime
} from "./publicData.js";

import {
  createPublicPerceptionOptions
} from "./motivationOptions.js";

import {
  createPublicMotivationSnapshotResult,
  createPublicPerceptionSnapshotResult
} from "./motivationResults.js";

import {
  requireRuntimeCritterForMotivation
} from "./motivationTargetApi.js";

/**
 * Return one critter's generic motivation snapshot.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @returns {Readonly<object>} Motivation diagnostic snapshot.
 */
export function getPublicCritterMotivation(
  runtime,
  target
) {
  validateRuntime(
    runtime
  );

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  return createPublicMotivationSnapshotResult({
    action:
      "get-critter-motivation",
    critter
  });
}

/**
 * Return one critter's read-only motivation decisions.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @returns {Readonly<object>} Motivation decision diagnostic snapshot.
 */
export function getPublicCritterMotivationDecisions(
  runtime,
  target
) {
  validateRuntime(
    runtime
  );

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  return createPublicMotivationSnapshotResult({
    action:
      "get-critter-motivation-decisions",
    critter
  });
}

/**
 * Return one critter's read-only perception snapshot.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {object} options - Perception query options.
 * @returns {Readonly<object>} Perception diagnostic snapshot.
 */
export function getPublicCritterPerception(
  runtime,
  target,
  options = {}
) {
  validateRuntime(
    runtime
  );

  const critter =
    requireRuntimeCritterForMotivation(
      runtime,
      target
    );

  return createPublicPerceptionSnapshotResult({
    runtime,
    action:
      "get-critter-perception",
    critter,
    perception:
      createCritterPerceptionSnapshot(
        critter,
        createPublicPerceptionOptions(
          runtime,
          target,
          options
        )
      )
  });
}
