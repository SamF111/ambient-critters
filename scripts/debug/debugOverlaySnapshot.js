// Purpose: Assemble read-only runtime snapshots and redraw revision keys.

import {
  resolveRuntimeResourceNodes,
  resolveRuntimeNaturalFoodSourceSummary
} from "./debugOverlayEcologyRenderer.js";

import {
  createCritterDebugSummary,
  normaliseRuntimeCritterArray
} from "./debugOverlayCritterDiagnostics.js";

import {
  createPopulationDebugSummary
} from "./debugOverlayPopulationDiagnostics.js";

import {
  resolveRuntimeTokenMovementContext
} from "./debugOverlayTokenMovementRenderer.js";

import {
  createTrailEcologyDebugSummary,
  TRAIL_ENDPOINT_KINDS,
  TRAIL_LIFECYCLE_STATES,
  TRAIL_INFLUENCE_KINDS
} from "../simulation/trails/trailEcology.js";

import {
  normaliseTrailEndpointSnapshot,
  resolveTrailPoints,
  normaliseOptionalString,
  formatDebugNumber,
  resolveNonNegativeInteger,
  firstArray,
  resolveNullableFiniteNumber
} from "./debugOverlayValueUtils.js";

import {
  resolvePopulationEnvironmentReference
} from "../runtime/runtimeReferences.js";

import {
  normaliseLevelDescriptorForDebug,
  formatLevelDescriptorForDebug
} from "./debugOverlayLevelValues.js";

/**
 * Create a stable plain snapshot of every runtime value drawn by the overlay.
 *
 * The snapshot is read-only by convention. Debug drawing code must not mutate
 * the runtime trail, wall, critter, source, or resource data it receives.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Debug draw snapshot.
 */
export function createDebugOverlaySnapshot(
  runtime
) {
  const wallState =
    resolveRuntimeWallState(
      runtime
    );

  const blockingWallSegments =
    resolveBlockingWallSegments(
      runtime,
      wallState
    );

  const ignoredWallSegments =
    resolveIgnoredWallSegments(
      runtime,
      wallState
    );

  const wallFollowWallSegments =
    blockingWallSegments.filter(
      (
        segment
      ) =>
        segment?.wallFollowingAllowed ===
          true
    );

  const trails =
    resolveRuntimeTrails(
      runtime
    );

  const trailInfluences =
    resolveRuntimeTrailInfluences(
      runtime
    );

  const trailSummary =
    createTrailDebugSummary(
      runtime,
      trails
    );

  const resourceNodes =
    resolveRuntimeResourceNodes(
      runtime
    );

  const naturalFoodSourceSummary =
    resolveRuntimeNaturalFoodSourceSummary(
      runtime
    );

  const critterSummary =
    createCritterDebugSummary(
      runtime
    );

  const populationSummary =
    createPopulationDebugSummary(
      runtime,
      critterSummary
    );

  const tokenMovementContext =
    resolveRuntimeTokenMovementContext(
      runtime
    );

  const levelSummary =
    resolveRuntimeLevelSummary(
      runtime
    );

  const renderSummary =
    resolveRuntimeRenderSummary(
      runtime
    );

  return Object.freeze({
    wallPolicy:
      resolveRuntimeWallPolicy(
        runtime,
        wallState
      ),

    wallGeometryRevision:
      resolveRuntimeWallGeometryRevision(
        runtime,
        wallState
      ),

    trails,

    trailSummary,

    trailInfluences,

    blockingWallSegments,

    ignoredWallSegments,

    wallFollowWallSegments,

    resourceNodes,

    naturalFoodSourceSummary,

    critterSummary,

    populationSummary,

    tokenMovementContext,

    levelSummary,

    renderSummary
  });
}

/**
 * Create a trail ecology summary for the debug legend.
 *
 * The renderer owns trail ecology initialisation, but this overlay is tolerant
 * of older runtime shapes and plain procedural trails. Missing ecology state is
 * inferred from the trail list where possible.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {readonly object[]} trails - Resolved trail snapshots.
 * @returns {Readonly<object>} Trail debug summary.
 */
