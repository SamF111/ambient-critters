// scripts/spatial/levelAwareness.js

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDER_MODES,
  CRITTER_LEVEL_PROVIDERS,
  CRITTER_LEVEL_SELECTION_MODES,
  DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND,
  DEFAULT_CRITTER_LEVEL_PROVIDER_MODE,
  DEFAULT_CRITTER_LEVEL_SELECTION_MODE
} from "../module/moduleConstants.js";

import {
  detectLevelsModuleSupport,
  detectNativeLevelSupport,
  resolveActiveViewedLevel,
  resolveAvailableLevelsModuleLevels,
  resolveAvailableNativeLevels,
  resolveTokenElevationBand as resolveFoundryTokenElevationBand,
  resolveWallLevelMetadata as resolveFoundryWallLevelMetadata,
  isDocumentInElevationBand
} from "../foundry/foundryCompatibility.js";

import {
  getLevelAwarenessProviderMode
} from "../config/moduleSettings.js";

import {resolveNativePopulationLevelId, resolveNativePopulationVisibility} from "../foundry/nativePopulationVisibility.js";

import {
  normaliseElevationBoundaryWithFallback as normaliseBoundary
} from "./elevationBoundaryNormalisation.js";

/**
 * Generic level-awareness boundary.
 *
 * This module resolves level-provider and elevation-band facts into plain data
 * for later renderer, wall, trail, squashing, and debug systems.
 * It deliberately does not own species behaviour, PIXI containers, or document
 * mutation.
 */

/** @returns {Readonly<object>} Base Level descriptor. */
export function createBaseCritterLevel() {
  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      createBasePointElevationBand(),
    missing:
      false,
    fallback:
      false
  });
}

/**
 * Resolve the effective provider from a requested provider mode.
 *
 * @param {object} [options={}] - Provider options.
 * @param {string} [options.providerMode="auto"] - Requested provider mode.
 * @returns {string} Effective provider.
 */
export function resolveEffectiveLevelProvider(
  options = {}
) {
  const providerMode =
    normaliseProviderMode(
      options.providerMode
    );

  if (
    providerMode === CRITTER_LEVEL_PROVIDER_MODES.BASE
  ) {
    return CRITTER_LEVEL_PROVIDERS.BASE;
  }

  if (
    providerMode === CRITTER_LEVEL_PROVIDER_MODES.FOUNDRY_V14
  ) {
    return CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14;
  }

  if (
    providerMode === CRITTER_LEVEL_PROVIDER_MODES.LEVELS_V13
  ) {
    return CRITTER_LEVEL_PROVIDERS.LEVELS_V13;
  }

  if (
    detectNativeLevelSupport()
  ) {
    return CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14;
  }

  if (
    detectLevelsModuleSupport()
  ) {
    return CRITTER_LEVEL_PROVIDERS.LEVELS_V13;
  }

  return CRITTER_LEVEL_PROVIDERS.BASE;
}

/**
 * Build level options for a scene/provider mode.
 *
 * @param {object} [options={}] - Level option inputs.
 * @param {object|null} [options.scene=null] - Scene document or Scene-like object.
 * @param {string} [options.providerMode="auto"] - Requested provider mode.
 * @returns {readonly Readonly<object>[]} Level options.
 */
export function buildCritterLevelOptions(
  options = {}
) {
  const provider =
    resolveEffectiveLevelProvider(
      options
    );

  if (
    provider === CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
  ) {
    return normaliseLevelOptionCollection(
      resolveAvailableNativeLevels(
        options.scene ??
          null
      )
    );
  }

  if (
    provider === CRITTER_LEVEL_PROVIDERS.LEVELS_V13
  ) {
    return normaliseLevelOptionCollection(
      resolveAvailableLevelsModuleLevels(
        options.scene ??
          null
      )
    );
  }

  return Object.freeze([
    createBaseCritterLevel()
  ]);
}

/**
 * Resolve the selected critter population level.
 *
 * @param {object} [options={}] - Selection options.
 * @returns {Readonly<object>} Selected level descriptor.
 */
