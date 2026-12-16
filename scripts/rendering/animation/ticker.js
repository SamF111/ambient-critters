// scripts/rendering/animation/ticker.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  getRuntimeDebugOverlayState,
  isRuntimeDebugOverlayEnabled
} from "../../runtime/debug/debugOverlayRuntimeApi.js";

import {
  refreshDebugOverlay
} from "../../debug/debugOverlayRenderer.js";

import {
  resetTokenMovementContext
} from "./tokenMovementSnapshot.js";

import {
  getSafeDeltaMS,
  normaliseDebugRevision
} from "./numberUtils.js";

import {
  isFoundryGamePaused,
  resolvePauseCrittersWhenGamePaused
} from "./pauseState.js";

import {
  deleteRuntimeTimingState,
  initialiseRuntimeTimingState,
  getRuntimeTimingState
} from "./timingState.js";

import {
  validateFrames,
  validatePreset,
  validateRuntime
} from "./validation.js";

import {
  createPresetFrameSetCacheKey,
  resolvePresetAnimationFrameSetDefinition
} from "../assets/textureAssets.js";

import {
  updateAllCritters
} from "./mainLoop.js";

import {
  isRuntimeProfilerRecording,
  readRuntimeProfilerTime,
  recordRuntimeProfilerTickerCost
} from "../../diagnostics/runtimeProfiler.js";

const DEBUG_OVERLAY_REFRESH_INTERVAL_MS = 1000;

const tickerOwners = new WeakMap();

import {getTargetSceneFps, getPopulationPerformanceMode} from "../../config/moduleSettings.js";
import {
  prepareAdaptiveCadenceTick, recordAdaptiveCadenceCost, resetAdaptiveCadence
} from "./adaptiveCadence.js";
import {updateTokenMovementContextOnSimulationCadence} from "./tokenMovementContextBuilder.js";
import {recordBackgroundWorkBudgetTick, resetBackgroundWorkBudgetTick} from "./backgroundWorkBudget.js";
import {getSceneRect} from "../../foundry/foundryCompatibility.js";

/**
 * Start the one shared Ambient Critters canvas ticker.
 *
 * Living critters move, update behaviour, and animate. Dead critters remain at
 * the authoritative position and frame, skip behaviour entirely, and fade from
 * timestamps until an authoritative respawn confirmation arrives.
 *
 * This module owns ticker registration, stop/start safety, active Scene checks,
 * and the debug overlay cadence. Per-frame critter simulation is delegated to
 * animationMainLoop.js.
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @param {object} preset - Active critter preset.
 */
