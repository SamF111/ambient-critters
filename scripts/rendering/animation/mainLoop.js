// scripts/rendering/animation/mainLoop.js
import {getPopulationPerformanceMode} from "../../config/moduleSettings.js";
import {updateClientPopulationPolicy} from "./clientPopulationPolicy.js";
import {isRuntimeProfilerRecording} from "../../diagnostics/runtimeProfiler.js";

import {
  getSceneRect,
  resolveActiveViewedLevel
} from "../../foundry/foundryCompatibility.js";

import {
  AmbientCrittersFrame
} from "../../runtime/frame/AmbientCrittersFrame.js";

import {
  isCritterAnimationPausedByGamePause
} from "./pauseState.js";

import {
  getRuntimeTimingState
} from "./timingState.js";

import {
  updateTokenMovementContextOnSimulationCadence
} from "./tokenMovementContextBuilder.js";

import {
  updateTrailEcologyOnSchedule
} from "./trailEcologyScheduler.js";

import {
  refreshCritterLifecycleStates
} from "./lifecycleState.js";

import {
  updateCritterBehaviourStep
} from "./behaviourStep.js";

import {
  prepareSpritesheetAnimationRefresh
} from "./spritesheetState.js";

import {
  getViewportWorldBounds,
  recordRenderLodPerformanceSample,
  refreshCritterViewportStates
} from "./viewportState.js";

import {
  applyVisibleCritterRenderStates
} from "./renderState.js";

import {
  refreshRuntimeTimeSensitivityState
} from "../../time/timeSensitivityRuntime.js";

import {
  createPopulationLevelVisibilitySnapshot,
  filterTokenMovementContextForLevel
} from "../../spatial/levelAwareness.js";

import {
  DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND
} from "../../module/moduleConstants.js";

import {
  beginRuntimeProfilerFrame,
  completeRuntimeProfilerFrame,
  recordRuntimeProfilerPhaseCost,
  shouldHoldRuntimeProfilerAnimationState,
  shouldHoldRuntimeProfilerTextureWrites
} from "../../diagnostics/runtimeProfiler.js";

/**
 * Purpose
 *
 * This module owns the per-tick ordering for local critter animation:
 * lifecycle refresh, viewport refresh, fixed-step behaviour updates, trail
 * ecology scheduling, render-state application, and spritesheet timing. It
 * does not own species behaviour, population construction, wall geometry
 * building, squashing authority, or PIXI container lifecycle.
 */

const MOVEMENT_UPDATE_FPS = 30;
const MOVEMENT_STEP_MS = 1000 / MOVEMENT_UPDATE_FPS;
const MAXIMUM_LOGICAL_MOVEMENT_STEPS_PER_TICK = 3;
const MOVEMENT_STEP_EPSILON_MS = 0.000001;

const NO_MOVEMENT_SCHEDULE =
  Object.freeze({
    logicalSteps:
      0,
    behaviourPasses:
      0,
    coalescedDeltaMs:
      0
  });

const ECOLOGY_UPDATE_FPS = 10;
const ECOLOGY_UPDATE_STEP_MS =
  1000 /
  ECOLOGY_UPDATE_FPS;
const MAXIMUM_ECOLOGY_UPDATE_DELTA_MS =
  1000;

const populationFrameSchedulingCacheByReference =
  new WeakMap();

const standaloneCritterSchedulingCacheByReference =
  new WeakMap();

/**
 * Update lifecycle state, movement, source animation, viewport membership,
 * alpha, and PIXI transforms for the complete local population.
 *
 * The ticker owns when this function is called. This main-loop helper owns the
 * per-frame ordering: pause gate, lifecycle refresh, viewport culling,
 * movement-step scheduling, trail ecology cadence, render-state application,
 * and spritesheet texture refresh.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} preset - Active critter preset.
 * @param {object[]} frames - Active preset frame textures.
 * @param {number} deltaMS - Safe elapsed time in milliseconds.
 * @param {object} options - Internal bounded ticker-batching options.
 */
