// scripts/critters/species/cockroaches/cockroachDefinition.js

import cockroachTypeData from "../../../../data/critters/cockroaches/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateCockroachTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Cockroach-specific immutable configuration.
 *
 * Numeric tuning lives in data/critters/cockroaches/type.json. This module
 * preserves the existing named exports as stable JS accessors for behaviour
 * code that still imports individual constants.
 */
export const COCKROACH_CONFIG =
  createCockroachConfiguration(
    cockroachTypeData
  );

export const COCKROACH_ASSET_PATH =
  COCKROACH_CONFIG.texture;

export const COCKROACH_SHEET_COLUMNS =
  COCKROACH_CONFIG.columns;

export const COCKROACH_SHEET_ROWS =
  COCKROACH_CONFIG.rows;

export const COCKROACH_FRAME_COUNT =
  COCKROACH_CONFIG.frameCount;

export const COCKROACH_WALKING_FRAMES =
  COCKROACH_CONFIG.walkingFrames;

export const COCKROACH_ANIMATION_FPS =
  COCKROACH_CONFIG.animation.frameSets.walk.fps;

export const COCKROACH_ANIMATION_FRAME_MODES =
  COCKROACH_CONFIG.animationFrameModes;

export const COCKROACH_VISUAL_STATES =
  COCKROACH_CONFIG.visualStates;

export const COCKROACH_IDLE_FRAME_INDEX =
  COCKROACH_CONFIG.idleFrameIndex;

export const COCKROACH_IDLE_MOVEMENT_THRESHOLD_PX =
  COCKROACH_CONFIG.idleMovementThresholdPx;

export const COCKROACH_IDLE_TWITCH_MINIMUM_INTERVAL_MS =
  COCKROACH_CONFIG.idleTwitchMinimumIntervalMs;

export const COCKROACH_IDLE_TWITCH_MAXIMUM_INTERVAL_MS =
  COCKROACH_CONFIG.idleTwitchMaximumIntervalMs;

export const COCKROACH_IDLE_TWITCH_MINIMUM_DURATION_MS =
  COCKROACH_CONFIG.idleTwitchMinimumDurationMs;

export const COCKROACH_IDLE_TWITCH_MAXIMUM_DURATION_MS =
  COCKROACH_CONFIG.idleTwitchMaximumDurationMs;

export const COCKROACH_BASE_SPEED_PX_PER_SECOND =
  COCKROACH_CONFIG.baseSpeedPxPerSecond;

export const COCKROACH_SCALE_RANGE =
  COCKROACH_CONFIG.scaleRange;

export const COCKROACH_TURN_RATE_RADIANS_PER_SECOND =
  COCKROACH_CONFIG.turnRateRadiansPerSecond;

export const COCKROACH_WARMUP_ENABLED =
  COCKROACH_CONFIG.warmupEnabled;

export const COCKROACH_WARMUP_DURATION_SECONDS =
  COCKROACH_CONFIG.warmupDurationSeconds;

export const COCKROACH_WARMUP_STEP_MS =
  COCKROACH_CONFIG.warmupStepMs;

export const COCKROACH_WARMUP_MAXIMUM_STEPS =
  COCKROACH_CONFIG.warmupMaximumSteps;

export const COCKROACH_LOITER_PAUSE_CHANCE_PER_SECOND =
  COCKROACH_CONFIG.loiterPauseChancePerSecond;

export const COCKROACH_LOITER_PAUSE_RANGE_MS =
  COCKROACH_CONFIG.loiterPauseRangeMs;

export const COCKROACH_LOITER_MOVE_BURST_RANGE_MS =
  COCKROACH_CONFIG.loiterMoveBurstRangeMs;

export const COCKROACH_AVOID_MOVING_TOKENS =
  COCKROACH_CONFIG.avoidMovingTokens;

export const COCKROACH_AVOIDANCE_RADIUS_PX =
  COCKROACH_CONFIG.avoidanceRadiusPx;

export const COCKROACH_AVOIDANCE_MINIMUM_TOKEN_MOVEMENT_PX =
  COCKROACH_CONFIG.avoidanceMinimumTokenMovementPx;

export const COCKROACH_AVOIDANCE_MINIMUM_TOKEN_SPEED_PX_PER_SECOND =
  COCKROACH_CONFIG.avoidanceMinimumTokenSpeedPxPerSecond;

export const COCKROACH_AVOIDANCE_APPROACH_ALIGNMENT_THRESHOLD =
  COCKROACH_CONFIG.avoidanceApproachAlignmentThreshold;

export const COCKROACH_AVOIDANCE_SNAP_APPROACH_ALIGNMENT_THRESHOLD =
  COCKROACH_CONFIG.avoidanceSnapApproachAlignmentThreshold;

export const COCKROACH_AVOIDANCE_IMPULSE_LIFETIME_MS =
  COCKROACH_CONFIG.avoidanceImpulseLifetimeMs;

export const COCKROACH_AVOIDANCE_MEMORY_MS =
  COCKROACH_CONFIG.avoidanceMemoryMs;

export const COCKROACH_AVOIDANCE_SPEED_MULTIPLIER =
  COCKROACH_CONFIG.avoidanceSpeedMultiplier;

export const COCKROACH_AVOIDANCE_DECELERATION_PER_SECOND =
  COCKROACH_CONFIG.avoidanceDecelerationPerSecond;

export const COCKROACH_AVOIDANCE_TURN_RATE_MULTIPLIER =
  COCKROACH_CONFIG.avoidanceTurnRateMultiplier;

export const COCKROACH_SKITTER_WALL_FOLLOW_ENABLED =
  COCKROACH_CONFIG.skitterWallFollowEnabled;

