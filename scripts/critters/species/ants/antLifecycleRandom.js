// scripts/critters/species/ants/antLifecycleRandom.js
// Purpose: Create lifecycle-specific random streams and sample their numeric ranges.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  createCritterSeed,
  createSeededRandom,
  normaliseInitialLifecycleEntropySeed
} from "../../../util/seededRandom.js";

/**
 * Create the deterministic random-number source for one ant lifecycle.
 *
 * Initial lifecycle zero retains the module's existing seed format. Respawned
 * lifecycles use a distinct namespace containing the lifecycle number and
 * authoritative respawn seed.
 *
 * @param {object} options - Seed values.
 * @returns {Function} Seeded random-number function.
 */
export function createAntRandom({
  sceneId,
  presetId,
  index,
  lifecycle,
  respawnSeed,
  initialEntropySeed = null
}) {
  const resolvedInitialEntropySeed =
    normaliseInitialLifecycleEntropySeed({
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const seedPresetId =
    lifecycle === 0 &&
    respawnSeed === null
      ? resolvedInitialEntropySeed ===
        null
        ? presetId
        : [
            presetId,
            "initial-render",
            resolvedInitialEntropySeed
          ].join(":")
      : [
          presetId,
          "lifecycle",
          lifecycle,
          "respawn",
          respawnSeed ??
          lifecycle
        ].join(":");

  const seed =
    createCritterSeed(
      sceneId,
      seedPresetId,
      index
    );

  const random =
    createSeededRandom(
      seed
    );

  if (
    typeof random !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | createSeededRandom must return a function.`
    );
  }

  return random;
}

/**
 * Return a random integer within an inclusive range.
 *
 * @param {Function} random - Seeded random-number function.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @returns {number} Random integer.
 */
export function randomInteger(
  random,
  minimum,
  maximum
) {
  return Math.floor(
    randomRange(
      random,
      minimum,
      maximum + 1
    )
  );
}

/**
 * Return a random value within a numeric range.
 *
 * @param {Function} random - Seeded random-number function.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Exclusive practical maximum.
 * @returns {number} Random value.
 */
export function randomRange(
  random,
  minimum,
  maximum
) {
  return (
    minimum +
    (
      maximum -
      minimum
    ) *
    random()
  );
}

/**
 * Return a random value from a two-entry numeric tuple.
 *
 * @param {Function} random - Seeded random-number function.
 * @param {readonly number[]} range - Numeric range.
 * @returns {number} Random value.
 */
export function randomRangeFromTuple(
  random,
  range
) {
  return randomRange(
    random,
    Number(
      range[0]
    ),
    Number(
      range[1]
    )
  );
}
