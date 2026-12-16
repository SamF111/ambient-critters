// Purpose: Create and validate runtime-owned ecology state, add records and summarize diagnostics.

import {
  resolveTimestamp,
  resolveNullableTimestamp,
  normaliseTrailEcologyOptions,
  normaliseNonNegativeInteger
} from "./trailEcologyValues.js";

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  createEcologicalTrail,
  createTrailInfluence
} from "./trailEcologyRecords.js";

import {
  TRAIL_LIFECYCLE_STATES,
  TRAIL_INFLUENCE_KINDS
} from "./trailEcologyConstants.js";

/**
 * Create an empty trail ecology state container.
 *
 * The returned object is plain mutable module state. It is designed to be
 * stored on runtime.trailEcology or passed around by behaviour code. It does
 * not contain PIXI objects, Foundry documents, ant-specific state, or any
 * visual-only sprite data.
 *
 * @param {object} [options={}] - Optional ecology state overrides.
 * @returns {object} Mutable trail ecology state.
 */
export function createTrailEcologyState(
  options = {}
) {
  return {
    revision:
      0,

    trails:
      [],

    influences:
      [],

    createdAt:
      resolveTimestamp(
        options.createdAt,
        Date.now()
      ),

    lastUpdatedAt:
      resolveNullableTimestamp(
        options.lastUpdatedAt
      ),

    options:
      normaliseTrailEcologyOptions(
        options.options ??
        options
      )
  };
}

/**
 * Create a trail ecology state from an existing procedural trail list.
 *
 * @param {readonly object[]} trails - Existing trail-like objects.
 * @param {object} [options={}] - Optional ecology state overrides.
 * @returns {object} Mutable trail ecology state.
 */
export function createTrailEcologyStateFromTrails(
  trails,
  options = {}
) {
  const state =
    createTrailEcologyState(
      options
    );

  state.trails =
    normaliseTrailCollection(
      trails,
      state.options,
      {
        currentTime:
          resolveTimestamp(
            options.currentTime,
            Date.now()
          )
      }
    );

  incrementTrailEcologyRevision(
    state
  );

  return state;
}

/**
 * Ensure a runtime has a usable generic trail ecology state.
 *
 * This helper uses its supplied runtime, keeping ecology simulation independent
 * of singleton lookup and letting callers decide where the state is stored.
 *
 * @param {object} runtime - Ambient Critters runtime-like object.
 * @param {object} [options={}] - Optional initialisation values.
 * @returns {object} Mutable trail ecology state.
 */
