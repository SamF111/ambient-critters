// Purpose: Normalize preference values without reading or mutating the live preference cache.

import {
  DEFAULT_CLIENT_MAXIMUM_CRITTERS,
  MAXIMUM_CRITTER_COUNT,
  MINIMUM_CRITTER_COUNT,
  DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS,
  MAXIMUM_GM_OVERVIEW_CRITTER_COUNT,
  DEFAULT_CRITTER_REFRESH_RATE,
  MAXIMUM_CRITTER_REFRESH_RATE,
  MINIMUM_CRITTER_REFRESH_RATE,
  DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS,
  MAXIMUM_SQUASHED_CRITTER_DURATION_SECONDS,
  MINIMUM_SQUASHED_CRITTER_DURATION_SECONDS,
  DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
  MAXIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
  MINIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES
} from "../module/moduleDefaults.js";

import {
  detectFoundryMajorVersion,
  detectLevelsModuleSupport
} from "../foundry/foundryCompatibility.js";

import {
  LEVEL_AWARENESS_PROVIDER_MODES,
  DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE,
  DEFAULT_TIME_SENSITIVITY_SOURCE_MODE,
  TIME_SENSITIVITY_SOURCE_MODES
} from "./moduleSettingsConstants.js";

export function normaliseTargetSceneFps(value) {
  if (typeof value !== "number" && typeof value !== "string") return 0;
  const rate = Number(value);
  return [15, 20, 30, 60].includes(rate) ? rate : 0;
}

export function normalisePopulationPerformanceMode(value) {
  return value === "high-density" ? value : "adaptive";
}

/**
 * Clamp and normalise a requested maximum critter count.
 *
 * @param {unknown} value - Candidate setting value.
 * @returns {number} Safe whole-number maximum.
 */
export function normaliseMaximumCritters(value) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return DEFAULT_CLIENT_MAXIMUM_CRITTERS;
  }

  const wholeValue =
    Math.floor(
      numericValue
    );

  return Math.min(
    MAXIMUM_CRITTER_COUNT,
    Math.max(
      MINIMUM_CRITTER_COUNT,
      wholeValue
    )
  );
}

/**
 * Clamp and normalise the unrestricted-GM overview cohort ceiling.
 *
 * @param {unknown} value - Candidate setting value.
 * @returns {number} Safe whole-number cohort ceiling.
 */
export function normaliseMaximumGmOverviewCritters(
  value
) {
  // Only an explicit zero disables the overview limit. Invalid or negative
  // values must not accidentally opt a device into unlimited rendering.
  if (value === 0 || value === "0") {
    return 0;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return DEFAULT_CLIENT_MAXIMUM_GM_OVERVIEW_CRITTERS;
  }

  const wholeValue =
    Math.floor(
      numericValue
    );

  return Math.min(
    MAXIMUM_GM_OVERVIEW_CRITTER_COUNT,
    Math.max(
      1,
      wholeValue
    )
  );
}

/**
 * Clamp and normalise the local critter refresh rate.
 *
 * @param {unknown} value - Candidate refresh rate.
 * @returns {number} Safe whole-number refresh rate.
 */
export function normaliseCritterRefreshRate(value) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return DEFAULT_CRITTER_REFRESH_RATE;
  }

  const wholeValue =
    Math.round(
      numericValue
    );

  return Math.min(
    MAXIMUM_CRITTER_REFRESH_RATE,
    Math.max(
      MINIMUM_CRITTER_REFRESH_RATE,
      wholeValue
    )
  );
}

/**
 * Clamp and normalise the configured death-hold duration.
 *
 * Values are stored and returned as whole seconds. Foundry's range controls
 * normally enforce the configured bounds, but this guard also protects
 * programmatic setting changes and malformed stored values.
 *
 * @param {unknown} value - Candidate duration in seconds.
 * @returns {number} Safe whole-number duration in seconds.
 */
export function normaliseSquashedCritterDurationSeconds(
  value
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return DEFAULT_SQUASHED_CRITTER_DURATION_SECONDS;
  }

  const wholeValue =
    Math.round(
      numericValue
    );

  return Math.min(
    MAXIMUM_SQUASHED_CRITTER_DURATION_SECONDS,
    Math.max(
      MINIMUM_SQUASHED_CRITTER_DURATION_SECONDS,
      wholeValue
    )
  );
}

/**
 * Normalise a level-awareness provider mode.
 *
 * @param {unknown} value - Candidate provider mode.
 * @returns {string} Supported provider mode.
 */
export function normaliseLevelAwarenessProviderMode(
  value
) {
  const foundryMajor =
    detectFoundryMajorVersion();

  if (foundryMajor >= 14) {
    return LEVEL_AWARENESS_PROVIDER_MODES.FOUNDRY_V14;
  }

  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE;
  }

  const normalisedValue =
    value.trim();

  if (
    normalisedValue ===
    LEVEL_AWARENESS_PROVIDER_MODES.FOUNDRY_V14
  ) {
    return DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE;
  }

  if (
    normalisedValue ===
      LEVEL_AWARENESS_PROVIDER_MODES.LEVELS_V13 &&
    !detectLevelsModuleSupport()
  ) {
    return DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE;
  }

  return Object.values(
    LEVEL_AWARENESS_PROVIDER_MODES
  ).includes(
    normalisedValue
  )
    ? normalisedValue
    : DEFAULT_LEVEL_AWARENESS_PROVIDER_MODE;
}

/**
 * Normalise a time sensitivity source mode.
 *
 * @param {unknown} value - Candidate source mode.
 * @returns {string} Supported source mode.
 */
export function normaliseTimeSensitivitySourceMode(
  value
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    return DEFAULT_TIME_SENSITIVITY_SOURCE_MODE;
  }

  const normalisedValue =
    value.trim();

  return Object.values(
    TIME_SENSITIVITY_SOURCE_MODES
  ).includes(
    normalisedValue
  )
    ? normalisedValue
    : DEFAULT_TIME_SENSITIVITY_SOURCE_MODE;
}

/**
 * Clamp and normalise the large time-jump warm-up threshold.
 *
 * @param {unknown} value - Candidate minutes.
 * @returns {number} Safe whole-number minutes.
 */
export function normaliseTimeSensitivityWarmupJumpMinutes(
  value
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
    return DEFAULT_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES;
  }

  const wholeValue =
    Math.round(
      numericValue
    );

  return Math.min(
    MAXIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
    Math.max(
      MINIMUM_TIME_SENSITIVITY_WARMUP_JUMP_MINUTES,
      wholeValue
    )
  );
}

/**
 * Normalise a candidate Boolean setting.
 *
 * @param {unknown} value - Candidate Boolean value.
 * @returns {boolean} Normalised Boolean.
 */
export function normaliseBoolean(value) {
  return value === true;
}
