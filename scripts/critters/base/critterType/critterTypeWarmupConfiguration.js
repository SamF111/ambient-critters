// scripts/critters/base/critterType/critterTypeWarmupConfiguration.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  DEFAULT_WARMUP_CONFIGURATION
} from "./critterTypeDefaults.js";

import {
  isPlainObject,
  mergePlainObjects,
  normaliseNonNegativeFiniteNumber,
  normaliseNonNegativeInteger,
  normalisePositiveFiniteNumber
} from "./critterTypeValueUtils.js";
/**
 * Normalise the generic fixed-step warm-up contract on one type or preset.
 *
 * Flattened fields remain the public compatibility contract consumed by
 * warmup.js. The nested warmup namespace is also retained so future systems can
 * group additional warm-up controls without breaking existing presets.
 *
 * Flattened fields win when present. Otherwise, nested warmup values are used.
 * Missing values fall back to DEFAULT_WARMUP_CONFIGURATION.
 *
 * @param {object} options - Normalisation values.
 * @param {object} options.values - Mutable type configuration or preset.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {object} The same values object with normalised warm-up fields.
 */
export function normaliseWarmupConfigurationContract({
  values,
  contextLabel
}) {
  const warmupConfiguration =
    validateWarmupConfigurationContract({
      values,
      contextLabel
    });

  const existingWarmup =
    values.warmup ===
      undefined ||
    values.warmup ===
      null
      ? {}
      : values.warmup;

  if (!isPlainObject(existingWarmup)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.warmup must be a plain object.`
    );
  }

  values.warmupEnabled =
    warmupConfiguration.enabled;

  values.warmupDurationSeconds =
    warmupConfiguration.durationSeconds;

  values.warmupStepMs =
    warmupConfiguration.stepMs;

  values.warmupMaximumSteps =
    warmupConfiguration.maximumSteps;

  values.warmupMaximumUpdates =
    warmupConfiguration.maximumUpdates;

  values.warmup =
    mergePlainObjects(
      existingWarmup,
      {
        enabled:
          warmupConfiguration.enabled,

        durationSeconds:
          warmupConfiguration.durationSeconds,

        stepMs:
          warmupConfiguration.stepMs,

        maximumSteps:
          warmupConfiguration.maximumSteps,

        maximumUpdates:
          warmupConfiguration.maximumUpdates
      }
    );

  return values;
}

/**
 * Validate the generic fixed-step warm-up configuration contract.
 *
 * Missing values use DEFAULT_WARMUP_CONFIGURATION. Disabled warm-up allows a
 * zero duration. Enabled warm-up requires a positive duration, a positive fixed
 * step, and at least one permitted step. A maximum update budget of zero means
 * no total update budget.
 *
 * @param {object} options - Validation values.
 * @param {object} options.values - Candidate configuration or preset.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {Readonly<object>} Normalised warm-up configuration.
 */
export function validateWarmupConfigurationContract({
  values,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const warmup =
    values.warmup ===
      undefined ||
    values.warmup ===
      null
      ? {}
      : values.warmup;

  if (!isPlainObject(warmup)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.warmup must be a plain object.`
    );
  }

  const enabled =
    normaliseWarmupBoolean({
      value:
        resolveWarmupConfigurationField({
          values,
          nestedValues:
            warmup,
          flattenedName:
            "warmupEnabled",
          nestedName:
            "enabled",
          fallback:
            DEFAULT_WARMUP_CONFIGURATION.enabled
        }),

      contextLabel:
        `${contextLabel}.warmupEnabled`
    });

  const durationSeconds =
    normaliseNonNegativeFiniteNumber(
      resolveWarmupConfigurationField({
        values,
        nestedValues:
          warmup,
        flattenedName:
          "warmupDurationSeconds",
        nestedName:
          "durationSeconds",
        fallback:
          DEFAULT_WARMUP_CONFIGURATION.durationSeconds
      }),
      `${contextLabel}.warmupDurationSeconds`
    );

  const stepMs =
    normalisePositiveFiniteNumber(
      resolveWarmupConfigurationField({
        values,
        nestedValues:
          warmup,
        flattenedName:
          "warmupStepMs",
        nestedName:
          "stepMs",
        fallback:
          DEFAULT_WARMUP_CONFIGURATION.stepMs
      }),
      `${contextLabel}.warmupStepMs`
    );

  const maximumSteps =
    normaliseNonNegativeInteger(
      resolveWarmupConfigurationField({
        values,
        nestedValues:
          warmup,
        flattenedName:
          "warmupMaximumSteps",
        nestedName:
          "maximumSteps",
        fallback:
          DEFAULT_WARMUP_CONFIGURATION.maximumSteps
      }),
      `${contextLabel}.warmupMaximumSteps`
    );

  const maximumUpdates =
    normaliseNonNegativeInteger(
      resolveWarmupConfigurationField({
        values,
        nestedValues:
          warmup,
        flattenedName:
          "warmupMaximumUpdates",
        nestedName:
          "maximumUpdates",
        fallback:
          DEFAULT_WARMUP_CONFIGURATION.maximumUpdates
      }),
      `${contextLabel}.warmupMaximumUpdates`
    );

  if (
    enabled ===
      true
  ) {
    if (
      durationSeconds <=
        0
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}.warmupDurationSeconds must be positive when warmupEnabled is true.`
      );
    }

    if (
      maximumSteps <=
        0
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}.warmupMaximumSteps must be positive when warmupEnabled is true.`
      );
    }
  }

  return Object.freeze({
    enabled,
    durationSeconds,
    stepMs,
    maximumSteps,
    maximumUpdates
  });
}

/**
 * Resolve one warm-up configuration field from flattened, nested, then default
 * sources.
 *
 * @param {object} options - Field options.
 * @returns {unknown} Resolved field value.
 */
function resolveWarmupConfigurationField({
  values,
  nestedValues,
  flattenedName,
  nestedName,
  fallback
}) {
  if (
    Object.prototype.hasOwnProperty.call(
      values,
      flattenedName
    ) &&
    values[flattenedName] !==
      undefined &&
    values[flattenedName] !==
      null
  ) {
    return values[flattenedName];
  }

  if (
    Object.prototype.hasOwnProperty.call(
      nestedValues,
      nestedName
    ) &&
    nestedValues[nestedName] !==
      undefined &&
    nestedValues[nestedName] !==
      null
  ) {
    return nestedValues[nestedName];
  }

  return fallback;
}

/**
 * Normalise a warm-up boolean field.
 *
 * @param {object} options - Boolean normalisation options.
 * @returns {boolean} Normalised boolean.
 */
function normaliseWarmupBoolean({
  value,
  contextLabel
}) {
  if (
    typeof value !==
      "boolean"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a boolean.`
    );
  }

  return value;
}