export function resolveSceneCritterLevel(
  options = {}
) {
  const provider =
    resolveEffectiveLevelProvider(
      options
    );

  const selectionMode =
    normaliseSelectionMode(
      options.selectionMode
    );

  const availableLevels =
    buildCritterLevelOptions({
      scene:
        options.scene ??
        null,
      providerMode:
        options.providerMode ??
        DEFAULT_CRITTER_LEVEL_PROVIDER_MODE
    });

  if (
    selectionMode === CRITTER_LEVEL_SELECTION_MODES.BASE ||
    provider === CRITTER_LEVEL_PROVIDERS.BASE
  ) {
    return createSelectedLevel({
      level:
        createBaseCritterLevel(),
      provider,
      selectionMode,
      availableLevels
    });
  }

  if (
    selectionMode === CRITTER_LEVEL_SELECTION_MODES.VIEWED
  ) {
    const viewedLevel =
      resolveActiveViewedLevel(
        options.scene ??
          null
      );

    if (viewedLevel) {
      return createSelectedLevel({
        level:
          viewedLevel,
        provider,
        selectionMode,
        availableLevels
      });
    }

    return createSelectedLevel({
      level:
        createBaseCritterLevel(),
      provider,
      selectionMode,
      availableLevels,
      fallbackReason:
        "viewed-level-unavailable"
    });
  }

  const elevation =
    resolveExplicitElevation(
      options
    );

  if (elevation !== null) {
    return createSelectedLevel({
      level:
        createElevationCritterLevel({
          provider,
          elevation
        }),
      provider,
      selectionMode,
      availableLevels
    });
  }

  const requestedLevelId =
    normaliseLevelId(
      options.levelId
    );

  const explicitLevel =
    availableLevels.find(
      (level) => level.levelId === requestedLevelId
    ) ??
    null;

  if (explicitLevel) {
    return createSelectedLevel({
      level:
        explicitLevel,
      provider,
      selectionMode,
      availableLevels
    });
  }

  return createSelectedLevel({
    level:
      createBaseCritterLevel(),
    provider,
    selectionMode,
    availableLevels,
    missingLevelId:
      requestedLevelId,
    fallbackReason:
      "missing-level"
  });
}

/**
 * Create a complete level-awareness snapshot for runtime storage.
 *
 * @param {object} [options={}] - Snapshot inputs.
 * @returns {Readonly<object>} Plain level-awareness snapshot.
 */
export function createLevelAwarenessSnapshot(
  options = {}
) {
  const selectedLevel =
    resolveSceneCritterLevel(
      options
    );

  const activeViewedLevel =
    resolveActiveViewedLevel(
      options.scene ??
        null
    );

  return Object.freeze({
    provider:
      selectedLevel.provider,
    providerMode:
      normaliseProviderMode(
        options.providerMode
      ),
    selectionMode:
      selectedLevel.selectionMode,
    levelId:
      selectedLevel.levelId,
    levelLabel:
      selectedLevel.levelLabel,
    elevationBand:
      selectedLevel.elevationBand,
    populationLevel:
      selectedLevel,
    availableLevels:
      selectedLevel.availableLevels,
    activeViewedLevel:
      activeViewedLevel ??
      null,
    activeElevationBand:
      resolveSnapshotActiveElevationBand({
        selectedLevel,
        activeViewedLevel
      }),
    missingLevelId:
      selectedLevel.missingLevelId ??
      null,
    fallbackReason:
      selectedLevel.fallbackReason ??
      null
  });
}

/**
 * Resolve a population elevation band from a level descriptor.
 *
 * @param {object|null} level - Level descriptor.
 * @returns {Readonly<{bottom:number,top:number}>} Elevation band.
 */
export function resolvePopulationElevationBand(
  level
) {
  return normaliseElevationBand(
    level?.elevationBand
  );
}

/**
 * Resolve wall level metadata through the Foundry compatibility boundary.
 *
 * @param {object|null} wallDocumentOrWall - WallDocument or Wall placeable.
 * @returns {Readonly<object>} Wall level metadata.
 */
export function resolveWallLevelMetadata(
  wallDocumentOrWall
) {
  return resolveFoundryWallLevelMetadata(
    wallDocumentOrWall
  );
}

/**
 * Resolve token elevation through the Foundry compatibility boundary.
 *
 * @param {object|null} tokenDocumentOrToken - TokenDocument or Token placeable.
 * @returns {Readonly<{bottom:number,top:number}>} Token elevation band.
 */
export function resolveTokenElevationBand(
  tokenDocumentOrToken
) {
  return resolveFoundryTokenElevationBand(
    tokenDocumentOrToken
  );
}

/**
 * Determine whether a token document/placeable can physically interact with one
 * critter elevation band.
 *
 * Interaction is intentionally stricter than render visibility. The active
 * viewer may be allowed to see lower elevations through transparent Levels
 * tiles, but a token only squashes, frightens, or otherwise touches critters at
 * the token's own point elevation. This mirrors the Levels API shape where a
 * token's `document.elevation` is tested against the other object, rather than
 * treating the token's whole document range as a physical footprint.
 *
 * @param {object|null} tokenDocumentOrToken - TokenDocument or Token placeable.
 * @param {object|null} elevationBand - Critter/population elevation band.
 * @param {object} [options={}] - Compatibility options.
 * @param {number} [options.tolerance=0] - Fallback band-overlap tolerance.
 * @returns {boolean} True when compatible.
 */
