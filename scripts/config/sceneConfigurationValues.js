// scripts/config/sceneConfigurationValues.js

/** Shared value checks used by Scene configuration normalisation and validation. */

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Normalise one optional persisted identifier.
 *
 * Missing and empty values use the supplied fallback. Present non-string
 * values are rejected.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate identifier.
 * @param {string} options.fallback - Default identifier.
 * @param {string} options.contextLabel - Error context.
 * @returns {string} Normalised identifier.
 */
export function normaliseOptionalIdentifier({
  value,
  fallback,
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
    return fallback;
  }

  return normaliseRequiredIdentifier(
    value,
    contextLabel
  );
}

/**
 * Compare two string arrays by value and order.
 *
 * @param {unknown} first - First value.
 * @param {unknown} second - Second value.
 * @returns {boolean} True when both arrays contain the same strings.
 */
export function areStringArraysEqual(
  first,
  second
) {
  if (
    !Array.isArray(
      first
    ) ||
    !Array.isArray(
      second
    ) ||
    first.length !==
      second.length
  ) {
    return false;
  }

  return first.every(
    (
      value,
      index
    ) =>
      value ===
      second[
        index
      ]
  );
}

/**
 * Normalise one identifier from a fixed set of supported values.
 *
 * @param {object} options - Normalisation values.
 * @returns {string} Supported identifier.
 */
export function normaliseIdentifierFromValues({
  value,
  fallback,
  supportedValues,
  contextLabel
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
      ? fallback
      : value;

  const identifier =
    normaliseRequiredIdentifier(
      candidate,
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

export function validateIdentifierFromValues({
  value,
  supportedValues,
  contextLabel
}) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0 ||
    !supportedValues.includes(
      value.trim()
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be one of: ${supportedValues.join(", ")}.`
    );
  }
}

/**
 * Require one plain object.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error context.
 * @returns {object} Plain object.
 */
export function requirePlainObject(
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
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const prototype =
    Object.getPrototypeOf(
      value
    );

  if (
    prototype !==
      Object.prototype &&
    prototype !==
      null
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  return value;
}

/**
 * Normalise one required non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Error context.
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

  const identifier =
    value.trim();

  if (
    identifier.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return identifier;
}

/**
 * Deeply freeze arrays and plain objects.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Same frozen value.
 */
export function deepFreeze(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const child of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      child
    );
  }

  return Object.freeze(
    value
  );
}

/**
 * Parse a JSON-encoded array string when a form handler did not convert it.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Parsed array or the original value.
 */
export function parseJsonArrayStringIfPresent(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return value;
  }

  const text =
    value.trim();

  if (
    !text.startsWith(
      "["
    )
  ) {
    return value;
  }

  try {
    const parsedValue =
      JSON.parse(
        text
      );

    return Array.isArray(
      parsedValue
    )
      ? parsedValue
      : value;
  } catch (_error) {
    return value;
  }
}
