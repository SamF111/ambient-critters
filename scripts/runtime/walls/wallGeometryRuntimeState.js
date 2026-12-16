// scripts/runtime/walls/wallGeometryRuntimeState.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  DEFAULT_CRITTER_LEVEL_ELEVATION_BAND,
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  normaliseElevationBand,
  normaliseLevelId,
  normaliseLevelLabel,
  normaliseLevelProvider,
  normaliseOptionalBoolean,
  normaliseOptionalFiniteNumber,
  normaliseRequiredFiniteNumber,
  requireIdentifier
} from "../state/runtimeStateShared.js";

// Only objects produced by this validator may bypass repeated validation.
const validatedMovementSegments=new WeakSet();

/**
 * Purpose
 *
 * This module owns the plain wall-geometry state shape and validation helpers.
 * WallGeometryRuntimeService owns runtime access to this state; this file keeps
 * the serialisable data normalisation separate from Foundry hook orchestration,
 * critter behaviour, and renderer code.
 */

/**
 * Create empty local wall-navigation runtime state.
 *
 * This state deliberately separates movement-blocking wall geometry from
 * vision-blocking wall geometry. Ambient Critters wall policy answers whether
 * critters can cross a wall. Vision geometry answers whether a sight-aware
 * critter can perceive a token through that wall.
 *
 * @returns {object} Mutable wall-geometry runtime state.
 */
export function createWallGeometryRuntimeState() {
  return {
    sceneId:
      null,

    revision:
      0,

    segments:
      Object.freeze(
        []
      ),

    visionWallSegments:
      Object.freeze(
        []
      ),

    builtAt:
      null
  };
}

/**
 * Ensure the runtime has the current wall-geometry state shape.
 *
 * @param {object} currentRuntime - Initialised runtime.
 * @returns {object} Mutable wall-geometry runtime state.
 */
export function ensureWallGeometryRuntimeState(
  currentRuntime
) {
  if (
    !currentRuntime.wallGeometry ||
    typeof currentRuntime.wallGeometry !==
      "object"
  ) {
    currentRuntime.wallGeometry =
      createWallGeometryRuntimeState();
  }

  if (
    !Array.isArray(
      currentRuntime.wallGeometry.segments
    )
  ) {
    currentRuntime.wallGeometry.segments =
      Object.freeze(
        []
      );
  }

  if (
    !Array.isArray(
      currentRuntime.wallGeometry.visionWallSegments
    )
  ) {
    currentRuntime.wallGeometry.visionWallSegments =
      Object.freeze(
        []
      );
  }

  if (
    !Number.isInteger(
      currentRuntime.wallGeometry.revision
    ) ||
    currentRuntime.wallGeometry.revision <
      0
  ) {
    currentRuntime.wallGeometry.revision =
      0;
  }

  if (
    currentRuntime.wallGeometry.sceneId !==
      null &&
    typeof currentRuntime.wallGeometry.sceneId !==
      "string"
  ) {
    currentRuntime.wallGeometry.sceneId =
      null;
  }

  return currentRuntime.wallGeometry;
}

/**
 * Validate and freeze a collection of plain movement wall segments.
 *
 * These segments are for movement collision only. Do not use this collection to
 * decide whether a cockroach can see a token. Sight-aware behaviour should use
 * normaliseVisionWallGeometrySegments() and runtime.wallGeometry.visionWallSegments.
 *
 * @param {unknown} segments - Candidate segment collection.
 * @returns {ReadonlyArray<Readonly<object>>} Frozen plain segments.
 */
export function normaliseWallGeometrySegments(
  segments
) {
  if (
    !Array.isArray(
      segments
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Runtime wall segments must be an array.`
    );
  }

  return Object.freeze(
    segments.map(
      normaliseWallGeometrySegment
    )
  );
}

/**
 * Validate and freeze a collection of plain vision-blocking wall segments.
 *
 * This collection is intentionally separate from movement-blocking geometry.
 * The snapshot builder should populate it from Foundry sight or vision
 * restriction data, not from Ambient Critters movement-wall policy.
 *
 * @param {unknown} segments - Candidate vision segment collection.
 * @returns {ReadonlyArray<Readonly<object>>} Frozen plain vision segments.
 */
export function normaliseVisionWallGeometrySegments(
  segments
) {
  if (
    !Array.isArray(
      segments
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Runtime vision wall segments must be an array.`
    );
  }

  return Object.freeze(
    segments.map(
      normaliseVisionWallGeometrySegment
    )
  );
}

/**
 * Store immutable plain wall-navigation segments for one active Scene.
 *
 * @param {object} currentRuntime - Initialised runtime.
 * @param {string} sceneId - Foundry Scene identifier for the snapshot.
 * @param {object[]} segments - Plain wall segment data.
 * @returns {object} Updated mutable runtime wall-geometry state.
 */
