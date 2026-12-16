// scripts/critters/species/bats/batWallSegments.js

// Purpose: Normalize and level-filter bat walls while preserving movement policy.
import {prepareImmutableWallSnapshot,filterWallSnapshot} from "../../../simulation/perception/preparedWallSnapshots.js";
const normalizedWallCache=new WeakMap(), levelWallCache=new WeakMap(), blockingWallCache=new WeakMap();
const stableWallLists=new WeakSet();

import {
  normaliseFiniteNumberOrNull,
  normaliseOptionalIdentifier
} from "./batValueUtils.js";

import {
  elevationBandsOverlap
} from "../../../spatial/levelAwareness.js";

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS
} from "../../../module/moduleConstants.js";

import {
  resolveStandardMovementWallPolicy,
  resolveStandardWallSegmentCandidates
} from "../../../simulation/movement/MovementResolver.js";

export function resolveBatWallSegments(
  context = {},
  sceneRect = null
) {
  return filterBatWallSegmentsForPopulationLevel(
    normaliseWallSegments(
      resolveWallSegmentCandidates(
        context
      ),
      sceneRect
    ),
    resolveBatWallPopulationLevel(
      context
    )
  );
}

function resolveWallSegmentCandidates(
  context = {}
) {
  return resolveStandardWallSegmentCandidates(
    context
  );
}

export function resolveBatBlockingWallSegments(context={},wallSegments=[]) {
  if (resolveBatMovementWallPolicy(context)!=="respect") return [];
  const filtered=filterBatWallSegmentsForPopulationLevel(normaliseWallSegments(wallSegments,null),
    resolveBatWallPopulationLevel(context));
  const cached=blockingWallCache.get(filtered);
  if (cached) return cached;
  const blocking=filterWallSnapshot(filtered,isRealBatBlockingWallSegment);
  if (stableWallLists.has(filtered)) {
    Object.freeze(blocking);stableWallLists.add(blocking);blockingWallCache.set(filtered,blocking);
  }
  return blocking;
}

export function resolveBatMovementWallPolicy(
  context = {}
) {
  return resolveStandardMovementWallPolicy(
    context,
    {
      defaultWallPolicy:
        "ignore"
    }
  );
}

export function isRealBatBlockingWallSegment(
  wallSegment
) {
  return Boolean(
    wallSegment &&
    wallSegment.sceneBoundary !==
      true &&
    wallSegment.syntheticBoundary !==
      true
  );
}

export function normaliseWallSegments(wallSegments, sceneRect=null) {
  const prepared=prepareImmutableWallSnapshot(wallSegments,normaliseWallSegment,normalizedWallCache);
  if (prepared) stableWallLists.add(prepared);
  const segments=prepared ?? (Array.isArray(wallSegments)?wallSegments.map(normaliseWallSegment).filter(Boolean):[]);
  if (segments.length) return segments;
  return sceneRect ? createSceneBoundarySegments(sceneRect) : [];
}

export function normaliseWallSegment(
  wallSegment,
  index = 0
) {
  if (
    !wallSegment ||
    typeof wallSegment !==
      "object"
  ) {
    return null;
  }

  const x1 =
    normaliseFiniteNumberOrNull(
      wallSegment.x1 ??
        wallSegment.startX ??
        wallSegment.a?.x ??
        wallSegment.from?.x
    );

  const y1 =
    normaliseFiniteNumberOrNull(
      wallSegment.y1 ??
        wallSegment.startY ??
        wallSegment.a?.y ??
        wallSegment.from?.y
    );

  const x2 =
    normaliseFiniteNumberOrNull(
      wallSegment.x2 ??
        wallSegment.endX ??
        wallSegment.b?.x ??
        wallSegment.to?.x
    );

  const y2 =
    normaliseFiniteNumberOrNull(
      wallSegment.y2 ??
        wallSegment.endY ??
        wallSegment.b?.y ??
        wallSegment.to?.y
    );

  if (
    x1 ===
      null ||
    y1 ===
      null ||
    x2 ===
      null ||
    y2 ===
      null
  ) {
    return null;
  }

  const dx =
    x2 -
    x1;

  const dy =
    y2 -
    y1;

  const length =
    Math.hypot(
      dx,
      dy
    );

  if (
    length <=
      0
  ) {
    return null;
  }

  const tangentX =
    dx /
    length;

  const tangentY =
    dy /
    length;

  const wallCritterRoleIds =
    normaliseWallCritterRoleIds(
      wallSegment.wallCritterRoleIds ??
      wallSegment.critterRoleIds ??
      wallSegment.wallRoles ??
      []
    );

  return Object.freeze({
    wallId:
      normaliseOptionalIdentifier(
        wallSegment.wallId ??
          wallSegment.id ??
          wallSegment.documentId
      ) ??
      `wall-${index}`,
    x1,
    y1,
    x2,
    y2,
    length,
    tangentX,
    tangentY,
    normalX:
      -tangentY,
    normalY:
      tangentX,
    sceneBoundary:
      wallSegment.sceneBoundary ===
        true,
    syntheticBoundary:
      wallSegment.syntheticBoundary ===
        true,
    wallCritterRoleIds:
      wallCritterRoleIds,
    critterRoleIds:
      wallCritterRoleIds,
    ...normaliseBatWallLevelMetadata(
      wallSegment
    )
  });
}