export function isTokenCompatibleWithElevationBand(
  tokenDocumentOrToken,
  elevationBand,
  options = {}
) {
  const targetBand =
    normaliseElevationBand(
      elevationBand
    );

  const tolerance =
    normaliseNonNegativeTolerance(
      options?.tolerance
    );

  const tokenPointResult =
    testTokenPointElevationAgainstBand(
      tokenDocumentOrToken,
      targetBand,
      tolerance
    );

  if (tokenPointResult !== null) {
    return tokenPointResult;
  }

  if (shouldUseDocumentRangeTests()) {
    const directProviderResult =
      testDocumentInElevationBandWithActiveLevelsApi(
        tokenDocumentOrToken,
        targetBand
      );

    if (directProviderResult !== null) {
      return directProviderResult;
    }

    const providerResult =
      isDocumentInElevationBand(
        tokenDocumentOrToken,
        targetBand
      );

    if (providerResult !== null) {
      return providerResult;
    }
  }

  return elevationBandsOverlap(
    resolveTokenElevationBand(
      tokenDocumentOrToken
    ),
    targetBand,
    tolerance
  );
}

/**
 * Determine whether a token can interact with a critter level descriptor.
 *
 * @param {object|null} tokenDocumentOrToken - TokenDocument or Token placeable.
 * @param {object|null} critterLevel - Level descriptor.
 * @param {object} [options={}] - Compatibility options.
 * @returns {boolean} True when compatible.
 */
export function isTokenCompatibleWithCritterLevel(
  tokenDocumentOrToken,
  critterLevel,
  options = {}
) {
  return isTokenCompatibleWithElevationBand(
    tokenDocumentOrToken,
    normaliseLevelDescriptor(
      critterLevel
    ).elevationBand,
    options
  );
}

/**
 * Determine whether a token can interact with one critter state.
 *
 * @param {object|null} tokenDocumentOrToken - TokenDocument or Token placeable.
 * @param {object|null} critter - Runtime critter state.
 * @param {object} [options={}] - Compatibility options.
 * @returns {boolean} True when compatible.
 */
export function areTokenAndCritterLevelsCompatible(
  tokenDocumentOrToken,
  critter,
  options = {}
) {
  return isTokenCompatibleWithElevationBand(
    tokenDocumentOrToken,
    critter?.elevationBand ??
      critter?.level?.elevationBand ??
      critter?.populationLevel?.elevationBand,
    options
  );
}

/** Base and explicit height selections describe elevation rather than a named floor. */
export function isElevationFloorSelection(levelId) {
  return levelId === BASE_CRITTER_LEVEL_ID || levelId?.startsWith("elevation:") === true;
}

/** True or false when a native floor assignment can be resolved, otherwise null. */
export function matchesNativeFloorMembership(observerLevel, membership, scene) {
  if (!(membership?.size || membership?.length)) return null;
  const levelId = resolveNativePopulationLevelId(observerLevel, scene);
  if (!levelId) return null;
  return typeof membership.has === "function" ? membership.has(levelId) : membership.includes(levelId);
}

/** Compare the physical floors of two runtime subjects or level descriptors. */
export function areInteractionFloorsCompatible(first, second) {
  const source = resolveInteractionLevel(first);
  const target = resolveInteractionLevel(second);
  if (!source || !target || source === target) return true;

  const sourceId = normaliseLevelId(source.levelId ?? (source !== first || source.provider ? source.id : null));
  const targetId = normaliseLevelId(target.levelId ?? (target !== second || target.provider ? target.id : null));
  const sourceProvider = source.provider ?? source.levelProvider ?? CRITTER_LEVEL_PROVIDERS.BASE;
  const targetProvider = target.provider ?? target.levelProvider ?? CRITTER_LEVEL_PROVIDERS.BASE;
  const sameFloor = sourceId === targetId && sourceProvider === targetProvider;
  if (!sameFloor && !isElevationFloorSelection(sourceId) && !isElevationFloorSelection(targetId)) return false;

  const sourceBand = source.elevationBand ?? {bottom: source.elevationBottom ?? source.bottom, top: source.elevationTop ?? source.top};
  const targetBand = target.elevationBand ?? {bottom: target.elevationBottom ?? target.bottom, top: target.elevationTop ?? target.top};
  if (!elevationBandsOverlap(sourceBand, targetBand)) return false;
  if (sameFloor) return true;

  if (sourceProvider === CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14 || targetProvider === CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14) {
    const sourceFloor = resolveNativePopulationLevelId({levelId: sourceId, elevationBand: normaliseElevationBand(sourceBand)});
    const targetFloor = resolveNativePopulationLevelId({levelId: targetId, elevationBand: normaliseElevationBand(targetBand)});
    if (sourceFloor && targetFloor) return sourceFloor === targetFloor;
  }

  return true;
}

