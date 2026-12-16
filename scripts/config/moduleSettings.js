// Purpose: Register preferences and retain ownership of cached values, change callbacks and render-hook state.

import {
  DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS,
  DEFAULT_CRITTER_REFRESH_RATE,
  DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
  DEFAULT_ENABLE_SQUASHING,
  DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS,
  DEFAULT_PAUSE_CRITTERS_WHEN_GAME_PAUSED,
  DEFAULT_PREVENT_SQUASHING_WHEN_GAME_PAUSED,
  DEFAULT_HIDDEN_TOKENS_CAN_SQUASH_CRITTERS,
  DEFAULT_SUPPRESS_NPC_SQUASH_CHAT_MESSAGES,
  DEFAULT_SUPPRESS_NPC_SQUASH_STATISTICS,
  DEFAULT_AUTO_ANNOUNCE_SQUASHING_MILESTONES,
  DEFAULT_SHOW_DEBUG_OVERLAY_BUTTON,
  DEFAULT_CLIENT_MAXIMUM_CRITTERS,
  MINIMUM_CRITTER_COUNT,
  MAXIMUM_CRITTER_COUNT,
  MAXIMUM_CRITTER_COUNT_STEP,
  MINIMUM_GM_OVERVIEW_CRITTER_COUNT,
  MAXIMUM_GM_OVERVIEW_CRITTER_COUNT,
  GM_OVERVIEW_CRITTER_COUNT_STEP,
  MINIMUM_CRITTER_REFRESH_RATE,
  MAXIMUM_CRITTER_REFRESH_RATE,
  CRITTER_REFRESH_RATE_STEP,
  MINIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
  MAXIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
  TIME_SENSITIVITY_WARMUP_JUMP_STEP_MINUTES,
  MINIMUM_SQUASHED_CRITTER_DURATION_SECONDS,
  MAXIMUM_SQUASHED_CRITTER_DURATION_SECONDS,
  SQUASHED_CRITTER_DURATION_STEP_SECONDS
} from "../module/moduleDefaults.js";

import {
  DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE,
  DEFAULT_TIME_SENSITIVITY_SOURCE_MODE,
  POPULATION_PERFORMANCE_MODE_SETTING,
  MAXIMUM_CRITTERS_SETTING,
  MAXIMUM_CRITTERS_CHANGED_HOOK,
  MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING,
  CRITTER_REFRESH_RATE_SETTING,
  TARGET_SCENE_FPS_SETTING,
  TARGET_SCENE_FPS_CHOICES,
  LEVEL_AWARENESS_PROVIDER_MODE_SETTING,
  LEVEL_AWARENESS_PROVIDER_MODE_CHANGED_HOOK,
  TIME_SENSITIVITY_SOURCE_SETTING,
  TIME_SENSITIVITY_SOURCE_LABELS,
  TIME_SENSITIVITY_SOURCE_CHANGED_HOOK,
  TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING,
  ENABLE_SQUASHING_SETTING,
  SQUASHING_ENABLED_CHANGED_HOOK,
  SQUASHED_CRITTER_DURATION_SETTING,
  SQUASHED_CRITTER_DURATION_CHANGED_HOOK,
  PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING,
  PAUSE_CRITTERS_WHEN_GAME_PAUSED_CHANGED_HOOK,
  PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING,
  PREVENT_SQUASHING_WHEN_GAME_PAUSED_CHANGED_HOOK,
  HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING,
  HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_CHANGED_HOOK,
  SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING,
  SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_CHANGED_HOOK,
  SUPPRESS_NPC_SQUASH_STATISTICS_SETTING,
  SUPPRESS_NPC_SQUASH_STATISTICS_CHANGED_HOOK,
  AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING,
  AUTO_ANNOUNCE_SQUASHING_MILESTONES_CHANGED_HOOK,
  SHOW_DEBUG_OVERLAY_BUTTON_SETTING,
  SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK
} from "./moduleSettingsConstants.js";

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  normalisePopulationPerformanceMode,
  normaliseTargetSceneFps,
  normaliseMaximumCritters,
  normaliseMaximumGmOverviewCritters,
  normaliseCritterRefreshRate,
  normaliseLevelAwarenessProviderMode,
  normaliseTimeSensitivitySourceMode,
  normaliseTimeSensitivityWarmupJumpMinutes,
  normaliseBoolean,
  normaliseSquashedCritterDurationSeconds
} from "./moduleSettingsValues.js";

import {
  registerSquashingStatisticsReportSetting,
  registerResetSquashingSetting,
  registerLifetimeSquashingStatisticsSetting
} from "./moduleSettingsActions.js";

import {
  createLevelAwarenessProviderHint,
  shouldShowLevelAwarenessProviderSetting,
  createAvailableLevelAwarenessProviderChoices
} from "./moduleSettingsProviders.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  registerDebugLoggingSetting
} from "../diagnostics/loggingPolicy.js";

import {
  groupAmbientCritterSettingsRows,
  resolveSettingsConfigRoot,
  findSettingsSelect
} from "./moduleSettingsLayout.js";

import {
  activateSettingsConfigMaintenanceControls
} from "../ui/settingsConfigMaintenanceControls.js";

import {
  activateSettingsConfigProfilerControls
} from "../ui/settingsConfigProfilerControls.js";

import {
  activateOptionalCompanionLink
} from "../ui/optionalCompanion.js";

let cachedPopulationPerformanceMode = "adaptive";
let cachedTargetSceneFps = 0;

export function getPopulationPerformanceMode() { return cachedPopulationPerformanceMode; }
export function getTargetSceneFps() { return cachedTargetSceneFps; }