export function updateAllCritters(
  runtime,
  preset,
  frames,
  deltaMS,
  options = {}
) {
  if (
    !runtime.running ||
    !Array.isArray(
      runtime.critters
    ) ||
    runtime.critters.length ===
      0
  ) {
    return;
  }

  const currentTime =
    Date.now();

  const timingState =
    getRuntimeTimingState(
      runtime
    );

  if (
    isCritterAnimationPausedByGamePause(
      runtime,
      timingState,
      deltaMS
    )
  ) {
    return;
  }

  const profilerFrame =
    beginRuntimeProfilerFrame(
      runtime,
      {
        currentTime,
        frameDeltaMs:
          deltaMS
      }
    );

  const viewportBoundsPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  const sceneRect =
    getSceneRect();

  const viewportBounds =
    getViewportWorldBounds(
      sceneRect
    );

  const viewportRetentionBounds =
    getViewportWorldBounds(
      sceneRect,
      {
        retention:
          true
      }
    );

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "viewportBounds",
    startedAt:
      viewportBoundsPhaseStartedAt
  });

  const lifecyclePhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  refreshCritterLifecycleStates(
    runtime,
    currentTime
  );

  updateClientPopulationPolicy(runtime, deltaMS, {
    mode: getPopulationPerformanceMode(), profiling: isRuntimeProfilerRecording(runtime)
  });

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "lifecycle",
    startedAt:
      lifecyclePhaseStartedAt
  });

  // Opt-in ticker batching carries <100 ms plus one <=100 ms host tick.
  // Seven steps include that accepted time and a prior fractional step; the
  // ordinary slow-frame path retains its existing three-step catch-up limit.
  const maximumLogicalMovementSteps = options.coalescedTickerDelta === true
    ? 7 : MAXIMUM_LOGICAL_MOVEMENT_STEPS_PER_TICK;

  timingState.movementAccumulatorMs =
    Math.min(
      timingState.movementAccumulatorMs +
        deltaMS,
      MOVEMENT_STEP_MS *
        maximumLogicalMovementSteps
    );

  const movementStepScheduled =
    Boolean(
      sceneRect &&
      timingState.movementAccumulatorMs >=
        MOVEMENT_STEP_MS
    );

  const firstViewportPhaseStartedAt =
    readAnimationPerformanceTime();

  refreshCritterViewportStates(
    runtime,
    viewportBounds,
    {
      refreshRenderLod:
        !movementStepScheduled,
      retentionViewportBounds:
        viewportRetentionBounds,
      currentTime
    }
  );

  let viewportPhaseCostMs =
    readAnimationPerformanceTime() -
    firstViewportPhaseStartedAt;

  if (profilerFrame) {
    recordRuntimeProfilerPhaseCost(
      profilerFrame,
      "viewport",
      viewportPhaseCostMs,
      {
        startedAt:
          firstViewportPhaseStartedAt
      }
    );
  }

  const trailEcologyPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  updateTrailEcologyOnSchedule(
    runtime,
    timingState,
    deltaMS,
    currentTime
  );

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "trailEcology",
    startedAt:
      trailEcologyPhaseStartedAt
  });

  const ecologyPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  updateRuntimeEcologyOnSchedule({
    runtime,
    timingState,
    sceneRect,
    viewportBounds,
    currentTime,
    deltaMS
  });

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "ecology",
    startedAt:
      ecologyPhaseStartedAt
  });

  const levelContextPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  const levelFrameContext =
    resolveRuntimeFrameLevelContext(
      runtime
    );

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "levelContext",
    startedAt:
      levelContextPhaseStartedAt
  });

  const tokenMovementPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  const tokenMovementContext =
    updateTokenMovementContextOnSimulationCadence({
      runtime,
      timingState,
      currentTime,
      deltaMS,
      levelFrameContext,
      reuseSample: options.tokenMovementSampledByTicker === true
    });

  runtime.tokenMovementContext =
    tokenMovementContext;

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "tokenMovement",
    startedAt:
      tokenMovementPhaseStartedAt
  });

  const timeSensitivityPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  refreshRuntimeTimeSensitivityState({
    runtime,
    currentTime
  });

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "timeSensitivity",
    startedAt:
      timeSensitivityPhaseStartedAt
  });

  const populationSchedulingPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  const populationSchedulingLevelSignature =
    createFrameLevelSchedulingSignature(
      levelFrameContext
    );

  const tokenMovementRevision =
    resolveTokenMovementContextRevision(
      tokenMovementContext
    );

  const populationLevelSchedulingChanged =
    timingState.populationSchedulingLevelSignature !==
      populationSchedulingLevelSignature;

  const populationMembershipChanged =
    hasRuntimePopulationFrameMembershipChanged({
      runtime,
      timingState
    });

  const populationTokenMovementChanged =
    timingState.populationSchedulingTokenRevision !==
      tokenMovementRevision;

  if (
    populationLevelSchedulingChanged ||
    populationMembershipChanged
  ) {
    refreshRuntimePopulationFrameStates({
      runtime,
      tokenMovementContext,
      activeElevationBand:
        levelFrameContext.activeElevationBand,
      levelRevision:
        levelFrameContext.levelRevision
    });

    storeRuntimePopulationFrameMembershipState({
      runtime,
      timingState
    });
  } else if (populationTokenMovementChanged) {
    refreshRuntimePopulationTokenMovementContexts({
      runtime,
      tokenMovementContext
    });
  }

  timingState.populationSchedulingLevelSignature =
    populationSchedulingLevelSignature;

  timingState.populationSchedulingTokenRevision =
    tokenMovementRevision;

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "populationScheduling",
    startedAt:
      populationSchedulingPhaseStartedAt
  });

  const frameConstructionPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  const frame =
    new AmbientCrittersFrame({
      runtime,
      preset,
      frames,
      sceneRect,
      deltaMS,
      currentTime,
      tokenMovementContext,
      unfilteredTokenMovementContext:
        tokenMovementContext,
      populationLevel:
        levelFrameContext.populationLevel,
      activeViewedLevel:
        levelFrameContext.activeViewedLevel,
      activeElevationBand:
        levelFrameContext.activeElevationBand,
      levelRevision:
        levelFrameContext.levelRevision,
      warmup:
        false,
      render:
        true
    });

  runtime.frame =
    frame;

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "frameConstruction",
    startedAt:
      frameConstructionPhaseStartedAt
  });

  const movementPhaseStartedAt =
    profilerFrame
      ? readAnimationPerformanceTime()
      : 0;

  const movementSchedule =
    runFixedMovementSteps({
      runtime,
      timingState,
      frame,
      profilerFrame,
      maximumLogicalMovementSteps,
      carryCadenceAllowance: options.carryCadenceAllowance === true
    });

  recordAnimationProfilerPhase({
    profilerFrame,
    phaseName:
      "movement",
    startedAt:
      movementPhaseStartedAt
  });

  if (movementSchedule.behaviourPasses >
    0) {
    const secondViewportPhaseStartedAt =
      readAnimationPerformanceTime();

    refreshCritterViewportStates(
      runtime,
      viewportBounds,
      {
        refreshRenderLod:
          true,
        retentionViewportBounds:
          viewportRetentionBounds,
        currentTime
      }
    );

    const secondViewportPhaseCostMs =
      readAnimationPerformanceTime() -
      secondViewportPhaseStartedAt;

    viewportPhaseCostMs +=
      secondViewportPhaseCostMs;

    if (profilerFrame) {
      recordRuntimeProfilerPhaseCost(
        profilerFrame,
        "viewport",
        secondViewportPhaseCostMs,
        {
          startedAt:
            secondViewportPhaseStartedAt
        }
      );
    }
  }

  /*
   * Consume the animation cadence before rendering, but do not traverse the
   * population here. The due refresh state is applied inside the visibility-
   * filtered render traversal below.
   */
  const spritesheetCadenceStartedAt =
    readAnimationPerformanceTime();

  const spritesheetRefreshState =
    prepareSpritesheetAnimationRefresh(
      runtime,
      timingState,
      deltaMS,
      {
        holdTextureWrites:
          shouldHoldRuntimeProfilerTextureWrites(
            runtime
          )
      }
    );

  const spritesheetCadenceCostMs =
    readAnimationPerformanceTime() -
    spritesheetCadenceStartedAt;

  const renderPipelineStartedAt =
    readAnimationPerformanceTime();

  const renderResult =
    applyVisibleCritterRenderStates(
      runtime,
      currentTime,
      spritesheetRefreshState,
      profilerFrame,
      shouldHoldRuntimeProfilerAnimationState(
        runtime
      )
    );

  const renderPipelineCostMs =
    readAnimationPerformanceTime() -
    renderPipelineStartedAt;

  /*
   * Frame animation is now interleaved with ordinary render application.
   * Measuring it separately would require timing every critter and would make
   * the profiler itself a hot-path cost. Keep the complete render pipeline as
   * the authoritative aggregate and retain only the cheap cadence preparation
   * as a separate non-overlapping phase.
   */
  const renderPhaseCostMs =
    renderPipelineCostMs;

  const spritesheetPhaseCostMs =
    spritesheetCadenceCostMs;

  if (profilerFrame) {
    recordRuntimeProfilerPhaseCost(
      profilerFrame,
      "spritesheetCadence",
      spritesheetCadenceCostMs,
      {
        startedAt:
          spritesheetCadenceStartedAt
      }
    );

    /*
     * Preserve the legacy phase names for API compatibility. Profiler ranking
     * excludes these aliases while renderPipeline is present, preventing
     * overlapping phases from being counted twice.
     */
    recordRuntimeProfilerPhaseCost(
      profilerFrame,
      "spritesheet",
      spritesheetPhaseCostMs
    );

    recordRuntimeProfilerPhaseCost(
      profilerFrame,
      "render",
      renderPhaseCostMs,
      {
        startedAt:
          renderPipelineStartedAt
      }
    );

    recordRuntimeProfilerPhaseCost(
      profilerFrame,
      "renderPipeline",
      renderPipelineCostMs,
      {
        startedAt:
          renderPipelineStartedAt
      }
    );
  }

  recordRuntimeRenderPerformanceSample({
    runtime,
    timingState,
    currentTime,
    frameDeltaMs:
      deltaMS,
    viewportPhaseCostMs,
    renderPhaseCostMs,
    spritesheetPhaseCostMs,
    renderResult,
    spritesheetRefreshState
  });

  return completeRuntimeProfilerFrame(
    profilerFrame,
    {
      /*
       * movementSteps remains a backwards-compatible alias for logical fixed
       * steps. movementBehaviourPasses reports actual population traversals.
       */
      movementSteps:
        movementSchedule.logicalSteps,
      movementLogicalSteps:
        movementSchedule.logicalSteps,
      movementBehaviourPasses:
        movementSchedule.behaviourPasses,
      movementCoalescedDeltaMs:
        movementSchedule.coalescedDeltaMs,
      renderInspectedCritterCount:
        renderResult?.inspectedCritterCount ??
        0,
      renderAppliedCritterCount:
        renderResult?.appliedCritterCount ??
        0,
      renderSuppressedCritterCount:
        renderResult?.suppressedCritterCount ??
        0,
      renderSourceCritterCount:
        renderResult?.sourceRenderCritterCount ??
        0,
      renderHeldVisionSetActive:
        renderResult?.heldVisionSetActive ===
          true,
      renderHeldVisionSetCritterCount:
        renderResult?.heldVisionSetCritterCount ??
        0,
      spritesheetRefreshDue:
        Boolean(
          spritesheetRefreshState
        ),
      spritesheetProcessedCritterCount:
        spritesheetRefreshState?.processedCritterCount ??
        0,
      spritesheetTextureWriteCount:
        spritesheetRefreshState?.textureWriteCount ??
        0,
      spritesheetUnchangedTextureCount:
        spritesheetRefreshState?.unchangedTextureCount ??
        0,
      spritesheetHeldTextureCount:
        spritesheetRefreshState?.heldTextureCount ??
        0,
      renderAnimationStateHeldCount:
        renderResult?.profiler?.animationStateHeldCount ??
        0,
      renderDetailInspectedCritterCount:
        renderResult?.profiler?.inspectedCritterCount ??
        0,
      renderDetailSampledCritterCount:
        renderResult?.profiler?.sampledCritterCount ??
        0,
      renderDetailSampleStride:
        renderResult?.profiler?.sampleStride ??
        0,
      renderDetailSampleScale:
        renderResult?.profiler?.sampleScale ??
        0,
      renderVisionCacheHitCount:
        renderResult?.profiler?.visionCacheHitCount ??
        0,
      renderVisionGeometryCheckCount:
        renderResult?.profiler?.visionGeometryCheckCount ??
        0,
      renderVisionUnrestrictedFastPathCount:
        renderResult?.profiler?.visionUnrestrictedFastPathCount ??
        0,
      renderPositionWriteCount:
        renderResult?.profiler?.positionWriteCount ??
        0,
      renderRotationWriteCount:
        renderResult?.profiler?.rotationWriteCount ??
        0,
      renderScaleWriteCount:
        renderResult?.profiler?.scaleWriteCount ??
        0,
      renderAlphaWriteCount:
        renderResult?.profiler?.alphaWriteCount ??
        0,
      renderVisibilityWriteCount:
        renderResult?.profiler?.visibilityWriteCount ??
        0,
      renderElevationWriteCount:
        renderResult?.profiler?.elevationWriteCount ??
        0,
      renderDepthEvaluationCount:
        renderResult?.profiler?.depthEvaluationCount ??
        0,
      renderDepthChangeCount:
        renderResult?.profiler?.depthChangeCount ??
        0,
      renderRegionVisibilityCallCount:
        renderResult?.profiler?.regionVisibilityCallCount ??
        0,
      renderRegionMaskActiveCount:
        renderResult?.profiler?.regionMaskActiveCount ??
        0,
      renderRegionMaskStateChangeCount:
        renderResult?.profiler?.regionMaskStateChangeCount ??
        0,
      renderAppearanceCallCount:
        renderResult?.profiler?.appearanceCallCount ??
        0,
      renderSpeciesEffectCallCount:
        renderResult?.profiler?.speciesEffectCallCount ??
        0,
      renderSuppressionCallCount:
        renderResult?.profiler?.suppressionCallCount ??
        0,
      renderSuppressionFirstApplicationCount:
        renderResult?.profiler?.suppressionFirstApplicationCount ??
        0,
      renderSuppressionVisibilityWriteCount:
        renderResult?.profiler?.suppressionVisibilityWriteCount ??
        0
    }
  );
}

