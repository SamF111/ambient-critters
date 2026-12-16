// scripts/api/levelAwarenessDiagnostics.js

import {
  normaliseElevationBandSnapshot,
  normaliseLevelDescriptorSnapshot,
  normaliseNonNegativeInteger,
  normaliseOptionalIdentifier
} from "./publicData.js";

/**
 * Create public level-awareness diagnostics from runtime-owned plain state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Plain level diagnostic snapshot.
 */
export function createPublicLevelAwarenessDiagnostics(
  runtime
) {
  const levelState =
    typeof runtime.getLevelAwarenessService ===
      "function"
      ? runtime.getLevelAwarenessService()?.createDiagnosticSnapshot?.() ??
        runtime.levelAwareness
      : runtime.levelAwareness;

  const populationLevel =
    normaliseLevelDescriptorSnapshot(
      runtime.populationLevel ??
      levelState?.populationLevel ??
      levelState
    );

  const activeViewedLevel =
    normaliseLevelDescriptorSnapshot(
      levelState?.activeViewedLevel ??
      runtime.activeViewedLevel
    );

  return {
    provider:
      normaliseOptionalIdentifier(
        levelState?.provider ??
        populationLevel?.provider
      ),

    providerMode:
      normaliseOptionalIdentifier(
        levelState?.providerMode
      ),

    selectionMode:
      normaliseOptionalIdentifier(
        levelState?.selectionMode
      ),

    levelId:
      normaliseOptionalIdentifier(
        levelState?.levelId ??
        populationLevel?.levelId
      ),

    levelLabel:
      normaliseOptionalIdentifier(
        levelState?.levelLabel ??
        populationLevel?.levelLabel
      ),

    elevationBand:
      normaliseElevationBandSnapshot(
        levelState?.elevationBand ??
        populationLevel?.elevationBand
      ),

    populationLevel,

    activeViewedLevel,

    activeElevationBand:
      normaliseElevationBandSnapshot(
        levelState?.activeElevationBand ??
        activeViewedLevel?.elevationBand
      ),

    availableLevelCount:
      Array.isArray(
        levelState?.availableLevels
      )
        ? levelState.availableLevels.length
        : 0,

    availableLevels:
      Array.isArray(
        levelState?.availableLevels
      )
        ? levelState.availableLevels.map(
            normaliseLevelDescriptorSnapshot
          ).filter(
            Boolean
          )
        : [],

    missingLevelId:
      normaliseOptionalIdentifier(
        levelState?.missingLevelId
      ),

    fallbackReason:
      normaliseOptionalIdentifier(
        levelState?.fallbackReason
      ),

    revision:
      normaliseNonNegativeInteger(
        levelState?.revision
      )
  };
}
