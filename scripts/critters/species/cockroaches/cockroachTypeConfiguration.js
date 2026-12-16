// Purpose: Validate cockroach presets and resolve configured movement and animation values.

import {
  validatePositiveFiniteNumber,
  validateNumericRange,
  validateNonNegativeFiniteNumber,
  normaliseRequiredIdentifier
} from "./cockroachTypeValues.js";

import {
  COCKROACH_IDLE_FRAME_INDEX,
  COCKROACH_CONFIG,
  COCKROACH_IDLE_TWITCH_MINIMUM_INTERVAL_MS,
  COCKROACH_IDLE_TWITCH_MAXIMUM_INTERVAL_MS,
  COCKROACH_IDLE_TWITCH_MINIMUM_DURATION_MS,
  COCKROACH_IDLE_TWITCH_MAXIMUM_DURATION_MS
} from "./cockroachDefinition.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

/**
 * Stable identifier shared by every cockroach preset.
 */
export const COCKROACH_CRITTER_TYPE_ID =
  "cockroach";

/**
 * Validate cockroach-specific configuration.
 *
 * @param {object} values - Configuration or preset.
 * @param {string} contextLabel - Error-message context.
 */
export function validateCockroachConfiguration(
  values,
  contextLabel
) {
  validatePositiveFiniteNumber(
    values.baseSpeedPxPerSecond,
    `${contextLabel}.baseSpeedPxPerSecond`
  );

  validatePositiveFiniteNumber(
    values.turnRateRadiansPerSecond,
    `${contextLabel}.turnRateRadiansPerSecond`
  );

  validateNumericRange(
    values.scaleRange,
    `${contextLabel}.scaleRange`,
    Number.MIN_VALUE
  );

  validateNumericRange(
    values.opacityRange,
    `${contextLabel}.opacityRange`,
    0
  );

  validateIdleFrameConfiguration(
    values,
    contextLabel
  );
}

/**
 * Validate cockroach idle frame configuration.
 *
 * @param {object} values - Configuration or preset.
 * @param {string} contextLabel - Error-message context.
 */
function validateIdleFrameConfiguration(
  values,
  contextLabel
) {
  const frameCount =
    Number(
      values?.frameCount
    );

  if (
    !Number.isInteger(
      frameCount
    ) ||
    frameCount <=
      0
  ) {
    return;
  }

  const idleFrameIndex =
    Number(
      values?.idleFrameIndex ??
      COCKROACH_IDLE_FRAME_INDEX
    );

  if (
    !Number.isInteger(
      idleFrameIndex
    ) ||
    idleFrameIndex <
      0 ||
    idleFrameIndex >=
      frameCount
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel}.idleFrameIndex must be an integer frame index from 0 to ${frameCount - 1}.`
    );
  }

  validateNonNegativeFiniteNumber(
    values?.idleMovementThresholdPx ??
      COCKROACH_CONFIG.idleMovementThresholdPx,
    `${contextLabel}.idleMovementThresholdPx`
  );

  validateCockroachIdleTwitchConfiguration(
    values,
    contextLabel
  );
}

/**
 * Validate render-only idle twitch tuning.
 *
 * These values never affect movement, threat response, squashing, or
 * lifecycle. They only control how often a stationary living cockroach briefly
 * cycles its walking frames to look alive.
 *
 * @param {object} values - Configuration or preset.
 * @param {string} contextLabel - Error-message context.
 */
function validateCockroachIdleTwitchConfiguration(
  values,
  contextLabel
) {
  const minimumIntervalMs =
    values?.idleTwitchMinimumIntervalMs ??
    COCKROACH_CONFIG.idleTwitchMinimumIntervalMs ??
    COCKROACH_IDLE_TWITCH_MINIMUM_INTERVAL_MS;

  const maximumIntervalMs =
    values?.idleTwitchMaximumIntervalMs ??
    COCKROACH_CONFIG.idleTwitchMaximumIntervalMs ??
    COCKROACH_IDLE_TWITCH_MAXIMUM_INTERVAL_MS;

  const minimumDurationMs =
    values?.idleTwitchMinimumDurationMs ??
    COCKROACH_CONFIG.idleTwitchMinimumDurationMs ??
    COCKROACH_IDLE_TWITCH_MINIMUM_DURATION_MS;

  const maximumDurationMs =
    values?.idleTwitchMaximumDurationMs ??
    COCKROACH_CONFIG.idleTwitchMaximumDurationMs ??
    COCKROACH_IDLE_TWITCH_MAXIMUM_DURATION_MS;

  validateNonNegativeFiniteNumber(
    minimumIntervalMs,
    `${contextLabel}.idleTwitchMinimumIntervalMs`
  );

  validateNonNegativeFiniteNumber(
    maximumIntervalMs,
    `${contextLabel}.idleTwitchMaximumIntervalMs`
  );

  validateNonNegativeFiniteNumber(
    minimumDurationMs,
    `${contextLabel}.idleTwitchMinimumDurationMs`
  );

  validateNonNegativeFiniteNumber(
    maximumDurationMs,
    `${contextLabel}.idleTwitchMaximumDurationMs`
  );

  if (
    Number(maximumIntervalMs) <
      Number(minimumIntervalMs)
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel}.idleTwitchMaximumIntervalMs must be greater than or equal to idleTwitchMinimumIntervalMs.`
    );
  }

  if (
    Number(maximumDurationMs) <
      Number(minimumDurationMs)
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel}.idleTwitchMaximumDurationMs must be greater than or equal to idleTwitchMinimumDurationMs.`
    );
  }
}

/**
 * Resolve the configured cockroach base speed.
 *
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Speed in world pixels per second.
 */
export function resolveCockroachBaseSpeed(
  preset
) {
  const speed =
    Number(
      preset?.baseSpeedPxPerSecond
    );

  if (
    Number.isFinite(
      speed
    ) &&
    speed >
      0
  ) {
    return speed;
  }

  throw new TypeError(
    `${MODULE_TITLE} | Cockroach preset requires a positive baseSpeedPxPerSecond.`
  );
}

/**
 * Resolve the configured cockroach turn rate.
 *
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Turn rate in radians per second.
 */
export function resolveCockroachTurnRate(
  preset
) {
  const turnRate =
    Number(
      preset?.turnRateRadiansPerSecond
    );

  if (
    Number.isFinite(
      turnRate
    ) &&
    turnRate >
      0
  ) {
    return turnRate;
  }

  throw new TypeError(
    `${MODULE_TITLE} | Cockroach preset requires a positive turnRateRadiansPerSecond.`
  );
}

/**
 * Resolve the optional sprite rotation offset.
 *
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Rotation offset in radians.
 */
export function resolveSpriteRotationOffset(
  preset
) {
  const offset =
    Number(
      preset?.spriteRotationOffset
    );

  return Number.isFinite(
    offset
  )
    ? offset
    : 0;
}

export function resolveDefaultAnimationFrameSetFps(
  preset
) {
  const defaultFrameSetId =
    normaliseRequiredIdentifier(
      preset?.animation?.defaultFrameSetId,
      `${String(preset?.id ?? "cockroach")}.animation.defaultFrameSetId`
    );

  const frameSet =
    preset?.animation?.frameSets?.[defaultFrameSetId];

  if (
    !frameSet ||
    typeof frameSet !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Cockroach preset "${String(preset?.id)}" requires a valid default animation frame set.`
    );
  }

  validatePositiveFiniteNumber(
    frameSet.fps,
    `${String(preset?.id ?? "cockroach")}.animation.frameSets.${defaultFrameSetId}.fps`
  );

  return Number(
    frameSet.fps
  );
}
