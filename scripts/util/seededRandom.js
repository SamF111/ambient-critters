// scripts/util/seededRandom.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

/**
 * Stable namespace version for lifecycle-specific critter seeds.
 *
 * Changing this value would intentionally regenerate every lifecycle-specific
 * critter state. It should therefore remain stable after release unless a
 * deliberate deterministic-generation migration is required.
 */
const CRITTER_LIFECYCLE_SEED_VERSION =
  "v1";

/**
 * Convert a value into a stable unsigned 32-bit integer.
 *
 * The same input produces the same output across clients and browser sessions.
 * This is sufficient for deterministic critter generation and does not provide
 * cryptographic randomness.
 *
 * @param {unknown} value - Value to hash.
 * @returns {number} Unsigned 32-bit hash.
 */
export function hashString(value) {
  const text =
    String(
      value ??
      ""
    );

  let hash =
    2166136261;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash ^=
      text.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  return hash >>> 0;
}

/**
 * Create a deterministic pseudo-random number generator.
 *
 * The returned function generates floating-point values in the range:
 *
 *     0 <= value < 1
 *
 * Each generator owns its own state. It does not alter Math.random or any
 * global random-number state.
 *
 * @param {number|string} seed - Numeric seed or value to hash.
 * @returns {Function} Seeded random-number function.
 */
export function createSeededRandom(seed) {
  let state =
    normaliseSeed(
      seed
    );

  return function seededRandom() {
    state +=
      0x6D2B79F5;

    state >>>=
      0;

    let value =
      state;

    value =
      Math.imul(
        value ^
          (
            value >>>
            15
          ),
        value |
          1
      );

    value ^=
      value +
      Math.imul(
        value ^
          (
            value >>>
            7
          ),
        value |
          61
      );

    return (
      (
        value ^
        (
          value >>>
          14
        )
      ) >>>
      0
    ) /
    4294967296;
  };
}

/**
 * Create a stable seed for one initial critter population slot.
 *
 * The seed combines:
 *
 * - Scene ID.
 * - Preset ID.
 * - Stable critter index.
 *
 * This preserves the module's original deterministic initial-generation
 * behaviour. It remains useful for lifecycle zero and for deterministic
 * resources tied to a preset and population index, such as shared trails.
 *
 * Respawned critters should use createCritterLifecycleSeed() instead.
 *
 * @param {string|null} sceneId - Active Foundry Scene ID.
 * @param {string} presetId - Active critter preset ID.
 * @param {number} index - Stable critter index.
 * @returns {number} Unsigned 32-bit critter seed.
 */
export function createCritterSeed(
  sceneId,
  presetId,
  index
) {
  const validPresetId =
    requireIdentifier(
      presetId,
      "preset ID"
    );

  const validIndex =
    requireNonNegativeInteger(
      index,
      "critter index"
    );

  return hashString(
    [
      MODULE_ID,
      normaliseSceneSeedPart(
        sceneId
      ),
      validPresetId,
      String(
        validIndex
      )
    ].join(":")
  );
}

/**
 * Create a deterministic seed for one stable critter lifecycle.
 *
 * The seed combines:
 *
 * - Module ID.
 * - Seed-format version.
 * - Scene ID.
 * - Stable critter ID.
 * - Lifecycle number.
 * - Authoritative respawn seed.
 * - Optional local initial-render entropy for lifecycle zero.
 *
 * For respawned lifecycles, every connected client receives the same lifecycle
 * and respawn seed from the authoritative GM. The resulting random sequence is
 * therefore identical across clients while still producing a fresh position,
 * heading, animation phase, movement state, scale, and opacity for each
 * respawned lifecycle.
 *
 * Lifecycle zero may use a null respawn seed. Later lifecycles should normally
 * receive a non-null authoritative respawn seed, but null remains supported as
 * a deterministic defensive fallback because the lifecycle number itself
 * still changes the generated seed.
 *
 * The stable critter ID must identify the population slot rather than a
 * temporary sprite or PIXI object.
 *
 * @param {object} options - Lifecycle seed values.
 * @param {string|null} options.sceneId - Foundry Scene identifier.
 * @param {string} options.critterId - Stable critter-slot identifier.
 * @param {number} options.lifecycle - Current non-negative lifecycle number.
 * @param {string|number|null} [options.respawnSeed=null]
 *   Authoritative respawn seed.
 * @param {string|number|null} [options.initialEntropySeed=null]
 *   Local client-PC-time entropy used only for lifecycle zero without a
 *   respawn seed.
 * @returns {number} Unsigned 32-bit lifecycle seed.
 */
export function createCritterLifecycleSeed({
  sceneId,
  critterId,
  lifecycle,
  respawnSeed = null,
  initialEntropySeed = null
}) {
  const validCritterId =
    requireIdentifier(
      critterId,
      "critter ID"
    );

  const validLifecycle =
    requireNonNegativeInteger(
      lifecycle,
      "critter lifecycle"
    );

  const validRespawnSeed =
    normaliseOptionalSeed(
      respawnSeed
    );

  const validInitialEntropySeed =
    validLifecycle ===
      0 &&
    validRespawnSeed ===
      null
      ? normaliseOptionalSeed(
          initialEntropySeed
        )
      : null;

  const seedParts =
    [
      MODULE_ID,
      "critter-lifecycle",
      CRITTER_LIFECYCLE_SEED_VERSION,
      normaliseSceneSeedPart(
        sceneId
      ),
      validCritterId,
      `lifecycle=${validLifecycle}`,
      `respawn=${validRespawnSeed ?? "none"}`
    ];

  if (
    validInitialEntropySeed !==
      null
  ) {
    seedParts.push(
      `initial-entropy=${validInitialEntropySeed}`
    );
  }

  return hashString(
    seedParts.join(
      ":"
    )
  );
}

