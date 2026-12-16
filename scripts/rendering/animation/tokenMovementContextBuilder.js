// scripts/rendering/animation/tokenMovementContextBuilder.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  updateTokenMovementContext
} from "./tokenMovementSnapshot.js";

import {normaliseElapsedTime} from "./numberUtils.js";

const TOKEN_MOVEMENT_SAMPLE_STEP_MS = 1000 / 30;

/**
 * Preserve the fixed token observation cadence independently of optional slow
 * critter updates. The ticker advances this clock when adaptive cadence is on;
 * a due main-loop pass then reuses its raw snapshot with current level metadata.
 * Manual callers retain the same sampling accumulator and cadence as before.
 */
export function updateTokenMovementContextOnSimulationCadence({
  runtime, timingState, currentTime, deltaMS, levelFrameContext = {}, reuseSample = false
}) {
  const existingContext = runtime?.unfilteredTokenMovementContext ?? runtime?.tokenMovementContext ?? null;
  if (!reuseSample) {
    timingState.tokenMovementSamplingAccumulatorMs =
      normaliseElapsedTime(timingState.tokenMovementSamplingAccumulatorMs) + normaliseElapsedTime(deltaMS);
    if (existingContext && timingState.tokenMovementSamplingAccumulatorMs < TOKEN_MOVEMENT_SAMPLE_STEP_MS) {
      return existingContext;
    }
  }
  const samplingDeltaMS = timingState.tokenMovementSamplingAccumulatorMs;
  if (!reuseSample) timingState.tokenMovementSamplingAccumulatorMs = 0;
  return createTokenMovementUpdateContext({
    runtime, currentTime, deltaMS: samplingDeltaMS,
    sampledContext: reuseSample ? existingContext : null,
    populationLevel: levelFrameContext.populationLevel,
    activeViewedLevel: levelFrameContext.activeViewedLevel,
    activeElevationBand: levelFrameContext.activeElevationBand,
    levelRevision: levelFrameContext.levelRevision
  });
}

/**
 * Create one immutable token movement context for the current simulation sample.
 *
 * The animation loop reads canvas token positions at the fixed simulation cadence, stores only
 * plain movement segments on the runtime through tokenMovementContext.js, and
 * passes the same unfiltered context into population-level scheduling. The
 * animation loop filters it once for each CritterPopulation before species
 * behaviour consumes it.
 *
 * @param {object} options - Context values.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @param {number} options.currentTime - Current timestamp.
 * @param {number} options.deltaMS - Frame elapsed time.
 * @returns {Readonly<object>} Plain token movement context.
 */
export function createTokenMovementUpdateContext({
  runtime,
  currentTime,
  deltaMS,
  populationLevel = null,
  activeViewedLevel = null,
  activeElevationBand = null,
  levelRevision = null,
  sampledContext = null
}) {
  try {
    const rawTokenMovementContext =
      sampledContext ?? updateTokenMovementContext(
        runtime,
        {
          currentTime,
          deltaMS
        }
      );

    const rawContextWithLevelMetadata =
      Object.freeze({
        ...rawTokenMovementContext,
        populationLevel:
          populationLevel ??
          runtime?.populationLevel ??
          runtime?.levelAwareness?.populationLevel ??
          null,
        activeViewedLevel:
          activeViewedLevel ??
          null,
        activeElevationBand:
          activeElevationBand ??
          null,
        levelRevision:
          levelRevision ??
          null
      });

    /*
     * Keep the shared frame context unfiltered. Multi-population scenes can
     * contain tokens and critters on several elevations at once; filtering it
     * here against one legacy active population would permanently discard
     * movement needed by later populations. mainLoop.js filters this snapshot
     * once per population and stores the result on CritterPopulation.
     */
    runtime.unfilteredTokenMovementContext =
      rawContextWithLevelMetadata;

    runtime.tokenMovementContext =
      rawContextWithLevelMetadata;

    return rawContextWithLevelMetadata;
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.token-movement.context-update-failed",
      severity:
        "warn",
      message:
        "Token movement context update failed during animation update.",
      context: {
        sceneId:
          runtime?.sceneId ?? null,
        currentTime,
        deltaMS
      },
      nextAction:
        "Check token movement sampling; critter behaviour will use an empty movement context for this frame.",
      error
    });

    const fallbackContext =
      createEmptyTokenMovementContext(
        currentTime,
        {
          populationLevel,
          activeViewedLevel,
          activeElevationBand,
          levelRevision
        }
      );

    runtime.unfilteredTokenMovementContext = fallbackContext;
    runtime.tokenMovementContext =
      fallbackContext;

    return fallbackContext;
  }
}

/**
 * Create an empty token movement context with the same public shape as the
 * generic token movement helper.
 *
 * This keeps debug overlay and CritterType consumers safe if token movement
 * tracking fails for a frame.
 *
 * @param {number} currentTime - Current timestamp.
 * @returns {Readonly<object>} Empty token movement context.
 */
export function createEmptyTokenMovementContext(
  currentTime,
  levelContext = {}
) {
  return Object.freeze({
    revision:
      0,

    sampledAt:
      null,

    movedAt:
      null,

    currentTime,

    segmentCount:
      0,

    tokenCount:
      0,

    movingTokenIds:
      Object.freeze(
        []
      ),

    movingTokenNames:
      Object.freeze(
        []
      ),

    segments:
      Object.freeze(
        []
      ),

    tokens:
      Object.freeze(
        []
      ),

    populationLevel:
      levelContext?.populationLevel ??
      null,

    activeViewedLevel:
      levelContext?.activeViewedLevel ??
      null,

    activeElevationBand:
      levelContext?.activeElevationBand ??
      null,

    levelRevision:
      levelContext?.levelRevision ??
      null
  });
}
