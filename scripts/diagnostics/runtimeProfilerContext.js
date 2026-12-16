// Purpose: Read runtime/host context and summarize captured context ranges.

import {
  createRuntimeRegionOcclusionMaskDiagnostics
} from "../rendering/renderer/critter/regionOcclusionMask.js";

import {
  normaliseOptionalString,
  normaliseNonNegativeInteger,
  normaliseNonNegativeNumber,
  deepFreezeProfilerValue
} from "./runtimeProfilerValues.js";

import {
  getVisionRefreshRevision
} from "../foundry/visionRefreshState.js";

import {
  createProfilerStatistics
} from "./profilerStatistics.js";

export function createRuntimeProfilerContext(
  runtime,
  overrides = {},
  includeSpecies = false
) {
  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  const renderer =
    globalThis.canvas?.app?.renderer;

  const stageTransform =
    globalThis.canvas?.stage?.worldTransform;

  const regionMaskDiagnostics =
    createRuntimeRegionOcclusionMaskDiagnostics(
      runtime
    );

  const context = {
    sceneId:
      normaliseOptionalString(
        runtime?.sceneId ??
        globalThis.canvas?.scene?.id
      ),
    totalCritterCount:
      critters.length,
    backgroundBudgetMs: runtime?.backgroundSimulationBudget?.unrestricted === true ? null : runtime?.backgroundSimulationBudget?.budgetMs ?? 0,
    backgroundBudgetUnrestricted: runtime?.backgroundSimulationBudget?.unrestricted === true,
    backgroundBudgetSpentMs: runtime?.backgroundSimulationBudget?.spentMs ?? 0,
    backgroundBudgetCompleted: runtime?.backgroundSimulationBudget?.completed ?? 0,
    backgroundBudgetDeferred: runtime?.backgroundSimulationBudget?.deferred ?? 0,
    visionRefreshRevision: getVisionRefreshRevision(),
    simulationPendingCritterCount: runtime?.backgroundSimulationBudget?.pendingCritterCount ?? 0,
    simulationMaxPendingMs: runtime?.backgroundSimulationBudget?.maxPendingSimulationMs ?? 0,
    renderActiveCritterCount:
      Array.isArray(
        runtime?.renderActiveCritters
      )
        ? runtime.renderActiveCritters.length
        : 0,
    populationCount:
      runtime?.populations instanceof
        Map
        ? runtime.populations.size
        : 0,
    lodCandidateCount:
      normaliseNonNegativeInteger(
        runtime?.renderLodState?.candidateCount
      ),
    lodRenderedCount:
      normaliseNonNegativeInteger(
        runtime?.renderLodState?.renderedCount
      ),
    lodBudget:
      normaliseNonNegativeInteger(
        runtime?.renderLodState?.budget
      ),
    lodBaseBudget:
      normaliseNonNegativeInteger(
        runtime?.renderLodState?.baseBudget
      ),
    lodAdaptiveScale:
      normaliseNonNegativeNumber(
        runtime?.renderLodState?.adaptiveScale
      ),
    screenWidth:
      normaliseNonNegativeNumber(
        renderer?.screen?.width ??
        renderer?.width
      ),
    screenHeight:
      normaliseNonNegativeNumber(
        renderer?.screen?.height ??
        renderer?.height
      ),
    zoom:
      resolveProfilerCanvasZoom(
        stageTransform
      ),
    userIsGM:
      globalThis.game?.user?.isGM ===
        true,
    controlledTokenCount:
      Array.isArray(
        globalThis.canvas?.tokens?.controlled
      )
        ? globalThis.canvas.tokens.controlled.length
        : 0,
    /*
     * movementSteps is retained as the schema-v4 compatibility alias for
     * logical fixed steps. behaviour passes are reported separately because
     * catch-up can now coalesce several logical steps into one traversal.
     */
    movementSteps:
      resolveRuntimeProfilerLogicalMovementSteps(
        overrides
      ),
    movementLogicalSteps:
      resolveRuntimeProfilerLogicalMovementSteps(
        overrides
      ),
    movementBehaviourPasses:
      resolveRuntimeProfilerBehaviourPasses(
        overrides
      ),
    movementCoalescedDeltaMs:
      normaliseNonNegativeNumber(
        overrides?.movementCoalescedDeltaMs
      ),
    renderInspectedCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderInspectedCritterCount
      ),
    renderAppliedCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderAppliedCritterCount
      ),
    renderSuppressedCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderSuppressedCritterCount
      ),
    renderSourceCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderSourceCritterCount
      ),
    renderHeldVisionSetActive:
      overrides?.renderHeldVisionSetActive ===
        true,
    renderHeldVisionSetCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderHeldVisionSetCritterCount
      ),
    spritesheetRefreshDue:
      overrides?.spritesheetRefreshDue ===
        true,
    spritesheetProcessedCritterCount:
      normaliseNonNegativeInteger(
        overrides?.spritesheetProcessedCritterCount
      ),
    spritesheetTextureWriteCount:
      normaliseNonNegativeInteger(
        overrides?.spritesheetTextureWriteCount
      ),
    spritesheetUnchangedTextureCount:
      normaliseNonNegativeInteger(
        overrides?.spritesheetUnchangedTextureCount
      ),
    spritesheetHeldTextureCount:
      normaliseNonNegativeInteger(
        overrides?.spritesheetHeldTextureCount
      ),
    renderAnimationStateHeldCount:
      normaliseNonNegativeInteger(
        overrides?.renderAnimationStateHeldCount
      ),
    renderDetailInspectedCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderDetailInspectedCritterCount
      ),
    renderDetailSampledCritterCount:
      normaliseNonNegativeInteger(
        overrides?.renderDetailSampledCritterCount
      ),
    renderDetailSampleStride:
      normaliseNonNegativeInteger(
        overrides?.renderDetailSampleStride
      ),
    renderDetailSampleScale:
      normaliseNonNegativeNumber(
        overrides?.renderDetailSampleScale
      ),
    renderVisionCacheHitCount:
      normaliseNonNegativeInteger(
        overrides?.renderVisionCacheHitCount
      ),
    renderVisionGeometryCheckCount:
      normaliseNonNegativeInteger(
        overrides?.renderVisionGeometryCheckCount
      ),
    renderVisionUnrestrictedFastPathCount:
      normaliseNonNegativeInteger(
        overrides?.renderVisionUnrestrictedFastPathCount
      ),
    renderPositionWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderPositionWriteCount
      ),
    renderRotationWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderRotationWriteCount
      ),
    renderScaleWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderScaleWriteCount
      ),
    renderAlphaWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderAlphaWriteCount
      ),
    renderVisibilityWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderVisibilityWriteCount
      ),
    renderElevationWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderElevationWriteCount
      ),
    renderDepthEvaluationCount:
      normaliseNonNegativeInteger(
        overrides?.renderDepthEvaluationCount
      ),
    renderDepthChangeCount:
      normaliseNonNegativeInteger(
        overrides?.renderDepthChangeCount
      ),
    renderRegionVisibilityCallCount:
      normaliseNonNegativeInteger(
        overrides?.renderRegionVisibilityCallCount
      ),
    renderRegionMaskActiveCount:
      normaliseNonNegativeInteger(
        overrides?.renderRegionMaskActiveCount
      ),
    renderRegionMaskStateChangeCount:
      normaliseNonNegativeInteger(
        overrides?.renderRegionMaskStateChangeCount
      ),
    regionMaskContainerCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.containerCount
      ),
    regionMaskPreparedContainerCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.preparedContainerCount
      ),
    regionMaskRegionContainerCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.regionMaskContainerCount
      ),
    regionMaskFallbackCallCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.fallbackCallCount
      ),
    regionMaskPrepareCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.prepareCount
      ),
    regionMaskPrepareFailureCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.prepareFailureCount
      ),
    regionMaskPrepareTotalMs:
      normaliseNonNegativeNumber(
        regionMaskDiagnostics.prepareTotalMs
      ),
    regionMaskRebuildCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.rebuildCount
      ),
    regionMaskRebuildTotalMs:
      normaliseNonNegativeNumber(
        regionMaskDiagnostics.rebuildTotalMs
      ),
    regionMaskShapeCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.shapeCount
      ),
    regionMaskDrawShapeCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.drawShapeCount
      ),
    regionMaskVisiblePrimitiveCount:
      normaliseNonNegativeInteger(
        regionMaskDiagnostics.visiblePrimitiveCount
      ),
    renderAppearanceCallCount:
      normaliseNonNegativeInteger(
        overrides?.renderAppearanceCallCount
      ),
    renderSpeciesEffectCallCount:
      normaliseNonNegativeInteger(
        overrides?.renderSpeciesEffectCallCount
      ),
    renderSuppressionCallCount:
      normaliseNonNegativeInteger(
        overrides?.renderSuppressionCallCount
      ),
    renderSuppressionFirstApplicationCount:
      normaliseNonNegativeInteger(
        overrides?.renderSuppressionFirstApplicationCount
      ),
    renderSuppressionVisibilityWriteCount:
      normaliseNonNegativeInteger(
        overrides?.renderSuppressionVisibilityWriteCount
      )
  };

  if (includeSpecies) {
    context.critterCountsByType =
      createProfilerCritterCountsByType(
        critters
      );
  }

  return deepFreezeProfilerValue(
    context
  );
}