function resolveInteractionLevel(subject) {
  const explicitLevel = subject?.level;
  const level = subject?.populationLevel ??
    (explicitLevel && typeof explicitLevel === "object" && !Array.isArray(explicitLevel) ? explicitLevel : subject);
  if (!level || typeof level !== "object") return null;
  return level !== subject || level.levelId != null || level.elevationBand != null ||
    level.levelProvider != null || level.provider != null || level.bottom != null ? level : null;
}

/**
 * Determine whether two elevation bands overlap.
 *
 * @param {object|null} firstBand - First elevation band.
 * @param {object|null} secondBand - Second elevation band.
 * @param {number} [tolerance=0] - Overlap tolerance.
 * @returns {boolean} True when the bands overlap.
 */
export function elevationBandsOverlap(
  firstBand,
  secondBand,
  tolerance = 0
) {
  const first =
    isOrderedNumericBand(firstBand) ? firstBand : normaliseElevationBand(
      firstBand
    );

  const second =
    isOrderedNumericBand(secondBand) ? secondBand : normaliseElevationBand(
      secondBand
    );

  const safeTolerance =
    Number.isFinite(
      Number(
        tolerance
      )
    )
      ? Math.max(
        0,
        Number(
          tolerance
        )
      )
      : 0;

  return first.bottom <=
    second.top +
      safeTolerance &&
    second.bottom <=
      first.top +
        safeTolerance;
}

function isOrderedNumericBand(band) {
  return typeof band?.bottom === "number" && typeof band.top === "number" && band.bottom <= band.top;
}

/**
 * Resolve whether one population should be visible from the current viewed
 * elevation.
 *
 * Native v14 scenes resolve native floor boundaries and visibility links,
 * while keeping lower floors eligible through transparent upper artwork.
 * Legacy Levels providers allow current and lower elevations with tile occlusion.
 * Hidden populations can use the background simulation cadence. Base-provider
 * scenes use strict elevation-band overlap because no external level renderer
 * exists to provide that occlusion model.
 *
 * @param {object} [options={}] - Visibility inputs.
 * @param {object|null} [options.populationLevel=null] - Population level.
 * @param {object|null} [options.activeElevationBand=null] - Viewed band.
 * @returns {Readonly<object>} Visibility and scheduling facts.
 */
export function createPopulationLevelVisibilitySnapshot(
  options = {}
) {
  const populationLevel =
    normaliseLevelDescriptor(
      options.populationLevel ??
      createBaseCritterLevel()
    );

  const activeElevationBand =
    options.activeElevationBand &&
    typeof options.activeElevationBand ===
      "object"
      ? normaliseElevationBand(
          options.activeElevationBand
        )
      : null;

  if (!activeElevationBand) {
    return Object.freeze({
      visibleByLevel:
        true,
      simulationForeground:
        true,
      suppressionReason:
        null,
      relation:
        "unrestricted",
      populationLevel,
      activeElevationBand:
        null
    });
  }

  const populationBand =
    normaliseElevationBand(
      populationLevel.elevationBand
    );

  if (populationLevel.provider === CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14) {
    const nativeVisible=resolveNativePopulationVisibility(populationLevel, options.scene ?? globalThis.canvas?.scene, activeElevationBand);
    if (typeof nativeVisible==='boolean') {
      return Object.freeze({visibleByLevel:nativeVisible,simulationForeground:nativeVisible,
        suppressionReason:nativeVisible?null:'native-level-hidden',
        relation:nativeVisible?'native-level-visible':'native-level-hidden',populationLevel,activeElevationBand});
    }
  }

  if (
    elevationBandsOverlap(
      populationBand,
      activeElevationBand
    )
  ) {
    return Object.freeze({
      visibleByLevel:
        true,
      simulationForeground:
        true,
      suppressionReason:
        null,
      relation:
        "overlap",
      populationLevel,
      activeElevationBand
    });
  }

  if (
    populationLevel.provider ===
      CRITTER_LEVEL_PROVIDERS.BASE
  ) {
    return Object.freeze({
      visibleByLevel:
        false,
      simulationForeground:
        false,
      suppressionReason:
        "level-mismatch",
      relation:
        "base-mismatch",
      populationLevel,
      activeElevationBand
    });
  }

  if (
    populationBand.top <=
      activeElevationBand.top
  ) {
    return Object.freeze({
      visibleByLevel:
        true,
      simulationForeground:
        true,
      suppressionReason:
        null,
      relation:
        "below-viewed-level",
      populationLevel,
      activeElevationBand
    });
  }

  return Object.freeze({
    visibleByLevel:
      false,
    simulationForeground:
      false,
    suppressionReason:
      "above-viewed-level",
    relation:
      "above-viewed-level",
    populationLevel,
    activeElevationBand
  });
}

