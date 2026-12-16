// scripts/rendering/renderer/critter/movementVariation.js

/**
 * Purpose
 *
 * This renderer helper creates deterministic per-lifecycle generic movement
 * speed variation for rendered critters. It owns the seeded Gaussian multiplier
 * applied later by movement code while leaving respawn rollback state to a
 * smaller snapshot helper.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  createCritterSeed,
  createSeededRandom,
  normaliseInitialLifecycleEntropySeed
} from "../../../util/seededRandom.js";

import {
  clamp
} from "../support/rendererNumberUtils.js";

/**
 * Per-critter movement-only speed variation.
 *
 * The multiplier is sampled once per rendered critter lifecycle from a
 * deterministic Gaussian distribution and then applied later by movement.js
 * after all normal movement-speed scaling has already been resolved.
 */
const MOVEMENT_VARIATION_MEAN = 1.0;
const MOVEMENT_VARIATION_STANDARD_DEVIATION = 0.02;
const MOVEMENT_VARIATION_MINIMUM_MULTIPLIER = 0.94;
const MOVEMENT_VARIATION_MAXIMUM_MULTIPLIER = 1.06;

/**
 * Store a deterministic movement-only variation multiplier on one critter.
 *
 * The generic field is movementSpeedMultiplier.
 *
 * The multiplier is deliberately separate from critter.scale, speciesScale,
 * and sceneScale. It is applied by movement.js after all ordinary movement
 * speed resolution has already happened. It therefore does not alter sprite
 * size, animation FPS, squashing geometry, or renderer-owned scale fields.
 *
 * @param {object} options - Movement variation values.
 * @param {object} options.critter - Mutable critter runtime state.
 * @param {string} options.critterId - Stable critter identifier.
 * @param {number} options.index - Stable population index.
 * @param {object} options.preset - Active preset.
 * @param {number} [options.lifecycle=0] - Current lifecycle number.
 * @param {string|null} [options.respawnSeed=null] - Current respawn seed.
 * @param {string|number|null} [options.initialEntropySeed=null]
 *   Local initial-render entropy.
 */
export function applyMovementVariationToCritterState({
  critter,
  critterId,
  index,
  preset,
  lifecycle = 0,
  respawnSeed = null,
  initialEntropySeed = null
}) {
  const multiplier =
    createGaussianMovementVariationMultiplier({
      critterId,
      index,
      preset,
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  critter.movementSpeedMultiplier =
    multiplier;
}

/**
 * Create one deterministic Gaussian movement variation multiplier.
 *
 * The distribution is centred on 1.0 with a small standard deviation. The
 * result is clamped to three standard deviations so unusual seeded values do
 * not create visually distracting outliers.
 *
 * @param {object} options - Movement variation seed values.
 * @returns {number} Positive movement multiplier.
 */
function createGaussianMovementVariationMultiplier({
  critterId,
  index,
  preset,
  lifecycle = 0,
  respawnSeed = null,
  initialEntropySeed = null
}) {
  const random =
    createMovementVariationRandom({
      critterId,
      index,
      preset,
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const gaussianValue =
    createGaussianRandomValue(
      random,
      MOVEMENT_VARIATION_MEAN,
      MOVEMENT_VARIATION_STANDARD_DEVIATION
    );

  return clamp(
    gaussianValue,
    MOVEMENT_VARIATION_MINIMUM_MULTIPLIER,
    MOVEMENT_VARIATION_MAXIMUM_MULTIPLIER,
    MOVEMENT_VARIATION_MEAN
  );
}
/**
 * Create the deterministic random source for one critter movement variation.
 *
 * The stable critter id and respawn seed make the value deterministic for a
 * rendered lifecycle while still changing after an authoritative respawn.
 *
 * @param {object} options - Movement variation seed values.
 * @returns {Function} Seeded random-number function.
 */
function createMovementVariationRandom({
  critterId,
  index,
  preset,
  lifecycle = 0,
  respawnSeed = null,
  initialEntropySeed = null
}) {
  const resolvedInitialEntropySeed =
    normaliseInitialLifecycleEntropySeed({
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const seed =
    createCritterSeed(
      preset?.id ??
        "preset",
      [
        String(critterId),
        "movement-variation",
        `lifecycle=${String(lifecycle ?? 0)}`,
        `respawn=${String(respawnSeed ?? "initial")}`,
        `entropy=${String(resolvedInitialEntropySeed ?? "none")}`
      ].join("-"),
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
 * Sample a Gaussian value from a seeded uniform random-number function.
 *
 * Box-Muller requires the first uniform value to be inside the open interval
 * (0, 1). The helper defensively normalises both random values so malformed or
 * edge-case seeded random output cannot produce Infinity or NaN.
 *
 * @param {Function} random - Seeded random function.
 * @param {number} mean - Distribution mean.
 * @param {number} standardDeviation - Distribution standard deviation.
 * @returns {number} Gaussian-distributed finite value.
 */
function createGaussianRandomValue(
  random,
  mean,
  standardDeviation
) {
  const firstUniform =
    normaliseOpenUnitRandom(
      random()
    );

  const secondUniform =
    normaliseOpenUnitRandom(
      random()
    );

  const standardNormal =
    Math.sqrt(
      -2 *
        Math.log(
          firstUniform
        )
    ) *
    Math.cos(
      2 *
        Math.PI *
        secondUniform
    );

  const gaussianValue =
    Number(
      mean
    ) +
    standardNormal *
      Number(
        standardDeviation
      );

  return Number.isFinite(
    gaussianValue
  )
    ? gaussianValue
    : Number(
        mean
      );
}

/**
 * Normalise a candidate random value into the open interval (0, 1).
 *
 * @param {unknown} value - Candidate unit random value.
 * @returns {number} Safe open-interval unit random value.
 */
function normaliseOpenUnitRandom(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return 0.5;
  }

  return Math.min(
    1 - Number.EPSILON,
    Math.max(
      Number.EPSILON,
      numericValue
    )
  );
}