function createTrailDebugSummary(
  runtime,
  trails
) {
  const ecologySummary =
    runtime?.trailEcology
      ? createTrailEcologyDebugSummary(
          runtime.trailEcology
        )
      : null;

  const trailList =
    Array.isArray(
      trails
    )
      ? trails
      : [];

  const sourceEndpointCount =
    trailList.filter(
      (
        trail
      ) =>
        Boolean(
          normaliseTrailEndpointSnapshot(
            trail?.sourceEndpoint,
            resolveTrailPoints(
              trail
            )[0],
            TRAIL_ENDPOINT_KINDS.SOURCE
          )
        )
    ).length;

  const sinkEndpointCount =
    trailList.filter(
      (
        trail
      ) => {
        const points =
          resolveTrailPoints(
            trail
          );

        return Boolean(
          normaliseTrailEndpointSnapshot(
            trail?.sinkEndpoint,
            points[
              points.length -
                1
            ],
            TRAIL_ENDPOINT_KINDS.SINK
          )
        );
      }
    ).length;

  const offSceneSourceEndpointCount =
    trailList.filter(
      (
        trail
      ) =>
        normaliseTrailEndpointSnapshot(
          trail?.sourceEndpoint,
          resolveTrailPoints(
            trail
          )[0],
          TRAIL_ENDPOINT_KINDS.SOURCE
        )?.offScene ===
          true
    ).length;

  const offSceneSinkEndpointCount =
    trailList.filter(
      (
        trail
      ) => {
        const points =
          resolveTrailPoints(
            trail
          );

        return normaliseTrailEndpointSnapshot(
          trail?.sinkEndpoint,
          points[
            points.length -
              1
          ],
          TRAIL_ENDPOINT_KINDS.SINK
        )?.offScene ===
          true;
      }
    ).length;

  const strengthValues =
    trailList
      .map(
        (
          trail
        ) =>
          Number(
            trail?.strength
          )
      )
      .filter(
        Number.isFinite
      );

  const averageStrength =
    strengthValues.length > 0
      ? strengthValues.reduce(
          (
            total,
            strength
          ) =>
            total +
            strength,
          0
        ) /
        strengthValues.length
      : null;

  const activeTrailCount =
    ecologySummary?.activeTrailCount ??
    trailList.filter(
      (
        trail
      ) =>
        normaliseOptionalString(
          trail?.lifecycleState ??
          trail?.state
        ) ===
          TRAIL_LIFECYCLE_STATES.ACTIVE ||
        !normaliseOptionalString(
          trail?.lifecycleState ??
          trail?.state
        )
    ).length;

  const fadingTrailCount =
    ecologySummary?.fadingTrailCount ??
    trailList.filter(
      (
        trail
      ) =>
        normaliseOptionalString(
          trail?.lifecycleState ??
          trail?.state
        ) ===
          TRAIL_LIFECYCLE_STATES.FADING
    ).length;

  const retiredTrailCount =
    ecologySummary?.retiredTrailCount ??
    trailList.filter(
      (
        trail
      ) =>
        normaliseOptionalString(
          trail?.lifecycleState ??
          trail?.state
        ) ===
          TRAIL_LIFECYCLE_STATES.RETIRED
    ).length;

  const influences =
    Array.isArray(
      runtime?.trailEcology?.influences
    )
      ? runtime.trailEcology.influences
      : [];

  const positiveInfluenceCount =
    ecologySummary?.positiveInfluenceCount ??
    influences.filter(
      (
        influence
      ) =>
        influence?.kind !==
          TRAIL_INFLUENCE_KINDS.NEGATIVE
    ).length;

  const negativeInfluenceCount =
    ecologySummary?.negativeInfluenceCount ??
    influences.filter(
      (
        influence
      ) =>
        influence?.kind ===
          TRAIL_INFLUENCE_KINDS.NEGATIVE
    ).length;

  return Object.freeze({
    trailCount:
      ecologySummary?.trailCount ??
      trailList.length,

    activeTrailCount,

    fadingTrailCount,

    retiredTrailCount,

    influenceCount:
      ecologySummary?.influenceCount ??
      influences.length,

    positiveInfluenceCount,

    negativeInfluenceCount,

    sourceEndpointCount,

    sinkEndpointCount,

    offSceneSourceEndpointCount,

    offSceneSinkEndpointCount,

    averageStrength,

    averageStrengthLabel:
      averageStrength ===
        null
        ? "n/a"
        : formatDebugNumber(
            averageStrength,
            2
          ),

    revision:
      ecologySummary?.revision ??
      resolveNonNegativeInteger(
        runtime?.trailEcology?.revision,
        0
      )
  });
}

