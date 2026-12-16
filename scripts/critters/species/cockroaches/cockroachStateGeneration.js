// Purpose: Generate deterministic lifecycle state, initial placement and behavior timers.

import {
  normaliseInitialLifecycleEntropySeed,
  createCritterSeed,
  createSeededRandom
} from "../../../util/seededRandom.js";

import {
  randomInteger,
  resolveCockroachIdleFrameIndex,
  randomRangeFromTuple,
  randomRange,
  resolveFiniteNumber
} from "./cockroachTypeValues.js";

import {
  resolveDefaultAnimationFrameSetFps,
  resolveCockroachBaseSpeed,
  resolveCockroachTurnRate
} from "./cockroachTypeConfiguration.js";

import {
  createCockroachPlacement
} from "./cockroachPlacement.js";

import {
  COCKROACH_ANIMATION_FRAME_MODES,
  COCKROACH_VISUAL_STATES,
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

/**
 * Generate all mutable values for one cockroach lifecycle.
 *
 * @param {object} options - Generation values.
 * @returns {object} Mutable cockroach state values.
 */
export function createGeneratedCockroachState({
  sceneId,
  preset,
  sceneRect,
  index,
  renderedPopulation = null,
  lifecycle,
  respawnSeed,
  initialEntropySeed = null,
  placementRestriction = null
}) {
  const resolvedInitialEntropySeed =
    normaliseInitialLifecycleEntropySeed({
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const random =
    createCockroachRandom({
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
      preset.frameCount -
        1
    );

  const animationFrame =
    resolveCockroachIdleFrameIndex(
      preset
    );

  const frameDurationMs =
    1000 /
    resolveDefaultAnimationFrameSetFps(
      preset
    );

  const speciesScale =
    randomRangeFromTuple(
      random,
      preset.scaleRange
    );

  const sceneScale =
    1;

  const scale =
    speciesScale *
    sceneScale;

  const alpha =
    randomRangeFromTuple(
      random,
      preset.opacityRange
    );

  const placement =
    createCockroachPlacement({
      random,
      preset,
      sceneRect,
      index,
      renderedPopulation,
      placementRestriction
    });

  return {
    sceneId,

    x:
      placement.x,

    y:
      placement.y,

    rotation:
      placement.rotation,

    cockroachInitialEntropySeed:
      resolvedInitialEntropySeed,

    cockroachInitialPlacementX:
      placement.x,

    cockroachInitialPlacementY:
      placement.y,

    cockroachInitialPlacementRotation:
      placement.rotation,

    cockroachInitialPlacementMode:
      placement.cockroachPlacementMode ??
      "unknown",

    spawnRegionSpawn:
      placement.spawnRegionSpawn ===
        true,

    spawnRegionId:
      placement.spawnRegionId ??
      null,

    harbourageRegionSpawn:
      placement.harbourageRegionSpawn ===
        true,

    cockroachHarbourageRegionId:
      placement.cockroachHarbourageRegionId ??
      null,

    spawnRegionFree:
      placement.spawnRegionFree ===
        true,

    regionRestrictionFree:
      placement.regionRestrictionFree ===
        true,

    cockroachHasHarbourage:
      placement.cockroachHasHarbourage,

    cockroachHarbourageX:
      placement.cockroachHarbourageX,

    cockroachHarbourageY:
      placement.cockroachHarbourageY,

    cockroachHarbourageWallId:
      placement.cockroachHarbourageWallId,

    cockroachHarbourageNormalX:
      placement.cockroachHarbourageNormalX,

    cockroachHarbourageNormalY:
      placement.cockroachHarbourageNormalY,

    speed:
      resolveCockroachBaseSpeed(
        preset
      ),

    baseSpeed:
      resolveCockroachBaseSpeed(
        preset
      ),

    turnRate:
      resolveCockroachTurnRate(
        preset
      ),

    paused:
      false,

    pauseRemainingMs:
      0,

    animationElapsedMs:
      randomRange(
        random,
        0,
        frameDurationMs
      ),

    animationFrame,

    currentFrame:
      animationFrame,

    animationOffset,

    displayedFrameIndex:
      animationFrame,

    animationFrameMode:
      COCKROACH_ANIMATION_FRAME_MODES.HOLD,

    animationHeldFrameIndex:
      animationFrame,

    cockroachVisualState:
      COCKROACH_VISUAL_STATES.IDLE,

    cockroachLastMovementDistancePx:
      0,

    cockroachIdleTwitchActive:
      false,

    cockroachIdleTwitchDueAtMs:
      null,

    cockroachIdleTwitchUntilMs:
      null,

    speciesScale,

    sceneScale,

    scale,

    alpha,

    baseAlpha:
      alpha,

    random,

    ...createInitialCockroachBehaviourState({
      random,
      preset,
      placement
    })
  };
}

/**
 * Create initial cockroach-specific loiter and skitter state.
 *
 * These fields are render-local behaviour state only. They are intentionally
 * reset for every lifecycle and respawn, while stable identity, sprite, and
 * generic durability state remain owned by CockroachCritterType.
 *
 * @param {object} options - Behaviour initialisation values.
 * @param {Function} options.random - Seeded random function.
 * @param {object} options.preset - Active cockroach preset.
 * @param {object} options.placement - Initial placement result.
 * @returns {Readonly<object>} Initial cockroach behaviour fields.
 */
function createInitialCockroachBehaviourState({
  random,
  preset,
  placement
}) {
  const initialLoiterPauseMs =
    resolveInitialLoiterPauseMs(
      random,
      preset
    );

  const initialDirection =
    resolveFiniteNumber(
      placement?.rotation,
      0
    );

  return Object.freeze({
    cockroachLoiterState:
      "pause",

    cockroachLoiterMode:
      "pause",

    cockroachLoiterRemainingMs:
      initialLoiterPauseMs,

    cockroachMoveBurstRemainingMs:
      0,

    cockroachDarknessSeekRemainingMs:
      0,

    cockroachDarknessNextCheckAtMs:
      null,

    cockroachDarknessLightSignature:
      null,

    cockroachWarmupSettledUntilMs:
      null,

    cockroachDarknessBlockedMs:
      0,

    cockroachDarknessAcceptedUntilMs:
      null,

    cockroachDarknessAcceptedLightId:
      null,

    cockroachDarknessSeekDirection:
      Number.isFinite(
        initialDirection
      )
        ? initialDirection
        : 0,

    cockroachAvoidanceRemainingMs:
      0,

    cockroachAvoidanceIntensity:
      0,

    cockroachAvoidanceDirection:
      Number.isFinite(
        initialDirection
      )
        ? initialDirection
        : 0,

    cockroachSkitterSpeedMultiplier:
      1
  });
}

/**
 * Resolve the first stationary loiter duration for a cockroach lifecycle.
 *
 * Starting cockroaches in a pause prevents a newly rendered population from
 * immediately behaving like ordinary wandering critters. Invalid tuning falls
 * back to conservative default values rather than blocking population render.
 *
 * @param {Function} random - Seeded random function.
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Initial loiter pause in milliseconds.
 */
export function resolveInitialLoiterPauseMs(
  random,
  preset
) {
  const candidateRange =
    Array.isArray(
      preset?.loiterPauseRangeMs
    )
      ? preset.loiterPauseRangeMs
      : COCKROACH_CONFIG.loiterPauseRangeMs;

  try {
    return randomRangeFromTuple(
      random,
      candidateRange
    );
  } catch (error) {
    return randomRange(
      random,
      1800,
      7000
    );
  }
}

function createCockroachRandom({
  sceneId,
  presetId,
  index,
  lifecycle,
  respawnSeed,
  initialEntropySeed = null
}) {
  const resolvedInitialEntropySeed =
    normaliseInitialLifecycleEntropySeed({
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const normalisedRespawnSeed =
    normaliseOptionalSeedValue(
      respawnSeed
    );

  const seedPresetId =
    lifecycle ===
      0 &&
    normalisedRespawnSeed ===
      null
      ? resolvedInitialEntropySeed ===
        null
        ? presetId
        : [
            presetId,
            "initial-render",
            resolvedInitialEntropySeed
          ].join(
            ":"
          )
      : [
          presetId,
          "lifecycle",
          lifecycle,
          "respawn",
          normalisedRespawnSeed ??
          lifecycle
        ].join(
          ":"
        );

  const seed =
    createCritterSeed(
      sceneId,
      seedPresetId,
      index
    );

  const random =
    createSeededRandom(
      seed
    );

  if (
    typeof random !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | createSeededRandom must return a function.`
    );
  }

  return random;
}

function normaliseOptionalSeedValue(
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