/**
 * Return only the population visibility decision for callers that do not need
 * scheduling diagnostics.
 *
 * @param {object} [options={}] - Visibility inputs.
 * @returns {boolean} True when the population should be drawn.
 */
export function isPopulationVisibleFromViewedElevation(
  options = {}
) {
  return createPopulationLevelVisibilitySnapshot(
    options
  ).visibleByLevel;
}

/**
 * Filter wall segments for a population level.
 *
 * @param {object} options - Filter options.
 * @param {readonly object[]} options.segments - Candidate segments.
 * @param {object} options.populationLevel - Population level descriptor.
 * @param {number} [options.tolerance=0] - Elevation tolerance.
 * @returns {Readonly<object>} Eligible and ignored segment collections.
 */
export function filterSegmentsForPopulationLevel(
  options
) {
  const segments =
    Array.isArray(
      options?.segments
    )
      ? options.segments
      : [];

  const populationLevel =
    options?.populationLevel ??
    createBaseCritterLevel();

  const tolerance =
    options?.tolerance ??
    0;

  const eligibleSegments =
    [];

  const ignoredSegments =
    [];

  for (const segment of segments) {
    if (
      elevationBandsOverlap(
        segment?.elevationBand,
        populationLevel?.elevationBand,
        tolerance
      )
    ) {
      eligibleSegments.push(
        segment
      );
    } else {
      ignoredSegments.push(
        Object.freeze({
          segment,
          ignoredReason:
            "level-mismatch",
          populationLevel
        })
      );
    }
  }

  return Object.freeze({
    eligibleSegments:
      Object.freeze(
        eligibleSegments
      ),
    ignoredSegments:
      Object.freeze(
        ignoredSegments
      ),
    populationLevel
  });
}


/**
 * Filter a token movement context so species behaviour only sees tokens that
 * currently occupy the same vertical band as the critter/population level.
 *
 * This is the generic threat/interaction boundary for movement-reactive
 * critters. Cockroaches, rats, birds, and future critters should consume the
 * returned context rather than each reimplementing level checks.
 *
 * @param {object} [options={}] - Filter options.
 * @param {object|null} [options.tokenMovementContext=null] - Raw movement context.
 * @param {object|null} [options.critterLevel=null] - Critter level descriptor.
 * @param {object|null} [options.populationLevel=null] - Population level fallback.
 * @param {number} [options.tolerance=0] - Elevation overlap tolerance.
 * @returns {Readonly<object>} Level-filtered token movement context.
 */
export function filterTokenMovementContextForLevel(
  options = {}
) {
  const context =
    normaliseTokenMovementContext(
      options?.tokenMovementContext
    );

  const targetLevel =
    normaliseLevelDescriptor(
      options?.critterLevel ??
      options?.populationLevel ??
      createBaseCritterLevel()
    );

  const tolerance =
    normaliseNonNegativeTolerance(
      options?.tolerance
    );

  const eligibleSegments = [];
  const ignoredSegments = [];
  const eligibleTokens = [];

  for (const segment of context.segments) {
    const segmentBand =
      resolveTokenMovementSegmentElevationBand(
        segment
      );

    const tokenDocumentOrPlaceable =
      resolveTokenDocumentForMovementSegment(
        segment
      );

    const compatible =
      tokenDocumentOrPlaceable
        ? isTokenCompatibleWithElevationBand(
            tokenDocumentOrPlaceable,
            targetLevel.elevationBand,
            { tolerance }
          )
        : elevationBandsOverlap(
            segmentBand,
            targetLevel.elevationBand,
            tolerance
          );

    if (compatible) {
      eligibleSegments.push(
        Object.freeze({
          ...segment,
          levelCompatibility:
            true,
          levelSuppressionReason:
            null
        })
      );
      continue;
    }

    ignoredSegments.push(
      Object.freeze({
        tokenId:
          normaliseOptionalLevelString(
            segment?.tokenId
          ),
        tokenName:
          normaliseOptionalLevelString(
            segment?.tokenName
          ),
        levelId:
          normaliseOptionalLevelString(
            segment?.levelId ??
            segment?.tokenLevelId
          ),
        levelLabel:
          normaliseOptionalLevelString(
            segment?.levelLabel ??
            segment?.tokenLevelLabel
          ),
        elevationBand:
          segmentBand,
        ignoredReason:
          "level-mismatch",
        populationLevel:
          targetLevel
      })
    );
  }

  for (const tokenSnapshot of context.tokens) {
    const tokenBand =
      resolveTokenMovementSegmentElevationBand(
        tokenSnapshot
      );

    const tokenDocumentOrPlaceable =
      resolveTokenDocumentForMovementSegment(
        tokenSnapshot
      );

    const compatible =
      tokenDocumentOrPlaceable
        ? isTokenCompatibleWithElevationBand(
            tokenDocumentOrPlaceable,
            targetLevel.elevationBand,
            { tolerance }
          )
        : elevationBandsOverlap(
            tokenBand,
            targetLevel.elevationBand,
            tolerance
          );

    if (!compatible) {
      continue;
    }

    eligibleTokens.push(
      Object.freeze({
        ...tokenSnapshot,
        levelCompatibility:
          true,
        levelSuppressionReason:
          null
      })
    );
  }

  return Object.freeze({
    ...context,
    unfilteredSegmentCount:
      context.segmentCount,
    unfilteredTokenCount:
      context.tokenCount,
    ignoredSegmentCount:
      ignoredSegments.length,
    ignoredSegmentsByLevel:
      Object.freeze(
        ignoredSegments
      ),
    segmentCount:
      eligibleSegments.length,
    tokenCount:
      eligibleTokens.length,
    movingTokenIds:
      Object.freeze(
        Array.from(
          new Set(
            eligibleSegments.map(
              (segment) => segment.tokenId
            ).filter(Boolean)
          )
        )
      ),
    movingTokenNames:
      Object.freeze(
        Array.from(
          new Set(
            eligibleSegments.map(
              (segment) => segment.tokenName
            ).filter(Boolean)
          )
        )
      ),
    segments:
      Object.freeze(
        eligibleSegments
      ),
    tokens:
      Object.freeze(
        eligibleTokens
      ),
    populationLevel:
      targetLevel,
    critterLevel:
      targetLevel
  });
}