/**
 * Create a deterministic random-number generator for one critter lifecycle.
 *
 * This convenience helper is equivalent to passing the result of
 * createCritterLifecycleSeed() into createSeededRandom().
 *
 * @param {object} options - Lifecycle seed values.
 * @param {string|null} options.sceneId - Foundry Scene identifier.
 * @param {string} options.critterId - Stable critter-slot identifier.
 * @param {number} options.lifecycle - Current non-negative lifecycle number.
 * @param {string|number|null} [options.respawnSeed=null]
 *   Authoritative respawn seed.
 * @param {string|number|null} [options.initialEntropySeed=null]
 *   Local client-PC-time entropy used only for lifecycle zero without a
 *   respawn seed.
 * @returns {Function} Seeded random-number function.
 */
export function createCritterLifecycleRandom(
  options
) {
  return createSeededRandom(
    createCritterLifecycleSeed(
      options
    )
  );
}

/**
 * Normalise optional initial-render entropy for a critter lifecycle.
 *
 * Only lifecycle zero without an authoritative respawn seed may use local
 * entropy. Later or respawned lifecycles must remain governed by lifecycle and
 * respawn values so all clients agree on authoritative replacement state.
 *
 * @param {object} options - Lifecycle entropy values.
 * @param {number} options.lifecycle - Current lifecycle number.
 * @param {string|number|null} [options.respawnSeed=null]
 *   Authoritative respawn seed.
 * @param {string|number|null} [options.initialEntropySeed=null]
 *   Local initial-render entropy.
 * @returns {string|null} Normalised entropy seed or null.
 */
export function normaliseInitialLifecycleEntropySeed({
  lifecycle,
  respawnSeed = null,
  initialEntropySeed = null
}) {
  const validLifecycle =
    requireNonNegativeInteger(
      lifecycle,
      "critter lifecycle"
    );

  const validRespawnSeed =
    normaliseOptionalSeed(
      respawnSeed
    );

  if (
    validLifecycle !==
      0 ||
    validRespawnSeed !==
      null
  ) {
    return null;
  }

  return normaliseOptionalSeed(
    initialEntropySeed
  );
}

/**
 * Convert a supplied seed into a usable unsigned 32-bit value.
 *
 * Numeric seeds are converted directly. Other values are hashed.
 *
 * A zero seed is replaced because some generators can behave poorly when
 * initialised with an all-zero state.
 *
 * @param {number|string} seed - Seed value.
 * @returns {number} Non-zero unsigned 32-bit seed.
 */
function normaliseSeed(seed) {
  let numericSeed;

  if (
    typeof seed ===
      "number" &&
    Number.isFinite(
      seed
    )
  ) {
    numericSeed =
      Math.trunc(
        seed
      ) >>>
      0;
  } else {
    numericSeed =
      hashString(
        seed
      );
  }

  return numericSeed ===
    0
    ? 0x9E3779B9
    : numericSeed;
}

/**
 * Normalise a Scene identifier for inclusion in a deterministic seed.
 *
 * Existing initial-population behaviour permits a missing Scene ID, so the
 * same fallback remains supported here.
 *
 * @param {unknown} sceneId - Candidate Scene identifier.
 * @returns {string} Stable Scene seed component.
 */
function normaliseSceneSeedPart(
  sceneId
) {
  if (
    sceneId ===
      null ||
    sceneId ===
      undefined
  ) {
    return "no-scene";
  }

  if (
    typeof sceneId !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_ID} | Scene ID must be a string or null when creating a deterministic seed.`
    );
  }

  const trimmedSceneId =
    sceneId.trim();

  return trimmedSceneId.length >
    0
    ? trimmedSceneId
    : "no-scene";
}

/**
 * Require a non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable identifier label.
 * @returns {string} Trimmed identifier.
 */
function requireIdentifier(
  value,
  label
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid ${label} is required to create a deterministic seed.`
    );
  }

  const trimmedValue =
    value.trim();

  if (
    trimmedValue.length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid ${label} is required to create a deterministic seed.`
    );
  }

  return trimmedValue;
}

/**
 * Require a non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} label - Human-readable value label.
 * @returns {number} Valid non-negative integer.
 */
function requireNonNegativeInteger(
  value,
  label
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new TypeError(
      `${MODULE_ID} | A non-negative ${label} is required to create a deterministic seed.`
    );
  }

  return numericValue;
}

/**
 * Normalise an optional authoritative respawn seed.
 *
 * Numbers and strings are converted to a stable string representation. Null
 * and undefined represent the absence of an authoritative seed.
 *
 * @param {unknown} value - Candidate respawn seed.
 * @returns {string|null} Normalised seed or null.
 */
export function normaliseOptionalSeed(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    throw new TypeError(
      `${MODULE_ID} | Respawn seed must be a string, number, or null.`
    );
  }

  const seed =
    String(
      value
    ).trim();

  if (
    seed.length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_ID} | Respawn seed cannot be empty.`
    );
  }

  return seed;
}