/**
 * Create a compact signature for viewed-level scheduling facts.
 *
 * @param {object} levelFrameContext - Current frame level context.
 * @returns {string} Stable signature.
 */
function createFrameLevelSchedulingSignature(
  levelFrameContext
) {
  const band =
    normaliseFrameElevationBand(
      levelFrameContext?.activeElevationBand
    );

  return [
    normaliseFrameIdentifier(
      levelFrameContext?.activeViewedLevel?.provider ??
      levelFrameContext?.populationLevel?.provider,
      "base"
    ),
    normaliseFrameIdentifier(
      levelFrameContext?.activeViewedLevel?.levelId,
      "none"
    ),
    formatFrameSignatureNumber(
      band.bottom
    ),
    formatFrameSignatureNumber(
      band.top
    ),
    normaliseOptionalFrameRevision(
      levelFrameContext?.levelRevision
    ) ??
      "none"
  ].join(
    "|"
  );
}

/**
 * Resolve a stable revision from one token movement snapshot.
 *
 * @param {object|null} context - Token movement context.
 * @returns {number|null} Revision or timestamp fallback.
 */
function resolveTokenMovementContextRevision(
  context
) {
  const revision =
    Number(
      context?.revision
    );

  if (
    Number.isFinite(
      revision
    ) &&
    revision >=
      0
  ) {
    return revision;
  }

  const sampledAt =
    Number(
      context?.sampledAt ??
      context?.currentTime
    );

  return Number.isFinite(
    sampledAt
  ) &&
    sampledAt >=
      0
    ? sampledAt
    : null;
}