function resolveSnapshotActiveElevationBand({
  selectedLevel,
  activeViewedLevel
}) {
  if (activeViewedLevel?.elevationBand) {
    return normaliseElevationBand(
      activeViewedLevel.elevationBand
    );
  }

  const provider =
    normaliseProvider(
      selectedLevel?.provider ??
      selectedLevel?.levelProvider
    );

  if (provider === CRITTER_LEVEL_PROVIDERS.BASE) {
    return normaliseElevationBand(
      selectedLevel?.elevationBand
    );
  }

  if (
    selectedLevel?.fallback !==
      true &&
    selectedLevel?.elevationBand
  ) {
    return normaliseElevationBand(
      selectedLevel.elevationBand
    );
  }

  return normaliseElevationBand(
    DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND
  );
}

function testTokenPointElevationAgainstBand(
  tokenDocumentOrToken,
  targetBand,
  tolerance
) {
  const tokenElevation =
    resolveTokenPointElevation(
      tokenDocumentOrToken
    );

  if (tokenElevation === null) {
    return null;
  }

  return elevationBandsOverlap(
    Object.freeze({
      bottom:
        tokenElevation,
      top:
        tokenElevation
    }),
    targetBand,
    tolerance
  );
}

function resolveTokenPointElevation(
  tokenDocumentOrToken
) {
  const document =
    resolveDocumentLikeForLevelTest(
      tokenDocumentOrToken
    );

  if (!document) {
    return null;
  }

  const candidates = [
    document.elevation,
    document._source?.elevation,
    document.data?.elevation,
    document.document?.elevation
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (Number.isFinite(numericValue)) {
      return numericValue;
    }
  }

  return null;
}

function shouldUseDocumentRangeTests() {
  return normaliseProviderModeValue(
    getLevelAwarenessProviderMode(),
    DEFAULT_CRITTER_LEVEL_PROVIDER_MODE
  ) !== CRITTER_LEVEL_PROVIDER_MODES.BASE;
}

function testDocumentInElevationBandWithActiveLevelsApi(
  documentOrPlaceable,
  elevationBand
) {
  const document =
    resolveDocumentLikeForLevelTest(
      documentOrPlaceable
    );

  const inRange =
    resolveActiveLevelsInRangeHelper();

  if (
    !document ||
    !inRange
  ) {
    return null;
  }

  const samples =
    createElevationBandTestSamples(
      elevationBand
    );

  if (
    samples.length ===
      0
  ) {
    return null;
  }

  let answered =
    false;

  for (const sample of samples) {
    try {
      const result =
        inRange(
          document,
          sample
        );

      answered =
        true;

      if (result === true) {
        return true;
      }
    } catch (error) {
      logDebug(
        "ambient-critters | Levels API range test failed; falling back to elevation metadata.",
        error
      );

      return null;
    }
  }

  return answered
    ? false
    : null;
}

function createElevationBandTestSamples(
  elevationBand
) {
  const band =
    normaliseElevationBand(
      elevationBand
    );

  const samples =
    [];

  if (
    Number.isFinite(
      band.bottom
    )
  ) {
    samples.push(
      band.bottom
    );
  }

  if (
    Number.isFinite(
      band.top
    ) &&
    band.top !==
      band.bottom
  ) {
    samples.push(
      band.top
    );
  }

  const midpoint =
    (band.bottom +
      band.top) /
    2;

  if (
    Number.isFinite(
      midpoint
    ) &&
    !samples.includes(
      midpoint
    )
  ) {
    samples.push(
      midpoint
    );
  }

  return samples;
}