/**
 * Cached settings used by frequently called runtime code.
 *
 * The refresh rate is read by the animation ticker, so querying Foundry's
 * settings storage during every update would be unnecessary.
 *
 * Pause and squashing settings are cached so animation ticks, collision
 * detection, death-record creation, milestone announcements, and statistics
 * actions can read them without repeated settings lookups.
 */
let cachedMaximumGmOverviewCritters =
  DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS;

let cachedCritterRefreshRate =
  DEFAULT_CRITTER_REFRESH_RATE;

let cachedLevelAwarenessProviderMode =
  DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE;

let cachedTimeSensitivitySourceMode =
  DEFAULT_TIME_SENSITIVITY_SOURCE_MODE;

let cachedTimeSensitivityWarmupJumpMinutes =
  DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES;

let cachedSquashingEnabled =
  DEFAULT_ENABLE_SQUASHING;

let cachedSquashedCritterDurationSeconds =
  DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS;

let cachedPauseCrittersWhenGamePaused =
  DEFAULT_PAUSE_CRITTERS_WHEN_GAME_PAUSED;

let cachedPreventSquashingWhenGamePaused =
  DEFAULT_PREVENT_SQUASHING_WHEN_GAME_PAUSED;

let cachedHiddenTokensCanSquashCritters =
  DEFAULT_HIDDEN_TOKENS_CAN_SQUASH_CRITTERS;

let cachedSuppressNpcSquashChatMessages =
  DEFAULT_SUPPRESS_NPC_SQUASH_CHAT_MESSAGES;

let cachedSuppressNpcSquashStatistics =
  DEFAULT_SUPPRESS_NPC_SQUASH_STATISTICS;

let cachedAutoAnnounceSquashingMilestones =
  DEFAULT_AUTO_ANNOUNCE_SQUASHING_MILESTONES;

let cachedShowDebugOverlayButton =
  DEFAULT_SHOW_DEBUG_OVERLAY_BUTTON;

let ambientCrittersSettingsConfigHookRegistered =
  false;

let ambientCrittersSettingsMaintenanceActions =
  Object.freeze({});

/**
 * Register every Ambient Critters setting.
 *
 * This function must be called once during Foundry's init hook before any
 * module code attempts to read the registered settings.
 */
export function registerAmbientCritterSettings({
  onClearCritterPopulationsRequested = null,
  onPrepareUninstallRequested = null
} = {}) {
  ambientCrittersSettingsMaintenanceActions =
    Object.freeze({
      onClearCritterPopulationsRequested,
      onPrepareUninstallRequested
    });

  const settings =
    globalThis.game?.settings;

  if (
    !settings ||
    typeof settings.register !==
      "function"
  ) {
    throw new Error(
      `${MODULE_ID} | Foundry game settings are unavailable.`
    );
  }

  registerDebugLoggingSetting(settings);

  registerMaximumCrittersSetting(
    settings
  );

  settings.register(MODULE_ID, POPULATION_PERFORMANCE_MODE_SETTING, {
    name: "Population Performance Mode",
    hint: "Applies only to this client. Adaptive Population gradually fades out critters during sustained backlog, then slowly restores them when capacity recovers. High Density processes every due critter without a simulation CPU allowance or automatic display reductions; lower FPS and slower interface response are accepted to retain the population. Your explicit device and GM overview limits still apply. Scene requests and other users are unchanged.",
    scope: "client", config: true, type: String, default: "adaptive",
    choices: {adaptive: "Adaptive Population", "high-density": "High Density"},
    onChange: value => { cachedPopulationPerformanceMode = normalisePopulationPerformanceMode(value); }
  });

  registerMaximumGmOverviewCrittersSetting(
    settings
  );

  registerCritterRefreshRateSetting(
    settings
  );

  settings.register(MODULE_ID, TARGET_SCENE_FPS_SETTING, {
    name: "Adaptive Scene FPS Target",
    hint: "Optional target for this device in Adaptive Population mode. Caps critter updates at the target, then lowers their cadence during sustained scene slowness when critters consume significant CPU time. Recovery is gradual. Off preserves manual cadence; High Density ignores this option. The texture refresh setting remains a separate ceiling.",
    scope: "client", config: true, type: Number, default: 0,
    choices: TARGET_SCENE_FPS_CHOICES,
    onChange: value => { cachedTargetSceneFps = normaliseTargetSceneFps(value); }
  });

  registerLevelAwarenessProviderModeSetting(
    settings
  );

  registerTimeSensitivitySourceSetting(
    settings
  );

  registerTimeSensitivityWarmupJumpSetting(
    settings
  );

  registerLevelAwarenessSettingsConfigHook();

  registerEnableSquashingSetting(
    settings
  );

  registerSquashedCritterDurationSetting(
    settings
  );

  registerPauseCrittersWhenGamePausedSetting(
    settings
  );

  registerPreventSquashingWhenGamePausedSetting(
    settings
  );

  registerHiddenTokensCanSquashCrittersSetting(
    settings
  );

  registerSuppressNpcSquashChatMessagesSetting(
    settings
  );

  registerSuppressNpcSquashStatisticsSetting(
    settings
  );

  registerAutoAnnounceSquashingMilestonesSetting(
    settings
  );

  registerShowDebugOverlayButtonSetting(
    settings
  );

  registerSquashingStatisticsReportSetting(
    settings
  );

  registerResetSquashingSetting(
    settings
  );

  registerLifetimeSquashingStatisticsSetting(
    settings
  );

  initialiseCachedSettings(
    settings
  );
}