/**
 * Consume due logical fixed steps using at most one behaviour traversal.
 *
 * A slow render frame can make two or three 30 Hz logical steps due. Replaying
 * the complete population pipeline for every step creates a catch-up feedback
 * loop. The scheduler therefore combines the due quantised steps into one
 * bounded delta while retaining any sub-step remainder in the accumulator.
 *
 * @param {object} options - Fixed-step update values.
 * @returns {Readonly<object>} Logical steps and actual behaviour passes.
 */
function runFixedMovementSteps({
  runtime,
  timingState,
  frame,
  profilerFrame = null,
  maximumLogicalMovementSteps = MAXIMUM_LOGICAL_MOVEMENT_STEPS_PER_TICK,
  carryCadenceAllowance = false
}) {
  if (!frame?.sceneRect) {
    timingState.movementAccumulatorMs =
      0;

    return NO_MOVEMENT_SCHEDULE;
  }

  const accumulatedMS =
    normaliseNonNegativeFrameNumber(
      timingState.movementAccumulatorMs
    );

  const logicalSteps =
    Math.min(
      maximumLogicalMovementSteps,
      Math.floor(
        (
          accumulatedMS +
          MOVEMENT_STEP_EPSILON_MS
        ) /
        MOVEMENT_STEP_MS
      )
    );

  if (logicalSteps <=
    0) {
    return NO_MOVEMENT_SCHEDULE;
  }

  const coalescedDeltaMs =
    logicalSteps *
    MOVEMENT_STEP_MS;

  updateCritterBehaviourStep({
    runtime,
    frame:
      frame.withDeltaMS(
        coalescedDeltaMs
      ),
    profilerFrame,
    carryCadenceAllowance
  });

  timingState.movementAccumulatorMs =
    Math.max(
      0,
      accumulatedMS -
      coalescedDeltaMs
    );

  return Object.freeze({
    logicalSteps,
    behaviourPasses:
      1,
    coalescedDeltaMs
  });
}


/**
 * Update runtime-owned ecology lifecycle on the animation cadence.
 *
 * Temporary ecology nodes are pruned here so console/API-authored nodes can
 * disappear naturally without requiring manual prune calls. Natural food-source
 * spawning follows the persisted Scene mode and uses runtime ant density to
 * resolve a finite food-source budget for this Scene/runtime cycle.
 *
 * @param {object} options - Ecology update values.
 */
function updateRuntimeEcologyOnSchedule({
  runtime,
  timingState,
  sceneRect,
  viewportBounds,
  currentTime,
  deltaMS
}) {
  const service =
    resolveRuntimeEcologyService(
      runtime
    );

  if (!service) {
    return;
  }

  timingState.ecologyUpdateAccumulatorMs =
    Math.min(
      normaliseNonNegativeFrameNumber(
        timingState.ecologyUpdateAccumulatorMs
      ) +
        normaliseNonNegativeFrameNumber(
          deltaMS
        ),
      MAXIMUM_ECOLOGY_UPDATE_DELTA_MS
    );

  if (
    timingState.ecologyUpdateAccumulatorMs <
      ECOLOGY_UPDATE_STEP_MS
  ) {
    return;
  }

  const ecologyDeltaMS =
    timingState.ecologyUpdateAccumulatorMs;

  timingState.ecologyUpdateAccumulatorMs =
    0;

  try {
    if (
      typeof service.updateNaturalFoodSources ===
        "function"
    ) {
      service.updateNaturalFoodSources({
        currentTime,
        deltaMS:
          ecologyDeltaMS,
        includeDiagnostics:
          false,
        runtime,
        sceneRect,
        viewportBounds,
        environment:
          runtime?.environment ??
          null,
        services:
          runtime?.services ??
          null
      });

      return;
    }

    if (
      typeof service.pruneExpiredNodes ===
        "function"
    ) {
      service.pruneExpiredNodes(
        currentTime
      );
    }
  } catch (_error) {
    // Ecology is an optional local runtime layer. A failed scheduled update
    // must not stop ordinary critter animation.
  }
}