function resolveActiveLevelsInRangeHelper() {
  const configHelper =
    globalThis.CONFIG?.Levels?.helpers?.inRange;

  if (
    typeof configHelper ===
      "function"
  ) {
    return (document, elevation) =>
      configHelper.call(
        globalThis.CONFIG.Levels.helpers,
        document,
        elevation
      );
  }

  const apiHelper =
    globalThis.CONFIG?.Levels?.API?.inRange ??
    globalThis.game?.Levels?.API?.inRange ??
    globalThis.LevelsAPI?.inRange ??
    globalThis.Levels?.API?.inRange ??
    globalThis.Levels?.api?.inRange;

  if (
    typeof apiHelper ===
      "function"
  ) {
    return (document, elevation) =>
      apiHelper.call(
        globalThis.CONFIG?.Levels?.API ??
        globalThis.game?.Levels?.API ??
        globalThis.LevelsAPI ??
        globalThis.Levels?.API ??
        globalThis.Levels?.api,
        document,
        elevation
      );
  }

  return null;
}

function resolveDocumentLikeForLevelTest(
  value
) {
  if (
    value?.document &&
    typeof value.document ===
      "object"
  ) {
    return value.document;
  }

  if (
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  ) {
    return value;
  }

  return null;
}

function resolveTokenDocumentForMovementSegment(
  segment
) {
  if (
    segment?.tokenDocument ||
    segment?.token
  ) {
    return (
      segment.tokenDocument ??
      segment.token
    );
  }

  const tokenId =
    normaliseOptionalLevelString(
      segment?.tokenId
    );

  if (!tokenId) {
    return null;
  }

  const placeables =
    Array.isArray(
      globalThis.canvas?.tokens?.placeables
    )
      ? globalThis.canvas.tokens.placeables
      : [];

  for (const placeable of placeables) {
    if (
      placeable?.id === tokenId ||
      placeable?.document?.id === tokenId
    ) {
      return placeable.document ??
        placeable;
    }
  }

  const sceneTokens =
    globalThis.canvas?.scene?.tokens;

  if (
    typeof sceneTokens?.get ===
      "function"
  ) {
    return sceneTokens.get(
      tokenId
    ) ??
      null;
  }

  return null;
}

function normaliseTokenMovementContext(
  value
) {
  const context =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const segments =
    Array.isArray(
      context.segments
    )
      ? context.segments
      : [];

  const tokens =
    Array.isArray(
      context.tokens
    )
      ? context.tokens
      : (
          Array.isArray(
            context.tokenSnapshots
          )
            ? context.tokenSnapshots
            : []
        );

  return Object.freeze({
    movedAt:
      Number.isFinite(
        Number(
          context.movedAt
        )
      )
        ? Number(
            context.movedAt
          )
        : null,
    currentTime:
      Number.isFinite(
        Number(
          context.currentTime
        )
      )
        ? Number(
            context.currentTime
          )
        : Date.now(),
    segmentCount:
      Number.isInteger(
        Number(
          context.segmentCount
        )
      )
        ? Number(
            context.segmentCount
          )
        : segments.length,
    tokenCount:
      Number.isInteger(
        Number(
          context.tokenCount
        )
      )
        ? Number(
            context.tokenCount
          )
        : tokens.length,
    movingTokenIds:
      Object.freeze(
        Array.isArray(
          context.movingTokenIds
        )
          ? context.movingTokenIds
          : []
      ),
    movingTokenNames:
      Object.freeze(
        Array.isArray(
          context.movingTokenNames
        )
          ? context.movingTokenNames
          : []
      ),
    segments:
      Object.freeze(
        segments
      ),
    tokens:
      Object.freeze(
        tokens
      )
  });
}

function resolveTokenMovementSegmentElevationBand(
  segment
) {
  return normaliseElevationBand(
    segment?.elevationBand ??
    segment?.tokenElevationBand ??
    segment?.tokenLevel?.elevationBand
  );
}

function normaliseNonNegativeTolerance(
  value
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
    : 0;
}

function normaliseOptionalLevelString(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed =
    value.trim();

  return trimmed.length >
    0
    ? trimmed
    : null;
}


function createElevationCritterLevel({
  provider,
  elevation
}) {
  const levelId =
    `elevation:${formatElevationIdentifier(
      elevation
    )}`;

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId,
    levelLabel:
      `Elevation ${formatElevationLabel(
        elevation
      )}`,
    elevationBand:
      Object.freeze({
        bottom:
          elevation,
        top:
          elevation
      }),
    missing:
      false,
    fallback:
      false
  });
}

