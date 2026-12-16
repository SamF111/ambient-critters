// scripts/module/moduleDefaults.js
// Purpose: validate JSON defaults and share configuration limits across the module.

import moduleDefaultsData from "../../data/module-defaults.json" with {
  type:
    "json"
};

const MODULE_DEFAULTS_CONTEXT =
  "Ambient Critters module defaults";

export const MODULE_DEFAULTS =
  Object.freeze(
    validateModuleDefaults(
      moduleDefaultsData
    )
  );

export const MAXIMUM_CRITTER_COUNT_SETTING_DEFAULTS =
  MODULE_DEFAULTS.clientPerformance.maximumCritters;

export const DEFAULT_CLIENT_MAXIMUM_CRITTERS =
  MAXIMUM_CRITTER_COUNT_SETTING_DEFAULTS.default;

export const MINIMUM_CRITTER_COUNT =
  MAXIMUM_CRITTER_COUNT_SETTING_DEFAULTS.minimum;

export const MAXIMUM_CRITTER_COUNT =
  MAXIMUM_CRITTER_COUNT_SETTING_DEFAULTS.maximum;

export const MAXIMUM_CRITTER_COUNT_STEP =
  MAXIMUM_CRITTER_COUNT_SETTING_DEFAULTS.step;

export const GM_OVERVIEW_CRITTER_COUNT_SETTING_DEFAULTS =
  MODULE_DEFAULTS.clientPerformance.maximumGmOverviewCritters;

export const DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS =
  GM_OVERVIEW_CRITTER_COUNT_SETTING_DEFAULTS.default;

export const MINIMUM_GM_OVERVIEW_CRITTER_COUNT =
  GM_OVERVIEW_CRITTER_COUNT_SETTING_DEFAULTS.minimum;

export const MAXIMUM_GM_OVERVIEW_CRITTER_COUNT =
  GM_OVERVIEW_CRITTER_COUNT_SETTING_DEFAULTS.maximum;

export const GM_OVERVIEW_CRITTER_COUNT_STEP =
  GM_OVERVIEW_CRITTER_COUNT_SETTING_DEFAULTS.step;

export const CRITTER_REFRESH_RATE_SETTING_DEFAULTS =
  MODULE_DEFAULTS.clientPerformance.refreshRateFps;

export const DEFAULT_CRITTER_REFRESH_RATE =
  CRITTER_REFRESH_RATE_SETTING_DEFAULTS.default;

export const MINIMUM_CRITTER_REFRESH_RATE =
  CRITTER_REFRESH_RATE_SETTING_DEFAULTS.minimum;

export const MAXIMUM_CRITTER_REFRESH_RATE =
  CRITTER_REFRESH_RATE_SETTING_DEFAULTS.maximum;

export const CRITTER_REFRESH_RATE_STEP =
  CRITTER_REFRESH_RATE_SETTING_DEFAULTS.step;

export const TIME_SENSITIVITY_WARMUP_JUMP_SETTING_DEFAULTS =
  MODULE_DEFAULTS.timeSensitivity.warmupJumpMinutes;

export const DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES =
  TIME_SENSITIVITY_WARMUP_JUMP_SETTING_DEFAULTS.default;

export const MINIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES =
  TIME_SENSITIVITY_WARMUP_JUMP_SETTING_DEFAULTS.minimum;

export const MAXIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES =
  TIME_SENSITIVITY_WARMUP_JUMP_SETTING_DEFAULTS.maximum;

export const TIME_SENSITIVITY_WARMUP_JUMP_STEP_MINUTES =
  TIME_SENSITIVITY_WARMUP_JUMP_SETTING_DEFAULTS.step;

export const DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND =
  MODULE_DEFAULTS.levelAwareness.fallbackActiveElevationBand;

export const DEFAULT_SHOW_DEBUG_OVERLAY_BUTTON =
  MODULE_DEFAULTS.debug.showOverlayButton;

export const DEFAULT_ENABLE_SQUASHING =
  MODULE_DEFAULTS.squashing.enabled;

export const SQUASHED_CRITTER_DURATION_SETTING_DEFAULTS =
  MODULE_DEFAULTS.squashing.squashedCritterDurationSeconds;

