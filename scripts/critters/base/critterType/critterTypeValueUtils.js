// scripts/critters/base/critterType/critterTypeValueUtils.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";
/**
 * Merge two plain objects recursively.
 *
 * Nested plain objects are merged. Arrays and primitive values are replaced
 * by cloned override values. Explicit zero values are preserved.
 *
 * @param {object} baseValues - Base configuration.
 * @param {object} overrideValues - Override configuration.
 * @returns {object} Newly merged object.
 */
export function mergePlainObjects(
  baseValues,
  overrideValues
) {
  const result =
    clonePlainValue(
      baseValues,
      "baseValues"
    );

  for (
    const [
      key,
      overrideValue
    ] of Object.entries(
      overrideValues
    )
  ) {
    assertSafeObjectKey(
      key
    );

    if (
      isPlainObject(
        overrideValue
      ) &&
      isPlainObject(
        result[key]
      )
    ) {
      result[key] =
        mergePlainObjects(
          result[key],
          overrideValue
        );

      continue;
    }

    result[key] =
      clonePlainValue(
        overrideValue,
        `overrideValues.${key}`
      );
  }

  return result;
}

/**
 * Clone JSON-like plain configuration data.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} path - Human-readable source path.
 * @returns {unknown} Cloned value.
 */
export function clonePlainValue(
  value,
  path
) {
  if (
    value === null ||
    value === undefined
  ) {
    return value;
  }

  if (
    typeof value ===
      "string" ||
    typeof value ===
      "number" ||
    typeof value ===
      "boolean"
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(
      (
        entry,
        index
      ) =>
        clonePlainValue(
          entry,
          `${path}[${index}]`
        )
    );
  }

  if (isPlainObject(value)) {
    const result = {};

    for (
      const [
        key,
        nestedValue
      ] of Object.entries(
        value
      )
    ) {
      assertSafeObjectKey(
        key
      );

      result[key] =
        clonePlainValue(
          nestedValue,
          `${path}.${key}`
        );
    }

    return result;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${path} contains a non-plain configuration value.`
  );
}

/**
 * Deeply freeze arrays and plain objects.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} The same frozen value.
 */
export function deepFreeze(value) {
  if (
    !Array.isArray(value) &&
    !isPlainObject(value)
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

/**
 * Determine whether a value is a plain object.
 *
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True for plain objects.
 */
export function isPlainObject(value) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype =
    Object.getPrototypeOf(
      value
    );

  return (
    prototype ===
      Object.prototype ||
    prototype ===
      null
  );
}

/**
 * Reject keys that could alter an object's prototype chain.
 *
 * @param {string} key - Candidate property key.
 */
export function assertSafeObjectKey(key) {
  if (
    key ===
      "__proto__" ||
    key ===
      "prototype" ||
    key ===
      "constructor"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Unsafe critter configuration key rejected: ${key}`
    );
  }
}

/**
 * Normalise an optional identifier constrained to a fixed value set.
 *
 * @param {object} options - Normalisation options.
 * @returns {string|null} Supported identifier or null.
 */
export function normaliseOptionalIdentifierFromValues({
  value,
  supportedValues,
  contextLabel
}) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  const identifier =
    normaliseRequiredIdentifier(
      value,
      contextLabel
    );

  if (
    !supportedValues.includes(
      identifier
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be one of: ${supportedValues.join(", ")}.`
    );
  }

  return identifier;
}

/**
 * Normalise a finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Error context.
 * @returns {number} Finite number.
 */
export function normaliseFiniteNumber(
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
      `${MODULE_TITLE} | ${contextLabel} must be a finite number.`
    );
  }

  return numericValue;
}

/**
 * Normalise a required string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Human-readable context.
 * @returns {string} Trimmed identifier.
 */
export function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const trimmedValue =
    value.trim();

  if (
    trimmedValue.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return trimmedValue;
}

/**
 * Normalise a positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Positive finite number.
 */
export function normalisePositiveFiniteNumber(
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
    ) ||
    numericValue <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Non-negative finite number.
 */
export function normaliseNonNegativeFiniteNumber(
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
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
    );
  }

  return numericValue;
}

/**
 * Normalise a positive integer.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Positive integer.
 */
export function normalisePositiveInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative integer.
 *
 * Zero is explicitly valid for squish-immune interaction damage.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Non-negative integer.
 */
export function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise an optional string.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Trimmed string or null.
 */
export function normaliseOptionalString(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}
