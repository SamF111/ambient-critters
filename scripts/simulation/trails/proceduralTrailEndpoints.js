// scripts/simulation/trails/proceduralTrailEndpoints.js
// Purpose: Resolve endpoint placement, ecological options, margins, and curve variation.

import {
  DEFAULT_TRAIL_ECOLOGY_OPTIONS,
  TRAIL_ENDPOINT_PLACEMENTS
} from "./trailEcology.js";

import {
  shouldAllowOffSceneTrailEndpoints
} from "./proceduralTrailRegionSampling.js";

import {
  isPointInsideBounds,
  resolveNonNegativeNumber,
  resolveNonNegativeInteger,
  resolveBoolean,
  resolvePositiveNumber,
  resolveFiniteNumber,
  clamp
} from "./proceduralTrailValues.js";

import {
  DEFAULT_MARGIN_RATIO,
  DEFAULT_CURVE_VARIATION_RATIO,
  DEFAULT_OFF_SCENE_ENDPOINTS,
  DEFAULT_OFF_SCENE_ENDPOINT_MARGIN_RATIO,
  DEFAULT_MINIMUM_OFF_SCENE_ENDPOINT_MARGIN_PX
} from "./proceduralTrailDefaults.js";

/**
 * Create context for ordinary procedural trail endpoints.
 *
 * Off-scene endpoints make a generated trail act like a route entering and
 * leaving the visible Scene rather than an abstract line that abruptly reverses
 * at its end. Consuming critter behaviour is still responsible for deciding
 * what happens when an endpoint is reached.
 *
 * @param {object} options - Endpoint context values.
 * @returns {object} Endpoint generation context.
 */
export function createTrailEndpointGenerationContext({
  bounds,
  preset = {},
  generationOptions = {},
  regionConstraint = null
}) {
  const source =
    {
      ...(preset &&
        typeof preset ===
          "object"
        ? preset
        : {}),

      ...(generationOptions &&
        typeof generationOptions ===
          "object"
        ? generationOptions
        : {})
    };

  const offSceneEndpoints =
    resolveBoolean(
      source.trailOffSceneEndpoints,
      DEFAULT_OFF_SCENE_ENDPOINTS
    ) &&
    shouldAllowOffSceneTrailEndpoints(
      regionConstraint
    );

  const offSceneMarginPx =
    resolveOffSceneEndpointMargin(
      bounds,
      source.trailOffSceneEndpointMarginPx
    );

  return {
    offSceneEndpoints,

    offSceneMarginPx
  };
}

/**
 * Create trail ecology option values from preset-like configuration.
 *
 * @param {object} source - Preset or direct generation options.
 * @returns {object} Trail ecology options.
 */
export function createTrailEcologyOptions(
  source = {}
) {
  const candidate =
    source &&
    typeof source ===
      "object"
      ? source
      : {};

  return {
    initialStrength:
      resolvePositiveNumber(
        candidate.trailInitialStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.initialStrength
      ),

    minimumStrength:
      resolveNonNegativeNumber(
        candidate.trailMinimumStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.minimumStrength
      ),

    maximumStrength:
      resolvePositiveNumber(
        candidate.trailMaximumStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumStrength
      ),

    decayPerSecond:
      resolveNonNegativeNumber(
        candidate.trailDecayPerSecond,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.decayPerSecond
      ),

    unusedDecayMultiplier:
      resolvePositiveNumber(
        candidate.trailUnusedDecayMultiplier,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.unusedDecayMultiplier
      ),

    reinforcementAmount:
      resolveNonNegativeNumber(
        candidate.trailReinforcementAmount,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.reinforcementAmount
      ),

    fadeOutBelowStrength:
      resolveNonNegativeNumber(
        candidate.trailFadeOutBelowStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.fadeOutBelowStrength
      ),

    retireBelowStrength:
      resolveNonNegativeNumber(
        candidate.trailRetireBelowStrength,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.retireBelowStrength
      ),

    maximumAgeMs:
      resolvePositiveNumber(
        candidate.trailMaximumAgeMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumAgeMs
      ),

    influenceRadiusPx:
      resolvePositiveNumber(
        candidate.trailInfluenceRadiusPx,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.influenceRadiusPx
      ),

    positiveInfluenceMultiplier:
      resolveFiniteNumber(
        candidate.trailPositiveInfluenceMultiplier,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.positiveInfluenceMultiplier
      ),

    negativeInfluenceMultiplier:
      resolveFiniteNumber(
        candidate.trailNegativeInfluenceMultiplier,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.negativeInfluenceMultiplier
      ),

    endpointScoreBonus:
      resolveFiniteNumber(
        candidate.trailEndpointScoreBonus,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.endpointScoreBonus
      ),

    offSceneEndpointScoreBonus:
      resolveFiniteNumber(
        candidate.trailOffSceneEndpointScoreBonus,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.offSceneEndpointScoreBonus
      ),

    recentUseWindowMs:
      resolvePositiveNumber(
        candidate.trailRecentUseWindowMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.recentUseWindowMs
      ),

    recentUseScoreBonus:
      resolveFiniteNumber(
        candidate.trailRecentUseScoreBonus,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.recentUseScoreBonus
      ),

    maximumInfluenceAgeMs:
      resolvePositiveNumber(
        candidate.trailMaximumInfluenceAgeMs,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumInfluenceAgeMs
      ),

    maximumDebugTypeSummaries:
      resolveNonNegativeInteger(
        candidate.trailMaximumDebugTypeSummaries,
        DEFAULT_TRAIL_ECOLOGY_OPTIONS.maximumDebugTypeSummaries
      )
  };
}

