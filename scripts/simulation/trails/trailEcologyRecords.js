// Purpose: Create ecological trail, endpoint and influence records with stable identifiers.

import {
  normaliseTrailEcologyOptions,
  resolveTimestamp,
  resolveNullableTimestamp,
  clampNumber,
  normaliseOptionalString,
  normaliseNonNegativeNumber,
  normaliseFiniteNumber,
  normalisePoint,
  normalisePositiveNumber,
  firstArray
} from "./trailEcologyValues.js";

import {
  TRAIL_ENDPOINT_KINDS,
  TRAIL_ENDPOINT_PLACEMENTS,
  DEFAULT_TRAIL_ECOLOGY_OPTIONS,
  TRAIL_INFLUENCE_KINDS,
  TRAIL_LIFECYCLE_STATES
} from "./trailEcologyConstants.js";

/**
 * Normalise one trail into a generic ecological trail object.
 *
 * Existing trail geometry is preserved where possible. Additional ecological
 * metadata is added without introducing critter-specific behaviour.
 *
 * @param {object} trail - Candidate trail.
 * @param {object} [options={}] - Normalisation options.
 * @returns {object|null} Ecological trail or null.
 */
export function createEcologicalTrail(
  trail,
  options = {}
) {
  if (
    !trail ||
    typeof trail !==
      "object"
  ) {
    return null;
  }

  const ecologyOptions =
    normaliseTrailEcologyOptions(
      options.options ??
      options
    );

  const currentTime =
    resolveTimestamp(
      options.currentTime,
      Date.now()
    );

  const points =
    normaliseTrailPoints(
      trail
    );

  if (
    points.length <
      2
  ) {
    return null;
  }

  const firstPoint =
    points[0];

  const lastPoint =
    points[points.length - 1];

  const sourceEndpoint =
    normaliseTrailEndpoint(
      trail.sourceEndpoint ??
      trail.source ??
      null,
      {
        fallbackKind:
          TRAIL_ENDPOINT_KINDS.SOURCE,
        fallbackPoint:
          firstPoint,
        fallbackPlacement:
          resolveEndpointPlacement(
            trail.offSceneSource ===
              true ||
            trail.sourceOffScene ===
              true
          )
      }
    );

  const sinkEndpoint =
    normaliseTrailEndpoint(
      trail.sinkEndpoint ??
      trail.sink ??
      null,
      {
        fallbackKind:
          TRAIL_ENDPOINT_KINDS.SINK,
        fallbackPoint:
          lastPoint,
        fallbackPlacement:
          resolveEndpointPlacement(
            trail.offSceneSink ===
              true ||
            trail.sinkOffScene ===
              true
          )
      }
    );

  const createdAt =
    resolveTimestamp(
      trail.createdAt,
      currentTime
    );

  const lastUsedAt =
    resolveNullableTimestamp(
      trail.lastUsedAt
    );

  const strength =
    clampNumber(
      trail.strength,
      ecologyOptions.minimumStrength,
      ecologyOptions.maximumStrength,
      ecologyOptions.initialStrength
    );

  const lifecycleState =
    normaliseTrailLifecycleState(
      trail.lifecycleState ??
      trail.state,
      strength,
      ecologyOptions
    );

  return {
    ...trail,

    id:
      normaliseOptionalString(
        trail.id
      ) ??
      createStableTrailId(
        points,
        createdAt
      ),

    points,

    sourceEndpoint,

    sinkEndpoint,

    strength,

    baseStrength:
      clampNumber(
        trail.baseStrength,
        ecologyOptions.minimumStrength,
        ecologyOptions.maximumStrength,
        strength
      ),

    lifecycleState,

    createdAt,

    updatedAt:
      resolveTimestamp(
        trail.updatedAt,
        currentTime
      ),

    lastUsedAt,

    expiresAt:
      resolveNullableTimestamp(
        trail.expiresAt
      ),

    decayPerSecond:
      normaliseNonNegativeNumber(
        trail.decayPerSecond,
        ecologyOptions.decayPerSecond
      ),

    positiveWeight:
      normaliseFiniteNumber(
        trail.positiveWeight,
        0
      ),

    negativeWeight:
      normaliseFiniteNumber(
        trail.negativeWeight,
        0
      ),

    metadata:
      trail.metadata &&
      typeof trail.metadata ===
        "object" &&
      !Array.isArray(
        trail.metadata
      )
        ? {
            ...trail.metadata
          }
        : {}
  };
}