/**
 * Register the local maximum critter population setting.
 *
 * This setting affects only the current browser or Foundry client. Changing
 * it emits a local hook so lifecycle.js can rebuild the current population.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerMaximumCrittersSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    MAXIMUM_CRITTERS_SETTING,
    {
      name:
        "Maximum Critters on This Device",

      hint:
        "Limits how many Ambient Critters this browser renders. Lower this value on slower devices. This does not affect other connected users.",

      scope: "client",
      config: true,
      type: Number,

      default:
        DEFAULT_CLIENT_MAXIMUM_CRITTERS,

      range: {
        min:
          MINIMUM_CRITTER_COUNT,

        max:
          MAXIMUM_CRITTER_COUNT,

        step:
          MAXIMUM_CRITTER_COUNT_STEP
      },

      onChange: (value) => {
        const maximumCritters =
          normaliseMaximumCritters(
            value
          );

        globalThis.Hooks?.callAll?.(
          MAXIMUM_CRITTERS_CHANGED_HOOK,
          maximumCritters
        );
      }
    }
  );
}

/**
 * Register the local unrestricted-GM overview cohort ceiling.
 *
 * This setting limits only the persistent render cohort used when the current
 * client has unrestricted Scene vision. It does not reduce population creation
 * and does not affect constrained player or token vision.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerMaximumGmOverviewCrittersSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING,
    {
      name:
        "Maximum Critters in GM Overview",

      hint:
        "Limits the persistent critter cohort rendered in unrestricted GM overview on this device; Adaptive Population may reduce it further for screen density or performance. High Density respects this explicit limit without automatic reductions. Set 0 for unlimited GM overview rendering, including during profiling. The device population limit still applies. Player and token vision are unaffected.",

      scope: "client",
      config: true,
      type: Number,

      default:
        DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS,

      range: {
        min:
          MINIMUM_GM_OVERVIEW_CRITTER_COUNT,

        max:
          MAXIMUM_GM_OVERVIEW_CRITTER_COUNT,

        step:
          GM_OVERVIEW_CRITTER_COUNT_STEP
      },

      onChange: (value) => {
        cachedMaximumGmOverviewCritters =
          normaliseMaximumGmOverviewCritters(
            value
          );

        console.log(
          `${MODULE_ID} | Local unrestricted-GM overview critter ceiling changed to ${cachedMaximumGmOverviewCritters}.`
        );
      }
    }
  );
}

/**
 * Register the local critter texture refresh-rate setting.
 *
 * This controls how often visible critter sprites receive a new animation
 * texture. It does not alter the logical animation speed.
 *
 * A critter may advance logically at 150 frames per second while textures are
 * refreshed only 30 times per second. Intermediate source frames are skipped
 * while the overall animation-cycle duration remains unchanged.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerCritterRefreshRateSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    CRITTER_REFRESH_RATE_SETTING,
    {
      name:
        "Critter Refresh Rate",

      hint:
        "Sets the maximum number of visible critter texture updates per second on this device. Lower values improve performance while preserving animation speed by skipping intermediate frames.",

      scope: "client",
      config: true,
      type: Number,

      default:
        DEFAULT_CRITTER_REFRESH_RATE,

      range: {
        min:
          MINIMUM_CRITTER_REFRESH_RATE,

        max:
          MAXIMUM_CRITTER_REFRESH_RATE,

        step:
          CRITTER_REFRESH_RATE_STEP
      },

      onChange: (value) => {
        cachedCritterRefreshRate =
          normaliseCritterRefreshRate(
            value
          );

        console.log(
          `${MODULE_ID} | Local critter refresh rate changed to ${cachedCritterRefreshRate} FPS.`
        );
      }
    }
  );
}

/**
 * Register the World-wide level-awareness provider setting.
 *
 * This is deliberately a module setting rather than a Scene flag. The GM
 * chooses whether Ambient Critters should use only the Base Level, auto-detect
 * supported level providers, or force a known provider. Individual Scenes may
 * then choose a critter level only when this global capability is active.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerLevelAwarenessProviderModeSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    LEVEL_AWARENESS_PROVIDER_MODE_SETTING,
    {
      name:
        "Level Awareness Provider",

      hint:
        createLevelAwarenessProviderHint(),

      scope: "world",
      config:
        shouldShowLevelAwarenessProviderSetting(),
      type: String,

      choices:
        createAvailableLevelAwarenessProviderChoices(),

      default:
        DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE,

      onChange: (value) => {
        cachedLevelAwarenessProviderMode =
          normaliseLevelAwarenessProviderMode(
            value
          );

        globalThis.Hooks?.callAll?.(
          LEVEL_AWARENESS_PROVIDER_MODE_CHANGED_HOOK,
          cachedLevelAwarenessProviderMode
        );

        console.log(
          `${MODULE_ID} | World level-awareness provider mode changed to ${cachedLevelAwarenessProviderMode}.`
        );
      }
    }
  );
}

/**
 * Register the World-wide time sensitivity source setting.
 *
 * Auto-detection uses supported calendar/time modules only. Foundry core time
 * can be selected explicitly for testing or worlds that intentionally use core
 * world time without a calendar module.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerTimeSensitivitySourceSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    TIME_SENSITIVITY_SOURCE_SETTING,
    {
      name:
        "Critter Time Source",

      hint:
        "Controls whether critter activity schedules use Phil's Day&Night Cycle. Worlds without Phil's module ignore time sensitivity.",

      scope:
        "world",

      config:
        true,

      type:
        String,

      choices:
        TIME_SENSITIVITY_SOURCE_LABELS,

      default:
        DEFAULT_TIME_SENSITIVITY_SOURCE_MODE,

      onChange: (value) => {
        cachedTimeSensitivitySourceMode =
          normaliseTimeSensitivitySourceMode(
            value
          );

        globalThis.Hooks?.callAll?.(
          TIME_SENSITIVITY_SOURCE_CHANGED_HOOK,
          cachedTimeSensitivitySourceMode
        );

        console.log(
          `${MODULE_ID} | World critter time source changed to ${cachedTimeSensitivitySourceMode}.`
        );
      }
    }
  );
}

/**
 * Register the large time-jump warm-up threshold setting.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerTimeSensitivityWarmupJumpSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING,
    {
      name:
        "Time Jump Warm-Up Threshold",

      hint:
        "When the configured time source jumps by at least this many in-world minutes, Ambient Critters rebuilds and warms the local population instead of only updating active caps.",

      scope:
        "world",

      config:
        true,

      type:
        Number,

      default:
        DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,

      range: {
        min:
          MINIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,

        max:
          MAXIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,

        step:
          TIME_SENSITIVITY_WARMUP_JUMP_STEP_MINUTES
      },

      onChange: (value) => {
        cachedTimeSensitivityWarmupJumpMinutes =
          normaliseTimeSensitivityWarmupJumpMinutes(
            value
          );
      }
    }
  );
}

/**
 * Register the World-wide squashing enable setting.
 *
 * This setting is World-scoped because every connected client must agree
 * whether token movement may squash critters.
 *
 * Confirmed critters remain on their death frame, fade away, and are replaced
 * by a fresh lifecycle.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerEnableSquashingSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    ENABLE_SQUASHING_SETTING,
    {
      name:
        "Enable Critter Squashing",

      hint:
        "Allows tokens to squash supported critters by moving across them. Confirmed deaths, fading, and fresh respawns are synchronised between connected clients.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_ENABLE_SQUASHING,

      onChange: (value) => {
        cachedSquashingEnabled =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          SQUASHING_ENABLED_CHANGED_HOOK,
          cachedSquashingEnabled
        );

        console.log(
          `${MODULE_ID} | World critter squashing ${cachedSquashingEnabled ? "enabled" : "disabled"}.`
        );
      }
    }
  );
}

/**
 * Register the World-wide squashed-critter death-hold duration.
 *
 * This controls how long a confirmed dead critter remains fully visible on its
 * death frame before its fixed code-owned fade begins.
 *
 * The duration applies when a new authoritative death record is created.
 * Changing it does not rewrite timestamps on deaths already in progress.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerSquashedCritterDurationSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    SQUASHED_CRITTER_DURATION_SETTING,
    {
      name:
        "Squashed Critter Duration",

      hint:
        "Sets how many seconds a squashed critter remains fully visible on its death frame before fading away and being replaced by a fresh critter.",

      scope: "world",
      config: true,
      type: Number,

      default:
        DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS,

      range: {
        min:
          MINIMUM_SQUASHED_CRITTER_DURATION_SECONDS,

        max:
          MAXIMUM_SQUASHED_CRITTER_DURATION_SECONDS,

        step:
          SQUASHED_CRITTER_DURATION_STEP_SECONDS
      },

      onChange: (value) => {
        cachedSquashedCritterDurationSeconds =
          normaliseSquashedCritterDurationSeconds(
            value
          );

        globalThis.Hooks?.callAll?.(
          SQUASHED_CRITTER_DURATION_CHANGED_HOOK,
          cachedSquashedCritterDurationSeconds
        );

        console.log(
          `${MODULE_ID} | Squashed critter duration changed to ${cachedSquashedCritterDurationSeconds} seconds.`
        );
      }
    }
  );
}

/**
 * Register the GM-controlled public milestone-announcement preference.
 *
 * Milestones are generated only from authoritative fatal squash
 * confirmations. Nonfatal, zero-damage, duplicate, and respawn events never
 * qualify.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerPauseCrittersWhenGamePausedSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING,
    {
      name:
        "Pause Critters When Game Is Paused",

      hint:
        "When enabled, Ambient Critters stop animating and stop advancing behaviour while Foundry's game pause is active. Existing critters remain visible in place.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_PAUSE_CRITTERS_WHEN_GAME_PAUSED,

      onChange: (value) => {
        cachedPauseCrittersWhenGamePaused =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          PAUSE_CRITTERS_WHEN_GAME_PAUSED_CHANGED_HOOK,
          cachedPauseCrittersWhenGamePaused
        );

        console.log(
          `${MODULE_ID} | World paused-animation policy ${cachedPauseCrittersWhenGamePaused ? "enabled" : "disabled"}.`
        );
      }
    }
  );
}

/**
 * Register the World-wide paused-squashing policy.
 *
 * This controls whether token movement may create squashing side effects while
 * Foundry's game pause is active.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerPreventSquashingWhenGamePausedSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING,
    {
      name:
        "Prevent Squashing While Paused",

      hint:
        "When enabled, tokens cannot squash critters while Foundry's game pause is active. This prevents paused scenes from generating accidental deaths or statistics.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_PREVENT_SQUASHING_WHEN_GAME_PAUSED,

      onChange: (value) => {
        cachedPreventSquashingWhenGamePaused =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          PREVENT_SQUASHING_WHEN_GAME_PAUSED_CHANGED_HOOK,
          cachedPreventSquashingWhenGamePaused
        );

        console.log(
          `${MODULE_ID} | World paused-squashing prevention ${cachedPreventSquashingWhenGamePaused ? "enabled" : "disabled"}.`
        );
      }
    }
  );
}

/**
 * Register the World-wide hidden-token squashing policy.
 *
 * Hidden tokens are prevented from squashing critters by default so invisible
 * monsters, GM-only placeholders, and hidden hazards do not visibly interact
 * with ambient wildlife unless the GM explicitly enables it.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerHiddenTokensCanSquashCrittersSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING,
    {
      name:
        "Hidden Tokens Can Squash Critters",

      hint:
        "Allows hidden tokens to squash critters. Disabled by default so invisible or GM-only tokens do not create visible ambient interactions.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_HIDDEN_TOKENS_CAN_SQUASH_CRITTERS,

      onChange: (value) => {
        cachedHiddenTokensCanSquashCritters =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_CHANGED_HOOK,
          cachedHiddenTokensCanSquashCritters
        );

        console.log(
          `${MODULE_ID} | World hidden-token squashing ${cachedHiddenTokensCanSquashCritters ? "enabled" : "disabled"}.`
        );
      }
    }
  );
}

/**
 * Register the World-wide NPC squash chat-message policy.
 *
 * This suppresses public player-facing chat messages caused by NPC or
 * non-player token squashes while preserving player-facing messages for
 * player-owned or player-character activity when those systems are enabled.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerSuppressNpcSquashChatMessagesSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING,
    {
      name:
        "Suppress NPC Squash Chat Messages",

      hint:
        "Prevents NPC-generated critter squashing from posting public chat messages. Useful for avoiding noise from disposable monsters and background creatures.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_SUPPRESS_NPC_SQUASH_CHAT_MESSAGES,

      onChange: (value) => {
        cachedSuppressNpcSquashChatMessages =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_CHANGED_HOOK,
          cachedSuppressNpcSquashChatMessages
        );
      }
    }
  );
}

/**
 * Register the World-wide NPC squash statistics policy.
 *
 * This allows the statistics layer to exclude NPC-generated critter squashes
 * from player-facing cumulative statistics, while still letting the squashing
 * system process ordinary critter deaths.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerSuppressNpcSquashStatisticsSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    SUPPRESS_NPC_SQUASH_STATISTICS_SETTING,
    {
      name:
        "Suppress NPC Squash Statistics",

      hint:
        "Excludes NPC-generated critter squashes from player-facing squashing statistics when enabled. This keeps reports focused on meaningful player activity.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_SUPPRESS_NPC_SQUASH_STATISTICS,

      onChange: (value) => {
        cachedSuppressNpcSquashStatistics =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          SUPPRESS_NPC_SQUASH_STATISTICS_CHANGED_HOOK,
          cachedSuppressNpcSquashStatistics
        );
      }
    }
  );
}

/**
 * Register the GM-controlled public milestone-announcement preference.
 *
 * Milestones are generated only from authoritative fatal squash
 * confirmations. Nonfatal, zero-damage, duplicate, and respawn events never
 * qualify.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerAutoAnnounceSquashingMilestonesSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING,
    {
      name:
        "Automatically Announce Squashing Milestones",

      hint:
        "Posts public chat messages when a token reaches a personal critter-type or all-critter fatal-squash milestone.",

      scope: "world",
      config: true,
      type: Boolean,

      default:
        DEFAULT_AUTO_ANNOUNCE_SQUASHING_MILESTONES,

      onChange: (value) => {
        cachedAutoAnnounceSquashingMilestones =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          AUTO_ANNOUNCE_SQUASHING_MILESTONES_CHANGED_HOOK,
          cachedAutoAnnounceSquashingMilestones
        );
      }
    }
  );
}

/**
 * Register the local GM debug-overlay button preference.
 *
 * The debug overlay remains a local diagnostic facility. This setting controls
 * only whether its Scene Controls button is exposed on this browser. Turning the
 * setting off emits a local hook so the debug-control subsystem can remove the
 * button and destroy any currently active overlay immediately.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function registerShowDebugOverlayButtonSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    SHOW_DEBUG_OVERLAY_BUTTON_SETTING,
    {
      name:
        "Show Debug Overlay Button",

      hint:
        "Shows the local GM-only Critter Debug button in Scene Controls. Intended for development and diagnostics. Disabled by default.",

      scope:
        "client",

      config:
        true,

      type:
        Boolean,

      default:
        DEFAULT_SHOW_DEBUG_OVERLAY_BUTTON,

      onChange: (value) => {
        cachedShowDebugOverlayButton =
          normaliseBoolean(
            value
          );

        globalThis.Hooks?.callAll?.(
          SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK,
          cachedShowDebugOverlayButton
        );
      }
    }
  );
}

/**
 * Report a setting initialisation failure after restoring its default.
 *
 * @param {object} options - Diagnostic values.
 * @param {string} options.settingKey - Foundry setting key.
 * @param {string} options.settingDescription - Human-readable setting label.
 * @param {unknown} options.fallbackValue - Default value now in use.
 * @param {Error} options.error - Original failure.
 */
