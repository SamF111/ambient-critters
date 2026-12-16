// scripts/rendering/renderer/trails/trailEcologyStateConfiguration.js

/**
 * Purpose
 *
 * This renderer helper builds the stable inputs used to create or reuse trail
 * ecology state. It owns cache signatures and preset-to-ecology option mapping
 * so trail state initialisation does not need to understand every trail preset
 * field or geometry signature component.
 */

import {
  resolveFiniteNumber
} from "../support/rendererNumberUtils.js";

/**
 * Create a stable cache signature for the generic trail ecology state.
 *
 * @param {object} options - Signature options.
 * @returns {string} Stable trail ecology signature.
 */
export function createTrailEcologySignature({
  runtime,
  preset,
  trails
}) {
  return [
    runtime.sceneId ??
      "scene",
    preset.id ??
      "preset",
    runtime.trailWallRevision ??
      "wall-revision",
    runtime.trailWallSignature ??
      "wall-signature",
    runtime.trailSceneRectKey ??
      "scene-rect",
    createTrailGeometrySignature(
      trails
    )
  ].join(
    "|"
  );
}

/**
 * Create generic trail ecology options from preset fields.
 *
 * These aliases mirror the trail generation options consumed by trails.js. The
 * renderer only passes them into trailEcology.js during initial state creation.
 *
 * @param {object} preset - Active preset.
 * @returns {object} Trail ecology options.
 */
export function createTrailEcologyOptionsFromPreset(
  preset
) {
  const source =
    preset &&
    typeof preset ===
      "object"
      ? preset
      : {};

  return {
    initialStrength:
      source.trailInitialStrength,

    minimumStrength:
      source.trailMinimumStrength,

    maximumStrength:
      source.trailMaximumStrength,

    decayPerSecond:
      source.trailDecayPerSecond,

    unusedDecayMultiplier:
      source.trailUnusedDecayMultiplier,

    reinforcementAmount:
      source.trailReinforcementAmount,

    fadeOutBelowStrength:
      source.trailFadeOutBelowStrength,

    retireBelowStrength:
      source.trailRetireBelowStrength,

    maximumAgeMs:
      source.trailMaximumAgeMs,

    influenceRadiusPx:
      source.trailInfluenceRadiusPx,

    positiveInfluenceMultiplier:
      source.trailPositiveInfluenceMultiplier,

    negativeInfluenceMultiplier:
      source.trailNegativeInfluenceMultiplier,

    endpointScoreBonus:
      source.trailEndpointScoreBonus,

    offSceneEndpointScoreBonus:
      source.trailOffSceneEndpointScoreBonus,

    recentUseWindowMs:
      source.trailRecentUseWindowMs,

    recentUseScoreBonus:
      source.trailRecentUseScoreBonus,

    maximumInfluenceAgeMs:
      source.trailMaximumInfluenceAgeMs,

    maximumDebugTypeSummaries:
      source.trailMaximumDebugTypeSummaries
  };
}

/**
 * Create a stable signature for generated trail geometry.
 *
 * @param {object[]} trails - Generated trails.
 * @returns {string} Trail geometry signature.
 */
function createTrailGeometrySignature(
  trails
) {
  if (
    !Array.isArray(
      trails
    ) ||
    trails.length ===
      0
  ) {
    return "none";
  }

  return trails
    .map(
      (
        trail
      ) =>
        [
          trail?.id ??
            "",
          resolveFiniteNumber(
            trail?.totalLengthPx,
            0
          ),
          trail?.sourceEndpoint?.placement ??
            "",
          trail?.sinkEndpoint?.placement ??
            "",
          trail?.points?.length ??
            0
        ].join(
          ","
        )
    )
    .sort()
    .join(
      ";"
    );
}
