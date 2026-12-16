// scripts/api/motivationOptions.js

import {
  normaliseOptionalFiniteNumber
} from "./publicData.js";

/**
 * Create a public perception options object from target shorthand plus options.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|object} target - Critter id or target object.
 * @param {object} options - User options.
 * @returns {object} Options for the perception helper.
 */
export function createPublicPerceptionOptions(
  runtime,
  target,
  options
) {
  const baseOptions =
    options &&
    typeof options ===
      "object" &&
    !Array.isArray(
      options
    )
      ? options
      : {};

  const targetOptions =
    createPublicPerceptionTargetOptions(
      target
    );

  return {
    ...targetOptions,
    ...baseOptions,
    runtime,
    critters:
      Array.isArray(
        runtime?.critters
      )
        ? runtime.critters
        : [],
    currentTime:
      normaliseOptionalFiniteNumber(
        baseOptions.currentTime ??
        targetOptions.currentTime
      ) ??
      Date.now()
  };
}

/**
 * Create a public motivation options object from target shorthand plus options.
 *
 * @param {string|object} target - Critter id or target object.
 * @param {number|object} options - User options.
 * @returns {object|number} Options for the motivation helper.
 */
export function createPublicMotivationOptions(
  target,
  options
) {
  const baseOptions =
    typeof options ===
      "number"
      ? {
          amount:
            options
        }
      : options &&
        typeof options ===
          "object" &&
        !Array.isArray(
          options
        )
        ? options
        : {};

  const targetOptions =
    createPublicPerceptionTargetOptions(
      target
    );

  return {
    ...targetOptions,
    ...baseOptions,
    currentTime:
      normaliseOptionalFiniteNumber(
        baseOptions.currentTime ??
        targetOptions.currentTime
      ) ??
      Date.now()
  };
}

/**
 * Copy perception-query options from a target object without treating lookup
 * fields as include filters. A target populationId narrows the source lookup;
 * callers that want to filter perceived critters by population should pass
 * populationIds in the separate options argument.
 *
 * @param {string|object} target - Critter id or target object.
 * @returns {object} Perception options from target object.
 */
function createPublicPerceptionTargetOptions(
  target
) {
  if (
    !target ||
    typeof target !==
      "object" ||
    Array.isArray(
      target
    )
  ) {
    return {};
  }

  const {
    critterId: _critterId,
    id: _id,
    populationId: _populationId,
    ...perceptionOptions
  } = target;

  return perceptionOptions;
}