function reportSettingInitialisationFailure({
  settingKey,
  settingDescription,
  fallbackValue,
  error
}) {
  reportDiagnostic({
    code:
      "config.settings.initialise-failed",
    severity:
      "warn",
    message:
      `Could not initialise the ${settingDescription}.`,
    context: {
      settingKey,
      fallbackValue
    },
    nextAction:
      "Check the stored setting value and Foundry setting registration; Ambient Critters will use the default value for this session.",
    error
  });
}

/**
 * Initialise cached settings after registration.
 *
 * Client and World values are available through game.settings.get after their
 * setting definitions have been registered.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
function initialiseCachedSettings(
  settings
) {
  try {
    cachedPopulationPerformanceMode = normalisePopulationPerformanceMode(
      settings.get(MODULE_ID, POPULATION_PERFORMANCE_MODE_SETTING)
    );
  } catch {
    cachedPopulationPerformanceMode = "adaptive";
  }
  try {
    cachedTargetSceneFps = normaliseTargetSceneFps(settings.get(MODULE_ID, TARGET_SCENE_FPS_SETTING));
  } catch {
    cachedTargetSceneFps = 0;
  }
  try {
    cachedMaximumGmOverviewCritters =
      normaliseMaximumGmOverviewCritters(
        settings.get(
          MODULE_ID,
          MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING
        )
      );
  } catch (error) {
    cachedMaximumGmOverviewCritters =
      DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS;

    reportSettingInitialisationFailure({
      settingKey:
        MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING,
      settingDescription:
        "local unrestricted-GM overview critter ceiling setting",
      fallbackValue:
        DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS,
      error
    });
  }

  try {
    cachedCritterRefreshRate =
      normaliseCritterRefreshRate(
        settings.get(
          MODULE_ID,
          CRITTER_REFRESH_RATE_SETTING
        )
      );
  } catch (error) {
    cachedCritterRefreshRate =
      DEFAULT_CRITTER_REFRESH_RATE;

    reportSettingInitialisationFailure({
      settingKey:
        CRITTER_REFRESH_RATE_SETTING,
      settingDescription:
        "local critter refresh-rate setting",
      fallbackValue:
        DEFAULT_CRITTER_REFRESH_RATE,
      error
    });
  }

  try {
    cachedLevelAwarenessProviderMode =
      normaliseLevelAwarenessProviderMode(
        settings.get(
          MODULE_ID,
          LEVEL_AWARENESS_PROVIDER_MODE_SETTING
        )
      );
  } catch (error) {
    cachedLevelAwarenessProviderMode =
      DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE;

    reportSettingInitialisationFailure({
      settingKey:
        LEVEL_AWARENESS_PROVIDER_MODE_SETTING,
      settingDescription:
        "World level-awareness provider setting",
      fallbackValue:
        DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE,
      error
    });
  }

  try {
    cachedTimeSensitivitySourceMode =
      normaliseTimeSensitivitySourceMode(
        settings.get(
          MODULE_ID,
          TIME_SENSITIVITY_SOURCE_SETTING
        )
      );
  } catch (error) {
    cachedTimeSensitivitySourceMode =
      DEFAULT_TIME_SENSITIVITY_SOURCE_MODE;

    reportSettingInitialisationFailure({
      settingKey:
        TIME_SENSITIVITY_SOURCE_SETTING,
      settingDescription:
        "World critter time source setting",
      fallbackValue:
        DEFAULT_TIME_SENSITIVITY_SOURCE_MODE,
      error
    });
  }

  try {
    cachedTimeSensitivityWarmupJumpMinutes =
      normaliseTimeSensitivityWarmupJumpMinutes(
        settings.get(
          MODULE_ID,
          TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING
        )
      );
  } catch (error) {
    cachedTimeSensitivityWarmupJumpMinutes =
      DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES;

    reportSettingInitialisationFailure({
      settingKey:
        TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING,
      settingDescription:
        "time jump warm-up threshold setting",
      fallbackValue:
        DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
      error
    });
  }

  try {
    cachedSquashingEnabled =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          ENABLE_SQUASHING_SETTING
        )
      );
  } catch (error) {
    cachedSquashingEnabled =
      DEFAULT_ENABLE_SQUASHING;

    reportSettingInitialisationFailure({
      settingKey:
        ENABLE_SQUASHING_SETTING,
      settingDescription:
        "World squashing setting",
      fallbackValue:
        DEFAULT_ENABLE_SQUASHING,
      error
    });
  }

  try {
    cachedSquashedCritterDurationSeconds =
      normaliseSquashedCritterDurationSeconds(
        settings.get(
          MODULE_ID,
          SQUASHED_CRITTER_DURATION_SETTING
        )
      );
  } catch (error) {
    cachedSquashedCritterDurationSeconds =
      DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS;

    reportSettingInitialisationFailure({
      settingKey:
        SQUASHED_CRITTER_DURATION_SETTING,
      settingDescription:
        "squashed critter duration setting",
      fallbackValue:
        DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS,
      error
    });
  }

  try {
    cachedPauseCrittersWhenGamePaused =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING
        )
      );
  } catch (error) {
    cachedPauseCrittersWhenGamePaused =
      DEFAULT_PAUSE_CRITTERS_WHEN_GAME_PAUSED;

    reportSettingInitialisationFailure({
      settingKey:
        PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING,
      settingDescription:
        "paused-animation setting",
      fallbackValue:
        DEFAULT_PAUSE_CRITTERS_WHEN_GAME_PAUSED,
      error
    });
  }

  try {
    cachedPreventSquashingWhenGamePaused =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING
        )
      );
  } catch (error) {
    cachedPreventSquashingWhenGamePaused =
      DEFAULT_PREVENT_SQUASHING_WHEN_GAME_PAUSED;

    reportSettingInitialisationFailure({
      settingKey:
        PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING,
      settingDescription:
        "paused-squashing setting",
      fallbackValue:
        DEFAULT_PREVENT_SQUASHING_WHEN_GAME_PAUSED,
      error
    });
  }

  try {
    cachedHiddenTokensCanSquashCritters =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING
        )
      );
  } catch (error) {
    cachedHiddenTokensCanSquashCritters =
      DEFAULT_HIDDEN_TOKENS_CAN_SQUASH_CRITTERS;

    reportSettingInitialisationFailure({
      settingKey:
        HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING,
      settingDescription:
        "hidden-token squashing setting",
      fallbackValue:
        DEFAULT_HIDDEN_TOKENS_CAN_SQUASH_CRITTERS,
      error
    });
  }

  try {
    cachedSuppressNpcSquashChatMessages =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING
        )
      );
  } catch (error) {
    cachedSuppressNpcSquashChatMessages =
      DEFAULT_SUPPRESS_NPC_SQUASH_CHAT_MESSAGES;

    reportSettingInitialisationFailure({
      settingKey:
        SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING,
      settingDescription:
        "NPC squash chat-message setting",
      fallbackValue:
        DEFAULT_SUPPRESS_NPC_SQUASH_CHAT_MESSAGES,
      error
    });
  }

  try {
    cachedSuppressNpcSquashStatistics =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          SUPPRESS_NPC_SQUASH_STATISTICS_SETTING
        )
      );
  } catch (error) {
    cachedSuppressNpcSquashStatistics =
      DEFAULT_SUPPRESS_NPC_SQUASH_STATISTICS;

    reportSettingInitialisationFailure({
      settingKey:
        SUPPRESS_NPC_SQUASH_STATISTICS_SETTING,
      settingDescription:
        "NPC squash statistics setting",
      fallbackValue:
        DEFAULT_SUPPRESS_NPC_SQUASH_STATISTICS,
      error
    });
  }

  try {
    cachedAutoAnnounceSquashingMilestones =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING
        )
      );
  } catch (error) {
    cachedAutoAnnounceSquashingMilestones =
      DEFAULT_AUTO_ANNOUNCE_SQUASHING_MILESTONES;

    reportSettingInitialisationFailure({
      settingKey:
        AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING,
      settingDescription:
        "automatic squashing milestone-announcement setting",
      fallbackValue:
        DEFAULT_AUTO_ANNOUNCE_SQUASHING_MILESTONES,
      error
    });
  }

  try {
    cachedShowDebugOverlayButton =
      normaliseBoolean(
        settings.get(
          MODULE_ID,
          SHOW_DEBUG_OVERLAY_BUTTON_SETTING
        )
      );
  } catch (error) {
    cachedShowDebugOverlayButton =
      DEFAULT_SHOW_DEBUG_OVERLAY_BUTTON;

    reportSettingInitialisationFailure({
      settingKey:
        SHOW_DEBUG_OVERLAY_BUTTON_SETTING,
      settingDescription:
        "local debug-overlay button setting",
      fallbackValue:
        DEFAULT_SHOW_DEBUG_OVERLAY_BUTTON,
      error
    });
  }
}

/**
 * Return the maximum population allowed by the current client.
 *
 * @returns {number} Maximum critter count for this client.
 */