export function storeWallGeometrySegmentsForRuntime(
  currentRuntime,
  sceneId,
  segments
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const validSegments =
    normaliseWallGeometrySegments(
      segments
    );

  const wallGeometry =
    ensureWallGeometryRuntimeState(
      currentRuntime
    );

  wallGeometry.sceneId =
    validSceneId;

  wallGeometry.revision +=
    1;

  wallGeometry.segments =
    validSegments;

  wallGeometry.builtAt =
    Date.now();

  return wallGeometry;
}

/**
 * Return immutable wall-navigation segments for the requested Scene.
 *
 * @param {object} currentRuntime - Initialised runtime.
 * @param {string} sceneId - Foundry Scene identifier.
 * @returns {ReadonlyArray<Readonly<object>>} Immutable plain wall segments.
 */
export function getWallGeometrySegmentsForRuntime(
  currentRuntime,
  sceneId
) {
  const validSceneId =
    requireIdentifier(
      sceneId,
      "Scene"
    );

  const wallGeometry =
    ensureWallGeometryRuntimeState(
      currentRuntime
    );

  if (
    wallGeometry.sceneId !==
      validSceneId
  ) {
    return Object.freeze(
      []
    );
  }

  return wallGeometry.segments;
}

/**
 * Clear active Scene wall-navigation data.
 *
 * @param {object} currentRuntime - Initialised runtime.
 * @returns {object} Reset mutable runtime wall-geometry state.
 */
export function clearWallGeometryRuntimeState(
  currentRuntime
) {
  currentRuntime.wallGeometry =
    createWallGeometryRuntimeState();

  return currentRuntime.wallGeometry;
}

/**
 * Increment the active wall-geometry revision without replacing segments.
 *
 * @param {object} currentRuntime - Initialised runtime.
 * @returns {number} New wall-geometry revision.
 */
export function incrementWallGeometryRuntimeRevision(
  currentRuntime
) {
  const wallGeometry =
    ensureWallGeometryRuntimeState(
      currentRuntime
    );

  wallGeometry.revision +=
    1;

  wallGeometry.builtAt =
    null;

  return wallGeometry.revision;
}

/**
 * Validate and freeze one plain movement wall segment.
 *
 * Runtime deliberately stores a conservative subset of wall-source data plus
 * optional policy-derived booleans supplied by the wall snapshot builder. It
 * does not read policy flags or Foundry documents itself.
 *
 * @param {unknown} segment - Candidate plain segment.
 * @returns {Readonly<object>} Frozen normalised segment.
 */
function normaliseWallGeometrySegment(
  segment
) {
  if(validatedMovementSegments.has(segment))return segment;
  assertPlainWallSegment(
    segment,
    "Runtime wall segment"
  );

  const wallId =
    requireIdentifier(
      segment.wallId,
      "Wall"
    );

  const coordinates =
    normaliseWallCoordinates(
      segment,
      wallId
    );

  const normalised=Object.freeze({
    wallId,

    x1:
      coordinates.x1,
    y1:
      coordinates.y1,
    x2:
      coordinates.x2,
    y2:
      coordinates.y2,

    movementRestriction:
      normaliseOptionalFiniteNumber(
        segment.movementRestriction,
        "wall segment movementRestriction"
      ),

    doorType:
      normaliseOptionalFiniteNumber(
        segment.doorType,
        "wall segment doorType"
      ),

    doorState:
      normaliseOptionalFiniteNumber(
        segment.doorState,
        "wall segment doorState"
      ),

    isDoor:
      normaliseOptionalBoolean(
        segment.isDoor,
        false,
        "wall segment isDoor"
      ),

    isOpenDoor:
      normaliseOptionalBoolean(
        segment.isOpenDoor,
        false,
        "wall segment isOpenDoor"
      ),

    blocksMovement:
      normaliseOptionalBoolean(
        segment.blocksMovement,
        true,
        "wall segment blocksMovement"
      ),

    wallFollowingAllowed:
      normaliseOptionalBoolean(
        segment.wallFollowingAllowed,
        false,
        "wall segment wallFollowingAllowed"
      ),

    wallCritterRoleIds:
      normaliseWallCritterRoleIds(
        segment.wallCritterRoleIds ??
        segment.critterRoleIds ??
        segment.wallRoles ??
        []
      ),

    critterRoleIds:
      normaliseWallCritterRoleIds(
        segment.wallCritterRoleIds ??
        segment.critterRoleIds ??
        segment.wallRoles ??
        []
      ),

    ...normaliseSegmentLevelMetadata(
      segment,
      "wall segment"
    )
  });
  validatedMovementSegments.add(normalised);
  return normalised;
}

/**
 * Validate and freeze one plain vision-blocking wall segment.
 *
 * These segments should be built from Foundry sight or vision restriction data.
 * They are used by threat perception checks only and must not be interpreted as
 * movement-blocking geometry.
 *
 * @param {unknown} segment - Candidate plain vision segment.
 * @returns {Readonly<object>} Frozen normalised vision segment.
 */
