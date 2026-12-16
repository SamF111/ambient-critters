// scripts/runtime/population/PopulationEnvironmentFactory.js

import {
  PopulationEnvironment
} from "./PopulationEnvironment.js";

import {
  createEnvironmentSegmentSignature,
  firstArrayCandidate,
  firstPresentCandidate,
  freezeObjectArray,
  isPlainObjectCandidate,
  normaliseEnvironmentRevision,
  normaliseOptionalRuntimeIdentifier
} from "../runtimeReferences.js";

/**
 * Purpose
 *
 * PopulationEnvironmentFactory converts the current runtime and wall snapshot
 * shapes into one PopulationEnvironment object for a rendered population.
 * Renderer creation uses this boundary to prepare immutable wall, level,
 * Region, bounds, and render-policy inputs for animation and behaviour.
 */

/**
 * Create a PopulationEnvironment from current runtime state.
 *
 * @param {object} [options={}] - Factory options.
 * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
 * @param {object|null} [options.sceneRect=null] - Active Scene rectangle.
 * @param {object|null} [options.bounds=null] - Explicit movement bounds.
 * @param {unknown} [options.level=null] - Resolved population level.
 * @param {object|null} [options.tokens=null] - Token environment snapshot.
 * @param {object|string|null} [options.renderPolicy=null] - Render policy.
 * @param {object|null} [options.regionRestrictionIndex=null]
 *   Region restriction index for this population.
 * @returns {PopulationEnvironment} Environment snapshot.
 */
export function createPopulationEnvironmentForRuntime(
  options = {}
) {
  const safeOptions =
    isPlainObjectCandidate(
      options
    )
      ? options
      : {};

  const runtime =
    isPlainObjectCandidate(
      safeOptions.runtime
    )
      ? safeOptions.runtime
      : null;

  const wallGeometry =
    resolveWallGeometry(
      runtime
    );

  const movementWalls =
    freezeObjectArray(
      firstArrayCandidate([
        wallGeometry?.segments,
        wallGeometry?.wallSegments,
        wallGeometry?.blockingWallSegments,
        wallGeometry?.blockingSegments,
        wallGeometry?.walls,
        runtime?.wallSegments,
        runtime?.blockingWallSegments,
        runtime?.blockingSegments,
        runtime?.wallState?.wallSegments,
        runtime?.wallState?.segments
      ])
    );

  const visionWalls =
    freezeObjectArray(
      firstArrayCandidate([
        wallGeometry?.visionWallSegments,
        wallGeometry?.sightWallSegments,
        runtime?.visionWallSegments,
        runtime?.wallState?.visionWallSegments,
        runtime?.wallState?.sightWallSegments
      ])
    );

  const threatOcclusionWalls =
    freezeObjectArray(
      firstArrayCandidate([
        wallGeometry?.threatOcclusionWallSegments,
        wallGeometry?.occlusionWallSegments,
        wallGeometry?.visionWallSegments,
        runtime?.threatOcclusionWallSegments,
        runtime?.visionWallSegments,
        runtime?.wallState?.threatOcclusionWallSegments,
        runtime?.wallState?.occlusionWallSegments
      ])
    );

  const wallPolicy =
    normaliseOptionalRuntimeIdentifier(
      firstPresentCandidate([
        safeOptions.wallPolicy,
        runtime?.activeSceneConfiguration?.wallPolicy,
        runtime?.wallPolicy,
        wallGeometry?.wallPolicy,
        wallGeometry?.policy
      ])
    );

  const wallGeometryRevision =
    normaliseEnvironmentRevision(
      firstPresentCandidate([
        wallGeometry?.revision,
        wallGeometry?.wallGeometryRevision,
        runtime?.wallGeometryRevision,
        runtime?.wallRevision
      ])
    );

  const regionRestrictionIndex =
    firstPresentCandidate([
      safeOptions.regionRestrictionIndex,
      safeOptions.regionRestrictions?.index,
      safeOptions.regionRestriction?.index,
      runtime?.populationRegionRestrictionIndex,
      runtime?.regionRestrictions?.index,
      runtime?.regionRestrictionIndex
    ]);

  const spawnRegionTags =
    firstPresentCandidate([
      safeOptions.spawnRegionTags,
      safeOptions.spawnRegions?.tags,
      runtime?.activeSceneConfiguration?.spawnRegionTags,
      runtime?.spawnRegionTags
    ]);

  const occludedRegionTags =
    firstPresentCandidate([
      safeOptions.occludedRegionTags,
      safeOptions.occludedRegions?.tags,
      runtime?.activeSceneConfiguration?.occludedRegionTags,
      runtime?.occludedRegionTags
    ]);

  const ecologyNodes =
    freezeObjectArray(
      firstArrayCandidate([
        safeOptions.ecologyNodes,
        safeOptions.ecology?.nodes,
        runtime?.ecology?.nodes,
        runtime?.ecologyNodes,
        runtime?.resourceNodes,
        runtime?.resources,
        runtime?.debugOverlay?.ecologyNodes,
        runtime?.debug?.ecologyNodes
      ])
    );

  return new PopulationEnvironment({
    sceneRect:
      firstPresentCandidate([
        safeOptions.sceneRect,
        runtime?.sceneRect,
        runtime?.activeSceneConfiguration
          ?.populationContext
          ?.sceneRect
      ]),

    bounds:
      firstPresentCandidate([
        safeOptions.bounds,
        safeOptions.sceneRect,
        runtime?.sceneRect
      ]),

    level:
      firstPresentCandidate([
        safeOptions.level,
        runtime?.populationLevel,
        runtime?.levelAwareness?.populationLevel,
        runtime?.level,
        runtime?.activeSceneConfiguration?.level
      ]),

    regionRestrictionIndex,
    spawnRegionTags,
    occludedRegionTags,

    ecologyNodes,

    walls: {
      movement:
        wallPolicy ===
          "respect"
          ? movementWalls
          : Object.freeze([]),

      vision:
        visionWalls,

      threatOcclusion:
        threatOcclusionWalls
    },

    tokens:
      safeOptions.tokens ??
      runtime?.tokenMovementContext ??
      null,

    renderPolicy:
      firstPresentCandidate([
        safeOptions.renderPolicy,
        runtime?.renderPolicy,
        runtime?.activeSceneConfiguration?.renderPolicy
      ]),

    wallPolicy,
    wallGeometryRevision,

    signatures: {
      movementWalls:
        createEnvironmentSegmentSignature(
          movementWalls,
          {
            includeWallFollowingAllowed:
              true
          }
        )
    }
  });
}

/**
 * Create a PopulationEnvironment from already resolved values.
 *
 * This helper is useful for tests and for later services that no longer need
 * to read the transitional runtime shape.
 *
 * @param {object} [options={}] - Direct environment values.
 * @returns {PopulationEnvironment} Environment snapshot.
 */
export function createPopulationEnvironment(
  options = {}
) {
  return new PopulationEnvironment(
    options
  );
}

/**
 * Resolve the most complete wall-geometry object available.
 *
 * @param {object|null} runtime - Runtime candidate.
 * @returns {object|null} Wall geometry object or null.
 */
function resolveWallGeometry(
  runtime
) {
  if (
    isPlainObjectCandidate(
      runtime?.wallGeometry
    )
  ) {
    return runtime.wallGeometry;
  }

  return null;
}
