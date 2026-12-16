// Purpose: Define immutable trail endpoint, lifecycle, influence and tuning defaults.

/**
 * Generic trail endpoint kinds.
 *
 * These are ecological roles, not critter-specific behaviours. A critter type
 * may interpret a sink as "leave the visible Scene", "return to nest", "feed",
 * or any other behaviour appropriate to that type.
 */
export const TRAIL_ENDPOINT_KINDS =
  Object.freeze({
    SOURCE:
      "source",

    SINK:
      "sink"
  });

/**
 * Generic trail endpoint placement modes.
 *
 * OFF_SCENE endpoints are still represented by ordinary world coordinates. The
 * consuming critter behaviour decides whether to fade out, turn away, respawn,
 * or otherwise handle the endpoint.
 */
export const TRAIL_ENDPOINT_PLACEMENTS =
  Object.freeze({
    ON_SCENE:
      "on-scene",

    OFF_SCENE:
      "off-scene"
  });

/**
 * Generic trail lifecycle states.
 */
export const TRAIL_LIFECYCLE_STATES =
  Object.freeze({
    ACTIVE:
      "active",

    FADING:
      "fading",

    RETIRED:
      "retired"
  });

/**
 * Generic influence kinds used by trail scoring.
 *
 * Positive influences can represent future food, water, nests, warmth, or any
 * other attraction. Negative influences can represent future predators,
 * squashing, danger zones, repellents, or blocked areas.
 */
export const TRAIL_INFLUENCE_KINDS =
  Object.freeze({
    POSITIVE:
      "positive",

    NEGATIVE:
      "negative"
  });

/**
 * Default trail ecology tuning.
 *
 * These defaults are deliberately conservative. They make generated trails
 * stable by default while still allowing future systems to decay, retire, and
 * replace them over time.
 */
export const DEFAULT_TRAIL_ECOLOGY_OPTIONS =
  Object.freeze({
    initialStrength:
      1,

    minimumStrength:
      0,

    maximumStrength:
      10,

    decayPerSecond:
      0.0025,

    unusedDecayMultiplier:
      2,

    reinforcementAmount:
      0.05,

    fadeOutBelowStrength:
      0.15,

    retireBelowStrength:
      0.02,

    maximumAgeMs:
      30 * 60 * 1000,

    influenceRadiusPx:
      240,

    positiveInfluenceMultiplier:
      1,

    negativeInfluenceMultiplier:
      1,

    endpointScoreBonus:
      0.25,

    offSceneEndpointScoreBonus:
      0.15,

    recentUseWindowMs:
      30 * 1000,

    recentUseScoreBonus:
      0.2,

    maximumInfluenceAgeMs:
      5 * 60 * 1000,

    maximumDebugTypeSummaries:
      6,

    disturbanceRadiusPx:
      120,

    disturbanceStrengthLoss:
      0.35,

    disturbanceInfluenceRadiusPx:
      180,

    disturbanceInfluenceMagnitude:
      1,

    disturbanceInfluenceDurationMs:
      2 * 60 * 1000
  });