function resolveRuntimeProfilerLogicalMovementSteps(
  overrides
) {
  return normaliseNonNegativeInteger(
    overrides?.movementLogicalSteps ??
    overrides?.movementSteps
  );
}

function resolveRuntimeProfilerBehaviourPasses(
  overrides
) {
  const explicit =
    overrides?.movementBehaviourPasses;

  if (
    explicit !==
      null &&
    explicit !==
      undefined
  ) {
    return normaliseNonNegativeInteger(
      explicit
    );
  }

  return resolveRuntimeProfilerLogicalMovementSteps(
    overrides
  ) >
    0
    ? 1
    : 0;
}

export function createRuntimeProfilerContextRanges(
  samples
) {
  const numericKeys = [
    "totalCritterCount",
    "renderActiveCritterCount",
    "populationCount",
    "lodCandidateCount",
    "lodRenderedCount",
    "lodBudget",
    "lodBaseBudget",
    "lodAdaptiveScale",
    "screenWidth",
    "screenHeight",
    "zoom",
    "controlledTokenCount",
    "movementSteps",
    "movementLogicalSteps",
    "movementBehaviourPasses",
    "movementCoalescedDeltaMs",
    "backgroundBudgetMs",
    "backgroundBudgetSpentMs",
    "backgroundBudgetCompleted",
    "backgroundBudgetDeferred",
    "visionRefreshRevision",
    "simulationPendingCritterCount",
    "simulationMaxPendingMs",
    "renderInspectedCritterCount",
    "renderAppliedCritterCount",
    "renderSuppressedCritterCount",
    "renderSourceCritterCount",
    "renderHeldVisionSetCritterCount",
    "spritesheetProcessedCritterCount",
    "spritesheetTextureWriteCount",
    "spritesheetUnchangedTextureCount",
    "spritesheetHeldTextureCount",
    "renderAnimationStateHeldCount",
    "renderDetailInspectedCritterCount",
    "renderDetailSampledCritterCount",
    "renderDetailSampleStride",
    "renderDetailSampleScale",
    "renderVisionCacheHitCount",
    "renderVisionGeometryCheckCount",
    "renderVisionUnrestrictedFastPathCount",
    "renderPositionWriteCount",
    "renderRotationWriteCount",
    "renderScaleWriteCount",
    "renderAlphaWriteCount",
    "renderVisibilityWriteCount",
    "renderElevationWriteCount",
    "renderDepthEvaluationCount",
    "renderDepthChangeCount",
    "renderRegionVisibilityCallCount",
    "renderRegionMaskActiveCount",
    "renderRegionMaskStateChangeCount",
    "regionMaskContainerCount",
    "regionMaskPreparedContainerCount",
    "regionMaskRegionContainerCount",
    "regionMaskFallbackCallCount",
    "regionMaskPrepareCount",
    "regionMaskPrepareFailureCount",
    "regionMaskPrepareTotalMs",
    "regionMaskRebuildCount",
    "regionMaskRebuildTotalMs",
    "regionMaskShapeCount",
    "regionMaskDrawShapeCount",
    "regionMaskVisiblePrimitiveCount",
    "renderAppearanceCallCount",
    "renderSpeciesEffectCallCount",
    "renderSuppressionCallCount",
    "renderSuppressionFirstApplicationCount",
    "renderSuppressionVisibilityWriteCount"
  ];

  const ranges =
    {};

  for (const key of numericKeys) {
    ranges[key] =
      createProfilerStatistics(
        samples.map(
          sample =>
            sample?.context?.[
              key
            ]
        )
      );
  }

  return Object.freeze(
    ranges
  );
}

