// scripts/lifecycle/sceneLifecycle/sceneLifecycleWallSnapshots.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  DEFAULT_CRITTER_LEVEL_ELEVATION_BAND
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  resolveWallLevelMetadata
} from "../../spatial/levelAwareness.js";

import {
  normaliseIdentifier,
  normaliseOptionalFiniteNumber,
  normaliseOptionalIdentifier
} from "./sceneLifecycleValues.js";

const INVALID_WALL_CONFIGURATION_WARNING_THROTTLE_MS =
  5000;

let lastInvalidWallConfigurationWarningAt =
  0;

/**
 * Create the wall snapshot configuration for all active populations.
 *
 * The wall snapshot is shared by renderer construction. If any enabled
 * population respects walls, the shared snapshot must include those segments
 * so each population can filter or ignore them through its own environment.
 *
 * @param {object} configuration - Scene configuration.
 * @returns {Readonly<object>} Snapshot configuration.
 */
export function createWallSnapshotConfiguration(
  configuration
) {
  const entries =
    Array.isArray(
      configuration?.populationEntries
    )
      ? configuration.populationEntries
      : [];

  const wallPolicy =
    entries.some(
      (entry) =>
        entry.enabled ===
          true &&
        (entry.websEnabled === true || normaliseOptionalIdentifier(
          entry.wallPolicy
        ) ===
          "respect")
    )
      ? "respect"
      : normaliseOptionalIdentifier(
          configuration?.wallPolicy
        ) ??
        "ignore";

  return Object.freeze({
    ...configuration,
    wallPolicy
  });
}

/**
 * Create one immutable blocking wall segment for runtime navigation.
 *
 * @param {object} options - Segment creation values.
 * @param {object} options.wallSource - Plain wall geometry source.
 * @param {object} options.wallConfiguration - Resolved wall collision config.
 * @param {object} options.wallLevelMetadata - Resolved wall level metadata.
 * @returns {Readonly<object>|null} Blocking segment or null.
 */
export function createBlockingWallSegment({
  wallSource,
  wallConfiguration,
  wallLevelMetadata
}) {
  const coordinates =
    resolveWallSourceCoordinates(
      wallSource
    );

  if (!coordinates) {
    return null;
  }

  return Object.freeze({
    ...wallSource,

    x1:
      coordinates.x1,

    y1:
      coordinates.y1,

    x2:
      coordinates.x2,

    y2:
      coordinates.y2,

    wallFollowingAllowed:
      wallConfiguration.wallFollowingAllowed ===
        true,

    wallCritterRoleIds:
      normaliseWallCritterRoleIdsSnapshot(
        wallConfiguration.wallCritterRoleIds ??
        wallConfiguration.critterRoleIds
      ),

    critterRoleIds:
      normaliseWallCritterRoleIdsSnapshot(
        wallConfiguration.wallCritterRoleIds ??
        wallConfiguration.critterRoleIds
      ),

    ...normaliseWallLevelMetadataSnapshot(
      wallLevelMetadata
    )
  });
}

/**
 * Create one immutable vision wall segment for token-threat occlusion.
 *
 * This uses only Foundry sight/vision wall data already resolved by the
 * compatibility boundary. It deliberately ignores Ambient Critters movement
 * policy and per-wall behaviour flags, because those decide critter movement,
 * not cockroach perception.
 *
 * @param {object} options - Segment creation values.
 * @param {object} options.wallSource - Plain wall geometry source.
 * @param {object} options.wallLevelMetadata - Resolved wall level metadata.
 * @returns {Readonly<object>|null} Vision segment or null.
 */
export function createVisionWallSegment({
  wallSource,
  wallLevelMetadata
}) {
  const coordinates =
    resolveWallSourceCoordinates(
      wallSource
    );

  if (!coordinates) {
    return null;
  }

  return Object.freeze({
    wallId:
      normaliseIdentifier(
        wallSource.wallId
      ) ??
      normaliseIdentifier(
        wallSource.id
      ) ??
      "unknown-wall",

    x1:
      coordinates.x1,

    y1:
      coordinates.y1,

    x2:
      coordinates.x2,

    y2:
      coordinates.y2,

    blocksVision:
      wallSource.blocksVision ===
        true,

    sightRestriction:
      normaliseOptionalFiniteNumber(
        wallSource.sightRestriction
      ),

    visionRestriction:
      normaliseOptionalFiniteNumber(
        wallSource.visionRestriction ??
          wallSource.sightRestriction
      ),

    doorType:
      normaliseOptionalFiniteNumber(
        wallSource.doorType
      ),

    doorState:
      normaliseOptionalFiniteNumber(
        wallSource.doorState
      ),

    isDoor:
      wallSource.isDoor ===
        true,

    isOpenDoor:
      wallSource.isOpenDoor ===
        true,

    ...normaliseWallLevelMetadataSnapshot(
      wallLevelMetadata
    )
  });
}

