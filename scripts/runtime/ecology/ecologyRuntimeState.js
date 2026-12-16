// scripts/runtime/ecology/ecologyRuntimeState.js

import {
  normaliseEcologyNodeCollection,
  createEcologyNodeCollectionSummary
} from "../../simulation/ecology/ecologyNodes.js";

import {
  CRITTER_NATURAL_FOOD_SOURCE_MODES,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_CONFIGURATION,
  CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS
} from "../../module/moduleConstants.js";

// Only factory-owned, ordinary mutable state may be refreshed in place.
// Foreign or externally constrained input still receives a normalized copy.
const ownedNaturalFoodSourceStates = new WeakSet();

/**
 * Purpose
 *
 * This module owns the plain mutable runtime state shape for generic invisible
 * ecology. The state stores serialisable ecology nodes and diagnostics only; it
 * never stores Foundry documents, PIXI objects, Token references, Wall
 * references, Scene references, or species-specific behaviour state.
 */

/**
 * Create an empty generic ecology runtime state.
 *
 * @param {object} [options={}] - State overrides.
 * @returns {object} Mutable ecology runtime state.
 */
export function createEcologyRuntimeState(
  options = {}
) {
  const currentTime =
    normaliseTimestamp(
      options.createdAt,
      Date.now()
    );

  const nodes =
    Array.from(
      normaliseEcologyNodeCollection(
        options.nodes
      )
    );

  return {
    revision:
      normaliseNonNegativeInteger(
        options.revision
      ),

    nodes,

    createdAt:
      currentTime,

    updatedAt:
      normaliseNullableTimestamp(
        options.updatedAt
      ),

    debugSnapshot:
      options.debugSnapshot &&
      typeof options.debugSnapshot ===
        "object" &&
      !Array.isArray(
        options.debugSnapshot
      )
        ? options.debugSnapshot
        : null,

    naturalFoodSources:
      createNaturalFoodSourceRuntimeState(
        options.naturalFoodSources
      ),

    summary:
      createEcologyNodeCollectionSummary(
        nodes,
        currentTime
      )
  };
}

/**
 * Ensure an object has a usable ecology runtime state.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {object} Mutable ecology runtime state.
 */
export function ensureEcologyRuntimeState(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      "Ambient Critters | A runtime object is required for ecology state."
    );
  }

  if (
    !runtime.ecology ||
    typeof runtime.ecology !==
      "object" ||
    Array.isArray(
      runtime.ecology
    )
  ) {
    runtime.ecology =
      createEcologyRuntimeState();
  }

  if (
    !Array.isArray(
      runtime.ecology.nodes
    )
  ) {
    runtime.ecology.nodes = [];
  }

  if (
    !Number.isInteger(
      runtime.ecology.revision
    ) ||
    runtime.ecology.revision <
      0
  ) {
    runtime.ecology.revision = 0;
  }

  runtime.ecology.naturalFoodSources =
    ensureNaturalFoodSourceRuntimeState(
      runtime.ecology.naturalFoodSources
    );

  return runtime.ecology;
}

/**
 * Rebuild derived ecology diagnostics on a state object.
 *
 * @param {object} state - Ecology runtime state.
 * @param {number|null} [currentTime=null] - Timestamp.
 * @returns {object} Updated state.
 */
export function refreshEcologyRuntimeSummary(
  state,
  currentTime = null
) {
  validateEcologyRuntimeState(
    state
  );

  const now =
    normaliseTimestamp(
      currentTime,
      Date.now()
    );

  state.summary =
    createEcologyNodeCollectionSummary(
      state.nodes,
      now
    );

  state.updatedAt =
    now;

  return state;
}

/**
 * Increment the ecology revision and refresh the summary.
 *
 * @param {object} state - Ecology runtime state.
 * @param {number|null} [currentTime=null] - Timestamp.
 * @returns {number} New revision.
 */
