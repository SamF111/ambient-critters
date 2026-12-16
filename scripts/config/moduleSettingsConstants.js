// Purpose: Define stable persisted setting keys, option labels and public hook identifiers.

import {
  MODULE_ID
} from "../module/moduleConstants.js";

/**
 * Ambient Critters settings.
 *
 * Performance settings are client-scoped:
 *
 * - Maximum critters on this device.
 * - Maximum critters in unrestricted GM overview.
 * - Critter texture refresh rate.
 * - Optional adaptive scene FPS target.
 * - Whether the local GM debug-overlay button is shown.
 *
 * Squashing settings are World-scoped and GM-authoritative:
 *
 * - Enable critter squashing.
 * - Squashed critter death-hold duration.
 * - Pause critter animation when Foundry is paused.
 * - Prevent critter squashing when Foundry is paused.
 * - Allow hidden tokens to squash critters.
 * - Suppress NPC-generated squashing chat messages.
 * - Suppress NPC-generated squashing statistics.
 * - Automatically announce personal squashing milestones.
 * - Post squashing statistics to public chat.
 * - Reset all squashing, durability, contact, and lifecycle state.
 *
 * World-scoped controls are shared by every connected client. Only the
 * deterministically elected authoritative active GM processes statistics,
 * lifecycle resets, and other authoritative actions.
 */
export const MAXIMUM_CRITTERS_SETTING =
  "maximumCritters";

export const POPULATION_PERFORMANCE_MODE_SETTING = "populationPerformanceMode";

export const MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING =
  "maximumGmOverviewCritters";

export const CRITTER_REFRESH_RATE_SETTING =
  "critterRefreshRate";

export const TARGET_SCENE_FPS_SETTING = "targetSceneFps";
export const TARGET_SCENE_FPS_CHOICES = Object.freeze({
  0: "Off (manual cadence)", 15: "15 FPS", 20: "20 FPS", 30: "30 FPS", 60: "60 FPS"
});

export const LEVEL_AWARENESS_PROVIDER_MODE_SETTING =
  "levelAwarenessProviderMode";

export const TIME_SENSITIVITY_SOURCE_SETTING =
  "timeSensitivitySource";

export const TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING =
  "timeSensitivityWarmupJumpMinutes";

export const SETTINGS_GROUP_STATE_STORAGE_KEY =
  `${MODULE_ID}.settingsGroups`;

export const LEVEL_AWARENESS_PROVIDER_MODES =
  Object.freeze({
    BASE:
      "base",

    AUTO:
      "auto",

    LEVELS_V13:
      "levels-v13",

    FOUNDRY_V14:
      "foundry-v14"
  });

export const TIME_SENSITIVITY_SOURCE_MODES =
  Object.freeze({
    OFF:
      "off",

    AUTO:
      "auto",

    PHILS_DAY_NIGHT_CYCLE:
      "phils-day-night-cycle",

    SIMPLE_CALENDAR:
      "simple-calendar",

    FOUNDRY_CORE:
      "foundry-core"
  });

export const TIME_SENSITIVITY_SOURCE_LABELS =
  Object.freeze({
    [TIME_SENSITIVITY_SOURCE_MODES.OFF]:
      "Ignore time",

    [TIME_SENSITIVITY_SOURCE_MODES.AUTO]:
      "Auto-detect Phil's Day&Night Cycle",

    [TIME_SENSITIVITY_SOURCE_MODES.PHILS_DAY_NIGHT_CYCLE]:
      "Phil's Day&Night Cycle"
  });

export const LEVEL_AWARENESS_PROVIDER_LABELS =
  Object.freeze({
    [LEVEL_AWARENESS_PROVIDER_MODES.BASE]:
      "Base Level only",

    [LEVEL_AWARENESS_PROVIDER_MODES.LEVELS_V13]:
      "theripper93's Levels",

    [LEVEL_AWARENESS_PROVIDER_MODES.FOUNDRY_V14]:
      "Scene elevation"
  });

export const ENABLE_SQUASHING_SETTING =
  "enableSquashing";

export const SQUASHED_CRITTER_DURATION_SETTING =
  "squashedCritterDuration";

export const PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING =
  "pauseCrittersWhenGamePaused";

export const PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING =
  "preventSquashingWhenGamePaused";

export const HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING =
  "hiddenTokensCanSquashCritters";

export const SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING =
  "suppressNpcSquashChatMessages";

export const SUPPRESS_NPC_SQUASH_STATISTICS_SETTING =
  "suppressNpcSquashStatistics";

export const AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING =
  "autoAnnounceSquashingMilestones";

export const SHOW_DEBUG_OVERLAY_BUTTON_SETTING =
  "showDebugOverlayButton";

