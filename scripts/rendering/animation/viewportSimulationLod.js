// Purpose: Select stable immediate simulation work and visible-background schedules independently of rendering.

import {
  simulationScheduleByCritter,
  simulationLodSelectionStateByRuntime,
  visibleSimulationScheduleByInterval
} from "./viewportStateCaches.js";

import {
  IMMEDIATE_SIMULATION_SCHEDULE,
  BACKGROUND_SIMULATION_SCHEDULE,
  SIMULATION_LOD_VISIBLE_LIGHT_INTERVAL_MS,
  SIMULATION_LOD_REFRESH_INTERVAL_MS,
  SIMULATION_LOD_VISIBLE_MEDIUM_INTERVAL_MS,
  SIMULATION_LOD_REFERENCE_SCREEN_AREA_PX,
  SIMULATION_LOD_REFERENCE_IMMEDIATE_BUDGET,
  SIMULATION_LOD_MINIMUM_IMMEDIATE_BUDGET,
  SIMULATION_LOD_MAXIMUM_IMMEDIATE_BUDGET,
  SIMULATION_LOD_VISIBLE_HEAVY_INTERVAL_MS,
  SIMULATION_LOD_NEAR_TOKEN_RADIUS_SQUARED,
  SIMULATION_LOD_NEAR_TOKEN_RADIUS_SCREEN_PX
} from "./viewportStateConstants.js";

import {
  resolveRenderLodCanvasContext,
  transformWorldPointToScreen,
  resolveCritterProjectedExtentPx
} from "./viewportCameraGeometry.js";

import {
  normaliseRenderLodTimestamp
} from "./viewportAdaptiveBudget.js";

import {
  isClientDensitySuppressed
} from "./clientPopulationPolicy.js";

import {
  resolveRenderLodPriority
} from "./viewportRenderCohort.js";

/**
 * Resolve the generic behaviour cadence selected for one critter.
 *
 * Direct tests and transitional callers that have not yet passed through the
 * viewport scheduler retain the previous fail-open behaviour: render-visible
 * critters are immediate and hidden critters are background.
 *
 * @param {object|null} critter - Runtime critter state.
 * @returns {Readonly<{tier:string,intervalMs:number|null}>} Simulation schedule.
 */
export function resolveCritterSimulationSchedule(
  critter
) {
  const storedSchedule =
    critter &&
    typeof critter ===
      "object"
      ? simulationScheduleByCritter.get(
          critter
        )
      : null;

  if (storedSchedule) {
    return storedSchedule;
  }

  return isCritterEligibleForVisibleSimulation(
    critter
  )
    ? IMMEDIATE_SIMULATION_SCHEDULE
    : BACKGROUND_SIMULATION_SCHEDULE;
}

/**
 * Refresh behaviour-only simulation tiers for the current viewport.
 *
 * Rendering remains independent: every render-active critter can continue to
 * be drawn while only a bounded stable subset receives 30 Hz behaviour. The
 * remaining visible candidates use a pressure-dependent 5-10 Hz cadence and
 * critters outside the render-visible set keep the existing 2 Hz background
 * cadence in behaviourStep.js.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object[]} usableCritters - Usable critters from the viewport pass.
 * @param {number|null} currentTime - Current frame timestamp.
 */
