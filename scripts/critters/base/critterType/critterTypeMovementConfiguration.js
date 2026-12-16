// scripts/critters/base/critterType/critterTypeMovementConfiguration.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  DEFAULT_LOCAL_NAVIGATION_CONFIGURATION,
  DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION
} from "./critterTypeDefaults.js";

import {
  isPlainObject,
  mergePlainObjects,
  normaliseNonNegativeFiniteNumber,
  normalisePositiveFiniteNumber
} from "./critterTypeValueUtils.js";
/**
 * Normalise the generic movement configuration contract on one type or preset.
 *
 * Existing movement tuning remains flattened at preset level for behaviour
 * callers. The nested movement namespace owns shared scale-speed and local
 * navigation policy. When both scale-speed forms exist, the flattened value
 * wins for compatibility with the established preset shape.
 *
 * @param {object} options - Normalisation values.
 * @param {object} options.values - Mutable type configuration or preset.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {object} The same values object with normalised movement fields.
 */
export function normaliseMovementConfigurationContract({
  values,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const movement =
    values.movement ===
      undefined ||
    values.movement ===
      null
      ? {}
      : values.movement;

  if (!isPlainObject(movement)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.movement must be a plain object.`
    );
  }

  const hasFlattenedScaleSpeed =
    Object.prototype.hasOwnProperty.call(
      values,
      "scaleSpeed"
    ) &&
    values.scaleSpeed !==
      undefined &&
    values.scaleSpeed !==
      null;

  const scaleSpeedSource =
    hasFlattenedScaleSpeed
      ? values.scaleSpeed
      : movement.scaleSpeed;

  const scaleSpeed =
    validateMovementScaleSpeedConfiguration({
      scaleSpeed:
        scaleSpeedSource,

      contextLabel:
        hasFlattenedScaleSpeed
          ? `${contextLabel}.scaleSpeed`
          : `${contextLabel}.movement.scaleSpeed`
    });

  const localNavigation =
    validateLocalNavigationConfiguration({
      localNavigation:
        movement.localNavigation,
      contextLabel:
        `${contextLabel}.movement.localNavigation`
    });

  values.scaleSpeed =
    scaleSpeed;

  values.movement =
    mergePlainObjects(
      movement,
      {
        scaleSpeed,
        localNavigation
      }
    );

  return values;
}

/**
 * Validate the generic movement configuration contract on one type or preset.
 *
 * Missing scaleSpeed data resolves to the default scale-speed contract.
 *
 * @param {object} options - Validation values.
 * @param {object} options.values - Candidate configuration or preset.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {{scaleSpeed: Readonly<object>}} Normalised movement contract.
 */
export function validateMovementConfigurationContract({
  values,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const movement =
    values.movement ===
      undefined ||
    values.movement ===
      null
      ? {}
      : values.movement;

  if (!isPlainObject(movement)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.movement must be a plain object.`
    );
  }

  const hasFlattenedScaleSpeed =
    Object.prototype.hasOwnProperty.call(
      values,
      "scaleSpeed"
    ) &&
    values.scaleSpeed !==
      undefined &&
    values.scaleSpeed !==
      null;

  const scaleSpeed =
    validateMovementScaleSpeedConfiguration({
      scaleSpeed:
        hasFlattenedScaleSpeed
          ? values.scaleSpeed
          : movement.scaleSpeed,

      contextLabel:
        hasFlattenedScaleSpeed
          ? `${contextLabel}.scaleSpeed`
          : `${contextLabel}.movement.scaleSpeed`
    });

  const localNavigation =
    validateLocalNavigationConfiguration({
      localNavigation:
        movement.localNavigation,
      contextLabel:
        `${contextLabel}.movement.localNavigation`
    });

  return {
    scaleSpeed,
    localNavigation
  };
}

/**
 * Validate one scale-speed configuration.
 *
 * The multiplier applied by movement.js is:
 *
 *     clamp(scale ** exponent, minimumMultiplier, maximumMultiplier)
 *
 * @param {object} options - Validation values.
 * @param {unknown} options.scaleSpeed - Candidate scale-speed config.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {Readonly<object>} Normalised scale-speed configuration.
 */
function validateLocalNavigationConfiguration({
  localNavigation,
  contextLabel
}) {
  const source =
    localNavigation ===
      undefined ||
    localNavigation ===
      null
      ? DEFAULT_LOCAL_NAVIGATION_CONFIGURATION
      : localNavigation;

  if (!isPlainObject(source)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  if (
    source.enabled !==
      undefined &&
    typeof source.enabled !==
      "boolean"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.enabled must be boolean.`
    );
  }

  const retentionMs =
    normaliseNonNegativeFiniteNumber(
      source.retentionMs ??
      DEFAULT_LOCAL_NAVIGATION_CONFIGURATION.retentionMs,
      `${contextLabel}.retentionMs`
    );

  const collisionRetentionMs =
    normaliseNonNegativeFiniteNumber(
      source.collisionRetentionMs ??
      DEFAULT_LOCAL_NAVIGATION_CONFIGURATION.collisionRetentionMs,
      `${contextLabel}.collisionRetentionMs`
    );

  const minimumCollisionLookaheadPx =
    normaliseNonNegativeFiniteNumber(
      source.minimumCollisionLookaheadPx ??
      DEFAULT_LOCAL_NAVIGATION_CONFIGURATION.minimumCollisionLookaheadPx,
      `${contextLabel}.minimumCollisionLookaheadPx`
    );

  const maximumLookaheadPx =
    normalisePositiveFiniteNumber(
      source.maximumLookaheadPx ??
      DEFAULT_LOCAL_NAVIGATION_CONFIGURATION.maximumLookaheadPx,
      `${contextLabel}.maximumLookaheadPx`
    );

  if (
    maximumLookaheadPx <
    minimumCollisionLookaheadPx
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.maximumLookaheadPx cannot be lower than minimumCollisionLookaheadPx.`
    );
  }

  return Object.freeze({
    enabled:
      source.enabled !==
      false,
    retentionMs,
    collisionRetentionMs,
    minimumCollisionLookaheadPx,
    maximumLookaheadPx
  });
}

function validateMovementScaleSpeedConfiguration({
  scaleSpeed,
  contextLabel
}) {
  if (
    scaleSpeed ===
      undefined ||
    scaleSpeed ===
      null
  ) {
    return DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION;
  }

  if (!isPlainObject(scaleSpeed)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const exponent =
    normaliseNonNegativeFiniteNumber(
      scaleSpeed.exponent,
      `${contextLabel}.exponent`
    );

  const minimumMultiplier =
    normalisePositiveFiniteNumber(
      scaleSpeed.minimumMultiplier,
      `${contextLabel}.minimumMultiplier`
    );

  const maximumMultiplier =
    normalisePositiveFiniteNumber(
      scaleSpeed.maximumMultiplier,
      `${contextLabel}.maximumMultiplier`
    );

  if (
    minimumMultiplier >
    maximumMultiplier
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.minimumMultiplier cannot exceed maximumMultiplier.`
    );
  }

  return Object.freeze({
    exponent,
    minimumMultiplier,
    maximumMultiplier
  });
}