/**
 * Resolve the runtime ecology service from supported runtime owner shapes.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object|null} Ecology service or null.
 */
function resolveRuntimeEcologyService(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  const candidates = [
    typeof runtime.getEcologyRuntimeService ===
      "function"
      ? runtime.getEcologyRuntimeService()
      : null
  ];

  return candidates.find(
    (candidate) =>
      candidate &&
      typeof candidate ===
        "object"
  ) ??
    null;
}

/**
 * Refresh only population-filtered token contexts.
 *
 * Token movement ages can change at the 30 Hz sampling cadence. Level
 * visibility and critter membership do not need to be restamped for those
 * samples, so this path deliberately avoids traversing population critters.
 *
 * @param {object} options - Token context values.
 */
function refreshRuntimePopulationTokenMovementContexts({
  runtime,
  tokenMovementContext
}) {
  const tokenMovementRevision =
    resolveTokenMovementContextRevision(
      tokenMovementContext
    );

  for (const population of collectRuntimePopulationsForFrame(
    runtime
  )) {
    const populationLevel =
      normaliseFrameLevelDescriptor(
        population?.populationLevel ??
        population?.level ??
        population?.environment?.populationLevel ??
        runtime?.levelAwareness?.populationLevel ??
        runtime?.levelAwareness
      );

    const populationLevelSignature =
      createPopulationLevelDescriptorSignature(
        populationLevel
      );

    const cache =
      populationFrameSchedulingCacheByReference.get(
        population
      ) ??
      {};

    if (
      cache.tokenMovementRevision ===
        tokenMovementRevision &&
      cache.populationLevelSignature ===
        populationLevelSignature
    ) {
      continue;
    }

    const filteredTokenMovementContext =
      filterTokenMovementContextForLevel({
        tokenMovementContext,
        populationLevel
      });

    storePopulationTokenMovementContext({
      population,
      filteredTokenMovementContext,
      tokenMovementRevision
    });

    populationFrameSchedulingCacheByReference.set(
      population,
      {
        ...cache,
        populationLevelSignature,
        tokenMovementRevision,
        filteredTokenMovementContext
      }
    );
  }
}

/**
 * Determine whether population or critter membership changed since the last
 * complete scheduling refresh. This is intentionally population-scale rather
 * than critter-scale.
 *
 * @param {object} options - Runtime scheduling values.
 * @returns {boolean} True when a complete scheduling refresh is required.
 */
function hasRuntimePopulationFrameMembershipChanged({
  runtime,
  timingState
}) {
  const populations =
    collectRuntimePopulationsForFrame(
      runtime
    );

  if (
    timingState.populationSchedulingPopulationCount !==
      populations.length
  ) {
    return true;
  }

  for (const population of populations) {
    const critters =
      Array.isArray(
        population?.critters
      )
        ? population.critters
        : [];

    const cache =
      populationFrameSchedulingCacheByReference.get(
        population
      );

    if (
      !cache ||
      cache.crittersReference !==
        critters ||
      cache.critterCount !==
        critters.length
    ) {
      return true;
    }
  }

  const runtimeCritters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  return (
    timingState.populationSchedulingRuntimeCrittersReference !==
      runtimeCritters ||
    timingState.populationSchedulingRuntimeCritterCount !==
      runtimeCritters.length
  );
}

/**
 * Store cheap membership facts after a complete scheduling refresh.
 *
 * @param {object} options - Runtime scheduling values.
 */
function storeRuntimePopulationFrameMembershipState({
  runtime,
  timingState
}) {
  const populations =
    collectRuntimePopulationsForFrame(
      runtime
    );

  const runtimeCritters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  timingState.populationSchedulingPopulationCount =
    populations.length;

  timingState.populationSchedulingRuntimeCrittersReference =
    runtimeCritters;

  timingState.populationSchedulingRuntimeCritterCount =
    runtimeCritters.length;
}

/**
 * Resolve and store level visibility and token context once per population.
 *
 * Population-level scheduling prevents hidden higher-level populations from
 * entering the full per-critter behaviour path at 30 Hz. Token movement is
 * also filtered once per population so later critter contexts do not repeat
 * Levels API checks for every critter.
 *
 * @param {object} options - Frame scheduling values.
 */