/**
 * Resolve one WallDocument's level metadata through the level-awareness boundary.
 *
 * @param {object} wallDocument - Foundry WallDocument or Wall-like object.
 * @returns {Readonly<object>} Plain level metadata.
 */
export function createWallLevelMetadata(
  wallDocument
) {
  try {
    return normaliseWallLevelMetadataSnapshot(
      resolveWallLevelMetadata(
        wallDocument
      )
    );
  } catch (error) {
    void error;

    return normaliseWallLevelMetadataSnapshot(
      null
    );
  }
}

/**
 * Store vision-wall segments alongside the runtime wall snapshot.
 *
 * WallGeometryRuntimeService stores blocking segments. This helper then
 * replaces runtime.wallGeometry with a mutable snapshot that preserves its
 * metadata and adds immutable vision-occlusion arrays and policy fields.
 *
 * @param {object} options - Runtime snapshot values.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @param {string} options.sceneId - Active Scene ID.
 * @param {object} options.configuration - Active Scene critter configuration.
 * @param {ReadonlyArray<object>} options.blockingSegments - Blocking walls.
 * @param {ReadonlyArray<object>} options.visionWallSegments - Vision walls.
 */
export function setRuntimeWallSnapshotSegments({
  runtime,
  sceneId,
  configuration,
  blockingSegments,
  visionWallSegments
}) {
  const immutableVisionWallSegments =
    Object.isFrozen(visionWallSegments) ? visionWallSegments : Object.freeze([
      ...visionWallSegments
    ]);

  const wallPolicy =
    normaliseOptionalIdentifier(
      configuration?.wallPolicy
    ) ??
    "ignore";

  runtime.visionWallSegments =
    immutableVisionWallSegments;

  runtime.threatOcclusionWallSegments =
    immutableVisionWallSegments;

  runtime.wallPolicy =
    wallPolicy;

  const previousWallGeometry =
    runtime.wallGeometry &&
    typeof runtime.wallGeometry ===
      "object"
      ? runtime.wallGeometry
      : {};

  runtime.wallGeometry = {
    ...previousWallGeometry,

    sceneId,

    wallPolicy,

    policy:
      wallPolicy,

    segments:
      blockingSegments,

    wallSegments:
      blockingSegments,

    blockingWallSegments:
      blockingSegments,

    blockingSegments,

    visionWallSegments:
      immutableVisionWallSegments,

    threatOcclusionWallSegments:
      immutableVisionWallSegments,

    sightWallSegments:
      immutableVisionWallSegments,

    occlusionWallSegments:
      immutableVisionWallSegments,

    visionWallCount:
      immutableVisionWallSegments.length,

    threatOcclusionWallCount:
      immutableVisionWallSegments.length,

    builtAt:
      Date.now()
  };
}

/**
 * Report invalid per-wall Ambient Critters configuration at a throttled rate.
 *
 * A malformed per-wall flag should not generate one console warning per wall
 * per rebuild. This keeps the console usable when a Scene has many walls or a
 * wall rebuild is triggered repeatedly.
 *
 * @param {number} count - Number of invalid wall configurations ignored.
 * @param {string} reason - Diagnostic rebuild reason.
 */
export function reportInvalidWallConfigurationCount(
  count,
  reason
) {
  if (
    !Number.isInteger(
      count
    ) ||
    count <= 0
  ) {
    return;
  }

  const currentTime =
    Date.now();

  if (
    currentTime -
      lastInvalidWallConfigurationWarningAt <
    INVALID_WALL_CONFIGURATION_WARNING_THROTTLE_MS
  ) {
    return;
  }

  lastInvalidWallConfigurationWarningAt =
    currentTime;

  reportDiagnostic({
    code:
      "lifecycle.wall-configuration-invalid",
    severity:
      "warn",
    message:
      `Ignored ${count} WallDocument${count === 1 ? "" : "s"} with invalid Ambient Critters wall configuration during ${reason}.`,
    context: {
      count,
      reason
    },
    nextAction:
      "Open the affected Wall configuration and save Ambient Critters wall settings again."
  });
}

/**
 * Return WallDocuments embedded in one Scene without using live wall placeables.
 *
 * @param {object} scene - Foundry Scene document.
 * @returns {object[]} WallDocument-like objects.
 */
export function getSceneWallDocuments(
  scene
) {
  const collection =
    scene?.walls ??
    scene?.getEmbeddedCollection?.(
      "Wall"
    );

  if (
    Array.isArray(
      collection
    )
  ) {
    return collection;
  }

  if (
    collection &&
    typeof collection.contents !==
      "undefined" &&
    Array.isArray(
      collection.contents
    )
  ) {
    return collection.contents;
  }

  if (
    collection instanceof Map
  ) {
    return Array.from(
      collection.values()
    );
  }

  if (
    collection &&
    typeof collection[Symbol.iterator] ===
      "function"
  ) {
    return Array.from(
      collection
    );
  }

  return [];
}

