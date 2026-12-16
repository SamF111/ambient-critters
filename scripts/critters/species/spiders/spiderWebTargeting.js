// Purpose: Refresh and apply cached Dynamic Webs preference targets.

import {
  resolveSpiderWebWallPreference,
  clearSpiderWebTargetRuntimeState
} from "../../../integrations/dynamicWebs/SpiderWebPreferenceService.js";

import {
  createSpiderWebPreferenceSnapshot,
  normaliseOptionalIdentifier
} from "./spiderBehaviourValues.js";

import {
  SPIDER_WEB_ARRIVAL_TOLERANCE_PX
} from "./spiderBehaviourConstants.js";

import {
  enterSpiderWaitingState
} from "./spiderBehaviourState.js";

import {
  steerSpiderTowardPoint
} from "./spiderWallFeatures.js";

export function refreshSpiderWebPreferenceTarget({
  critter,
  preset,
  wallSegments,
  currentTime,
  api = null
}) {
  const feature =
    resolveSpiderWebWallPreference({
      critter,
      preset,
      wallSegments,
      currentTime,
      api
    });

  if (!feature) {
    critter.lastSpiderWebPreference =
      null;

    return null;
  }

  const previous =
    critter.lastSpiderWebPreference;

  if (
    previous?.webId ===
      feature.webId &&
    previous?.perchId ===
      feature.perchId &&
    previous?.x ===
      feature.x &&
    previous?.y ===
      feature.y &&
    previous?.wallX ===
      feature.wallX &&
    previous?.wallY ===
      feature.wallY
  ) {
    return previous;
  }

  const snapshot =
    createSpiderWebPreferenceSnapshot({
      webId:
        feature.webId,
      perchId:
        feature.perchId,
      x:
        feature.x,
      y:
        feature.y,
      wallX:
        feature.wallX,
      wallY:
        feature.wallY,
      webX:
        feature.webX,
      webY:
        feature.webY,
      webDistanceToWallPx:
        feature.webDistanceToWallPx,
      distance:
        feature.distance
    });

  critter.lastSpiderWebPreference =
    snapshot;

  return snapshot;
}

/**
 * Apply the already stored web target without consulting Dynamic Webs.
 *
 * This remains in the animation loop because steering must follow the target
 * smoothly. Web discovery, geometry validation, and destruction checks are
 * handled only by the staggered web-behaviour update.
 */
export function applyStoredSpiderWebPreference({
  critter,
  preset,
  deltaMS,
  currentTime
}) {
  const webId =
    normaliseOptionalIdentifier(
      critter.spiderWebTargetWebId
    );

  const targetX =
    Number(
      critter.spiderWebTargetApproachX
    );

  const targetY =
    Number(
      critter.spiderWebTargetApproachY
    );

  if (
    !webId ||
    !Number.isFinite(
      targetX
    ) ||
    !Number.isFinite(
      targetY
    )
  ) {
    critter.lastSpiderWebPreference =
      null;

    return null;
  }

  const distance =
    Math.hypot(
      targetX -
        critter.x,
      targetY -
        critter.y
    );

  let feature =
    critter.lastSpiderWebPreference;

  if (
    !feature ||
    feature.webId !==
      webId
  ) {
    feature =
      createSpiderWebPreferenceSnapshot({
        webId,
        perchId:
          critter.spiderWebTargetPerchId,
        x:
          targetX,
        y:
          targetY,
        wallX:
          critter.spiderWebTargetWallX,
        wallY:
          critter.spiderWebTargetWallY,
        webX:
          critter.spiderWebTargetPointX,
        webY:
          critter.spiderWebTargetPointY,
        webDistanceToWallPx:
          critter.spiderWebTargetWebDistanceToWallPx,
        distance
      });

    critter.lastSpiderWebPreference =
      feature;
  }

  if (
    distance <=
      preset.wallWaitDistancePx +
        SPIDER_WEB_ARRIVAL_TOLERANCE_PX
  ) {
    enterSpiderWaitingState({
      critter,
      preset,
      kind:
        "web",
      currentTime,
      webFeature:
        feature
    });

    clearSpiderWebTargetRuntimeState(
      critter
    );
  } else {
    steerSpiderTowardPoint({
      critter,
      targetX,
      targetY,
      deltaMS,
      strength:
        preset.webAttractionStrength
    });
  }

  critter.lastSpiderWallPreference =
    null;

  return feature;
}