export function refreshCritterSimulationLodStates(
  runtime,
  usableCritters,
  currentTime
) {
  const candidates =
    usableCritters.filter(
      isCritterEligibleForVisibleSimulation
    );

  const canvasContext =
    resolveRenderLodCanvasContext();

  if (!canvasContext) {
    applySimulationSchedules({
      runtime,
      usableCritters,
      candidates,
      immediate:
        new Set(
          candidates
        ),
      immediateBudget:
        candidates.length,
      visibleIntervalMs:
        SIMULATION_LOD_VISIBLE_LIGHT_INTERVAL_MS,
      selectionReused:
        false
    });

    simulationLodSelectionStateByRuntime.delete(
      runtime
    );

    return;
  }

  const immediateBudget =
    resolveSimulationLodImmediateBudget(
      canvasContext
    );

  if (
    candidates.length <=
      immediateBudget
  ) {
    applySimulationSchedules({
      runtime,
      usableCritters,
      candidates,
      immediate:
        new Set(
          candidates
        ),
      immediateBudget,
      visibleIntervalMs:
        SIMULATION_LOD_VISIBLE_LIGHT_INTERVAL_MS,
      selectionReused:
        false
    });

    simulationLodSelectionStateByRuntime.delete(
      runtime
    );

    return;
  }

  const now =
    normaliseRenderLodTimestamp(
      currentTime
    );

  const visibleIntervalMs =
    resolveVisibleSimulationIntervalMs({
      candidateCount:
        candidates.length,
      immediateBudget
    });

  const previousState =
    simulationLodSelectionStateByRuntime.get(
      runtime
    ) ??
    null;

  const canReuseSelection =
    previousState &&
    previousState.immediateBudget ===
      immediateBudget &&
    previousState.visibleIntervalMs ===
      visibleIntervalMs &&
    now <
      previousState.nextRefreshAt;

  const immediate =
    canReuseSelection
      ? previousState.immediate
      : selectImmediateSimulationCritters({
          candidates,
          canvasContext,
          immediateBudget,
          previousImmediate:
            previousState?.immediate ??
            null
        });

  if (!canReuseSelection) {
    simulationLodSelectionStateByRuntime.set(
      runtime,
      Object.freeze({
        immediateBudget,
        visibleIntervalMs,
        nextRefreshAt:
          now +
          SIMULATION_LOD_REFRESH_INTERVAL_MS,
        immediate
      })
    );
  }

  applySimulationSchedules({
    runtime,
    usableCritters,
    candidates,
    immediate,
    immediateBudget,
    visibleIntervalMs,
    selectionReused:
      Boolean(
        canReuseSelection
      )
  });
}

/** @returns {boolean} True when the critter is currently render-visible. */
function isCritterEligibleForVisibleSimulation(
  critter
) {
  return Boolean(
    !isClientDensitySuppressed(critter) &&
    critter?.viewportVisible ===
      true &&
    critter?.renderLodVisible !==
      false &&
    critter?.visibleByLevel !==
      false &&
    critter?.visibleByVision !==
      false &&
    critter?.populationSimulationForeground !==
      false
  );
}

/**
 * Apply immediate, visible-background, and background schedules.
 *
 * @param {object} options - Scheduling values.
 */
function applySimulationSchedules({
  runtime,
  usableCritters,
  candidates,
  immediate,
  immediateBudget,
  visibleIntervalMs,
  selectionReused
}) {
  const visibleSchedule =
    resolveVisibleSimulationSchedule(
      visibleIntervalMs
    );

  const candidateSet =
    new Set(
      candidates
    );

  let immediateCount =
    0;

  let visibleBackgroundCount =
    0;

  let backgroundCount =
    0;

  for (const critter of usableCritters) {
    let schedule =
      BACKGROUND_SIMULATION_SCHEDULE;

    if (candidateSet.has(critter)) {
      if (immediate.has(critter)) {
        schedule =
          IMMEDIATE_SIMULATION_SCHEDULE;

        immediateCount +=
          1;
      } else {
        schedule =
          visibleSchedule;

        visibleBackgroundCount +=
          1;
      }
    } else {
      backgroundCount +=
        1;
    }

    if (
      simulationScheduleByCritter.get(
        critter
      ) !==
        schedule
    ) {
      simulationScheduleByCritter.set(
        critter,
        schedule
      );
    }
  }

  storeRuntimeSimulationLodState(
    runtime,
    {
      active:
        visibleBackgroundCount >
        0,
      candidateCount:
        candidates.length,
      immediateCount,
      visibleBackgroundCount,
      backgroundCount,
      immediateBudget,
      visibleIntervalMs,
      selectionReused
    }
  );
}