function refreshRuntimePopulationFrameStates({
  runtime,
  tokenMovementContext,
  activeElevationBand,
  levelRevision
}) {
  const populations =
    collectRuntimePopulationsForFrame(
      runtime
    );

  const handledCritters =
    new Set();

  const tokenMovementRevision =
    resolveTokenMovementContextRevision(
      tokenMovementContext
    );

  for (const population of populations) {
    const populationLevel =
      normaliseFrameLevelDescriptor(
        population?.populationLevel ??
        population?.level ??
        population?.environment?.populationLevel ??
        runtime?.levelAwareness?.populationLevel ??
        runtime?.levelAwareness
      );

    const levelVisibilitySignature =
      createPopulationLevelVisibilitySignature({
        populationLevel,
        activeElevationBand,
        levelRevision
      });

    const cache =
      populationFrameSchedulingCacheByReference.get(
        population
      ) ??
      {};

    const levelVisibilityChanged =
      cache.levelVisibilitySignature !==
        levelVisibilitySignature;

    const visibility =
      levelVisibilityChanged
        ? createPopulationLevelVisibilitySnapshot({
            populationLevel,
            activeElevationBand
          })
        : cache.visibility;

    const populationLevelSignature =
      createPopulationLevelDescriptorSignature(
        populationLevel
      );

    const tokenMovementChanged =
      cache.tokenMovementRevision !==
        tokenMovementRevision ||
      cache.populationLevelSignature !==
        populationLevelSignature;

    const filteredTokenMovementContext =
      tokenMovementChanged
        ? filterTokenMovementContextForLevel({
            tokenMovementContext,
            populationLevel
          })
        : cache.filteredTokenMovementContext ??
          population?.tokenMovementContext ??
          tokenMovementContext;

    const critters =
      Array.isArray(
        population?.critters
      )
        ? population.critters
        : [];

    const populationMembershipChanged =
      cache.crittersReference !==
        critters ||
      cache.critterCount !==
        critters.length;

    if (
      levelVisibilityChanged ||
      populationMembershipChanged
    ) {
      storePopulationLevelSchedulingState({
        population,
        visibility,
        levelRevision,
        levelVisibilitySignature
      });
    }

    if (tokenMovementChanged) {
      storePopulationTokenMovementContext({
        population,
        filteredTokenMovementContext,
        tokenMovementRevision
      });
    }

    for (const critter of critters) {
      if (
        !critter ||
        typeof critter !==
          "object"
      ) {
        continue;
      }

      handledCritters.add(
        critter
      );

      if (
        levelVisibilityChanged ||
        populationMembershipChanged
      ) {
        stampCritterFrameSchedulingState({
          critter,
          visibility,
          levelRevision,
          levelVisibilitySignature
        });
      }
    }

    populationFrameSchedulingCacheByReference.set(
      population,
      {
        levelVisibilitySignature,
        populationLevelSignature,
        visibility,
        tokenMovementRevision,
        filteredTokenMovementContext,
        crittersReference:
          critters,
        critterCount:
          critters.length
      }
    );
  }

  /*
   * Transitional or malformed critters can exist outside a CritterPopulation.
   * Preserve correct level culling for them without blocking the normal frame.
   */
  for (const critter of runtime.critters) {
    if (
      handledCritters.has(
        critter
      )
    ) {
      continue;
    }

    const populationLevel =
      normaliseFrameLevelDescriptor(
        critter?.populationLevel ??
        critter?.level ??
        runtime?.levelAwareness?.populationLevel ??
        runtime?.levelAwareness
      );

    const levelVisibilitySignature =
      createPopulationLevelVisibilitySignature({
        populationLevel,
        activeElevationBand,
        levelRevision
      });

    const previousSignature =
      standaloneCritterSchedulingCacheByReference.get(
        critter
      );

    if (
      previousSignature ===
        levelVisibilitySignature
    ) {
      continue;
    }

    const visibility =
      createPopulationLevelVisibilitySnapshot({
        populationLevel,
        activeElevationBand
      });

    stampCritterFrameSchedulingState({
      critter,
      visibility,
      levelRevision,
      levelVisibilitySignature
    });

    standaloneCritterSchedulingCacheByReference.set(
      critter,
      levelVisibilitySignature
    );
  }
}

/**
 * Store one population's level-derived scheduling state.
 *
 * @param {object} options - Scheduling values.
 */
function storePopulationLevelSchedulingState({
  population,
  visibility,
  levelRevision,
  levelVisibilitySignature
}) {
  if (
    typeof population?.setLevelSchedulingState ===
      "function"
  ) {
    population.setLevelSchedulingState({
      visibleByLevel:
        visibility.visibleByLevel,
      simulationForeground:
        visibility.simulationForeground,
      simulationSuppressionReason:
        visibility.suppressionReason,
      levelVisibilityRelation:
        visibility.relation,
      levelRevision,
      levelVisibilitySignature
    });

    return;
  }

  assignPopulationFrameValue(
    population,
    "visibleByLevel",
    visibility.visibleByLevel
  );

  assignPopulationFrameValue(
    population,
    "simulationForeground",
    visibility.simulationForeground
  );

  assignPopulationFrameValue(
    population,
    "simulationSuppressionReason",
    visibility.suppressionReason
  );

  assignPopulationFrameValue(
    population,
    "levelVisibilityRelation",
    visibility.relation
  );

  assignPopulationFrameValue(
    population,
    "frameSchedulingRevision",
    levelRevision
  );

  assignPopulationFrameValue(
    population,
    "levelVisibilitySignature",
    levelVisibilitySignature
  );
}

/**
 * Store one population-filtered token movement context.
 *
 * @param {object} options - Movement context values.
 */
function storePopulationTokenMovementContext({
  population,
  filteredTokenMovementContext,
  tokenMovementRevision
}) {
  if (
    typeof population?.setTokenMovementContext ===
      "function"
  ) {
    population.setTokenMovementContext(
      filteredTokenMovementContext,
      tokenMovementRevision
    );

    return;
  }

  assignPopulationFrameValue(
    population,
    "tokenMovementContext",
    filteredTokenMovementContext
  );

  assignPopulationFrameValue(
    population,
    "tokenMovementContextRevision",
    tokenMovementRevision
  );
}

/**
 * Assign a scheduling property without breaking sealed transitional objects.
 *
 * @param {object|null} population - Population object.
 * @param {string} propertyName - Property name.
 * @param {unknown} value - Property value.
 */
function assignPopulationFrameValue(
  population,
  propertyName,
  value
) {
  if (
    !population ||
    typeof population !==
      "object"
  ) {
    return;
  }

  if (
    !Object.isExtensible(
      population
    ) &&
    !Object.prototype.hasOwnProperty.call(
      population,
      propertyName
    )
  ) {
    return;
  }

  population[propertyName] =
    value;
}

/**
 * Stamp cheap per-critter state consumed by render and spritesheet loops.
 *
 * @param {object} options - Scheduling values.
 */
function stampCritterFrameSchedulingState({
  critter,
  visibility,
  levelRevision,
  levelVisibilitySignature
}) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.visibleByLevel =
    visibility.visibleByLevel;

  critter.populationSimulationForeground =
    visibility.simulationForeground;

  critter.simulationSuppressionReason =
    visibility.suppressionReason;

  critter.levelVisibilityRelation =
    visibility.relation;

  critter.levelVisibilityRevision =
    levelRevision ??
    null;

  if (
    Object.isExtensible(
      critter
    ) ||
    Object.prototype.hasOwnProperty.call(
      critter,
      "levelVisibilitySignature"
    )
  ) {
    critter.levelVisibilitySignature =
      levelVisibilitySignature;
  }

  if (
    visibility.visibleByLevel ===
      false &&
    critter.sprite &&
    typeof critter.sprite ===
      "object" &&
    critter.sprite.visible !==
      false
  ) {
    critter.sprite.visible =
      false;
  }
}