function createProfilerCritterCountsByType(
  critters
) {
  const counts =
    {};

  for (const critter of critters) {
    const key =
      normaliseOptionalString(
        critter?.typeId ??
        critter?.critterType?.typeId ??
        critter?.preset?.typeId ??
        critter?.preset?.id
      ) ??
      "unknown";

    counts[
      key
    ] =
      normaliseNonNegativeInteger(
        counts[
          key
        ]
      ) +
      1;
  }

  return Object.freeze(
    counts
  );
}

function resolveProfilerCanvasZoom(
  stageTransform
) {
  const a =
    Number(
      stageTransform?.a
    );

  const b =
    Number(
      stageTransform?.b
    );

  const c =
    Number(
      stageTransform?.c
    );

  const d =
    Number(
      stageTransform?.d
    );

  const scaleX =
    Number.isFinite(
      a
    ) &&
    Number.isFinite(
      b
    )
      ? Math.sqrt(
          a *
            a +
          b *
            b
        )
      : NaN;

  const scaleY =
    Number.isFinite(
      c
    ) &&
    Number.isFinite(
      d
    )
      ? Math.sqrt(
          c *
            c +
          d *
            d
        )
      : NaN;

  if (
    Number.isFinite(
      scaleX
    ) &&
    Number.isFinite(
      scaleY
    )
  ) {
    return (
      scaleX +
      scaleY
    ) /
      2;
  }

  if (
    Number.isFinite(
      scaleX
    )
  ) {
    return scaleX;
  }

  if (
    Number.isFinite(
      scaleY
    )
  ) {
    return scaleY;
  }

  return 0;
}