export function startAnimationTicker(
  runtime,
  preset
) {
  validateRuntime(
    runtime
  );

  validatePreset(
    preset
  );

  stopAnimationTicker(
    runtime
  );

  const ticker =
    globalThis.canvas?.app?.ticker;

  if (
    !ticker ||
    typeof ticker.add !==
      "function" ||
    typeof ticker.remove !==
      "function"
  ) {
    throw new Error(
      `${MODULE_ID} | The Foundry canvas ticker is unavailable.`
    );
  }

  const frames =
    resolveDefaultFrameSetFrames(
      runtime,
      preset
    );

  validateFrames(
    frames,
    preset
  );

  initialiseRuntimeTimingState(
    runtime
  );

  runtime.gamePaused =
    isFoundryGamePaused();

  runtime.pauseCrittersWhenGamePaused =
    resolvePauseCrittersWhenGamePaused();

  runtime.critterAnimationPaused =
    false;

  runtime.textureRefreshRequested =
    true;

  let tokenSamplingManagedByTicker = false;
  const tickerCallback = () => {
    if (!runtime.running) {
      return;
    }

    const activeSceneId =
      globalThis.canvas?.scene?.id ??
      null;

    if (
      !runtime.sceneId ||
      activeSceneId !==
        runtime.sceneId
    ) {
      stopAnimationTicker(
        runtime
      );

      return;
    }

    const profilerTickerStartedAt =
      isRuntimeProfilerRecording(
        runtime
      )
        ? readRuntimeProfilerTime()
        : 0;

    const currentTicker = globalThis.canvas?.app?.ticker;
    const deltaMS = getSafeDeltaMS(currentTicker);
    const rawGap = Number(currentTicker?.elapsedMS ?? currentTicker?.deltaMS);
    const targetFps = getTargetSceneFps(), mode = getPopulationPerformanceMode();
    const paused = isFoundryGamePaused() && resolvePauseCrittersWhenGamePaused();
    const cadenceEnabled = targetFps > 0 && mode !== "high-density";
    tokenSamplingManagedByTicker ||= cadenceEnabled;
    if (tokenSamplingManagedByTicker && (!paused || !cadenceEnabled)) recordBackgroundWorkBudgetTick(runtime, deltaMS, {
      enabled: cadenceEnabled && runtime.critters.length > 0 && Boolean(getSceneRect()), paused,
      movementAccumulatorMs: cadenceEnabled ? getRuntimeTimingState(runtime).movementAccumulatorMs : 0
    });
    const sampleTokens = tokenSamplingManagedByTicker && !paused;
    const samplingStartedAt = sampleTokens ? readRuntimeProfilerTime() : 0;
    if (sampleTokens) updateTokenMovementContextOnSimulationCadence({
      runtime, timingState: getRuntimeTimingState(runtime), currentTime: Date.now(), deltaMS
    });
    const samplingCostMs = sampleTokens ? readRuntimeProfilerTime() - samplingStartedAt : 0;
    const schedule = prepareAdaptiveCadenceTick(runtime, deltaMS, {
      targetFps, mode, paused,
      profiling: isRuntimeProfilerRecording(runtime), hidden: globalThis.document?.hidden === true,
      frameGapMs: rawGap, force: runtime.textureRefreshRequested === true
    });
    const updateStartedAt = schedule?.measure ? readRuntimeProfilerTime() : 0;
    const profilerSequence = schedule
      ? updateAllCritters(
        runtime,
        preset,
        frames,
        schedule.deltaMS,
        {coalescedTickerDelta: schedule.coalesced, tokenMovementSampledByTicker: tokenSamplingManagedByTicker,
          carryCadenceAllowance: cadenceEnabled}
      ) : undefined;
    recordAdaptiveCadenceCost(runtime, samplingCostMs + (schedule?.measure ? readRuntimeProfilerTime() - updateStartedAt : 0),
      Boolean(schedule));
    // Keep managing samples through the first unpaused flush after a mode change.
    if (schedule && !paused) tokenSamplingManagedByTicker = cadenceEnabled;

    refreshDebugOverlayOnDebugCadence(
      runtime
    );

    if (
      Number.isInteger(
        profilerSequence
      )
    ) {
      recordRuntimeProfilerTickerCost(
        runtime,
        profilerSequence,
        readRuntimeProfilerTime() -
          profilerTickerStartedAt,
        {
          startedAt:
            profilerTickerStartedAt
        }
      );
    }
  };

  tickerOwners.set(tickerCallback, ticker);

  runtime.tickerCallback =
    tickerCallback;

  runtime.activePreset =
    preset;

  runtime.running =
    true;

  ticker.add(
    tickerCallback
  );
}

function resolveDefaultFrameSetFrames(
  runtime,
  preset
) {
  const defaultFrameSet =
    resolvePresetAnimationFrameSetDefinition(
      preset
    );

  return runtime.frames.get(
    createPresetFrameSetCacheKey(
      preset,
      defaultFrameSet.id
    )
  );
}

/**
 * Stop the module-owned animation ticker callback.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 */