export function getMaximumCritterCount() {
  const settings =
    globalThis.game?.settings;

  if (
    !settings ||
    typeof settings.get !==
      "function"
  ) {
    return DEFAULT_CLIENT_MAXIMUM_CRITTERS;
  }

  try {
    return normaliseMaximumCritters(
      settings.get(
        MODULE_ID,
        MAXIMUM_CRITTERS_SETTING
      )
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "config.settings.maximum-critters-read-failed",
      severity:
        "warn",
      message:
        "Could not read the local maximum critter setting.",
      context: {
        settingKey:
          MAXIMUM_CRITTERS_SETTING,
        fallbackValue:
          DEFAULT_CLIENT_MAXIMUM_CRITTERS
      },
      nextAction:
        "Check the local client setting value; Ambient Critters will use the default maximum critter count.",
      error
    });

    return DEFAULT_CLIENT_MAXIMUM_CRITTERS;
  }
}

/**
 * Return the local unrestricted-GM overview cohort ceiling.
 *
 * @returns {number} Maximum selected overview cohort size for this client.
 */
export function getMaximumGmOverviewCritterCount() {
  return cachedMaximumGmOverviewCritters;
}

/**
 * Return the local visible critter texture refresh rate.
 *
 * This value is separate from each preset's logical animation rate.
 *
 * @returns {number} Maximum texture refreshes per second.
 */