export function filterBatWallSegmentsForPopulationLevel(wallSegments,populationLevel=null) {
  if (!Array.isArray(wallSegments)) return [];
  if (!isPlainLevelObject(populationLevel)) return wallSegments;
  const cacheable=stableWallLists.has(wallSegments);
  const key=cacheable?JSON.stringify([resolveLevelIdentifier(populationLevel),
    resolveElevationBand(populationLevel),isStrictBatPopulationLevel(populationLevel)]):null;
  let levels=cacheable?levelWallCache.get(wallSegments):null;
  if (levels?.has(key)) return levels.get(key);
  const filtered=filterWallSnapshot(wallSegments,isBatWallSegmentCompatibleWithPopulationLevel,
    {policy:populationLevel,policyKey:key ?? undefined});
  if (cacheable) {
    if (!levels) levelWallCache.set(wallSegments,levels=new Map());
    Object.freeze(filtered);stableWallLists.add(filtered);levels.set(key,filtered);
  }
  return filtered;
}

export function isBatWallSegmentCompatibleWithPopulationLevel(
  wallSegment,
  populationLevel = null
) {
  if (
    !wallSegment ||
    typeof wallSegment !==
      "object"
  ) {
    return false;
  }

  if (
    !isPlainLevelObject(
      populationLevel
    )
  ) {
    return true;
  }

  if (
    !isBatWallSegmentLevelScoped(
      wallSegment
    )
  ) {
    /*
     * The lifecycle wall snapshot has already applied the canonical
     * population-level filter. In Levels v13, ordinary Foundry walls without
     * explicit Levels metadata are represented as base-fallback walls at
     * elevation zero, while the population is identified as elevation:0.
     *
     * Comparing provider and level identifiers would therefore reject a wall
     * that belongs to the same elevation band. Preserve genuinely unscoped
     * walls only for non-strict/base populations, but accept base-fallback
     * walls whenever their elevation band overlaps the active population.
     */
    return isBaseFallbackBatWallCompatibleWithPopulationLevel(
      wallSegment,
      populationLevel
    ) ||
      !isStrictBatPopulationLevel(
        populationLevel
      );
  }

  const segmentLevelId =
    resolveLevelIdentifier(
      wallSegment
    );

  const populationLevelId =
    resolveLevelIdentifier(
      populationLevel
    );

  if (
    segmentLevelId &&
    populationLevelId &&
    segmentLevelId !==
      populationLevelId
  ) {
    return false;
  }

  const segmentBand =
    resolveElevationBand(
      wallSegment
    );

  const populationBand =
    resolveElevationBand(
      populationLevel
    );

  return !segmentBand ||
    !populationBand ||
    elevationBandsOverlap(
      segmentBand,
      populationBand
    );
}

function resolveBatWallPopulationLevel(
  context = {}
) {
  if (
    !context ||
    typeof context !==
      "object"
  ) {
    return null;
  }

  return context.populationLevel ??
    context.level ??
    context.critter?.populationLevel ??
    context.wallContextSnapshot?.populationLevel ??
    context.sharedPopulationState?.populationLevel ??
    context.sharedPopulationState?.metadata?.populationLevel ??
    context.population?.populationLevel ??
    context.population?.level ??
    context.environment?.wallContextSnapshot?.populationLevel ??
    context.environment?.populationLevel ??
    context.environment?.level ??
    context.frame?.populationLevel ??
    context.frame?.population?.populationLevel ??
    context.frame?.environment?.wallContextSnapshot?.populationLevel ??
    context.frame?.environment?.populationLevel ??
    context.frame?.environment?.level ??
    context.runtime?.populationLevel ??
    context.runtime?.levelAwareness?.populationLevel ??
    null;
}