export function incrementEcologyRuntimeRevision(
  state,
  currentTime = null
) {
  validateEcologyRuntimeState(
    state
  );

  state.revision =
    normaliseNonNegativeInteger(
      state.revision
    ) +
    1;

  refreshEcologyRuntimeSummary(
    state,
    currentTime
  );

  return state.revision;
}

/**
 * Validate the runtime ecology state shape.
 *
 * @param {object} state - Candidate state.
 */
export function validateEcologyRuntimeState(
  state
) {
  if (
    !state ||
    typeof state !==
      "object" ||
    Array.isArray(
      state
    )
  ) {
    throw new TypeError(
      "Ambient Critters | Ecology runtime state must be an object."
    );
  }

  if (
    !Array.isArray(
      state.nodes
    )
  ) {
    throw new TypeError(
      "Ambient Critters | Ecology runtime state nodes must be an array."
    );
  }
}

/**
 * Create or normalise the natural temporary food-source runtime state.
 *
 * @param {object} [options={}] - Candidate generator state/configuration.
 * @returns {object} Mutable natural food-source state.
 */
export function createNaturalFoodSourceRuntimeState(
  options = {}
) {
  const candidate =
    options &&
    typeof options ===
      "object" &&
    !Array.isArray(
      options
    )
      ? options
      : {};

  const defaults =
    DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_CONFIGURATION;

  const state = {
    enabled:
      candidate.enabled ===
        true,

    mode:
      normaliseNaturalFoodSourceMode(
        candidate.mode,
        defaults.mode
      ),

    revision:
      normaliseNonNegativeInteger(
        candidate.revision
      ),

    maximumActiveNodes:
      normalisePositiveInteger(
        candidate.maxActiveNodes ??
        candidate.maximumNodes ??
        candidate.maxNodes ??
        candidate.maximumActiveNodes,
        defaults.maximumActiveNodes
      ),

    densitySourceCount:
      normaliseNonNegativeInteger(
        candidate.densitySourceCount ??
        candidate.densityCount ??
        candidate.renderedAntCount ??
        candidate.antCount
      ),

    spawnArea:
      normaliseNaturalFoodSpawnArea(
        candidate.spawnArea,
        defaults.spawnArea
      ),

    spawnIntervalRangeMs:
      normalisePositiveRange(
        candidate.spawnIntervalMs ??
        candidate.spawnIntervalRangeMs,
        defaults.spawnIntervalRangeMs
      ),

    lifetimeRangeMs:
      normalisePositiveRange(
        candidate.lifetimeMs ??
        candidate.durationMs ??
        candidate.durationRangeMs ??
        candidate.lifetimeRangeMs,
        defaults.lifetimeRangeMs
      ),

    radiusRangePx:
      normalisePositiveRange(
        candidate.radiusPx ??
        candidate.radiusRangePx,
        defaults.radiusRangePx
      ),

    strengthRange:
      normalisePositiveRange(
        candidate.strength ??
        candidate.strengthRange,
        defaults.strengthRange
      ),

    foodHealthRange:
      normalisePositiveRange(
        candidate.foodHealth ??
        candidate.foodMaxHealth ??
        candidate.maxHealth ??
        candidate.foodHealthRange,
        defaults.foodHealthRange
      ),

    depletionRadiusPx:
      normalisePositiveFiniteNumber(
        candidate.depletionRadiusPx ??
        candidate.feedingRadiusPx ??
        candidate.consumeRadiusPx,
        defaults.depletionRadiusPx
      ),

    depletionPerAntPerSecond:
      normalisePositiveFiniteNumber(
        candidate.depletionPerAntPerSecond ??
        candidate.foodDepletionPerAntPerSecond ??
        candidate.depletionRatePerAntPerSecond ??
        candidate.depletionRate,
        defaults.depletionPerAntPerSecond
      ),

    label:
      normaliseOptionalString(
        candidate.label
      ) ??
      defaults.label,

    sourceId:
      normaliseOptionalString(
        candidate.sourceId
      ) ??
      defaults.sourceId,

    configurationSource:
      normaliseOptionalString(
        candidate.configurationSource
      ) ??
      defaults.configurationSource,

    configurationSignature:
      normaliseOptionalString(
        candidate.configurationSignature
      ) ??
      defaults.configurationSignature,

    populationIds:
      normaliseStringArray(
        candidate.populationIds,
        defaults.populationIds
      ),

    typeIds:
      normaliseStringArray(
        candidate.typeIds,
        defaults.typeIds
      ),

    lastUpdateAt:
      normaliseNullableTimestamp(
        candidate.lastUpdateAt
      ),

    lastDepletionAt:
      normaliseNullableTimestamp(
        candidate.lastDepletionAt
      ),

    lastSpawnAt:
      normaliseNullableTimestamp(
        candidate.lastSpawnAt
      ),

    nextSpawnAt:
      normaliseNullableTimestamp(
        candidate.nextSpawnAt
      ),

    spawnedCount:
      normaliseNonNegativeInteger(
        candidate.spawnedCount
      )
  };

  ownedNaturalFoodSourceStates.add(state);
  return state;
}