export function getCritterRefreshRate() {
  return cachedCritterRefreshRate;
}

/**
 * Return the World-wide level-awareness provider mode.
 *
 * This setting decides whether level support is disabled, auto-detected, or
 * forced to a particular provider. It is intentionally global rather than
 * Scene-owned so ordinary Scene Configuration stays focused on gameplay
 * choices.
 *
 * @returns {string} Level-awareness provider mode.
 */
export function getLevelAwarenessProviderMode() {
  return cachedLevelAwarenessProviderMode;
}

/**
 * Return the World-wide critter time source mode.
 *
 * @returns {string} Time sensitivity source mode.
 */
export function getTimeSensitivitySourceMode() {
  return cachedTimeSensitivitySourceMode;
}

/**
 * Return the large time-jump warm-up threshold in minutes.
 *
 * @returns {number} Threshold minutes.
 */
export function getTimeSensitivityWarmupJumpMinutes() {
  return cachedTimeSensitivityWarmupJumpMinutes;
}

/**
 * Return the large time-jump warm-up threshold in seconds.
 *
 * @returns {number} Threshold seconds.
 */
export function getTimeSensitivityWarmupJumpSeconds() {
  return cachedTimeSensitivityWarmupJumpMinutes *
    60;
}

/**
 * Return whether the World currently permits critter squashing.
 *
 * @returns {boolean} True when squashing is enabled.
 */