export function stopAnimationTicker(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  runtime.running =
    false;

  const ticker =
    tickerOwners.get(runtime.tickerCallback) ??
    globalThis.canvas?.app?.ticker;

  if (
    runtime.tickerCallback &&
    ticker &&
    typeof ticker.remove ===
      "function"
  ) {
    try {
      ticker.remove(
        runtime.tickerCallback
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "rendering.ticker-remove-failed",
        severity:
          "warn",
        message:
          "The animation ticker callback could not be removed cleanly.",
        context: {
          sceneId:
            runtime?.sceneId ?? null
        },
        nextAction:
          "Reload the Scene if animation callbacks continue after rendering is stopped.",
        error
      });
    }
  }

  tickerOwners.delete(runtime.tickerCallback);

  runtime.tickerCallback =
    null;

  runtime.textureRefreshRequested =
    false;

  runtime.critterAnimationPaused =
    false;

  runtime.gamePaused =
    isFoundryGamePaused();

  runtime.pauseCrittersWhenGamePaused =
    resolvePauseCrittersWhenGamePaused();

  try {
    resetTokenMovementContext(
      runtime
    );
    runtime.unfilteredTokenMovementContext = runtime.tokenMovementContext;
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.token-movement.context-reset-failed",
      severity:
        "warn",
      message:
        "Token movement context could not be reset cleanly.",
      context: {
        sceneId:
          runtime?.sceneId ?? null
      },
      nextAction:
        "Reload the Scene if stale token movement influence remains after rendering stops.",
      error
    });
  }

  deleteRuntimeTimingState(
    runtime
  );
  resetAdaptiveCadence(runtime);
  resetBackgroundWorkBudgetTick(runtime);
}

/**
 * Refresh the local GM debug overlay on a cheap diagnostic cadence.
 *
 * Static debug inputs such as wall and trail snapshots remain revision-driven
 * and refresh immediately when DebugOverlayRuntimeService increments its revision. Live
 * diagnostic values such as living critter count, death state, squashing state,
 * and respawn state may change without a wall/trail revision bump, so the
 * overlay also force-refreshes at most once per second while enabled.
 *
 * This keeps the overlay useful for live testing without redrawing it every
 * animation frame.
 *
 * @param {object} runtime - Ambient Critters runtime.
 */
function refreshDebugOverlayOnDebugCadence(
  runtime
) {
  if (
    !isRuntimeDebugOverlayEnabled(
      runtime
    )
  ) {
    return;
  }

  const debugState =
    getRuntimeDebugOverlayState(
      runtime
    );

  const currentTime =
    Date.now();

  const currentRevision =
    normaliseDebugRevision(
      debugState.revision
    );

  const revisionChanged =
    debugState.lastAnimationRefreshRevision !==
      currentRevision;

  const timedRefreshDue =
    isDebugOverlayTimedRefreshDue(
      debugState,
      currentTime
    );

  if (
    !revisionChanged &&
    !timedRefreshDue
  ) {
    return;
  }

  debugState.lastAnimationRefreshRevision =
    currentRevision;

  if (
    timedRefreshDue
  ) {
    debugState.lastAnimationTimedRefreshAt =
      currentTime;
  }

  try {
    refreshDebugOverlay(
      runtime,
      {
        force:
          timedRefreshDue &&
          !revisionChanged
      }
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.debug-overlay-refresh-failed",
      severity:
        "warn",
      message:
        "Debug overlay refresh failed during animation update.",
      context: {
        sceneId:
          runtime?.sceneId ?? null,
        revisionChanged,
        timedRefreshDue
      },
      nextAction:
        "Disable and re-enable the debug overlay if animation debug rendering remains stale.",
      error
    });
  }
}

/**
 * Determine whether the live debug overlay should receive its 1 Hz refresh.
 *
 * @param {object} debugState - Mutable debug overlay runtime state.
 * @param {number} currentTime - Current timestamp in milliseconds.
 * @returns {boolean} True when a timed refresh is due.
 */
function isDebugOverlayTimedRefreshDue(
  debugState,
  currentTime
) {
  const lastRefreshAt =
    Number(
      debugState.lastAnimationTimedRefreshAt
    );

  if (
    !Number.isFinite(
      lastRefreshAt
    )
  ) {
    return true;
  }

  return currentTime -
    lastRefreshAt >=
    DEBUG_OVERLAY_REFRESH_INTERVAL_MS;
}