/**
 * Create a generic trail endpoint.
 *
 * @param {object} options - Endpoint values.
 * @param {string} options.kind - Endpoint kind.
 * @param {number} options.x - World x.
 * @param {number} options.y - World y.
 * @param {string} [options.placement="on-scene"] - Placement mode.
 * @param {string|null} [options.label=null] - Optional debug label.
 * @returns {object|null} Trail endpoint or null.
 */
export function createTrailEndpoint({
  kind,
  x,
  y,
  placement = TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE,
  label = null
}) {
  return normaliseTrailEndpoint(
    {
      kind,
      x,
      y,
      placement,
      label
    },
    {
      fallbackKind:
        TRAIL_ENDPOINT_KINDS.SOURCE,
      fallbackPoint:
        null,
      fallbackPlacement:
        TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE
    }
  );
}

/**
 * Create a generic positive or negative trail influence.
 *
 * Influences are intentionally point-like and generic. Future systems can add
 * them from squashing, predators, resources, hazards, food, temperature, or
 * scripted scene effects without changing trail scoring code.
 *
 * @param {object} options - Influence values.
 * @returns {object|null} Trail influence or null.
 */
export function createTrailInfluence(
  options
) {
  if (
    !options ||
    typeof options !==
      "object"
  ) {
    return null;
  }

  const point =
    normalisePoint(
      options
    );

  if (!point) {
    return null;
  }

  const kind =
    normaliseInfluenceKind(
      options.kind
    );

  const createdAt =
    resolveTimestamp(
      options.createdAt,
      Date.now()
    );

  const radiusPx =
    normalisePositiveNumber(
      options.radiusPx,
      DEFAULT_TRAIL_ECOLOGY_OPTIONS.influenceRadiusPx
    );

  const magnitude =
    normaliseFiniteNumber(
      options.magnitude,
      1
    );

  return {
    id:
      normaliseOptionalString(
        options.id
      ) ??
      createStableInfluenceId({
        kind,
        point,
        createdAt
      }),

    kind,

    x:
      point.x,

    y:
      point.y,

    radiusPx,

    magnitude:
      Math.abs(
        magnitude
      ),

    createdAt,

    expiresAt:
      resolveNullableTimestamp(
        options.expiresAt
      ),

    source:
      normaliseOptionalString(
        options.source
      ),

    metadata:
      options.metadata &&
      typeof options.metadata ===
        "object" &&
      !Array.isArray(
        options.metadata
      )
        ? {
            ...options.metadata
          }
        : {}
  };
}

/**
 * Normalise points from every supported trail geometry shape.
 *
 * @param {object} trail - Candidate trail.
 * @returns {{x:number,y:number}[]} Normalised points.
 */
function normaliseTrailPoints(
  trail
) {
  const rawPoints =
    firstArray(
      trail?.points,
      trail?.samples,
      trail?.path,
      trail?.vertices
    );

  const points = [];

  for (
    const rawPoint of
    rawPoints
  ) {
    const point =
      normalisePoint(
        rawPoint
      );

    if (point) {
      points.push(
        point
      );
    }
  }

  return points;
}

/**
 * Normalise one trail endpoint.
 *
 * @param {object|null} endpoint - Candidate endpoint.
 * @param {object} options - Fallback options.
 * @returns {object|null} Normalised endpoint.
 */
function normaliseTrailEndpoint(
  endpoint,
  options
) {
  const fallbackPoint =
    normalisePoint(
      options.fallbackPoint
    );

  const point =
    normalisePoint(
      endpoint
    ) ??
    fallbackPoint;

  if (!point) {
    return null;
  }

  const kind =
    normaliseEndpointKind(
      endpoint?.kind,
      options.fallbackKind
    );

  const placement =
    normaliseEndpointPlacement(
      endpoint?.placement ??
      endpoint?.mode,
      options.fallbackPlacement
    );

  return {
    kind,

    placement,

    offScene:
      placement ===
        TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE,

    x:
      point.x,

    y:
      point.y,

    label:
      normaliseOptionalString(
        endpoint?.label
      )
  };
}