export function isCritterSquashingEnabled() {
  return cachedSquashingEnabled;
}

/**
 * Return the configured fully visible death-hold duration in seconds.
 *
 * @returns {number} Whole-number hold duration in seconds.
 */
export function getSquashedCritterDurationSeconds() {
  return cachedSquashedCritterDurationSeconds;
}

/**
 * Return the configured fully visible death-hold duration in milliseconds.
 *
 * This is the value passed to createCritterDeathRecord() as holdDurationMs.
 *
 * @returns {number} Hold duration in milliseconds.
 */
export function getSquashedCritterDurationMs() {
  return (
    cachedSquashedCritterDurationSeconds *
    1000
  );
}

/**
 * Return whether critter animation and behaviour should pause while Foundry's
 * game pause is active.
 *
 * @returns {boolean} True when paused games should pause critters.
 */
export function shouldPauseCrittersWhenGamePaused() {
  return cachedPauseCrittersWhenGamePaused;
}

/**
 * Return whether squashing should be disabled while Foundry's game pause is
 * active.
 *
 * @returns {boolean} True when paused games should prevent squashing.
 */
export function shouldPreventSquashingWhenGamePaused() {
  return cachedPreventSquashingWhenGamePaused;
}

/**
 * Return whether hidden tokens may squash critters.
 *
 * @returns {boolean} True when hidden tokens can squash critters.
 */