export const DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS =
  SQUASHED_CRITTER_DURATION_SETTING_DEFAULTS.default;

export const MINIMUM_SQUASHED_CRITTER_DURATION_SECONDS =
  SQUASHED_CRITTER_DURATION_SETTING_DEFAULTS.minimum;

export const MAXIMUM_SQUASHED_CRITTER_DURATION_SECONDS =
  SQUASHED_CRITTER_DURATION_SETTING_DEFAULTS.maximum;

export const SQUASHED_CRITTER_DURATION_STEP_SECONDS =
  SQUASHED_CRITTER_DURATION_SETTING_DEFAULTS.step;

export const DEFAULT_PAUSE_CRITTERS_WHEN_GAME_PAUSED =
  MODULE_DEFAULTS.squashing.pauseCrittersWhenGamePaused;

export const DEFAULT_PREVENT_SQUASHING_WHEN_GAME_PAUSED =
  MODULE_DEFAULTS.squashing.preventSquashingWhenGamePaused;

export const DEFAULT_HIDDEN_TOKENS_CAN_SQUASH_CRITTERS =
  MODULE_DEFAULTS.squashing.hiddenTokensCanSquashCritters;

export const DEFAULT_SUPPRESS_NPC_SQUASH_CHAT_MESSAGES =
  MODULE_DEFAULTS.squashing.suppressNpcSquashChatMessages;

export const DEFAULT_SUPPRESS_NPC_SQUASH_STATISTICS =
  MODULE_DEFAULTS.squashing.suppressNpcSquashStatistics;

export const DEFAULT_AUTO_ANNOUNCE_SQUASHING_MILESTONES =
  MODULE_DEFAULTS.squashing.autoAnnounceSquashingMilestones;