/**
 * Resolve endpoint placement from a boolean off-scene value.
 *
 * @param {boolean} offScene - Whether endpoint is off scene.
 * @returns {string} Endpoint placement.
 */
function resolveEndpointPlacement(
  offScene
) {
  return offScene ===
    true
    ? TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE
    : TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE;
}

/**
 * Normalise one endpoint kind.
 *
 * @param {unknown} value - Candidate kind.
 * @param {string} fallback - Fallback kind.
 * @returns {string} Endpoint kind.
 */
function normaliseEndpointKind(
  value,
  fallback
) {
  const normalisedValue =
    normaliseOptionalString(
      value
    );

  if (
    normalisedValue ===
      TRAIL_ENDPOINT_KINDS.SOURCE ||
    normalisedValue ===
      TRAIL_ENDPOINT_KINDS.SINK
  ) {
    return normalisedValue;
  }

  return fallback ===
    TRAIL_ENDPOINT_KINDS.SINK
    ? TRAIL_ENDPOINT_KINDS.SINK
    : TRAIL_ENDPOINT_KINDS.SOURCE;
}

/**
 * Normalise one endpoint placement.
 *
 * @param {unknown} value - Candidate placement.
 * @param {string} fallback - Fallback placement.
 * @returns {string} Endpoint placement.
 */
function normaliseEndpointPlacement(
  value,
  fallback
) {
  const normalisedValue =
    normaliseOptionalString(
      value
    );

  if (
    normalisedValue ===
      TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE ||
    normalisedValue ===
      TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE
  ) {
    return normalisedValue;
  }

  return fallback ===
    TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE
    ? TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE
    : TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE;
}

/**
 * Normalise one influence kind.
 *
 * @param {unknown} value - Candidate kind.
 * @returns {string} Influence kind.
 */
function normaliseInfluenceKind(
  value
) {
  const normalisedValue =
    normaliseOptionalString(
      value
    );

  return normalisedValue ===
    TRAIL_INFLUENCE_KINDS.NEGATIVE
    ? TRAIL_INFLUENCE_KINDS.NEGATIVE
    : TRAIL_INFLUENCE_KINDS.POSITIVE;
}

/**
 * Normalise one lifecycle state.
 *
 * @param {unknown} value - Candidate lifecycle state.
 * @param {number} strength - Trail strength.
 * @param {object} options - Ecology options.
 * @returns {string} Trail lifecycle state.
 */
function normaliseTrailLifecycleState(
  value,
  strength,
  options
) {
  const normalisedValue =
    normaliseOptionalString(
      value
    );

  if (
    normalisedValue ===
      TRAIL_LIFECYCLE_STATES.RETIRED
  ) {
    return TRAIL_LIFECYCLE_STATES.RETIRED;
  }

  if (
    normalisedValue ===
      TRAIL_LIFECYCLE_STATES.FADING ||
    strength <=
      options.fadeOutBelowStrength
  ) {
    return TRAIL_LIFECYCLE_STATES.FADING;
  }

  return TRAIL_LIFECYCLE_STATES.ACTIVE;
}

/**
 * Create a deterministic-enough id from trail geometry and creation time.
 *
 * @param {readonly object[]} points - Trail points.
 * @param {number} createdAt - Creation timestamp.
 * @returns {string} Trail id.
 */
function createStableTrailId(
  points,
  createdAt
) {
  const firstPoint =
    points[0];

  const lastPoint =
    points[
      points.length -
        1
    ];

  return [
    "trail",
    Math.round(
      firstPoint.x
    ),
    Math.round(
      firstPoint.y
    ),
    Math.round(
      lastPoint.x
    ),
    Math.round(
      lastPoint.y
    ),
    Math.round(
      createdAt
    )
  ].join(
    "-"
  );
}

/**
 * Create a deterministic-enough id for one influence.
 *
 * @param {object} options - Influence id values.
 * @returns {string} Influence id.
 */
function createStableInfluenceId({
  kind,
  point,
  createdAt
}) {
  return [
    "influence",
    kind,
    Math.round(
      point.x
    ),
    Math.round(
      point.y
    ),
    Math.round(
      createdAt
    )
  ].join(
    "-"
  );
}