/**
 * Resolve the generated trail list from supported runtime shapes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {readonly object[]} Trail snapshots.
 */
function resolveRuntimeTrails(
  runtime
) {
  return firstArray(
    runtime?.debugOverlay?.trails,
    runtime?.debugOverlay?.trailSnapshot,
    runtime?.debug?.trails,
    runtime?.debug?.trailSnapshot,
    runtime?.debugTrailSnapshot,
    runtime?.trailSnapshot,
    runtime?.trailEcology?.trails,
    runtime?.trails,
    runtime?.sharedTrails,
    runtime?.activeTrails,
    runtime?.sharedState?.trails,
    runtime?.sceneState?.trails
  );
}

/**
 * Resolve generic trail influences from supported runtime shapes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {readonly object[]} Trail influence snapshots.
 */
function resolveRuntimeTrailInfluences(
  runtime
) {
  return firstArray(
    runtime?.debugOverlay?.trailInfluences,
    runtime?.debug?.trailInfluences,
    runtime?.trailEcology?.influences,
    runtime?.ecology?.trailInfluences,
    runtime?.sceneState?.trailInfluences
  );
}

/**
 * Resolve the runtime wall state object from supported shapes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Wall state object or runtime fallback.
 */
function resolveRuntimeWallState(
  runtime
) {
  const activePopulation =
    resolveRuntimeDebugActivePopulation(
      runtime
    );

  const populationEnvironment =
    resolvePopulationEnvironmentReference(
      {
        population:
          activePopulation,
        environment:
          activePopulation?.environment ??
          runtime?.environment ??
          null
      },
      activePopulation
    );

  const candidates = [
    populationEnvironment,
    runtime?.wallGeometry,
    runtime?.wallState,
    runtime?.debugOverlay?.wallGeometry,
    runtime?.debug?.wallGeometry
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      !Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return {};
}

/**
 * Resolve blocking wall segments from runtime wall state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} wallState - Runtime wall state.
 * @returns {readonly object[]} Blocking wall segments.
 */
function resolveBlockingWallSegments(
  runtime,
  wallState
) {
  const activePopulation =
    resolveRuntimeDebugActivePopulation(
      runtime
    );

  const environment =
    resolvePopulationEnvironmentReference(
      {
        population:
          activePopulation,
        environment:
          activePopulation?.environment ??
          runtime?.environment ??
          null
      },
      activePopulation
    );

  const environmentSegments =
    resolveEnvironmentMovementWalls(
      environment
    );

  const segments =
    environmentSegments ??
    firstArray(
      runtime?.wallGeometry?.wallSegments,
      runtime?.wallGeometry?.segments,
      runtime?.wallGeometry?.blockingWallSegments,
      runtime?.wallGeometry?.blockingSegments,
      runtime?.wallSegments,
      runtime?.blockingWallSegments,
      runtime?.blockingSegments,
      wallState?.wallSegments,
      wallState?.segments,
      wallState?.blockingWallSegments,
      wallState?.blockingSegments
    );

  return segments.filter(
    (
      segment
    ) =>
      segment?.blocksMovement !==
        false &&
      segment?.ignored !==
        true &&
      segment?.ignore !==
        true
  );
}

/**
 * Read movement walls from a population environment.
 *
 * An explicit empty array is meaningful: the selected population may be using
 * the ignore wall policy. Runtime wall geometry is only used when no
 * environment wall collection is available.
 *
 * @param {object|null} environment - Population environment.
 * @returns {readonly object[]|null} Movement walls or null when unavailable.
 */
function resolveEnvironmentMovementWalls(
  environment
) {
  if (
    !environment ||
    typeof environment !==
      "object"
  ) {
    return null;
  }

  if (
    typeof environment.getMovementWalls ===
      "function"
  ) {
    try {
      const segments =
        environment.getMovementWalls();

      if (
        Array.isArray(
          segments
        )
      ) {
        return segments;
      }
    } catch (_error) {
      return null;
    }
  }

  const candidates = [
    environment?.walls?.movement,
    environment?.wallSegments,
    environment?.blockingWallSegments,
    environment?.blockingSegments
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolve ignored or pass-through wall segments from runtime wall state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} wallState - Runtime wall state.
 * @returns {readonly object[]} Ignored wall segments.
 */
function resolveIgnoredWallSegments(
  runtime,
  wallState
) {
  const explicitSegments =
    firstArray(
      runtime?.ignoredWallSegments,
      runtime?.ignoredSegments,
      runtime?.passThroughWallSegments,
      runtime?.passThroughSegments,
      runtime?.nonBlockingWallSegments,
      runtime?.wallGeometry?.ignoredWallSegments,
      runtime?.wallGeometry?.ignoredSegments,
      runtime?.wallGeometry?.passThroughWallSegments,
      runtime?.wallGeometry?.passThroughSegments,
      runtime?.wallGeometry?.nonBlockingWallSegments,
      wallState?.ignoredWallSegments,
      wallState?.ignoredSegments,
      wallState?.passThroughWallSegments,
      wallState?.passThroughSegments,
      wallState?.nonBlockingWallSegments
    );

  if (
    explicitSegments.length >
      0
  ) {
    return explicitSegments;
  }

  const allSegments =
    firstArray(
      runtime?.allWallSegments,
      runtime?.wallSourceSegments,
      runtime?.wallGeometry?.allWallSegments,
      runtime?.wallGeometry?.wallSourceSegments,
      wallState?.allWallSegments,
      wallState?.wallSourceSegments
    );

  return allSegments.filter(
    (
      segment
    ) =>
      segment?.blocksMovement ===
        false ||
      segment?.ignored ===
        true ||
      segment?.ignore ===
        true
  );
}

/**
 * Resolve level metadata for the debug overlay summary.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Level summary.
 */
function resolveRuntimeLevelSummary(
  runtime
) {
  const activePopulation =
    resolveRuntimeDebugActivePopulation(
      runtime
    );

  // Preserve compatibility getter evaluation while discarding the unused result.
  void (runtime?.debugOverlay?.selectedPopulationLevel ||
    runtime?.levelAwareness ||
    null);

  const populationLevel =
    normaliseLevelDescriptorForDebug(
      runtime?.populationLevel ??
      activePopulation?.populationLevel ??
      activePopulation?.level ??
      runtime?.debugOverlay?.selectedPopulationLevel ??
      runtime?.levelAwareness?.populationLevel ??
      runtime?.levelAwareness
    );

  const activeViewedLevel =
    normaliseLevelDescriptorForDebug(
      runtime?.debugOverlay?.activeViewedLevel ??
      runtime?.levelAwareness?.activeViewedLevel ??
      runtime?.activeViewedLevel
    );

  return Object.freeze({
    provider:
      normaliseOptionalString(
        runtime?.levelAwareness?.provider ??
        populationLevel?.provider
      ),

    populationLevel,

    activeViewedLevel,

    levelRevision:
      resolveNonNegativeInteger(
        runtime?.debugOverlay?.levelRevision ??
        runtime?.levelAwareness?.revision,
        0
      ),

    populationLevelLabel:
      formatLevelDescriptorForDebug(
        populationLevel
      ),

    activeViewedLevelLabel:
      formatLevelDescriptorForDebug(
        activeViewedLevel
      )
  });
}

/**
 * Resolve render metadata for the debug overlay summary.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Render summary.
 */
function resolveRuntimeRenderSummary(
  runtime
) {
  const activePopulation =
    resolveRuntimeDebugActivePopulation(
      runtime
    );

  const environment =
    resolvePopulationEnvironmentReference(
      {
        population:
          activePopulation,
        environment:
          runtime?.environment
      },
      activePopulation
    );

  const renderSummary =
    runtime?.debugOverlay?.renderSummary ??
    runtime?.renderPolicy ??
    activePopulation?.renderPolicy ??
    environment?.renderPolicy ??
    null;

  const renderLayerMode =
    normaliseOptionalString(
      runtime?.renderLayerMode ??
      activePopulation?.renderLayerMode ??
      environment?.renderLayerMode ??
      renderSummary?.renderLayerMode ??
      renderSummary?.layerMode
    );

  const renderDepthBand =
    normaliseOptionalString(
      runtime?.renderDepthBand ??
      activePopulation?.renderDepthBand ??
      environment?.renderDepthBand ??
      renderSummary?.renderDepthBand ??
      renderSummary?.depthBand
    );

  const baseZIndex =
    resolveNullableFiniteNumber(
      runtime?.baseZIndex ??
      activePopulation?.baseZIndex ??
      environment?.baseZIndex ??
      renderSummary?.baseZIndex ??
      renderSummary?.zIndex
    );

  return Object.freeze({
    renderLayerMode,
    renderDepthBand,
    baseZIndex,
    renderLayerModeLabel:
      renderLayerMode ??
      "unknown layer",
    renderDepthBandLabel:
      renderDepthBand ??
      "unknown depth",
    baseZIndexLabel:
      baseZIndex ===
        null
        ? "n/a"
        : formatDebugNumber(
            baseZIndex,
            0
          )
  });
}

/**
 * Resolve the current active population for debug summaries.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object|null} Active population or null.
 */
function resolveRuntimeDebugActivePopulation(
  runtime
) {
  if (
    typeof runtime?.getActivePopulation ===
      "function"
  ) {
    const population =
      runtime.getActivePopulation();

    return population &&
      typeof population ===
        "object" &&
      !Array.isArray(
        population
      )
      ? population
      : null;
  }

  return runtime?.activePopulation &&
    typeof runtime.activePopulation ===
      "object" &&
    !Array.isArray(
      runtime.activePopulation
    )
    ? runtime.activePopulation
    : null;
}

/**
 * Resolve runtime wall policy for the summary label.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} wallState - Runtime wall state.
 * @returns {string|null} Wall policy label.
 */
function resolveRuntimeWallPolicy(
  runtime,
  wallState
) {
  return normaliseOptionalString(
    runtime?.wallPolicy ??
    runtime?.activeConfiguration?.wallPolicy ??
    runtime?.sceneConfiguration?.wallPolicy ??
    runtime?.debugOverlay?.wallPolicy ??
    runtime?.debug?.wallPolicy ??
    wallState?.wallPolicy ??
    wallState?.policy
  );
}

/**
 * Resolve runtime wall-geometry revision for redraw checks and labels.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} wallState - Runtime wall state.
 * @returns {number|string|null} Revision value.
 */
function resolveRuntimeWallGeometryRevision(
  runtime,
  wallState
) {
  const revision =
    runtime?.wallGeometryRevision ??
    runtime?.debugOverlay?.wallGeometryRevision ??
    runtime?.debug?.wallGeometryRevision ??
    wallState?.wallGeometryRevision ??
    wallState?.geometryRevision ??
    wallState?.revision;

  if (
    Number.isFinite(
      revision
    )
  ) {
    return revision;
  }

  if (
    typeof revision ===
      "string" &&
    revision.trim().length >
      0
  ) {
    return revision.trim();
  }

  return null;
}

/**
 * Create a compact revision label for food-interest diagnostics on critters.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {string} Stable food-diagnostic revision label.
 */
function createFoodEcologyCritterRevisionLabel(
  runtime
) {
  return normaliseRuntimeCritterArray(
    runtime
  )
    .map(
      (critter) =>
        [
          critter?.id ??
            critter?.index ??
            "ant",
          critter?.foodEcologyState ??
            "none",
          critter?.lastFoodEcologyNodeId ??
            "none",
          critter?.lastFoodEcologyFeeding ===
            true
            ? "feeding"
            : "not-feeding",
          resolveNullableFiniteNumber(
            critter?.lastFoodEcologyScore
          ) ===
            null
            ? "score-n/a"
            : formatDebugNumber(
                critter.lastFoodEcologyScore,
                2
              )
        ].join(
          ":"
        )
    )
    .join(
      ";"
    );
}

/**
 * Resolve a revision key representing the current debug draw input.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {string} Stable revision key.
 */
export function resolveDebugOverlayRevision(
  runtime
) {
  const wallState =
    resolveRuntimeWallState(
      runtime
    );

  const parts = [
    runtime?.debugOverlay?.revision,
    runtime?.debug?.revision,
    runtime?.debugRevision,
    runtime?.generationId,
    runtime?.sceneId,
    resolveRuntimeWallGeometryRevision(
      runtime,
      wallState
    ),
    resolveRuntimeTrails(
      runtime
    ).length,
    resolveBlockingWallSegments(
      runtime,
      wallState
    ).length,
    resolveIgnoredWallSegments(
      runtime,
      wallState
    ).length,
    resolveRuntimeResourceNodes(
      runtime
    ).length,
    runtime?.ecology?.revision,
    runtime?.ecology?.naturalFoodSources?.revision,
    runtime?.ecology?.naturalFoodSources?.spawnedCount,
    runtime?.ecology?.naturalFoodSources?.densitySourceCount,
    runtime?.ecology?.naturalFoodSources?.nextSpawnAt,
    runtime?.ecology?.summary?.activeNodeCount,
    runtime?.ecology?.summary?.inactiveNodeCount,
    runtime?.trailEcology?.revision,
    runtime?.trailEcologySummary?.trailCount,
    runtime?.trailEcologySummary?.activeTrailCount,
    runtime?.trailEcologySummary?.fadingTrailCount,
    runtime?.trailEcologySummary?.retiredTrailCount,
    runtime?.trailEcologySummary?.influenceCount,
    runtime?.trailEcologySummary?.positiveInfluenceCount,
    runtime?.trailEcologySummary?.negativeInfluenceCount,
    resolveRuntimeTrailInfluences(
      runtime
    ).length,
    normaliseRuntimeCritterArray(
      runtime
    ).length,
    createFoodEcologyCritterRevisionLabel(
      runtime
    ),
    runtime?.requestedPopulation,
    runtime?.renderedPopulation,
    runtime?.populationDiagnostics?.requestedPopulation,
    runtime?.populationDiagnostics?.renderedPopulation,
    runtime?.populationDiagnostics?.sceneAreaPx,
    runtime?.populationDiagnostics?.sceneAreaMegapixels,
    runtime?.populationDiagnostics?.clientMaximum,
    runtime?.populationDiagnostics?.typeMaximum,
    runtime?.populationContext?.sceneAreaPx,
    runtime?.activeSceneConfiguration?.populationContext?.sceneAreaPx,
    runtime?.activePreset?.id,
    runtime?.activePreset?.typeId,
    runtime?.renderLayerMode,
    runtime?.renderDepthBand,
    runtime?.baseZIndex,
    runtime?.renderPolicy?.renderLayerMode,
    runtime?.renderPolicy?.renderDepthBand,
    runtime?.levelAwareness?.revision,
    runtime?.levelAwareness?.levelId,
    runtime?.levelAwareness?.activeViewedLevel?.levelId,
    runtime?.populationLevel?.levelId,
    runtime?.tokenMovementContext?.movedAt,
    runtime?.tokenMovementContext?.currentTime,
    runtime?.tokenMovementContext?.segmentCount,
    Array.isArray(runtime?.tokenMovementContext?.segments)
      ? runtime.tokenMovementContext.segments
          .map(
            (segment) =>
              [
                segment?.tokenId,
                segment?.movedAt,
                segment?.expiresAt,
                segment?.distancePx,
                segment?.speedPxPerSecond,
                segment?.movementKind
              ].join(
                ","
              )
          )
          .join(
            ";"
          )
      : null
  ];

  return parts
    .map(
      (
        part
      ) =>
        String(
          part ??
          "null"
        )
    )
    .join(
      "|"
    );
}