function validateModuleDefaults(
  data
) {
  const root =
    assertPlainObject(
      data,
      MODULE_DEFAULTS_CONTEXT
    );

  const clientPerformance =
    assertPlainObject(
      root.clientPerformance,
      `${MODULE_DEFAULTS_CONTEXT}.clientPerformance`
    );

  const timeSensitivity =
    assertPlainObject(
      root.timeSensitivity,
      `${MODULE_DEFAULTS_CONTEXT}.timeSensitivity`
    );

  const levelAwareness =
    assertPlainObject(
      root.levelAwareness,
      `${MODULE_DEFAULTS_CONTEXT}.levelAwareness`
    );

  const debug =
    assertPlainObject(
      root.debug,
      `${MODULE_DEFAULTS_CONTEXT}.debug`
    );

  const squashing =
    assertPlainObject(
      root.squashing,
      `${MODULE_DEFAULTS_CONTEXT}.squashing`
    );

  return deepFreeze({
    clientPerformance:
      {
        maximumCritters:
          validateIntegerSettingRange(
            clientPerformance.maximumCritters,
            `${MODULE_DEFAULTS_CONTEXT}.clientPerformance.maximumCritters`,
            {
              minimumAllowed:
                1
            }
          ),

        maximumGmOverviewCritters:
          validateIntegerSettingRange(
            clientPerformance.maximumGmOverviewCritters,
            `${MODULE_DEFAULTS_CONTEXT}.clientPerformance.maximumGmOverviewCritters`,
            {
              minimumAllowed:
                0
            }
          ),

        refreshRateFps:
          validateIntegerSettingRange(
            clientPerformance.refreshRateFps,
            `${MODULE_DEFAULTS_CONTEXT}.clientPerformance.refreshRateFps`,
            {
              minimumAllowed:
                1
            }
          )
      },

    timeSensitivity:
      {
        warmupJumpMinutes:
          validateIntegerSettingRange(
            timeSensitivity.warmupJumpMinutes,
            `${MODULE_DEFAULTS_CONTEXT}.timeSensitivity.warmupJumpMinutes`
          )
      },

    levelAwareness:
      {
        fallbackActiveElevationBand:
          validateElevationBandTuple(
            levelAwareness.fallbackActiveElevationBand,
            `${MODULE_DEFAULTS_CONTEXT}.levelAwareness.fallbackActiveElevationBand`
          )
      },

    debug:
      {
        showOverlayButton:
          assertBoolean(
            debug.showOverlayButton,
            `${MODULE_DEFAULTS_CONTEXT}.debug.showOverlayButton`
          )
      },

    squashing:
      {
        enabled:
          assertBoolean(
            squashing.enabled,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.enabled`
          ),

        squashedCritterDurationSeconds:
          validateIntegerSettingRange(
            squashing.squashedCritterDurationSeconds,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.squashedCritterDurationSeconds`
          ),

        pauseCrittersWhenGamePaused:
          assertBoolean(
            squashing.pauseCrittersWhenGamePaused,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.pauseCrittersWhenGamePaused`
          ),

        preventSquashingWhenGamePaused:
          assertBoolean(
            squashing.preventSquashingWhenGamePaused,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.preventSquashingWhenGamePaused`
          ),

        hiddenTokensCanSquashCritters:
          assertBoolean(
            squashing.hiddenTokensCanSquashCritters,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.hiddenTokensCanSquashCritters`
          ),

        suppressNpcSquashChatMessages:
          assertBoolean(
            squashing.suppressNpcSquashChatMessages,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.suppressNpcSquashChatMessages`
          ),

        suppressNpcSquashStatistics:
          assertBoolean(
            squashing.suppressNpcSquashStatistics,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.suppressNpcSquashStatistics`
          ),

        autoAnnounceSquashingMilestones:
          assertBoolean(
            squashing.autoAnnounceSquashingMilestones,
            `${MODULE_DEFAULTS_CONTEXT}.squashing.autoAnnounceSquashingMilestones`
          )
      }
  });
}

function validateIntegerSettingRange(
  value,
  contextLabel,
  {
    minimumAllowed = 0
  } = {}
) {
  const range =
    assertPlainObject(
      value,
      contextLabel
    );

  const minimum =
    assertIntegerAtLeast(
      range.minimum,
      `${contextLabel}.minimum`,
      minimumAllowed
    );

  const maximum =
    assertIntegerAtLeast(
      range.maximum,
      `${contextLabel}.maximum`,
      minimum
    );

  const defaultValue =
    assertIntegerInRange(
      range.default,
      `${contextLabel}.default`,
      minimum,
      maximum
    );

  const step =
    assertIntegerAtLeast(
      range.step,
      `${contextLabel}.step`,
      1
    );

  return Object.freeze({
    default:
      defaultValue,

    minimum,

    maximum,

    step
  });
}

function assertPlainObject(
  value,
  contextLabel
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${contextLabel} must be an object.`
    );
  }

  if (
    Object.prototype.toString.call(
      value
    ) !==
      "[object Object]"
  ) {
    throw new TypeError(
      `${contextLabel} must be a plain object.`
    );
  }

  return value;
}

function assertBoolean(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${contextLabel} must be a boolean.`
    );
  }

  return value;
}

function assertIntegerAtLeast(
  value,
  contextLabel,
  minimum
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    )
  ) {
    throw new TypeError(
      `${contextLabel} must be an integer.`
    );
  }

  if (
    numericValue <
      minimum
  ) {
    throw new Error(
      `${contextLabel} must be greater than or equal to ${minimum}.`
    );
  }

  return numericValue;
}

function assertIntegerInRange(
  value,
  contextLabel,
  minimum,
  maximum
) {
  const numericValue =
    assertIntegerAtLeast(
      value,
      contextLabel,
      minimum
    );

  if (
    numericValue >
      maximum
  ) {
    throw new Error(
      `${contextLabel} must be less than or equal to ${maximum}.`
    );
  }

  return numericValue;
}

function validateElevationBandTuple(
  value,
  contextLabel
) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !==
      2
  ) {
    throw new TypeError(
      `${contextLabel} must be a [bottom, top] array.`
    );
  }

  const bottom =
    assertFiniteNumber(
      value[0],
      `${contextLabel}[0]`
    );

  const top =
    assertFiniteNumber(
      value[1],
      `${contextLabel}[1]`
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),

    top:
      Math.max(
        bottom,
        top
      )
  });
}

function assertFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${contextLabel} must be a finite number.`
    );
  }

  return numericValue;
}

function deepFreeze(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const nestedValue of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      nestedValue
    );
  }

  return Object.freeze(
    value
  );
}