export function canHiddenTokensSquashCritters() {
  return cachedHiddenTokensCanSquashCritters;
}

/**
 * Return whether NPC-generated squashing chat messages should be suppressed.
 *
 * @returns {boolean} True when NPC-generated public chat should be suppressed.
 */
export function shouldSuppressNpcSquashChatMessages() {
  return cachedSuppressNpcSquashChatMessages;
}

/**
 * Return whether NPC-generated squashing statistics should be suppressed.
 *
 * @returns {boolean} True when NPC-generated statistics should be suppressed.
 */
export function shouldSuppressNpcSquashStatistics() {
  return cachedSuppressNpcSquashStatistics;
}

/**
 * Return whether the authoritative GM should announce personal fatal-squash
 * milestones in public chat.
 *
 * @returns {boolean} True when automatic announcements are enabled.
 */
export function shouldAutoAnnounceSquashingMilestones() {
  return cachedAutoAnnounceSquashingMilestones;
}

/**
 * Return whether the local GM debug-overlay Scene Controls button is enabled.
 *
 * @returns {boolean} True when the local button should be exposed.
 */
export function shouldShowDebugOverlayButton() {
  return cachedShowDebugOverlayButton;
}

/**
 * Register a small Settings UI hook so a single unavailable provider selector is
 * visually disabled instead of appearing like a meaningful choice.
 */
function registerLevelAwarenessSettingsConfigHook() {
  if (
    ambientCrittersSettingsConfigHookRegistered
  ) {
    return;
  }

  ambientCrittersSettingsConfigHookRegistered =
    true;

  globalThis.Hooks?.on?.(
    "renderSettingsConfig",
    (_application, html) => {
      groupAmbientCritterSettingsRows(
        html
      );

      activateSettingsConfigMaintenanceControls(
        resolveSettingsConfigRoot(
          html
        ),
        ambientCrittersSettingsMaintenanceActions
      );

      activateSettingsConfigProfilerControls(resolveSettingsConfigRoot(html));
      activateOptionalCompanionLink(resolveSettingsConfigRoot(html));

      if (
        !shouldShowLevelAwarenessProviderSetting() ||
        Object.keys(
          createAvailableLevelAwarenessProviderChoices()
        ).length > 1
      ) {
        return;
      }

      const select =
        findSettingsSelect(
          html,
          `${MODULE_ID}.${LEVEL_AWARENESS_PROVIDER_MODE_SETTING}`
        );

      if (!select) {
        return;
      }

      select.disabled =
        true;

      select.title =
        "Base Level is the only level-awareness provider available in this Foundry setup.";

      const settingRow =
        typeof select.closest === "function"
          ? select.closest(
            ".form-group"
          ) ??
            select.closest(
              "li"
            ) ??
            select.parentElement
          : null;

      settingRow?.style?.setProperty?.(
        "opacity",
        "0.65"
      );
    }
  );
}

export {
  LEVEL_AWARENESS_PROVIDER_MODES,
  TIME_SENSITIVITY_SOURCE_MODES,
  MAXIMUM_CRITTERS_CHANGED_HOOK,
  LEVEL_AWARENESS_PROVIDER_MODE_CHANGED_HOOK,
  TIME_SENSITIVITY_SOURCE_CHANGED_HOOK,
  TIME_SENSITIVITY_WARMUP_REQUESTED_HOOK,
  SQUASHING_ENABLED_CHANGED_HOOK,
  SQUASHED_CRITTER_DURATION_CHANGED_HOOK,
  PAUSE_CRITTERS_WHEN_GAME_PAUSED_CHANGED_HOOK,
  PREVENT_SQUASHING_WHEN_GAME_PAUSED_CHANGED_HOOK,
  HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_CHANGED_HOOK,
  SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_CHANGED_HOOK,
  SUPPRESS_NPC_SQUASH_STATISTICS_CHANGED_HOOK,
  AUTO_ANNOUNCE_SQUASHING_MILESTONES_CHANGED_HOOK,
  SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK,
  REQUEST_SQUASHING_STATISTICS_REPORT_HOOK,
  RESET_SQUASHING_HOOK
} from "./moduleSettingsConstants.js";

export {
  getStoredLifetimeSquashingStatistics,
  setStoredLifetimeSquashingStatistics,
  clearStoredLifetimeSquashingStatistics,
  createEmptyLifetimeSquashingStatisticsSetting,
  requestSquashingStatisticsReport,
  requestResetSquashing
} from "./moduleSettingsActions.js";
