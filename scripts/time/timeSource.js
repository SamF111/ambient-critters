// scripts/time/timeSource.js

import {
  TIME_SENSITIVITY_SOURCE_MODES,
  getTimeSensitivitySourceMode
} from "../config/moduleSettings.js";

const PHILS_DAY_NIGHT_CYCLE_MODULE_ID =
  "phils-day-night-cycle";

const SECONDS_PER_DAY =
  86400;

/**
 * Resolve the current configured time source.
 *
 * Auto mode deliberately uses only Phil's Day&Night Cycle for now. Worlds
 * without that module ignore critter time sensitivity.
 *
 * @returns {Readonly<object>} Time source snapshot.
 */
export function resolveCurrentTimeSensitivitySource() {
  const sourceMode =
    getTimeSensitivitySourceMode();

  if (
    sourceMode ===
      TIME_SENSITIVITY_SOURCE_MODES.OFF
  ) {
    return createUnavailableTimeSource({
      sourceMode,
      reason:
        "disabled"
    });
  }

  if (
    sourceMode ===
      TIME_SENSITIVITY_SOURCE_MODES.PHILS_DAY_NIGHT_CYCLE
  ) {
    return resolvePhilsDayNightCycleSource(
      sourceMode
    );
  }

  if (
    sourceMode ===
      TIME_SENSITIVITY_SOURCE_MODES.AUTO
  ) {
    return resolveAutomaticTimeSource(
      sourceMode
    );
  }

  return createUnavailableTimeSource({
    sourceMode,
    source:
      sourceMode,
    reason:
      "unsupported-source"
  });
}

/**
 * @param {string} sourceMode - Configured mode.
 * @returns {Readonly<object>} Time source snapshot.
 */
function resolveAutomaticTimeSource(
  sourceMode
) {
  const philsSource =
    resolvePhilsDayNightCycleSource(
      sourceMode,
      {
        suppressReason:
          true
      }
    );

  if (
    philsSource.available ===
      true
  ) {
    return philsSource;
  }

  return createUnavailableTimeSource({
    sourceMode,
    reason:
      "no-calendar-module"
  });
}

/**
 * @param {string} sourceMode - Configured mode.
 * @param {object} [options={}] - Resolution options.
 * @returns {Readonly<object>} Time source snapshot.
 */
function resolvePhilsDayNightCycleSource(
  sourceMode,
  options = {}
) {
  if (
    isModuleActive(
      PHILS_DAY_NIGHT_CYCLE_MODULE_ID
    ) !== true
  ) {
    return createUnavailableTimeSource({
      sourceMode,
      source:
        PHILS_DAY_NIGHT_CYCLE_MODULE_ID,
      reason:
        options.suppressReason === true
          ? null
          : "module-inactive"
    });
  }

  const worldTimeSeconds =
    normaliseFiniteNumber(
      globalThis.game?.time?.worldTime,
      0
    );

  const settings =
    globalThis.game?.settings;

  const offsetDays =
    hasSetting(
      settings,
      PHILS_DAY_NIGHT_CYCLE_MODULE_ID,
      "dayOffset"
    )
      ? normaliseFiniteNumber(
          settings.get(
            PHILS_DAY_NIGHT_CYCLE_MODULE_ID,
            "dayOffset"
          ),
          0
        )
      : 0;

  const offsetMinutes =
    hasSetting(
      settings,
      PHILS_DAY_NIGHT_CYCLE_MODULE_ID,
      "timeOffset"
    )
      ? normaliseFiniteNumber(
          settings.get(
            PHILS_DAY_NIGHT_CYCLE_MODULE_ID,
            "timeOffset"
          ),
          0
        )
      : 0;

  const effectiveWorldTimeSeconds =
    worldTimeSeconds +
    offsetDays *
      SECONDS_PER_DAY +
    offsetMinutes *
      60;

  return createAvailableTimeSource({
    sourceMode,
    source:
      PHILS_DAY_NIGHT_CYCLE_MODULE_ID,
    hour24:
      secondsToHour24(
        effectiveWorldTimeSeconds
      ),
    effectiveWorldTimeSeconds,
    rawWorldTimeSeconds:
      worldTimeSeconds,
    sourceMetadata:
      Object.freeze({
        offsetDays,
        offsetMinutes
      })
  });
}

/**
 * @param {object} options - Snapshot values.
 * @returns {Readonly<object>} Available source.
 */
function createAvailableTimeSource({
  sourceMode,
  source,
  hour24,
  effectiveWorldTimeSeconds = null,
  rawWorldTimeSeconds = null,
  sourceMetadata = null
}) {
  return Object.freeze({
    enabled:
      true,
    available:
      true,
    sourceMode,
    source,
    reason:
      null,
    hour24:
      normaliseHour24(
        hour24
      ),
    effectiveWorldTimeSeconds:
      normaliseNullableFiniteNumber(
        effectiveWorldTimeSeconds
      ),
    rawWorldTimeSeconds:
      normaliseNullableFiniteNumber(
        rawWorldTimeSeconds
      ),
    sourceMetadata
  });
}

/**
 * @param {object} options - Snapshot values.
 * @returns {Readonly<object>} Unavailable source.
 */
function createUnavailableTimeSource({
  sourceMode,
  source = null,
  reason = null
}) {
  return Object.freeze({
    enabled:
      false,
    available:
      false,
    sourceMode,
    source,
    reason,
    hour24:
      null,
    effectiveWorldTimeSeconds:
      null,
    rawWorldTimeSeconds:
      null,
    sourceMetadata:
      null
  });
}

/**
 * @param {object|null} settings - ClientSettings-like object.
 * @param {string} namespace - Setting namespace.
 * @param {string} key - Setting key.
 * @returns {boolean} True when registered.
 */
function hasSetting(
  settings,
  namespace,
  key
) {
  const fullKey =
    `${namespace}.${key}`;

  return Boolean(
    settings?.settings?.has?.(
      fullKey
    )
  );
}

/**
 * @param {string} moduleId - Module id.
 * @returns {boolean} True when active.
 */
function isModuleActive(
  moduleId
) {
  return globalThis.game?.modules?.get?.(
    moduleId
  )?.active === true;
}

/**
 * @param {unknown} value - Candidate seconds.
 * @returns {number} 24-hour fractional hour.
 */
function secondsToHour24(
  value
) {
  const seconds =
    normaliseFiniteNumber(
      value,
      0
    );

  return (
    (
      seconds %
        SECONDS_PER_DAY
    ) +
    SECONDS_PER_DAY
  ) %
    SECONDS_PER_DAY /
    3600;
}

/**
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback.
 * @returns {number} Finite number.
 */
function normaliseFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Finite number or null.
 */
function normaliseNullableFiniteNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * @param {unknown} value - Candidate hour.
 * @returns {number} Hour in [0, 24).
 */
function normaliseHour24(
  value
) {
  const numericValue =
    normaliseFiniteNumber(
      value,
      0
    );

  return (
    (
      numericValue %
        24
    ) +
    24
  ) %
    24;
}