export const COCKROACH_SKITTER_WALL_FOLLOW_SPEED_MULTIPLIER =
  COCKROACH_CONFIG.skitterWallFollowSpeedMultiplier;

export const COCKROACH_CROWDING_ENABLED =
  COCKROACH_CONFIG.crowdingEnabled;

export const COCKROACH_CROWDING_RADIUS_PX =
  COCKROACH_CONFIG.crowdingRadiusPx;

export const COCKROACH_CROWDING_THRESHOLD =
  COCKROACH_CONFIG.crowdingThreshold;

export const COCKROACH_CROWDING_WALK_MULTIPLIER =
  COCKROACH_CONFIG.crowdingWalkMultiplier;

export const COCKROACH_CROWDING_TURN_AWAY_STRENGTH =
  COCKROACH_CONFIG.crowdingTurnAwayStrength;

export const COCKROACH_CROWDING_BURST_RANGE_MS =
  COCKROACH_CONFIG.crowdingBurstRangeMs;

export const COCKROACH_DARKNESS_SEEKING_ENABLED =
  COCKROACH_CONFIG.darknessSeekingEnabled;

export const COCKROACH_DARKNESS_SEEKING_DURING_WARMUP =
  COCKROACH_CONFIG.darknessSeekingDuringWarmup;

export const COCKROACH_DARKNESS_SEEKING_RADIUS_PX =
  COCKROACH_CONFIG.darknessSeekingRadiusPx;

export const COCKROACH_DARKNESS_COMFORT_RADIUS_PX =
  COCKROACH_CONFIG.darknessComfortRadiusPx;

export const COCKROACH_DARKNESS_CHECK_INTERVAL_MS =
  COCKROACH_CONFIG.darknessCheckIntervalMs;

export const COCKROACH_DARKNESS_SEEK_CHANCE_PER_SECOND =
  COCKROACH_CONFIG.darknessSeekChancePerSecond;

export const COCKROACH_DARKNESS_WALK_MULTIPLIER =
  COCKROACH_CONFIG.darknessWalkMultiplier;

export const COCKROACH_DARKNESS_TURN_AWAY_STRENGTH =
  COCKROACH_CONFIG.darknessTurnAwayStrength;

export const COCKROACH_DARKNESS_SEEK_BURST_RANGE_MS =
  COCKROACH_CONFIG.darknessSeekBurstRangeMs;

export const COCKROACH_DARKNESS_TRAP_ACCEPTANCE_DELAY_MS =
  COCKROACH_CONFIG.darknessTrapAcceptanceDelayMs;

export const COCKROACH_DARKNESS_TRAP_ACCEPTANCE_DURATION_MS =
  COCKROACH_CONFIG.darknessTrapAcceptanceDurationMs;

export const COCKROACH_HARBOURAGE_ATTRACTION_ENABLED =
  COCKROACH_CONFIG.harbourageAttractionEnabled;

export const COCKROACH_HARBOURAGE_COMFORT_RADIUS_PX =
  COCKROACH_CONFIG.harbourageComfortRadiusPx;

export const COCKROACH_HARBOURAGE_RETURN_RADIUS_PX =
  COCKROACH_CONFIG.harbourageReturnRadiusPx;

export const COCKROACH_HARBOURAGE_RETURN_CHANCE_PER_SECOND =
  COCKROACH_CONFIG.harbourageReturnChancePerSecond;

export const COCKROACH_HARBOURAGE_RETURN_TURN_STRENGTH =
  COCKROACH_CONFIG.harbourageReturnTurnStrength;

export const COCKROACH_HARBOURAGE_RETURN_BURST_RANGE_MS =
  COCKROACH_CONFIG.harbourageReturnBurstRangeMs;

export const COCKROACH_HARBOURAGE_HIDE_ENABLED =
  COCKROACH_CONFIG.harbourageHideEnabled;

export const COCKROACH_HARBOURAGE_HIDE_CHANCE_PER_SECOND =
  COCKROACH_CONFIG.harbourageHideChancePerSecond;

export const COCKROACH_HARBOURAGE_HIDE_CONTACT_DISTANCE_PX =
  COCKROACH_CONFIG.harbourageHideContactDistancePx;

export const COCKROACH_HARBOURAGE_HIDE_FADE_OUT_DURATION_MS =
  COCKROACH_CONFIG.harbourageHideFadeOutDurationMs;

export const COCKROACH_HARBOURAGE_HIDDEN_DURATION_RANGE_MS =
  COCKROACH_CONFIG.harbourageHiddenDurationRangeMs;

export const COCKROACH_HARBOURAGE_REEMERGE_FADE_IN_DURATION_MS =
  COCKROACH_CONFIG.harbourageReemergeFadeInDurationMs;

export const COCKROACH_HARBOURAGE_HIDE_COOLDOWN_RANGE_MS =
  COCKROACH_CONFIG.harbourageHideCooldownRangeMs;

export const COCKROACH_HARBOURAGE_PANIC_HIDE_ENABLED =
  COCKROACH_CONFIG.harbouragePanicHideEnabled;

export const COCKROACH_HARBOURAGE_PANIC_HIDE_WALL_CONTACT_MEMORY_MS =
  COCKROACH_CONFIG.harbouragePanicHideWallContactMemoryMs;

export const COCKROACH_HARBOURAGE_PANIC_HIDE_CHANCE =
  COCKROACH_CONFIG.harbouragePanicHideChance;

export const COCKROACH_HIT_REACTION_DURATION_MS =
  COCKROACH_CONFIG.hitReactionDurationMs;

export const COCKROACH_SQUASHING_CONFIGURATION =
  COCKROACH_CONFIG.squashing;

function createCockroachConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "cockroach type data"
    );

  validateCockroachTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