/** @returns {Readonly<object>} Shared visible-background schedule. */
function resolveVisibleSimulationSchedule(
  intervalMs
) {
  const safeIntervalMs =
    Math.max(
      1,
      Math.round(
        Number(
          intervalMs
        ) ||
        SIMULATION_LOD_VISIBLE_MEDIUM_INTERVAL_MS
      )
    );

  const existing =
    visibleSimulationScheduleByInterval.get(
      safeIntervalMs
    );

  if (existing) {
    return existing;
  }

  const schedule =
    Object.freeze({
      tier:
        "visible-background",
      intervalMs:
        safeIntervalMs
    });

  visibleSimulationScheduleByInterval.set(
    safeIntervalMs,
    schedule
  );

  return schedule;
}

/** @returns {number} Screen-area-scaled full-rate behaviour budget. */
function resolveSimulationLodImmediateBudget(
  canvasContext
) {
  const screenArea =
    canvasContext.screenWidth *
    canvasContext.screenHeight;

  const areaMultiplier =
    screenArea /
    SIMULATION_LOD_REFERENCE_SCREEN_AREA_PX;

  const areaScaledBudget =
    Math.round(
      SIMULATION_LOD_REFERENCE_IMMEDIATE_BUDGET *
      areaMultiplier
    );

  return Math.max(
    SIMULATION_LOD_MINIMUM_IMMEDIATE_BUDGET,
    Math.min(
      SIMULATION_LOD_MAXIMUM_IMMEDIATE_BUDGET,
      areaScaledBudget
    )
  );
}

/**
 * Resolve visible-background cadence from viewport pressure.
 *
 * Sparse overflow remains close to foreground cadence. Large overview scenes
 * fall to 5 Hz, matching the fact that each critter occupies very little
 * screen space while preventing camera zoom from multiplying 30 Hz behaviour.
 *
 * @returns {number} Update interval in milliseconds.
 */
function resolveVisibleSimulationIntervalMs({
  candidateCount,
  immediateBudget
}) {
  const pressure =
    candidateCount /
    Math.max(
      1,
      immediateBudget
    );

  if (pressure <= 2) {
    return SIMULATION_LOD_VISIBLE_LIGHT_INTERVAL_MS;
  }

  if (pressure <= 4) {
    return SIMULATION_LOD_VISIBLE_MEDIUM_INTERVAL_MS;
  }

  return SIMULATION_LOD_VISIBLE_HEAVY_INTERVAL_MS;
}

/**
 * Select the stable full-rate subset for one overview viewport.
 *
 * Critters near a controlled token win first, then the previous selection is
 * retained where possible, then larger projected sprites, and finally a stable
 * deterministic priority. Non-selected candidates remain visible and continue
 * behaviour on the visible-background cadence.
 *
 * @returns {Set<object>} Immediate-simulation critters.
 */
function selectImmediateSimulationCritters({
  candidates,
  canvasContext,
  immediateBudget,
  previousImmediate = null
}) {
  const previousSet =
    previousImmediate instanceof Set
      ? previousImmediate
      : new Set();

  const tokenScreenPoints =
    resolveControlledTokenScreenPoints(
      canvasContext.stageTransform
    );

  const entries =
    candidates.map(
      critter => {
        const screenPoint =
          transformWorldPointToScreen(
            canvasContext.stageTransform,
            critter.x,
            critter.y
          );

        const tokenDistanceSquared =
          resolveNearestTokenDistanceSquared(
            screenPoint,
            tokenScreenPoints
          );

        return {
          critter,
          nearControlledToken:
            tokenDistanceSquared <=
            SIMULATION_LOD_NEAR_TOKEN_RADIUS_SQUARED,
          tokenDistanceSquared,
          previouslyImmediate:
            previousSet.has(
              critter
            ),
          projectedExtentPx:
            resolveCritterProjectedExtentPx(
              critter,
              canvasContext.stageTransform
            ),
          priority:
            resolveRenderLodPriority(
              critter
            )
        };
      }
    )
      .sort(
        compareSimulationLodEntries
      );

  return new Set(
    entries
      .slice(
        0,
        immediateBudget
      )
      .map(
        entry =>
          entry.critter
      )
  );
}

