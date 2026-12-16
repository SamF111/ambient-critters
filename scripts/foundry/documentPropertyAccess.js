// scripts/foundry/documentPropertyAccess.js

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Safely read one property from a direct object, source object, or document
 * proxy.
 *
 * @param {object} source - Candidate source object.
 * @param {string} key - Property key.
 * @returns {unknown} Property value, or undefined when unavailable.
 */
export function readObjectPropertySafely(
  source,
  key
) {
  if (
    source ===
      null ||
    source ===
      undefined
  ) {
    return undefined;
  }

  const sourceType =
    typeof source;

  if (
    sourceType !==
      "object" &&
    sourceType !==
      "function"
  ) {
    return undefined;
  }

  try {
    if (
      Object.prototype.hasOwnProperty.call(
        source,
        key
      )
    ) {
      return source[key];
    }

    if (
      key in
        source
    ) {
      const value =
        source[key];

      if (
        value !==
          undefined
      ) {
        return value;
      }
    }
  } catch (error) {
    logDebug(
      `${MODULE_TITLE} | Could not read document property "${key}" safely.`,
      error
    );
  }

  return undefined;
}