export const REQUEST_SQUASHING_STATISTICS_REPORT_SETTING =
  "requestSquashingStatisticsReport";

export const RESET_SQUASHING_SETTING =
  "resetSquashing";

/**
 * Hidden World setting containing serialisable lifetime fatal-squash
 * statistics and reached personal milestone keys.
 */
export const LIFETIME_SQUASHING_STATISTICS_SETTING =
  "lifetimeSquashingStatistics";

export const DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE =
  LEVEL_AWARENESS_PROVIDER_MODES.BASE;

export const DEFAULT_TIME_SENSITIVITY_SOURCE_MODE =
  TIME_SENSITIVITY_SOURCE_MODES.AUTO;

/**
 * Hook emitted when this client changes its maximum critter count.
 *
 * lifecycle.js listens for this hook and rebuilds only the local population.
 */
export const MAXIMUM_CRITTERS_CHANGED_HOOK =
  `${MODULE_ID}.maximumCrittersChanged`;

/**
 * Hook emitted on every client when the World squashing state changes.
 *
 * squashing.js uses this to enable or disable local collision detection
 * immediately.
 */
export const LEVEL_AWARENESS_PROVIDER_MODE_CHANGED_HOOK =
  `${MODULE_ID}.levelAwarenessProviderModeChanged`;

export const TIME_SENSITIVITY_SOURCE_CHANGED_HOOK =
  `${MODULE_ID}.timeSensitivitySourceChanged`;

export const TIME_SENSITIVITY_WARMUP_REQUESTED_HOOK =
  `${MODULE_ID}.timeSensitivityWarmupRequested`;

export const SQUASHING_ENABLED_CHANGED_HOOK =
  `${MODULE_ID}.squashingEnabledChanged`;

/**
 * Hook emitted when the World death-hold duration changes.
 *
 * New confirmed squash events use the new duration. Existing authoritative
 * death records retain their original holdUntil and fadeUntil timestamps.
 */
export const SQUASHED_CRITTER_DURATION_CHANGED_HOOK =
  `${MODULE_ID}.squashedCritterDurationChanged`;

/**
 * Hook emitted when the World paused-animation policy changes.
 */
export const PAUSE_CRITTERS_WHEN_GAME_PAUSED_CHANGED_HOOK =
  `${MODULE_ID}.pauseCrittersWhenGamePausedChanged`;

/**
 * Hook emitted when the World paused-squashing policy changes.
 */
export const PREVENT_SQUASHING_WHEN_GAME_PAUSED_CHANGED_HOOK =
  `${MODULE_ID}.preventSquashingWhenGamePausedChanged`;

/**
 * Hook emitted when the World hidden-token squashing policy changes.
 */
export const HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_CHANGED_HOOK =
  `${MODULE_ID}.hiddenTokensCanSquashCrittersChanged`;

/**
 * Hook emitted when the World NPC squash chat-message policy changes.
 */
export const SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_CHANGED_HOOK =
  `${MODULE_ID}.suppressNpcSquashChatMessagesChanged`;

/**
 * Hook emitted when the World NPC squash statistics policy changes.
 */
export const SUPPRESS_NPC_SQUASH_STATISTICS_CHANGED_HOOK =
  `${MODULE_ID}.suppressNpcSquashStatisticsChanged`;

/**
 * Hook emitted when automatic public milestone announcements change.
 *
 * Only the authoritative GM creates milestone chat messages, but every client
 * receives the updated World setting.
 *
 */
export const AUTO_ANNOUNCE_SQUASHING_MILESTONES_CHANGED_HOOK =
  `${MODULE_ID}.autoAnnounceSquashingMilestonesChanged`;

/**
 * Hook emitted locally when the GM debug-overlay button preference changes.
 */
export const SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK =
  `${MODULE_ID}.showDebugOverlayButtonChanged`;

/**
 * Hook emitted only on the authoritative active GM when fatal-squash
 * statistics should be posted to public chat.
 */
export const REQUEST_SQUASHING_STATISTICS_REPORT_HOOK =
  `${MODULE_ID}.requestSquashingStatisticsReport`;

/**
 * Hook emitted only on the authoritative active GM when all authoritative
 * squashing and critter lifecycle state should be reset.
 *
 * The socket and runtime layers will clear:
 *
 * - Current durability-progress records.
 * - Active critter death records.
 * - Per-critter lifecycle numbers.
 * - Per-critter respawn seeds.
 * - Pending interaction and respawn requests.
 * - Active token/critter contact latches.
 * - Per-Scene squashing state.
 * - Fatal-squash statistics.
 * - Reached personal milestone records.
 *
 * The authoritative GM then broadcasts the reset to every connected client.
 */
export const RESET_SQUASHING_HOOK =
  `${MODULE_ID}.resetSquashing`;
