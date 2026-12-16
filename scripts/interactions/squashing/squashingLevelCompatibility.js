// scripts/interactions/squashing/squashingLevelCompatibility.js

import {
  areTokenAndCritterLevelsCompatible,
  elevationBandsOverlap
} from "../../spatial/levelAwareness.js";

import {
  getTokenPlaceable,
  resolveCurrentTokenDocument
} from "./squashingTokenAccess.js";

import {
  normaliseFiniteNumberOrNull
} from "./squashingValueUtils.js";

/**
 * Determine whether a captured movement snapshot can interact with a critter on
 * the current population level.
 *
 * @param {object} movementSnapshot - Captured movement data.
 * @param {object} critter - Local critter state.
 * @returns {boolean} True when level-compatible.
 */
export function isMovementLevelCompatibleWithCritter(
  movementSnapshot,
  critter
) {
  const tokenDocument =
    resolveCurrentTokenDocument({
      sceneId:
        movementSnapshot?.sceneId,
      tokenId:
        movementSnapshot?.tokenId,
      tokenPlaceable:
        getTokenPlaceable(
          movementSnapshot?.tokenId
        )
    });

  if (tokenDocument) {
    return areTokenAndCritterLevelsCompatible(
      tokenDocument,
      critter
    );
  }

  const pointElevation =
    normaliseFiniteNumberOrNull(
      movementSnapshot?.tokenPointElevation
    );

  if (pointElevation !== null) {
    return elevationBandsOverlap(
      Object.freeze({
        bottom:
          pointElevation,
        top:
          pointElevation
      }),
      critter?.elevationBand
    );
  }

  return elevationBandsOverlap(
    movementSnapshot?.tokenElevationBand,
    critter?.elevationBand
  );
}
