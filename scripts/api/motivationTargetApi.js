// scripts/api/motivationTargetApi.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  normaliseOptionalIdentifier,
  requireIdentifier
} from "./publicData.js";

import {
  resolveCritterPopulationId
} from "./runtimeCritterSnapshots.js";

/**
 * Find one live runtime critter for a public motivation operation.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @returns {object} Mutable runtime critter.
 */
export function requireRuntimeCritterForMotivation(
  runtime,
  target
) {
  const targetObject =
    target &&
    typeof target ===
      "object" &&
    !Array.isArray(
      target
    )
      ? target
      : {};

  const critterId =
    requireIdentifier(
      targetObject.critterId ??
      targetObject.id ??
      target,
      "Critter"
    );

  const populationId =
    normaliseOptionalIdentifier(
      targetObject.populationId
    );

  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  const critter =
    critters.find(
      (candidate) =>
        normaliseOptionalIdentifier(
          candidate?.id
        ) ===
          critterId &&
        (
          !populationId ||
          resolveCritterPopulationId(
            candidate
          ) ===
            populationId
        )
    );

  if (!critter) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${critterId}" is not present in the local runtime.`
    );
  }

  return critter;
}