function ensureNaturalFoodSourceRuntimeState(candidate) {
  const normalized = createNaturalFoodSourceRuntimeState(candidate);
  const keys = Reflect.ownKeys(normalized);
  const canRefreshInPlace = ownedNaturalFoodSourceStates.has(candidate) &&
    Object.getPrototypeOf(candidate) === Object.prototype &&
    Object.isExtensible(candidate) && Reflect.ownKeys(candidate).length === keys.length &&
    keys.every(key => {
      const descriptor = Object.getOwnPropertyDescriptor(candidate, key);
      return descriptor?.writable === true && descriptor.enumerable === true;
    });

  // Nested service reads must not detach a caller's pending schedule updates.
  return canRefreshInPlace ? Object.assign(candidate, normalized) : normalized;
}

function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}




function normaliseTimestamp(
  value,
  fallback
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

function normaliseNullableTimestamp(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}

function normalisePositiveInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return fallback;
}

function normalisePositiveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return fallback;
}

function normalisePositiveRange(
  value,
  fallback
) {
  const source =
    Array.isArray(
      value
    ) &&
    value.length ===
      2
      ? value
      : Number.isFinite(
          Number(
            value
          )
        ) &&
        Number(
          value
        ) >
          0
        ? [
            Number(
              value
            ),
            Number(
              value
            )
          ]
        : fallback;

  const first =
    Number(
      source[0]
    );

  const second =
    Number(
      source[1]
    );

  if (
    !Number.isFinite(
      first
    ) ||
    !Number.isFinite(
      second
    ) ||
    first <=
      0 ||
    second <=
      0
  ) {
    return Object.freeze([
      fallback[0],
      fallback[1]
    ]);
  }

  return Object.freeze([
    Math.min(
      first,
      second
    ),
    Math.max(
      first,
      second
    )
  ]);
}

function normaliseNaturalFoodSourceMode(
  value,
  fallback
) {
  const text =
    normaliseOptionalString(
      value
    );

  return Object.values(
    CRITTER_NATURAL_FOOD_SOURCE_MODES
  ).includes(
    text
  )
    ? text
    : fallback;
}

function normaliseStringArray(
  value,
  fallback = []
) {
  const source =
    Array.isArray(
      value
    )
      ? value
      : Array.isArray(
          fallback
        )
        ? fallback
        : [];

  const values =
    source
      .map(
        normaliseOptionalString
      )
      .filter(
        Boolean
      );

  return Object.freeze(
    Array.from(
      new Set(
        values
      )
    )
  );
}

function normaliseNaturalFoodSpawnArea(
  value,
  fallback
) {
  const text =
    normaliseOptionalString(
      value
    );

  return Object.values(
    CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS
  ).includes(
    text
  )
    ? text
    : fallback;
}

function normaliseOptionalString(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

