// scripts/api/ecologyServiceAccess.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Resolve the runtime ecology service.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Ecology runtime service or null.
 */
export function resolveRuntimeEcologyService(
  runtime
) {
  const candidate =
    typeof runtime?.getEcologyRuntimeService ===
      "function"
      ? runtime.getEcologyRuntimeService()
      : null;

  if (
    candidate &&
    typeof candidate ===
      "object" &&
    typeof candidate.getState ===
      "function" &&
    typeof candidate.addNode ===
      "function"
  ) {
    return candidate;
  }

  return null;
}

/**
 * Require the runtime ecology service.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Ecology runtime service.
 */
export function requireRuntimeEcologyService(
  runtime
) {
  const service =
    resolveRuntimeEcologyService(
      runtime
    );

  if (!service) {
    throw new Error(
      `${MODULE_TITLE} | The ecology runtime service is not available.`
    );
  }

  return service;
}

/**
 * Resolve a positive finite number for API helpers.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback.
 * @returns {number} Positive finite number.
 */
export function normalisePositiveFiniteNumberForApi(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : fallback;
}