/**
 * Resolve one ordinary procedural trail endpoint point.
 *
 * @param {object} options - Endpoint options.
 * @returns {object} Endpoint point.
 */
export function createProceduralTrailEndpointPoint({
  bounds,
  axis,
  side,
  crossAxisValue,
  fallbackX,
  fallbackY,
  offSceneEndpointContext
}) {
  if (
    offSceneEndpointContext?.offSceneEndpoints !==
      true
  ) {
    return {
      x:
        fallbackX,

      y:
        fallbackY
    };
  }

  const marginPx =
    offSceneEndpointContext.offSceneMarginPx;

  if (
    axis ===
      "horizontal"
  ) {
    return {
      x:
        side ===
          "start"
          ? bounds.left -
            marginPx
          : bounds.right +
            marginPx,

      y:
        crossAxisValue
    };
  }

  return {
    x:
      crossAxisValue,

    y:
      side ===
        "start"
        ? bounds.top -
          marginPx
        : bounds.bottom +
          marginPx
  };
}

/**
 * Resolve whether an endpoint is inside or outside normal Scene bounds.
 *
 * @param {object} point - Endpoint point.
 * @param {object} bounds - Normalised Scene bounds.
 * @returns {string} Endpoint placement.
 */
export function resolveTrailEndpointPlacementForPoint(
  point,
  bounds
) {
  return isPointInsideBounds(
    point,
    bounds
  )
    ? TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE
    : TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE;
}

/**
 * Resolve off-scene endpoint margin.
 *
 * @param {object} bounds - Normalised bounds.
 * @param {unknown} configuredMarginPx - Configured off-scene margin.
 * @returns {number} Margin in pixels.
 */
function resolveOffSceneEndpointMargin(
  bounds,
  configuredMarginPx
) {
  const configuredValue =
    Number(
      configuredMarginPx
    );

  if (
    Number.isFinite(
      configuredValue
    ) &&
    configuredValue >=
      0
  ) {
    return configuredValue;
  }

  return Math.max(
    DEFAULT_MINIMUM_OFF_SCENE_ENDPOINT_MARGIN_PX,
    Math.min(
      bounds.width,
      bounds.height
    ) *
      DEFAULT_OFF_SCENE_ENDPOINT_MARGIN_RATIO
  );
}

/**
 * Resolve the safe inset used by generated trail endpoints.
 *
 * @param {object} bounds - Normalised bounds.
 * @param {unknown} configuredMarginPx - Preset margin.
 * @returns {number} Safe trail margin.
 */
export function resolveTrailMargin(
  bounds,
  configuredMarginPx
) {
  const maximumMarginPx =
    Math.min(
      bounds.width,
      bounds.height
    ) /
    4;

  const numericMarginPx =
    Number(
      configuredMarginPx
    );

  const candidateMarginPx =
    Number.isFinite(
      numericMarginPx
    )
      ? numericMarginPx
      : Math.min(
          bounds.width,
          bounds.height
        ) *
        DEFAULT_MARGIN_RATIO;

  return clamp(
    candidateMarginPx,
    0,
    maximumMarginPx
  );
}

/**
 * Resolve the maximum perpendicular variation of generated curves.
 *
 * @param {object} bounds - Normalised bounds.
 * @param {unknown} configuredVariationPx - Preset variation.
 * @returns {number} Safe curve variation.
 */
export function resolveCurveVariation(
  bounds,
  configuredVariationPx
) {
  const numericVariationPx =
    Number(
      configuredVariationPx
    );

  if (
    Number.isFinite(
      numericVariationPx
    )
  ) {
    return Math.max(
      0,
      numericVariationPx
    );
  }

  return (
    Math.min(
      bounds.width,
      bounds.height
    ) *
    DEFAULT_CURVE_VARIATION_RATIO
  );
}
