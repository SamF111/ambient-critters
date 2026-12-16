// scripts/api/wallData.js

import {
  normaliseOptionalIdentifier
} from "./publicData.js";

/**
 * Normalise one wall policy identifier.
 *
 * @param {unknown} value - Candidate wall policy.
 * @returns {string} Supported wall policy identifier.
 */
export function normaliseWallPolicyIdentifier(
  value
) {
  const policy =
    normaliseOptionalIdentifier(
      value
    );

  if (
    policy ===
      "ignore"
  ) {
    return "ignore";
  }

  if (
    policy ===
      "respect"
  ) {
    return "respect";
  }

  return "ignore";
}