/** @returns {number} Sort order for immediate simulation priority. */
function compareSimulationLodEntries(
  first,
  second
) {
  if (
    first.nearControlledToken !==
      second.nearControlledToken
  ) {
    return first.nearControlledToken
      ? -1
      : 1;
  }

  if (
    first.nearControlledToken &&
    first.tokenDistanceSquared !==
      second.tokenDistanceSquared
  ) {
    return first.tokenDistanceSquared -
      second.tokenDistanceSquared;
  }

  if (
    first.previouslyImmediate !==
      second.previouslyImmediate
  ) {
    return first.previouslyImmediate
      ? -1
      : 1;
  }

  if (
    first.projectedExtentPx !==
      second.projectedExtentPx
  ) {
    return second.projectedExtentPx -
      first.projectedExtentPx;
  }

  return first.priority -
    second.priority;
}

/** @returns {object[]} Controlled token centres in screen coordinates. */
function resolveControlledTokenScreenPoints(
  stageTransform
) {
  const controlledTokens =
    Array.isArray(
      globalThis.canvas?.tokens?.controlled
    )
      ? globalThis.canvas.tokens.controlled
      : [];

  const points =
    [];

  for (const token of controlledTokens) {
    const centerX =
      Number(
        token?.center?.x ??
        token?.x
      );

    const centerY =
      Number(
        token?.center?.y ??
        token?.y
      );

    const point =
      transformWorldPointToScreen(
        stageTransform,
        centerX,
        centerY
      );

    if (point) {
      points.push(
        point
      );
    }
  }

  return points;
}

/** @returns {number} Nearest squared screen distance, or infinity. */
function resolveNearestTokenDistanceSquared(
  screenPoint,
  tokenScreenPoints
) {
  if (
    !screenPoint ||
    tokenScreenPoints.length ===
      0
  ) {
    return Number.POSITIVE_INFINITY;
  }

  let nearest =
    Number.POSITIVE_INFINITY;

  for (const tokenPoint of tokenScreenPoints) {
    const deltaX =
      screenPoint.x -
      tokenPoint.x;

    const deltaY =
      screenPoint.y -
      tokenPoint.y;

    nearest =
      Math.min(
        nearest,
        deltaX *
          deltaX +
        deltaY *
          deltaY
      );
  }

  return nearest;
}

/** Store compact runtime diagnostics only when values changed. */
function storeRuntimeSimulationLodState(
  runtime,
  state
) {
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
        "simulationLodState"
      )
    )
  ) {
    return;
  }

  const nextState = {
    active:
      state.active ===
        true,
    candidateCount:
      Math.max(
        0,
        Number(
          state.candidateCount
        ) ||
        0
      ),
    immediateCount:
      Math.max(
        0,
        Number(
          state.immediateCount
        ) ||
        0
      ),
    visibleBackgroundCount:
      Math.max(
        0,
        Number(
          state.visibleBackgroundCount
        ) ||
        0
      ),
    backgroundCount:
      Math.max(
        0,
        Number(
          state.backgroundCount
        ) ||
        0
      ),
    immediateBudget:
      Math.max(
        0,
        Number(
          state.immediateBudget
        ) ||
        0
      ),
    visibleIntervalMs:
      Math.max(
        0,
        Number(
          state.visibleIntervalMs
        ) ||
        0
      ),
    visibleFps:
      state.visibleIntervalMs >
        0
        ? 1000 /
          state.visibleIntervalMs
        : 0,
    refreshIntervalMs:
      SIMULATION_LOD_REFRESH_INTERVAL_MS,
    nearTokenRadiusScreenPx:
      SIMULATION_LOD_NEAR_TOKEN_RADIUS_SCREEN_PX,
    selectionReused:
      state.selectionReused ===
        true
  };

  const previousState =
    runtime.simulationLodState;

  if (
    previousState &&
    Object.keys(
      nextState
    ).every(
      key =>
        previousState[key] ===
          nextState[key]
    )
  ) {
    return;
  }

  runtime.simulationLodState =
    Object.freeze(
      nextState
    );
}