/**
 * Create one population-level visibility cache signature.
 *
 * @param {object} options - Signature values.
 * @returns {string} Stable signature.
 */
function createPopulationLevelVisibilitySignature({
  populationLevel,
  activeElevationBand,
  levelRevision
}) {
  const activeBand =
    normaliseFrameElevationBand(
      activeElevationBand
    );

  return [
    createPopulationLevelDescriptorSignature(
      populationLevel
    ),
    formatFrameSignatureNumber(
      activeBand.bottom
    ),
    formatFrameSignatureNumber(
      activeBand.top
    ),
    normaliseOptionalFrameRevision(
      levelRevision
    ) ??
      "none"
  ].join(
    "|"
  );
}

/** @returns {string} Stable population level signature. */
function createPopulationLevelDescriptorSignature(
  populationLevel
) {
  const level =
    normaliseFrameLevelDescriptor(
      populationLevel
    );

  return [
    level.provider,
    level.levelId,
    formatFrameSignatureNumber(
      level.elevationBand.bottom
    ),
    formatFrameSignatureNumber(
      level.elevationBand.top
    )
  ].join(
    ":"
  );
}

/** @returns {string} Stable numeric signature component. */
function formatFrameSignatureNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (numericValue ===
    Number.POSITIVE_INFINITY) {
    return "+inf";
  }

  if (numericValue ===
    Number.NEGATIVE_INFINITY) {
    return "-inf";
  }

  return Number.isFinite(
    numericValue
  )
    ? String(
        numericValue
      )
    : "0";
}

/** @returns {number} Non-negative finite frame value. */
function normaliseNonNegativeFrameNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

/**
 * Collect current runtime population objects from the keyed runtime map.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Population objects.
 */
function collectRuntimePopulationsForFrame(
  runtime
) {
  const collection =
    runtime?.populations ??
    null;

  if (collection instanceof Map) {
    return Array.from(
      collection.values()
    ).filter(
      isFramePopulationObject
    );
  }

  return [];
}