function resolveExplicitElevation(
  options
) {
  const directElevation =
    normaliseOptionalElevationNumber(
      options.critterElevation ??
      options.levelElevation ??
      options.elevation
    );

  if (directElevation !== null) {
    return directElevation;
  }

  return extractElevationFromLevelId(
    options.levelId
  );
}

function extractElevationFromLevelId(
  value
) {
  if (
    typeof value !== "string"
  ) {
    return null;
  }

  const match =
    value.trim().match(
      /^elevation:(-?(?:\d+|\d*\.\d+))$/
    );

  if (!match) {
    return null;
  }

  return normaliseOptionalElevationNumber(
    match[1]
  );
}

function normaliseOptionalElevationNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    typeof value === "number"
      ? value
      : Number(
          value
        );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

function formatElevationIdentifier(
  value
) {
  if (Number.isInteger(value)) {
    return String(value);
  }

  return String(value).replace(
    /\.0+$/,
    ""
  );
}

function formatElevationLabel(
  value
) {
  return Number.isInteger(value)
    ? String(value)
    : String(value);
}

function createSelectedLevel(
  options
) {
  const level =
    normaliseLevelDescriptor(
      options.level
    );

  return Object.freeze({
    ...level,
    provider:
      options.provider,
    levelProvider:
      options.provider,
    selectionMode:
      options.selectionMode,
    availableLevels:
      options.availableLevels,
    missingLevelId:
      options.missingLevelId ??
      null,
    fallbackReason:
      options.fallbackReason ??
      null,
    missing:
      Boolean(
        options.missingLevelId
      ),
    fallback:
      Boolean(
        options.fallbackReason
      )
  });
}

function normaliseLevelOptionCollection(
  value
) {
  const levels =
    Array.isArray(
      value
    )
      ? value
      : [];

  const byId =
    new Map();

  byId.set(
    BASE_CRITTER_LEVEL_ID,
    createBaseCritterLevel()
  );

  for (const level of levels) {
    const descriptor =
      normaliseLevelDescriptor(
        level
      );

    byId.set(
      descriptor.levelId,
      descriptor
    );
  }

  return Object.freeze(
    Array.from(
      byId.values()
    )
  );
}

function normaliseLevelDescriptor(
  value
) {
  if (!value) {
    return createBaseCritterLevel();
  }

  return Object.freeze({
    provider:
      normaliseProvider(
        value.provider ??
        value.levelProvider
      ),
    levelProvider:
      normaliseProvider(
        value.provider ??
        value.levelProvider
      ),
    levelId:
      normaliseLevelId(
        value.levelId ??
        value.id
      ),
    levelLabel:
      normaliseLevelLabel(
        value.levelLabel ??
        value.label ??
        value.name
      ),
    elevationBand:
      normaliseElevationBand(
        value.elevationBand
      )
  });
}

function normaliseProviderMode(
  value
) {
  const fallbackMode =
    normaliseProviderModeValue(
      getLevelAwarenessProviderMode(),
      DEFAULT_CRITTER_LEVEL_PROVIDER_MODE
    );

  return normaliseProviderModeValue(
    value,
    fallbackMode
  );
}

function normaliseProviderModeValue(
  value,
  fallback
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return fallback;
  }

  const normalisedValue =
    value.trim();

  return Object.values(
    CRITTER_LEVEL_PROVIDER_MODES
  ).includes(
    normalisedValue
  )
    ? normalisedValue
    : fallback;
}


function normaliseSelectionMode(
  value
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return DEFAULT_CRITTER_LEVEL_SELECTION_MODE;
  }

  const normalisedValue =
    value.trim();

  return Object.values(
    CRITTER_LEVEL_SELECTION_MODES
  ).includes(
    normalisedValue
  )
    ? normalisedValue
    : DEFAULT_CRITTER_LEVEL_SELECTION_MODE;
}

function normaliseProvider(
  value
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return CRITTER_LEVEL_PROVIDERS.BASE;
  }

  const normalisedValue =
    value.trim();

  return Object.values(
    CRITTER_LEVEL_PROVIDERS
  ).includes(
    normalisedValue
  )
    ? normalisedValue
    : CRITTER_LEVEL_PROVIDERS.BASE;
}

function normaliseLevelId(
  value
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return BASE_CRITTER_LEVEL_ID;
  }

  return value.trim();
}

function normaliseLevelLabel(
  value
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return BASE_CRITTER_LEVEL_LABEL;
  }

  return value.trim();
}

function normaliseElevationBand(
  value
) {
  const source =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseBoundary(
      source.bottom,
      0
    );

  const top =
    normaliseBoundary(
      source.top,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

function createBasePointElevationBand() {
  return Object.freeze({
    bottom:
      0,
    top:
      0
  });
}
