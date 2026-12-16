// scripts/simulation/movement/movementUpdateContext.js

import {
  normaliseSceneRectangle
} from "./movementBoundary.js";

import {
  normaliseWallSegmentCollection,
  resolveContextWallSegments
} from "./movementWallSegments.js";

import {
  beginMovementProfilerDetail,
  completeMovementProfilerDetail,
  recordMovementProfilerCounter,
  resolveMovementProfiler
} from "./movementProfiler.js";

import {
  isPreparedStandardMovementContext
} from "./movementContextIdentity.js";

/**
 * Determine whether one object looks like a movement update context.
 *
 * Callers may supply movement configuration through the context:
 *
 *     updateCritterMovement(critter, context)
 *
 * Or supply it as a separate argument:
 *
 *     updateCritterMovement(critter, configuration, context)
 *
 * @param {object} value - Candidate context.
 * @returns {boolean} True when the object contains context-style fields.
 */
export function isMovementUpdateContext(
  value
) {
  return (
    Object.prototype.hasOwnProperty.call(
      value,
      "deltaMS"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "deltaMs"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "deltaSeconds"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "sceneRect"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "bounds"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "rectangle"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "wallSegments"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "wallGeometry"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "regionRestrictionIndex"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "regionRestrictionActive"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "isMovementPointAllowed"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "sampleAllowedRegionPoint"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "warmup"
    )
  );
}

/**
 * Resolve movement configuration carried by a context object.
 *
 * antBehaviour.js can pass a context that contains the active preset. This
 * helper recovers that preset so movement.js still receives the pause,
 * steering, and boundary configuration it expects.
 *
 * @param {object} context - Movement update context.
 * @returns {object} Movement configuration object.
 */
export function resolveMovementConfigurationFromContext(
  context
) {
  const candidates = [
    context.movementConfiguration,
    context.configuration,
    context.preset,
    context
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      (
        Object.prototype.hasOwnProperty.call(
          candidate,
          "boundaryMode"
        ) ||
        Object.prototype.hasOwnProperty.call(
          candidate,
          "pauseChancePerSecond"
        ) ||
        Object.prototype.hasOwnProperty.call(
          candidate,
          "pauseRangeMs"
        )
      )
    ) {
      return candidate;
    }
  }

  return context;
}

/**
 * Normalise one movement update context.
 *
 * @param {object} context - Movement update context.
 * @returns {{
 *   sceneRect: object,
 *   deltaMS: number|null,
 *   wallSegments: readonly object[],
 *   wallGeometryRevision: number|string|null,
 *   localNavigationMode: string|null
 * }} Normalised update context.
 */
export function normaliseMovementUpdateContext(
  context
) {
  const updateContext =
    context &&
    typeof context ===
      "object"
      ? context
      : {};

  const preparedStandardContext =
    isPreparedStandardMovementContext(
      updateContext
    );

  const speciesProfiler =
    resolveMovementProfiler(
      updateContext
    );

  const profileStartedAt =
    beginMovementProfilerDetail(
      speciesProfiler
    );

  recordMovementProfilerCounter(
    speciesProfiler,
    "movementContextNormalisations"
  );

  const contextSceneRect =
    updateContext.sceneRect ??
    updateContext.bounds ??
    updateContext.rectangle;

  const contextDeltaMS =
    normaliseContextDeltaMS(
      updateContext
    );

  const contextWallSegments =
    resolveContextWallSegments(
      updateContext
    );

  const normalisedContext = {
    speciesProfiler,

    sceneRect:
      normaliseSceneRectangle(
        contextSceneRect
      ),

    deltaMS:
      contextDeltaMS,

    warmup:
      updateContext.warmup === true ||
      updateContext.frame?.warmup === true,

    localNavigationMode:
      typeof updateContext.localNavigationMode ===
        "string"
        ? updateContext.localNavigationMode
        : typeof updateContext.navigationMode ===
            "string"
          ? updateContext.navigationMode
          : null,

    wallSegments:
      normaliseWallSegmentCollection(
        contextWallSegments
      ),

    wallGeometryRevision:
      preparedStandardContext
        ? updateContext.wallGeometryRevision ??
          null
        : updateContext.wallGeometryRevision ??
          updateContext.wallContextSnapshot?.wallGeometryRevision ??
          updateContext.environment?.getWallGeometryRevision?.() ??
          updateContext.environment?.wallGeometryRevision ??
          null,

    environment:
      updateContext.environment ??
      null,

    regionRestrictionIndex:
      preparedStandardContext
        ? updateContext.regionRestrictionIndex ??
          null
        : updateContext.regionRestrictionIndex ??
          updateContext.environment?.getRegionRestrictionIndex?.() ??
          updateContext.environment?.regionRestrictionIndex ??
          null,

    regionRestrictionDiagnostics:
      preparedStandardContext
        ? updateContext.regionRestrictionDiagnostics ??
          null
        : updateContext.regionRestrictionDiagnostics ??
          updateContext.environment?.getRegionRestrictionDiagnostics?.() ??
          updateContext.environment?.regionRestrictionDiagnostics ??
          null,

    regionRestrictionActive:
      preparedStandardContext
        ? updateContext.regionRestrictionActive ===
          true
        : updateContext.regionRestrictionActive ??
          updateContext.environment?.isRegionRestrictionActive?.() ??
          updateContext.regionRestrictionDiagnostics?.active ??
          updateContext.environment?.regionRestrictionDiagnostics?.active ??
          false,

    isMovementPointAllowed:
      preparedStandardContext
        ? typeof updateContext.isMovementPointAllowed ===
            "function"
          ? updateContext.isMovementPointAllowed
          : null
        : typeof updateContext.isMovementPointAllowed ===
            "function"
          ? updateContext.isMovementPointAllowed
          : typeof updateContext.environment?.isMovementPointAllowed ===
              "function"
            ? updateContext.environment.isMovementPointAllowed.bind(
                updateContext.environment
              )
            : typeof updateContext.environment?.isPointAllowedByRegionRestriction ===
                "function"
              ? updateContext.environment.isPointAllowedByRegionRestriction.bind(
                  updateContext.environment
                )
              : null,

    sampleAllowedRegionPoint:
      preparedStandardContext
        ? typeof updateContext.sampleAllowedRegionPoint ===
            "function"
          ? updateContext.sampleAllowedRegionPoint
          : null
        : typeof updateContext.sampleAllowedRegionPoint ===
            "function"
          ? updateContext.sampleAllowedRegionPoint
          : typeof updateContext.environment?.sampleAllowedRegionPoint ===
              "function"
            ? updateContext.environment.sampleAllowedRegionPoint.bind(
                updateContext.environment
              )
            : null
  };

  completeMovementProfilerDetail(
    speciesProfiler,
    "movementContextBuild",
    profileStartedAt
  );

  return normalisedContext;
}

/**
 * Normalise elapsed time from a context object.
 *
 * @param {object} context - Movement context.
 * @returns {number|null} Delta time in milliseconds or null.
 */
function normaliseContextDeltaMS(
  context
) {
  if (
    context.deltaMS !==
      undefined
  ) {
    return Number(
      context.deltaMS
    );
  }

  if (
    context.deltaMs !==
      undefined
  ) {
    return Number(
      context.deltaMs
    );
  }

  if (
    context.deltaSeconds !==
      undefined
  ) {
    return Number(
      context.deltaSeconds
    ) *
    1000;
  }

  return null;
}