export function ensureTrailEcologyState(
  runtime,
  options = {}
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A runtime object is required for trail ecology.`
    );
  }

  if (
    !runtime.trailEcology ||
    typeof runtime.trailEcology !==
      "object"
  ) {
    runtime.trailEcology =
      createTrailEcologyStateFromTrails(
        Array.isArray(
          runtime.trails
        )
          ? runtime.trails
          : [],
        options
      );
  }

  return runtime.trailEcology;
}

/**
 * Add one trail to a trail ecology state.
 *
 * @param {object} state - Trail ecology state.
 * @param {object} trail - Trail-like object.
 * @param {object} [options={}] - Addition options.
 * @returns {object|null} Added trail or null.
 */
export function addTrailToEcologyState(
  state,
  trail,
  options = {}
) {
  validateTrailEcologyState(
    state
  );

  const ecologicalTrail =
    createEcologicalTrail(
      trail,
      {
        ...options,
        options:
          state.options
      }
    );

  if (!ecologicalTrail) {
    return null;
  }

  state.trails.push(
    ecologicalTrail
  );

  incrementTrailEcologyRevision(
    state
  );

  return ecologicalTrail;
}

/**
 * Add one generic influence to a trail ecology state.
 *
 * @param {object} state - Trail ecology state.
 * @param {object} influence - Influence-like object.
 * @returns {object|null} Added influence or null.
 */
export function addTrailInfluenceToEcologyState(
  state,
  influence
) {
  validateTrailEcologyState(
    state
  );

  const ecologicalInfluence =
    createTrailInfluence(
      influence
    );

  if (!ecologicalInfluence) {
    return null;
  }

  state.influences.push(
    ecologicalInfluence
  );

  incrementTrailEcologyRevision(
    state
  );

  return ecologicalInfluence;
}

/**
 * Create a debug-friendly summary of trail ecology state.
 *
 * @param {object} state - Trail ecology state.
 * @returns {Readonly<object>} Summary object.
 */
export function createTrailEcologyDebugSummary(
  state
) {
  if (
    !state ||
    typeof state !==
      "object"
  ) {
    return Object.freeze({
      trailCount:
        0,
      activeTrailCount:
        0,
      fadingTrailCount:
        0,
      retiredTrailCount:
        0,
      influenceCount:
        0,
      positiveInfluenceCount:
        0,
      negativeInfluenceCount:
        0,
      revision:
        0
    });
  }

  const trails =
    Array.isArray(
      state.trails
    )
      ? state.trails
      : [];

  const influences =
    Array.isArray(
      state.influences
    )
      ? state.influences
      : [];

  return Object.freeze({
    trailCount:
      trails.length,

    activeTrailCount:
      trails.filter(
        (
          trail
        ) =>
          trail?.lifecycleState ===
            TRAIL_LIFECYCLE_STATES.ACTIVE
      ).length,

    fadingTrailCount:
      trails.filter(
        (
          trail
        ) =>
          trail?.lifecycleState ===
            TRAIL_LIFECYCLE_STATES.FADING
      ).length,

    retiredTrailCount:
      trails.filter(
        (
          trail
        ) =>
          trail?.lifecycleState ===
            TRAIL_LIFECYCLE_STATES.RETIRED
      ).length,

    influenceCount:
      influences.length,

    positiveInfluenceCount:
      influences.filter(
        (
          influence
        ) =>
          influence?.kind ===
            TRAIL_INFLUENCE_KINDS.POSITIVE
      ).length,

    negativeInfluenceCount:
      influences.filter(
        (
          influence
        ) =>
          influence?.kind ===
            TRAIL_INFLUENCE_KINDS.NEGATIVE
      ).length,

    revision:
      normaliseNonNegativeInteger(
        state.revision,
        0
      )
  });
}

/**
 * Normalise a complete collection of trails.
 *
 * @param {readonly object[]} trails - Candidate trail list.
 * @param {object} options - Ecology options.
 * @param {object} context - Normalisation context.
 * @returns {object[]} Normalised ecological trails.
 */
function normaliseTrailCollection(
  trails,
  options,
  context
) {
  if (
    !Array.isArray(
      trails
    )
  ) {
    return [];
  }

  const normalisedTrails = [];

  for (
    const trail of
    trails
  ) {
    const ecologicalTrail =
      createEcologicalTrail(
        trail,
        {
          options,
          currentTime:
            context.currentTime
        }
      );

    if (ecologicalTrail) {
      normalisedTrails.push(
        ecologicalTrail
      );
    }
  }

  return normalisedTrails;
}

/**
 * Validate one ecology state.
 *
 * @param {object} state - Candidate state.
 */
export function validateTrailEcologyState(
  state
) {
  if (
    !state ||
    typeof state !==
      "object" ||
    !Array.isArray(
      state.trails
    ) ||
    !Array.isArray(
      state.influences
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid trail ecology state is required.`
    );
  }

  if (
    !state.options ||
    typeof state.options !==
      "object"
  ) {
    state.options =
      normaliseTrailEcologyOptions();
  }

  if (
    !Number.isInteger(
      state.revision
    ) ||
    state.revision <
      0
  ) {
    state.revision =
      0;
  }
}

/**
 * Increment one ecology state revision.
 *
 * @param {object} state - Trail ecology state.
 * @returns {number} New revision.
 */
export function incrementTrailEcologyRevision(
  state
) {
  state.revision =
    normaliseNonNegativeInteger(
      state.revision,
      0
    ) +
    1;

  return state.revision;
}