function normaliseVisionWallGeometrySegment(
  segment
) {
  assertPlainWallSegment(
    segment,
    "Runtime vision wall segment"
  );

  const wallId =
    requireIdentifier(
      segment.wallId,
      "Wall"
    );

  const coordinates =
    normaliseWallCoordinates(
      segment,
      wallId
    );

  return Object.freeze({
    wallId,

    x1:
      coordinates.x1,
    y1:
      coordinates.y1,
    x2:
      coordinates.x2,
    y2:
      coordinates.y2,

    blocksVision:
      normaliseOptionalBoolean(
        segment.blocksVision,
        true,
        "vision wall segment blocksVision"
      ),

    visionRestriction:
      normaliseOptionalFiniteNumber(
        segment.visionRestriction,
        "vision wall segment visionRestriction"
      ),

    sightRestriction:
      normaliseOptionalFiniteNumber(
        segment.sightRestriction,
        "vision wall segment sightRestriction"
      ),

    doorType:
      normaliseOptionalFiniteNumber(
        segment.doorType,
        "vision wall segment doorType"
      ),

    doorState:
      normaliseOptionalFiniteNumber(
        segment.doorState,
        "vision wall segment doorState"
      ),

    isDoor:
      normaliseOptionalBoolean(
        segment.isDoor,
        false,
        "vision wall segment isDoor"
      ),

    isOpenDoor:
      normaliseOptionalBoolean(
        segment.isOpenDoor,
        false,
        "vision wall segment isOpenDoor"
      ),

    ...normaliseSegmentLevelMetadata(
      segment,
      "vision wall segment"
    )
  });
}

/**
 * Normalise level metadata stored on one wall segment.
 *
 * @param {object} segment - Candidate segment.
 * @param {string} contextLabel - Error context.
 * @returns {Readonly<object>} Normalised level metadata.
 */
function normaliseSegmentLevelMetadata(
  segment,
  contextLabel
) {
  void contextLabel;

  const provider =
    normaliseLevelProvider(
      segment.levelProvider ??
        segment.provider,
      CRITTER_LEVEL_PROVIDERS.BASE
    );

  const levelId =
    normaliseLevelId(
      segment.levelId,
      BASE_CRITTER_LEVEL_ID
    );

  const levelLabel =
    normaliseLevelLabel(
      segment.levelLabel,
      BASE_CRITTER_LEVEL_LABEL
    );

  const elevationBand =
    normaliseElevationBand(
      segment.elevationBand,
      DEFAULT_CRITTER_LEVEL_ELEVATION_BAND
    );

  const levelSource =
    typeof segment.levelSource ===
      "string" &&
    segment.levelSource.trim().length >
      0
      ? segment.levelSource.trim()
      : "base-fallback";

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
      elevationBand.top,

    levelMetadata:
      Object.freeze({
        provider,
        levelProvider:
          provider,
        levelId,
        levelLabel,
        elevationBand,
        levelSource
      })
  });
}

/**
 * Normalise per-wall critter role identifiers.
 *
 * @param {unknown} value - Candidate role IDs.
 * @returns {readonly string[]} Frozen role IDs.
 */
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

/**
 * Assert that one wall segment candidate is plain serialisable data.
 *
 * Runtime wall geometry must never store Foundry documents, PlaceableObjects,
 * PIXI objects, or other live references. The runtime is shared by render and
 * behaviour code, so keeping this as plain data prevents accidental document
 * mutation and makes later diagnostics simpler.
 *
 * @param {unknown} segment - Candidate wall segment.
 * @param {string} label - Human-readable error label.
 */
function assertPlainWallSegment(
  segment,
  label
) {
  if (
    !segment ||
    typeof segment !==
      "object" ||
    Array.isArray(
      segment
    ) ||
    segment.document ||
    segment.object
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} must be plain object data.`
    );
  }
}

/**
 * Validate and normalise coordinates shared by movement and vision segments.
 *
 * @param {object} segment - Candidate wall segment.
 * @param {string} wallId - Normalised wall identifier.
 * @returns {Readonly<object>} Frozen coordinate object.
 */
function normaliseWallCoordinates(
  segment,
  wallId
) {
  const x1 =
    normaliseRequiredFiniteNumber(
      segment.x1,
      "wall segment x1"
    );

  const y1 =
    normaliseRequiredFiniteNumber(
      segment.y1,
      "wall segment y1"
    );

  const x2 =
    normaliseRequiredFiniteNumber(
      segment.x2,
      "wall segment x2"
    );

  const y2 =
    normaliseRequiredFiniteNumber(
      segment.y2,
      "wall segment y2"
    );

  if (
    x1 ===
      x2 &&
    y1 ===
      y2
  ) {
    throw new Error(
      `${MODULE_TITLE} | Runtime wall segment "${wallId}" has zero length.`
    );
  }

  return Object.freeze({
    x1,
    y1,
    x2,
    y2
  });
}