function normaliseBatWallLevelMetadata(
  wallSegment
) {
  const nestedMetadata =
    isPlainLevelObject(
      wallSegment.levelMetadata
    )
      ? wallSegment.levelMetadata
      : {};

  const provider =
    normaliseOptionalIdentifier(
      wallSegment.provider ??
      wallSegment.levelProvider ??
      nestedMetadata.provider ??
      nestedMetadata.levelProvider
    );

  const levelId =
    normaliseOptionalIdentifier(
      wallSegment.levelId ??
      wallSegment.idLevel ??
      nestedMetadata.levelId ??
      nestedMetadata.id
    );

  const levelLabel =
    normaliseOptionalIdentifier(
      wallSegment.levelLabel ??
      wallSegment.labelLevel ??
      nestedMetadata.levelLabel ??
      nestedMetadata.label ??
      nestedMetadata.name
    );

  const levelSource =
    normaliseOptionalIdentifier(
      wallSegment.levelSource ??
      nestedMetadata.levelSource
    );

  const elevationBand =
    resolveElevationBand(
      wallSegment
    );

  const levelScoped =
    resolveWallSegmentLevelScoped({
      wallSegment,
      nestedMetadata,
      levelSource,
      levelId,
      levelLabel,
      provider,
      elevationBand
    });

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId,
    levelLabel,
    elevationBand,
    levelSource,
    elevationBottom:
      elevationBand?.bottom ??
      null,
    elevationTop:
      elevationBand?.top ??
      null,
    levelScoped,
    levelMetadata:
      Object.freeze({
        provider,
        levelProvider:
          provider,
        levelId,
        levelLabel,
        elevationBand,
        levelSource,
        levelScoped
      })
  });
}

function resolveWallSegmentLevelScoped({
  wallSegment,
  nestedMetadata,
  levelSource,
  levelId,
  levelLabel,
  provider,
  elevationBand
}) {
  if (
    levelSource ===
      "base-fallback"
  ) {
    return false;
  }

  if (levelSource) {
    return true;
  }

  return hasOwnLevelMetadata(
    wallSegment
  ) ||
    hasOwnLevelMetadata(
      nestedMetadata
    ) ||
    Boolean(
      levelId ||
      levelLabel ||
      provider ||
      elevationBand
    );
}

function hasOwnLevelMetadata(
  value
) {
  if (
    !isPlainLevelObject(
      value
    )
  ) {
    return false;
  }

  return Object.prototype.hasOwnProperty.call(
    value,
    "levelId"
  ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "idLevel"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "levelLabel"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "labelLevel"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "provider"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "levelProvider"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "elevationBand"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "elevationBottom"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "elevationTop"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "levelSource"
    );
}

function isBatWallSegmentLevelScoped(
  wallSegment
) {
  if (
    wallSegment.levelScoped ===
      true
  ) {
    return true;
  }

  if (
    wallSegment.levelScoped ===
      false
  ) {
    return false;
  }

  const levelSource =
    normaliseOptionalIdentifier(
      wallSegment.levelSource ??
      wallSegment.levelMetadata?.levelSource
    );

  return resolveWallSegmentLevelScoped({
    wallSegment,
    nestedMetadata:
      wallSegment.levelMetadata,
    levelSource,
    levelId:
      resolveLevelIdentifier(
        wallSegment
      ),
    levelLabel:
      normaliseOptionalIdentifier(
        wallSegment.levelLabel ??
        wallSegment.levelMetadata?.levelLabel
      ),
    provider:
      normaliseOptionalIdentifier(
        wallSegment.provider ??
        wallSegment.levelProvider ??
        wallSegment.levelMetadata?.provider ??
        wallSegment.levelMetadata?.levelProvider
      ),
    elevationBand:
      resolveElevationBand(
        wallSegment
      )
  });
}

function isBaseFallbackBatWallCompatibleWithPopulationLevel(
  wallSegment,
  populationLevel
) {
  const levelSource =
    normaliseOptionalIdentifier(
      wallSegment?.levelSource ??
      wallSegment?.levelMetadata?.levelSource
    );

  if (
    levelSource !==
      "base-fallback"
  ) {
    return false;
  }

  const wallElevationBand =
    resolveElevationBand(
      wallSegment
    );

  const populationElevationBand =
    resolveElevationBand(
      populationLevel
    );

  return Boolean(
    wallElevationBand &&
    populationElevationBand &&
    elevationBandsOverlap(
      wallElevationBand,
      populationElevationBand
    )
  );
}

function isStrictBatPopulationLevel(
  populationLevel
) {
  if (
    !isPlainLevelObject(
      populationLevel
    )
  ) {
    return false;
  }

  const provider =
    normaliseOptionalIdentifier(
      populationLevel.provider ??
        populationLevel.levelProvider ??
        populationLevel.levelMetadata?.provider ??
        populationLevel.levelMetadata?.levelProvider
    );

  if (
    provider &&
    provider !==
      CRITTER_LEVEL_PROVIDERS.BASE
  ) {
    return true;
  }

  const levelId =
    resolveLevelIdentifier(
      populationLevel
    );

  if (
    levelId &&
    levelId !==
      BASE_CRITTER_LEVEL_ID
  ) {
    return true;
  }

  const levelLabel =
    normaliseOptionalIdentifier(
      populationLevel.levelLabel ??
        populationLevel.levelMetadata?.levelLabel
    );

  if (
    levelLabel &&
    levelLabel !==
      BASE_CRITTER_LEVEL_LABEL
  ) {
    return true;
  }

  const elevationBand =
    resolveElevationBand(
      populationLevel
    );

  return Boolean(
    elevationBand &&
      (
        elevationBand.bottom !==
          0 ||
        elevationBand.top !==
          0
      )
  );
}

