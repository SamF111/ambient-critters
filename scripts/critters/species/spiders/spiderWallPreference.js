// Purpose: Apply ordinary wall/corner attraction and post-movement waiting.

import {
  SPIDER_MOVEMENT_STATES
} from "./spiderBehaviourConstants.js";

import {
  beginSpiderSpeciesPhase,
  endSpiderSpeciesPhase
} from "./spiderBehaviourContext.js";

import {
  prepareWallFeatures
} from "../../../spatial/wallFeatures.js";

import {
  resolveNearestCornerFeature,
  resolveNearestWallFeature,
  steerSpiderTowardPoint
} from "./spiderWallFeatures.js";

import {
  shouldBeginTimedEvent,
  resolveFiniteNumber
} from "./spiderBehaviourValues.js";

import {
  enterSpiderWaitingState
} from "./spiderBehaviourState.js";

export function applySpiderWallPreference({
  critter,
  preset,
  wallSegments,
  deltaMS,
  speciesProfiler =
    null
}) {
  if (
    wallSegments.length ===
      0 ||
    critter.spiderMovementState ===
      SPIDER_MOVEMENT_STATES.WAITING
  ) {
    critter.lastSpiderWallPreference =
      null;

    return null;
  }

  critter.lastSpiderWebPreference =
    null;

  let phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const features = prepareWallFeatures(wallSegments);
  const cornerFeature =
    resolveNearestCornerFeature({
      critter,
      features,
      radius:
        preset.cornerAttractionRadiusPx,
      standOffPx:
        preset.cornerWaitDistancePx
    });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "wallCornerSearch",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const wallFeature =
    resolveNearestWallFeature({
      critter,
      features,
      radius:
        preset.wallAttractionRadiusPx
    });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "wallSegmentSearch",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const feature =
    cornerFeature ??
    wallFeature;

  // Ordinary wall preference should not reverse a spider already heading
  // away. Keep corner targeting and deliberate web attraction independent.
  const departingWall = feature?.kind === "wall" &&
    (feature.x - critter.x) * Math.cos(critter.rotation) +
    (feature.y - critter.y) * Math.sin(critter.rotation) < -0.000001;

  if (!feature || departingWall) {
    critter.lastSpiderWallPreference =
      null;

    endSpiderSpeciesPhase({
      profiler:
        speciesProfiler,
      phaseName:
        "wallPreferenceDecision",
      startedAt:
        phaseStartedAt
    });

    return null;
  }

  const waitDistance =
    feature.kind ===
      "corner"
      ? preset.cornerWaitDistancePx
      : preset.wallWaitDistancePx;

  const waitChance =
    feature.kind ===
      "corner"
      ? preset.cornerWaitChancePerSecond
      : preset.wallWaitChancePerSecond;

  if (
    feature.distance <=
      waitDistance &&
    shouldBeginTimedEvent(
      critter.random,
      waitChance,
      deltaMS
    )
  ) {
    enterSpiderWaitingState({
      critter,
      preset,
      kind:
        feature.kind,
      waitFeature:
        feature
    });
  } else {
    steerSpiderTowardPoint({
      critter,
      targetX:
        feature.x,
      targetY:
        feature.y,
      deltaMS,
      strength:
        feature.kind ===
          "corner"
          ? preset.cornerAttractionStrength
          : preset.wallAttractionStrength
    });
  }

  critter.lastSpiderWallPreference =
    Object.freeze({
      kind:
        feature.kind,
      distance:
        feature.distance,
      x:
        feature.x,
      y:
        feature.y,
      cornerX:
        resolveFiniteNumber(
          feature.cornerX,
          null
        ),
      cornerY:
        resolveFiniteNumber(
          feature.cornerY,
          null
        )
    });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "wallPreferenceDecision",
    startedAt:
      phaseStartedAt
  });

  return feature;
}

export function applySpiderPostMovementWallWait({
  critter,
  preset,
  movementResult,
  wallPreference,
  deltaMS,
  currentTime
}) {
  if (
    critter.spiderMovementState ===
      SPIDER_MOVEMENT_STATES.WAITING ||
    movementResult?.blockedByWall !==
      true
  ) {
    return;
  }

  const kind =
    wallPreference?.kind ===
      "corner"
      ? "corner"
      : wallPreference?.kind ===
          "web-wall"
        ? "web"
        : "wall";

  const chance =
    kind ===
      "corner"
      ? preset.cornerWaitChancePerSecond
      : preset.wallWaitChancePerSecond;

  if (
    shouldBeginTimedEvent(
      critter.random,
      chance,
      deltaMS
    )
  ) {
    enterSpiderWaitingState({
      critter,
      preset,
      kind,
      currentTime,
      webFeature:
        kind ===
          "web"
          ? wallPreference
          : null,
      waitFeature:
        wallPreference
    });
  }
}