/**
 * Determine whether a WallDocument hook belongs to the active Scene.
 *
 * @param {object} wallDocument - WallDocument or Wall-like placeable.
 * @returns {boolean} True when the wall belongs to the active Scene.
 */
export function doesWallBelongToActiveScene(
  wallDocument
) {
  const activeSceneId =
    normaliseIdentifier(
      globalThis.canvas?.scene?.id
    );

  if (!activeSceneId) {
    return false;
  }

  const wall =
    wallDocument?.document ??
    wallDocument;

  const parentSceneId =
    normaliseIdentifier(
      wall?.parent?.id
    ) ??
    normaliseIdentifier(
      wall?.scene?.id
    ) ??
    normaliseIdentifier(
      wall?.parentScene?.id
    );

  if (parentSceneId) {
    return parentSceneId ===
      activeSceneId;
  }

  return true;
}

/**
 * Normalise per-wall critter role IDs before storing wall snapshots.
 *
 * @param {unknown} value - Candidate role IDs.
 * @returns {readonly string[]} Frozen role IDs.
 */
function normaliseWallCritterRoleIdsSnapshot(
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

/**
 * Normalise level metadata before stamping it onto cached wall segments.
 *
 * @param {object|null} metadata - Candidate level metadata.
 * @returns {Readonly<object>} Plain level metadata.
 */
function normaliseWallLevelMetadataSnapshot(
  metadata
) {
  const provider =
    normaliseIdentifier(
      metadata?.levelProvider ??
      metadata?.provider
    ) ??
    CRITTER_LEVEL_PROVIDERS.BASE;

  const levelId =
    normaliseIdentifier(
      metadata?.levelId
    ) ??
    BASE_CRITTER_LEVEL_ID;

  const levelLabel =
    normaliseIdentifier(
      metadata?.levelLabel
    ) ??
    BASE_CRITTER_LEVEL_LABEL;

  const elevationBand =
    normaliseElevationBand(
      metadata?.elevationBand
    );

  const levelSource =
    normaliseIdentifier(
      metadata?.levelSource
    ) ??
    "base-fallback";

  return Object.freeze({
    provider,

    levelProvider:
      provider,

    levelId,

    levelLabel,

    elevationBand,

    levelSource,

    elevationBottom:
      elevationBand.bottom,

    elevationTop:
      elevationBand.top
  });
}

/**
 * Normalise one elevation band.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<{bottom:number,top:number}>} Normalised elevation band.
 */
function normaliseElevationBand(
  value
) {
  const source =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : DEFAULT_CRITTER_LEVEL_ELEVATION_BAND;

  const bottom =
    normaliseElevationBoundary(
      source.bottom ??
        source.minimum ??
        source.min ??
        source.elevation ??
        DEFAULT_CRITTER_LEVEL_ELEVATION_BAND.bottom,
      DEFAULT_CRITTER_LEVEL_ELEVATION_BAND.bottom
    );

  const top =
    normaliseElevationBoundary(
      source.top ??
        source.maximum ??
        source.max ??
        source.elevationTop ??
        DEFAULT_CRITTER_LEVEL_ELEVATION_BAND.top,
      DEFAULT_CRITTER_LEVEL_ELEVATION_BAND.top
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

/**
 * Normalise one elevation boundary.
 *
 * @param {unknown} value - Candidate boundary.
 * @param {number} fallback - Fallback boundary.
 * @returns {number} Normalised boundary.
 */
function normaliseElevationBoundary(
  value,
  fallback
) {
  if (
    value === Infinity ||
    value === -Infinity
  ) {
    return value;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * Resolve the four finite endpoint coordinates from a compatibility wall
 * source.
 *
 * @param {object} wallSource - Plain wall geometry source.
 * @returns {{x1:number,y1:number,x2:number,y2:number}|null} Coordinates.
 */
function resolveWallSourceCoordinates(
  wallSource
) {
  const coordinateArray =
    Array.isArray(
      wallSource?.c
    )
      ? wallSource.c
      : Array.isArray(
          wallSource?.coords
        )
        ? wallSource.coords
        : Array.isArray(
            wallSource?.coordinates
          )
          ? wallSource.coordinates
          : null;

  const x1 =
    Number(
      wallSource?.x1 ??
      coordinateArray?.[0]
    );

  const y1 =
    Number(
      wallSource?.y1 ??
      coordinateArray?.[1]
    );

  const x2 =
    Number(
      wallSource?.x2 ??
      coordinateArray?.[2]
    );

  const y2 =
    Number(
      wallSource?.y2 ??
      coordinateArray?.[3]
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    )
  ) {
    return null;
  }

  return {
    x1,
    y1,
    x2,
    y2
  };
}
