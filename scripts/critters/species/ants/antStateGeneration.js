// scripts/critters/species/ants/antStateGeneration.js
// Purpose: Generate deterministic mutable values for each ant lifecycle.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  createInitialAntPlacement,
  normaliseAntEntrySideMode
} from "./antPlacement.js";

import {
  createAntRandom,
  randomInteger,
  randomRange,
  randomRangeFromTuple
} from "./antLifecycleRandom.js";

import {
  resolvePositiveFiniteNumber,
  normaliseRequiredIdentifier
} from "./antTypeValues.js";

/**
 * Generate all mutable values for one ant lifecycle.
 *
 * This function is shared by initial creation and respawn resetting so both
 * operations use exactly the same deterministic state construction.
 *
 * @param {object} options - Generation values.
 * @returns {object} Mutable ant state values.
 */
export function createGeneratedAntState({
  sceneId,
  preset,
  frames,
  sceneRect,
  index,
  lifecycle,
  respawnSeed,
  initialEntropySeed = null,
  trails = [],
  placementRestriction = null,
  placementStrategy = "initial"
}) {
  const random =
    createAntRandom({
      sceneId,
      presetId:
        preset.id,
      index,
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const animationOffset =
    randomInteger(
      random,
      0,
      preset.frameCount - 1
    );

  const animationFrame =
    animationOffset;

  const frameDurationMs =
    1000 /
    resolveDefaultAnimationFrameSetFps(
      preset
    );

  const speed =
    resolveAntBaseSpeed(
      preset
    );

  const turnRate =
    randomRangeFromTuple(
      random,
      preset.turnRateRange
    );

  const scale =
    randomRangeFromTuple(
      random,
      preset.scaleRange
    );

  const alpha =
    randomRangeFromTuple(
      random,
      preset.opacityRange
    );

  const placement =
    createInitialAntPlacement({
      random,
      preset,
      frames,
    sceneRect,
    scale,
    trails,
    placementRestriction,
    placementStrategy
  });

  const x =
    placement.x;

  const y =
    placement.y;

  const rotation =
    placement.rotation;

  return {
    x,
    y,
    rotation,

    spawnRegionSpawn:
      placement.spawnRegionSpawn ===
        true,

    spawnRegionId:
      placement.spawnRegionId ??
      null,

    spawnRegionFree:
      placement.spawnRegionFree ===
        true,

    antTwoSidedEntry:
      placement.antTwoSidedEntry ===
        true,

    antEntrySideMode:
      normaliseAntEntrySideMode(
        placement.antEntrySideMode,
        placement.antTwoSidedEntry ===
          true
          ? "both-sides"
          : "same-side"
      ),

    regionRestrictionFree:
      placement.regionRestrictionFree ===
        true,

    speed,
    turnRate,

    paused: false,
    pauseRemainingMs: 0,

    animationElapsedMs:
      randomRange(
        random,
        0,
        frameDurationMs
      ),

    animationFrame,
    animationOffset,

    displayedFrameIndex:
      animationFrame,

    scale,
    alpha,
    baseAlpha:
      alpha,

    random
  };
}

function resolveDefaultAnimationFrameSetFps(
  preset
) {
  const defaultFrameSetId =
    normaliseRequiredIdentifier(
      preset?.animation?.defaultFrameSetId,
      `${String(preset?.id ?? "ant")}.animation.defaultFrameSetId`
    );

  const frameSet =
    preset?.animation?.frameSets?.[defaultFrameSetId];

  if (
    !frameSet ||
    typeof frameSet !==
      "object"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ant preset "${String(preset?.id)}" requires a valid default animation frame set.`
    );
  }

  return resolvePositiveFiniteNumber(
    frameSet.fps,
    `${String(preset?.id ?? "ant")}.animation.frameSets.${defaultFrameSetId}.fps`
  );
}

/**
 * Resolve the shared base movement speed for ants.
 *
 * Ants use one configured base speed so ordinary ants do not look randomly
 * fast or slow at global scale 1.
 *
 * @param {object} preset - Active ant preset.
 * @returns {number} Positive speed in world pixels per second.
 */
function resolveAntBaseSpeed(
  preset
) {
  if (
    preset &&
    Number.isFinite(
      Number(
        preset.baseSpeedPxPerSecond
      )
    ) &&
    Number(
      preset.baseSpeedPxPerSecond
    ) > 0
  ) {
    return Number(
      preset.baseSpeedPxPerSecond
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Ant preset "${String(preset?.id)}" requires baseSpeedPxPerSecond.`
  );
}
