// scripts/interactions/squashing/squashingContactLatches.js

import {
  getSquashingStateService
} from "./squashingRuntimeAccess.js";

/**
 * Clear all local contact latches for one Scene and token.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 */
export function clearContactLatchesForToken(
  sceneId,
  tokenId
) {
  getSquashingStateService()
    ?.clearActiveCritterContactsForToken?.(
      sceneId,
      tokenId
    );
}

/**
 * Clear all local contact latches for one stable critter across every token and
 * lifecycle.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 */
export function clearContactLatchesForCritter(
  sceneId,
  critterId
) {
  getSquashingStateService()
    ?.clearActiveCritterContactsForCritter?.(
      sceneId,
      critterId
    );
}