function resolveLevelIdentifier(
  value
) {
  if (
    !isPlainLevelObject(
      value
    )
  ) {
    return null;
  }

  return normaliseOptionalIdentifier(
    value.levelId ??
    value.id ??
    value.levelMetadata?.levelId ??
    value.levelMetadata?.id
  );
}

function resolveElevationBand(
  value
) {
  if (
    !isPlainLevelObject(
      value
    )
  ) {
    return null;
  }

  const candidate =
    isPlainLevelObject(
      value.elevationBand
    )
      ? value.elevationBand
      : isPlainLevelObject(
          value.levelMetadata?.elevationBand
        )
        ? value.levelMetadata.elevationBand
        : null;

  if (candidate) {
    const bottom =
      normaliseFiniteNumberOrNull(
        candidate.bottom ??
        candidate.minimum ??
        candidate.min ??
        candidate.elevation
      );

    const top =
      normaliseFiniteNumberOrNull(
        candidate.top ??
        candidate.maximum ??
        candidate.max ??
        candidate.elevationTop
      );

    if (
      bottom !==
        null &&
      top !==
        null
    ) {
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
  }

  const bottom =
    normaliseFiniteNumberOrNull(
      value.elevationBottom ??
      value.bottomElevation ??
      value.levelMetadata?.elevationBottom ??
      value.levelMetadata?.bottomElevation
    );

  const top =
    normaliseFiniteNumberOrNull(
      value.elevationTop ??
      value.topElevation ??
      value.levelMetadata?.elevationTop ??
      value.levelMetadata?.topElevation
    );

  if (
    bottom ===
      null ||
    top ===
      null
  ) {
    return null;
  }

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

function isPlainLevelObject(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  );
}

function normaliseWallCritterRoleIds(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      []
    );
  }

  const seen =
    new Set();

  const roleIds =
    [];

  for (
    const roleId of
    value
  ) {
    if (
      typeof roleId !==
        "string"
    ) {
      continue;
    }

    const normalisedRoleId =
      roleId.trim();

    if (
      normalisedRoleId.length ===
        0 ||
      seen.has(
        normalisedRoleId
      )
    ) {
      continue;
    }

    seen.add(
      normalisedRoleId
    );

    roleIds.push(
      normalisedRoleId
    );
  }

  return Object.freeze(
    roleIds
  );
}

function createSceneBoundarySegments(
  sceneRect
) {
  return [
    {
      id:
        "scene-top",
      sceneBoundary:
        true,
      syntheticBoundary:
        true,
      x1:
        sceneRect.left,
      y1:
        sceneRect.top,
      x2:
        sceneRect.right,
      y2:
        sceneRect.top
    },
    {
      id:
        "scene-right",
      sceneBoundary:
        true,
      syntheticBoundary:
        true,
      x1:
        sceneRect.right,
      y1:
        sceneRect.top,
      x2:
        sceneRect.right,
      y2:
        sceneRect.bottom
    },
    {
      id:
        "scene-bottom",
      sceneBoundary:
        true,
      syntheticBoundary:
        true,
      x1:
        sceneRect.right,
      y1:
        sceneRect.bottom,
      x2:
        sceneRect.left,
      y2:
        sceneRect.bottom
    },
    {
      id:
        "scene-left",
      sceneBoundary:
        true,
      syntheticBoundary:
        true,
      x1:
        sceneRect.left,
      y1:
        sceneRect.bottom,
      x2:
        sceneRect.left,
      y2:
        sceneRect.top
    }
  ].map(
    normaliseWallSegment
  ).filter(
    Boolean
  );
}

export function chooseWeightedWallSegment(
  random,
  wallSegments
) {
  const totalLength =
    wallSegments.reduce(
      (
        total,
        segment
      ) =>
        total +
        segment.length,
      0
    );

  if (
    totalLength <=
      0
  ) {
    return null;
  }

  let roll =
    random() *
    totalLength;

  for (
    const wallSegment of
    wallSegments
  ) {
    roll -=
      wallSegment.length;

    if (
      roll <=
        0
    ) {
      return wallSegment;
    }
  }

  return wallSegments[
    wallSegments.length -
      1
  ] ??
  null;
}