/** @returns {boolean} True when the candidate is a population object. */
function isFramePopulationObject(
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


/**
 * Record one opt-in profiler phase without reading a second clock while the
 * profiler is inactive.
 *
 * @param {object} options - Phase values.
 */
function recordAnimationProfilerPhase({
  profilerFrame,
  phaseName,
  startedAt
}) {
  if (!profilerFrame) {
    return;
  }

  recordRuntimeProfilerPhaseCost(
    profilerFrame,
    phaseName,
    readAnimationPerformanceTime() -
      startedAt,
    {
      startedAt
    }
  );
}

const RENDER_PERFORMANCE_EWMA_ALPHA = 0.1;
const RENDER_PERFORMANCE_PUBLISH_INTERVAL_MS = 1000;

/**
 * Record render-path phase timings and publish a low-frequency runtime summary.
 *
 * @param {object} options - Timing values.
 */
function recordRuntimeRenderPerformanceSample({
  runtime,
  timingState,
  currentTime,
  frameDeltaMs,
  viewportPhaseCostMs,
  renderPhaseCostMs,
  spritesheetPhaseCostMs,
  renderResult = null,
  spritesheetRefreshState = null
}) {
  const sample = {
    viewportMs:
      normaliseNonNegativeFrameNumber(
        viewportPhaseCostMs
      ),
    renderMs:
      normaliseNonNegativeFrameNumber(
        renderPhaseCostMs
      ),
    spritesheetMs:
      normaliseNonNegativeFrameNumber(
        spritesheetPhaseCostMs
      )
  };

  sample.totalMs =
    sample.viewportMs +
    sample.renderMs +
    sample.spritesheetMs;

  const state =
    timingState.renderPerformance ??
    {
      sampleCount:
        0,
      averageViewportMs:
        sample.viewportMs,
      averageRenderMs:
        sample.renderMs,
      averageSpritesheetMs:
        sample.spritesheetMs,
      averageTotalMs:
        sample.totalMs,
      lastPublishedAt:
        null
    };

  const alpha =
    state.sampleCount > 0
      ? RENDER_PERFORMANCE_EWMA_ALPHA
      : 1;

  state.averageViewportMs =
    blendRenderPerformanceValue(
      state.averageViewportMs,
      sample.viewportMs,
      alpha
    );

  state.averageRenderMs =
    blendRenderPerformanceValue(
      state.averageRenderMs,
      sample.renderMs,
      alpha
    );

  state.averageSpritesheetMs =
    blendRenderPerformanceValue(
      state.averageSpritesheetMs,
      sample.spritesheetMs,
      alpha
    );

  state.averageTotalMs =
    blendRenderPerformanceValue(
      state.averageTotalMs,
      sample.totalMs,
      alpha
    );

  state.sampleCount +=
    1;

  timingState.renderPerformance =
    state;

  recordRenderLodPerformanceSample(
    runtime,
    {
      totalCostMs:
        state.averageTotalMs,
      frameDeltaMs,
      currentTime
    }
  );

  const lastPublishedAt =
    Number(
      state.lastPublishedAt
    );

  if (
    Number.isFinite(
      lastPublishedAt
    ) &&
    currentTime -
      lastPublishedAt <
      RENDER_PERFORMANCE_PUBLISH_INTERVAL_MS
  ) {
    return;
  }

  state.lastPublishedAt =
    currentTime;

  if (
    !runtime ||
    typeof runtime !==
      "object" ||
    (
      !Object.isExtensible(
        runtime
      ) &&
      !Object.prototype.hasOwnProperty.call(
        runtime,
        "renderPerformanceState"
      )
    )
  ) {
    return;
  }

  runtime.renderPerformanceState =
    Object.freeze({
      sampledAt:
        currentTime,
      sampleCount:
        state.sampleCount,
      totalCritterCount:
        Array.isArray(
          runtime.critters
        )
          ? runtime.critters.length
          : 0,
      renderActiveCritterCount:
        Array.isArray(
          runtime.renderActiveCritters
        )
          ? runtime.renderActiveCritters.length
          : 0,
      renderPipeline:
        Object.freeze({
          inspectedCritterCount:
            normaliseNonNegativeFrameNumber(
              renderResult?.inspectedCritterCount
            ),
          appliedCritterCount:
            normaliseNonNegativeFrameNumber(
              renderResult?.appliedCritterCount
            ),
          suppressedCritterCount:
            normaliseNonNegativeFrameNumber(
              renderResult?.suppressedCritterCount
            ),
          spritesheetRefreshDue:
            Boolean(
              spritesheetRefreshState
            ),
          spritesheetProcessedCritterCount:
            normaliseNonNegativeFrameNumber(
              spritesheetRefreshState?.processedCritterCount
            ),
          spritesheetTextureWriteCount:
            normaliseNonNegativeFrameNumber(
              spritesheetRefreshState?.textureWriteCount
            ),
          spritesheetUnchangedTextureCount:
            normaliseNonNegativeFrameNumber(
              spritesheetRefreshState?.unchangedTextureCount
            ),
          spritesheetHeldTextureCount:
            normaliseNonNegativeFrameNumber(
              spritesheetRefreshState?.heldTextureCount
            )
        }),
      lastMs:
        Object.freeze({
          viewport:
            sample.viewportMs,
          render:
            sample.renderMs,
          spritesheet:
            sample.spritesheetMs,
          total:
            sample.totalMs
        }),
      averageMs:
        Object.freeze({
          viewport:
            state.averageViewportMs,
          render:
            state.averageRenderMs,
          spritesheet:
            state.averageSpritesheetMs,
          total:
            state.averageTotalMs
        })
    });
}

/** @returns {number} Blended finite timing value. */
function blendRenderPerformanceValue(
  previous,
  next,
  alpha
) {
  return normaliseNonNegativeFrameNumber(
    previous
  ) *
      (1 - alpha) +
    normaliseNonNegativeFrameNumber(
      next
    ) *
      alpha;
}

/** @returns {number} Monotonic timer when available. */
function readAnimationPerformanceTime() {
  const now =
    globalThis.performance?.now;

  if (
    typeof now ===
      "function"
  ) {
    return now.call(
      globalThis.performance
    );
  }

  return Date.now();
}

/**
 * Resolve the level facts used by this animation frame.
 *
 * The main loop does not probe Foundry, Levels, or v14 providers directly. It
 * consumes the runtime-owned level-awareness state that was resolved by the
 * lifecycle/runtime level service and passes the plain values onward.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Frame level facts.
 */
function resolveRuntimeFrameLevelContext(
  runtime
) {
  const state =
    runtime?.levelAwareness ??
    null;

  const populationLevel =
    normaliseFrameLevelDescriptor(
      state?.populationLevel ??
      state
    );

  const activeViewedLevel =
    resolveFrameActiveViewedLevel(
      runtime,
      state
    );

  const activeElevationBand =
    resolveFrameActiveElevationBand({
      state,
      activeViewedLevel,
      populationLevel
    });

  synchroniseRuntimeFrameLevelState({
    runtime,
    activeViewedLevel,
    activeElevationBand
  });

  return Object.freeze({
    populationLevel,
    activeViewedLevel,
    activeElevationBand,
    levelRevision:
      normaliseOptionalFrameRevision(
        state?.revision ??
        null
      )
  });
}

function resolveFrameActiveViewedLevel(
  runtime,
  state
) {
  const liveViewedLevel =
    normaliseOptionalFrameLevelDescriptor(
      resolveActiveViewedLevel(
        globalThis.canvas?.scene ??
        runtime?.scene ??
        null
      )
    );

  if (liveViewedLevel) {
    return liveViewedLevel;
  }

  return normaliseOptionalFrameLevelDescriptor(
    state?.activeViewedLevel ??
    null
  );
}

function resolveFrameActiveElevationBand({
  state,
  activeViewedLevel,
  populationLevel
}) {
  if (activeViewedLevel?.elevationBand) {
    return normaliseFrameElevationBand(
      activeViewedLevel.elevationBand
    );
  }

  const provider =
    normaliseFrameIdentifier(
      state?.provider ??
      state?.levelProvider ??
      populationLevel?.provider ??
      populationLevel?.levelProvider,
      "base"
    );

  if (provider === "base") {
    return normaliseFrameElevationBand(
      populationLevel?.elevationBand
    );
  }

  if (populationLevel?.elevationBand) {
    return normaliseFrameElevationBand(
      populationLevel.elevationBand
    );
  }

  return normaliseFrameElevationBand(
    DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND
  );
}

function synchroniseRuntimeFrameLevelState({
  runtime,
  activeViewedLevel,
  activeElevationBand
}) {
  if (
    !runtime?.levelAwareness ||
    typeof runtime.levelAwareness !==
      "object"
  ) {
    return;
  }

  runtime.levelAwareness.activeViewedLevel =
    activeViewedLevel ??
    null;

  runtime.levelAwareness.activeElevationBand =
    activeElevationBand;
}

function normaliseOptionalFrameLevelDescriptor(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  return normaliseFrameLevelDescriptor(
    value
  );
}

function normaliseFrameLevelDescriptor(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const provider =
    normaliseFrameIdentifier(
      candidate.provider ??
      candidate.levelProvider,
      "base"
    );

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseFrameIdentifier(
        candidate.levelId ??
        candidate.id,
        "base"
      ),
    levelLabel:
      normaliseFrameIdentifier(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name,
        "Base Level"
      ),
    elevationBand:
      normaliseFrameElevationBand(
        candidate.elevationBand
      )
  });
}

function normaliseFrameElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseFrameElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseFrameElevationBoundary(
      candidate.top,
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

function normaliseFrameElevationBoundary(
  value,
  fallback
) {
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

function normaliseFrameIdentifier(
  value,
  fallback
) {
  if (
    typeof value ===
      "string"
  ) {
    const trimmed =
      value.trim();

    if (
      trimmed.length >
        0
    ) {
      return trimmed;
    }
  }

  return fallback;
}

function normaliseOptionalFrameRevision(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}




