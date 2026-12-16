// Purpose: Maintain stable overview render cohorts, camera epochs, priorities and reveal membership.

import {
  isCanvasVisionUnrestrictedForCurrentUser,
  resolveActiveViewedLevel
} from "../../foundry/foundryCompatibility.js";

import {
  getMaximumGmOverviewCritterCount,
  getPopulationPerformanceMode
} from "../../config/moduleSettings.js";

import {
  EMPTY_RENDER_LOD_COHORT_IDS,
  RENDER_LOD_INITIAL_PER_CELL_SELECTION,
  RENDER_LOD_SCREEN_CELL_SIZE_PX,
  RENDER_LOD_ADAPTIVE_MINIMUM_SCALE,
  RENDER_LOD_REFRESH_INTERVAL_MS,
  VIEWPORT_ADMISSION_MARGIN_SCREEN_PX,
  VIEWPORT_RETENTION_MARGIN_SCREEN_PX
} from "./viewportStateConstants.js";

import {
  resolveRenderLodCanvasContext,
  resolveViewportCameraSnapshot,
  transformWorldPointToScreen,
  hasMajorViewportCameraChange
} from "./viewportCameraGeometry.js";

import {
  resolveRenderLodBudgetState,
  normaliseNonNegativeFiniteNumber
} from "./viewportAdaptiveBudget.js";

import {
  renderLodSelectionStateByRuntime,
  renderLodPendingRevealByRuntime,
  runtimeCritterEpochSnapshotByRuntime,
  renderLodPriorityByCritter
} from "./viewportStateCaches.js";

import {
  isUsableCritter
} from "./validation.js";

/**
 * Apply stable screen-space render LOD to viewport candidates.
 *
 * LOD state is transition-only: unchanged selected and hidden critters retain
 * their existing boolean without redundant per-frame writes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object[]} usableCritters - Usable critters from the viewport pass.
 */
export function refreshCritterRenderLodStates(
  runtime,
  usableCritters,
  currentTime
) {
  const unrestricted =
    isCanvasVisionUnrestrictedForCurrentUser();

  const candidates =
    [];

  for (const critter of usableCritters) {
    if (
      critter.viewportVisible ===
        true &&
      critter.visibleByLevel !==
        false
    ) {
      candidates.push(
        critter
      );
    }
  }

  // Zero explicitly bypasses both the cohort ceiling and screen-density /
  // adaptive render budgets. Viewport, level, vision and simulation scheduling
  // remain in force, so this is also a useful uncapped rendering comparison.
  if (!unrestricted || getMaximumGmOverviewCritterCount() === 0) {
    clearRenderLodCohortState(
      runtime
    );

    applyUniformRenderLodVisibility(
      usableCritters,
      true
    );

    storeRuntimeRenderLodState(
      runtime,
      {
        active:
          false,
        candidateCount:
          candidates.length,
        renderedCount:
          candidates.length,
        configuredMaximum:
          getMaximumGmOverviewCritterCount(),
        budget:
          candidates.length,
        baseBudget:
          candidates.length,
        adaptiveEligible:
          false,
        selectionReused:
          false,
        selectedCohortCount:
          0,
        activeSelectedCount:
          candidates.length,
        inactiveSelectedCount:
          0,
        cohortEpoch:
          0,
        cohortRebuilt:
          false,
        cohortRebuildReason:
          null,
        cohortTrimmed:
          false,
        cohortPrunedCount:
          0,
        replacementPromotionCount:
          0,
        cohortIds:
          EMPTY_RENDER_LOD_COHORT_IDS
      }
    );

    return;
  }

  const canvasContext =
    resolveRenderLodCanvasContext();

  if (!canvasContext) {
    clearRenderLodCohortState(
      runtime
    );

    applyUniformRenderLodVisibility(
      usableCritters,
      true
    );

    storeRuntimeRenderLodState(
      runtime,
      {
        active:
          false,
        candidateCount:
          candidates.length,
        renderedCount:
          candidates.length,
        configuredMaximum:
          getMaximumGmOverviewCritterCount(),
        budget:
          candidates.length,
        baseBudget:
          candidates.length,
        adaptiveEligible:
          false,
        selectionReused:
          false,
        selectedCohortCount:
          0,
        activeSelectedCount:
          candidates.length,
        inactiveSelectedCount:
          0,
        cohortEpoch:
          0,
        cohortRebuilt:
          false,
        cohortRebuildReason:
          null,
        cohortTrimmed:
          false,
        cohortPrunedCount:
          0,
        replacementPromotionCount:
          0,
        cohortIds:
          EMPTY_RENDER_LOD_COHORT_IDS
      }
    );

    return;
  }

  const budgetState =
    resolveRenderLodBudgetState(
      canvasContext,
      runtime
    );

  const budget =
    budgetState.budget;

  const previousState =
    renderLodSelectionStateByRuntime.get(
      runtime
    ) ??
    null;

  const cameraSnapshot =
    resolveViewportCameraSnapshot();

  const sceneId =
    resolveRenderLodSceneEpochId(
      runtime
    );

  const levelSignature =
    resolveRenderLodLevelEpochSignature(
      runtime
    );

  const runtimeCritterSnapshot =
    createRuntimeCritterEpochSnapshot(
      runtime
    );

  const cohortRebuildReason =
    resolveRenderLodCohortRebuildReason({
      previousState,
      cameraSnapshot,
      sceneId,
      levelSignature,
      runtimeCritterSnapshot
    });

  let selected;
  let cohortEpoch;
  let cohortRebuilt =
    false;
  let cohortTrimmed =
    false;
  let cohortPrunedCount =
    0;
  let selectionReused =
    false;

  if (cohortRebuildReason) {
    selected =
      selectRenderLodCritters({
        candidates,
        canvasContext,
        budget
      });

    cohortEpoch =
      Math.max(
        0,
        Number(
          previousState?.cohortEpoch
        ) ||
        0
      ) +
      1;

    cohortRebuilt =
      true;

    clearDepartedRenderLodCohortMembers({
      previousSelected:
        previousState?.selected ??
        null,
      selected
    });

    storePendingRenderLodRevealMembers({
      runtime,
      selected,
      previousSelected:
        previousState?.selected ??
        null
    });
  } else {
    const pruned =
      pruneRenderLodCohort({
        selected:
          previousState.selected,
        runtimeCritterSet:
          runtimeCritterSnapshot.critterSet
      });

    selected =
      pruned.selected;

    cohortPrunedCount =
      pruned.removedCount;

    const trimmed =
      trimRenderLodCohortToBudget({
        selected,
        budget
      });

    selected =
      trimmed.selected;

    cohortTrimmed =
      trimmed.removedCount >
      0;

    cohortEpoch =
      previousState.cohortEpoch;

    selectionReused =
      cohortPrunedCount ===
        0 &&
      !cohortTrimmed;

    removePendingRenderLodRevealMembers(
      runtime,
      [
        ...pruned.removed,
        ...trimmed.removed
      ]
    );
  }

  const cohortIds =
    cohortRebuilt ||
    cohortTrimmed ||
    cohortPrunedCount >
      0
      ? createRenderLodCohortIds(
          selected
        )
      : previousState.cohortIds;

  const canReuseCohortState =
    !cohortRebuilt &&
    !cohortTrimmed &&
    cohortPrunedCount ===
      0 &&
    previousState.budget ===
      budget &&
    previousState.runtimeCrittersReference ===
      runtimeCritterSnapshot.crittersReference &&
    previousState.runtimeCritterSet ===
      runtimeCritterSnapshot.critterSet;

  const nextState =
    canReuseCohortState
      ? previousState
      : Object.freeze({
          budget,
          selected,
          cohortEpoch,
          cohortIds,
          cameraSnapshot:
            cohortRebuilt
              ? cameraSnapshot
              : previousState.cameraSnapshot,
          sceneId:
            cohortRebuilt
              ? sceneId
              : previousState.sceneId,
          levelSignature:
            cohortRebuilt
              ? levelSignature
              : previousState.levelSignature,
          runtimeCrittersReference:
            runtimeCritterSnapshot.crittersReference,
          runtimeCritterSet:
            runtimeCritterSnapshot.critterSet
        });

  renderLodSelectionStateByRuntime.set(
    runtime,
    nextState
  );

  let renderedCount =
    0;

  for (const critter of usableCritters) {
    setCritterRenderLodVisibility(
      critter,
      selected.has(
        critter
      )
    );

    if (
      critter.viewportVisible ===
        true &&
      critter.visibleByLevel !==
        false &&
      selected.has(
        critter
      )
    ) {
      renderedCount +=
        1;
    }
  }

  const inactiveSelectedCount =
    Math.max(
      0,
      selected.size -
      renderedCount
    );

  storeRuntimeRenderLodState(
    runtime,
    {
      active:
        renderedCount <
        candidates.length,
      candidateCount:
        candidates.length,
      renderedCount,
      budget,
      configuredMaximum:
        budgetState.configuredMaximum,
      baseBudget:
        budgetState.baseBudget,
      adaptiveScale:
        budgetState.adaptiveScale,
      averageCostMs:
        budgetState.averageCostMs,
      averageFrameDeltaMs:
        budgetState.averageFrameDeltaMs,
      adaptiveEligible:
        getPopulationPerformanceMode() !== "high-density",
      selectionReused,
      selectedCohortCount:
        selected.size,
      activeSelectedCount:
        renderedCount,
      inactiveSelectedCount,
      cohortEpoch,
      cohortRebuilt,
      cohortRebuildReason,
      cohortTrimmed,
      cohortPrunedCount,
      replacementPromotionCount:
        0,
      cohortIds
    }
  );
}

/** Apply one uniform LOD value using equality-guarded writes. */
function applyUniformRenderLodVisibility(
  critters,
  visible
) {
  for (const critter of critters) {
    setCritterRenderLodVisibility(
      critter,
      visible
    );
  }
}

/** Apply one LOD value only when it changed. */
function setCritterRenderLodVisibility(
  critter,
  visible
) {
  if (
    critter.renderLodVisible ===
      visible
  ) {
    return;
  }

  critter.renderLodVisible =
    visible;
}

/**
 * Select a spatially distributed deterministic subset.
 *
 * One or two low-hash critters are selected from each occupied screen cell
 * before remaining budget is filled globally. This prevents one dense cluster
 * from consuming the whole budget while keeping the chosen subset stable when
 * runtime array order changes.
 *
 * @param {object} options - Selection values.
 * @returns {Set<object>} Selected critter references.
 */
function selectRenderLodCritters({
  candidates,
  canvasContext,
  budget
}) {
  const selected =
    new Set();

  const cells =
    new Map();

  const unplaced =
    [];

  for (const critter of candidates) {
    if (selected.has(critter)) {
      continue;
    }
    const screenPoint =
      transformWorldPointToScreen(
        canvasContext.stageTransform,
        critter.x,
        critter.y
      );

    const entry = {
      critter,
      priority:
        resolveRenderLodPriority(
          critter
        )
    };

    if (!screenPoint) {
      unplaced.push(
        entry
      );

      continue;
    }

    const cellKey =
      resolveRenderLodCellKey(
        screenPoint
      );

    if (cellKey === null) {
      unplaced.push(
        entry
      );

      continue;
    }

    const entries =
      cells.get(
        cellKey
      ) ??
      [];

    entries.push(
      entry
    );

    cells.set(
      cellKey,
      entries
    );
  }

  const orderedCells =
    Array.from(
      cells.entries()
    )
      .map(
        (
          [
            key,
            entries
          ]
        ) => ({
          key,
          entries:
            entries.sort(
              compareRenderLodEntries
            )
        })
      )
      .sort(
        (
          first,
          second
        ) =>
          first.key.localeCompare(
            second.key
          )
      );

  for (
    let slot = 0;
    slot <
      RENDER_LOD_INITIAL_PER_CELL_SELECTION &&
    selected.size <
      budget;
    slot +=
      1
  ) {
    for (
      const cell of
      orderedCells
    ) {
      const entry =
        cell.entries[
          slot
        ];

      if (!entry) {
        continue;
      }

      selected.add(
        entry.critter
      );

      if (
        selected.size >=
          budget
      ) {
        break;
      }
    }
  }

  if (
    selected.size <
      budget
  ) {
    const remaining =
      [
        ...unplaced,
        ...orderedCells.flatMap(
          cell =>
            cell.entries
        )
      ]
        .filter(
          entry =>
            !selected.has(
              entry.critter
            )
        )
        .sort(
          compareRenderLodEntries
        );

    for (
      const entry of
      remaining
    ) {
      selected.add(
        entry.critter
      );

      if (
        selected.size >=
          budget
      ) {
        break;
      }
    }
  }

  return selected;
}

/** Clear persistent cohort and pending reveal state for one runtime. */
function clearRenderLodCohortState(
  runtime
) {
  renderLodSelectionStateByRuntime.delete(
    runtime
  );

  renderLodPendingRevealByRuntime.delete(
    runtime
  );
}

/**
 * Resolve why a persistent unrestricted-GM cohort must be rebuilt.
 *
 * Ordinary candidate changes, Scene-edge crossings, refresh intervals, and
 * temporary visibility changes are deliberately absent. The cohort remains
 * valid through those events and the active rendered count may fall below its
 * ceiling until an original member returns.
 *
 * @returns {string|null} Rebuild reason or null.
 */
function resolveRenderLodCohortRebuildReason({
  previousState,
  cameraSnapshot,
  sceneId,
  levelSignature,
  runtimeCritterSnapshot
}) {
  if (!previousState) {
    return "initial";
  }

  if (
    previousState.sceneId !==
      sceneId
  ) {
    return "scene-change";
  }

  if (
    previousState.levelSignature !==
      levelSignature
  ) {
    return "level-change";
  }

  if (
    hasRenderLodCohortCameraEpochChanged(
      previousState.cameraSnapshot,
      cameraSnapshot
    )
  ) {
    return "view-epoch-change";
  }

  if (
    hasRuntimeCritterCollectionBeenReconstructed(
      previousState,
      runtimeCritterSnapshot
    )
  ) {
    return "population-reconstruction";
  }

  return null;
}

/** @returns {boolean} True for a major change from the cohort's view anchor. */
function hasRenderLodCohortCameraEpochChanged(
  previous,
  current
) {
  if (!previous && !current) {
    return false;
  }

  if (!previous || !current) {
    return true;
  }

  return hasMajorViewportCameraChange(
    previous,
    current
  );
}

/**
 * Detect a complete runtime critter collection replacement without treating
 * array reordering, additions, or removals as a cohort epoch.
 *
 * @returns {boolean} True when a disjoint replacement collection appeared.
 */
function hasRuntimeCritterCollectionBeenReconstructed(
  previousState,
  currentSnapshot
) {
  if (
    previousState.runtimeCrittersReference ===
      currentSnapshot.crittersReference
  ) {
    return false;
  }

  const previousSet =
    previousState.runtimeCritterSet;

  const currentSet =
    currentSnapshot.critterSet;

  if (
    !(previousSet instanceof Set) ||
    previousSet.size ===
      0 ||
    currentSet.size ===
      0
  ) {
    return false;
  }

  for (const critter of currentSet) {
    if (previousSet.has(critter)) {
      return false;
    }
  }

  return true;
}

/** @returns {Readonly<object>} Current runtime collection snapshot. */
function createRuntimeCritterEpochSnapshot(
  runtime
) {
  const crittersReference =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : EMPTY_RENDER_LOD_COHORT_IDS;

  const firstCritter =
    crittersReference[0] ??
    null;

  const lastCritter =
    crittersReference[
      Math.max(
        0,
        crittersReference.length -
        1
      )
    ] ??
    null;

  const previous =
    runtimeCritterEpochSnapshotByRuntime.get(
      runtime
    ) ??
    null;

  if (
    previous &&
    previous.crittersReference ===
      crittersReference &&
    previous.critterCount ===
      crittersReference.length &&
    previous.firstCritter ===
      firstCritter &&
    previous.lastCritter ===
      lastCritter
  ) {
    return previous;
  }

  const snapshot =
    Object.freeze({
      crittersReference,
      critterCount:
        crittersReference.length,
      firstCritter,
      lastCritter,
      critterSet:
        new Set(
          crittersReference
        )
    });

  if (
    runtime &&
    typeof runtime ===
      "object"
  ) {
    runtimeCritterEpochSnapshotByRuntime.set(
      runtime,
      snapshot
    );
  }

  return snapshot;
}

/**
 * Remove references that no longer exist in the runtime or are permanently
 * unusable. Vacancies are intentionally not refilled.
 *
 * @returns {Readonly<object>} Pruned cohort and removed members.
 */
function pruneRenderLodCohort({
  selected,
  runtimeCritterSet
}) {
  const removed =
    [];

  for (const critter of selected) {
    if (
      runtimeCritterSet.has(critter) &&
      isUsableCritter(critter)
    ) {
      continue;
    }

    removed.push(
      critter
    );
  }

  if (removed.length === 0) {
    return Object.freeze({
      selected,
      removed:
        Object.freeze([]),
      removedCount:
        0
    });
  }

  const retained =
    new Set(
      selected
    );

  for (const critter of removed) {
    retained.delete(
      critter
    );

    setCritterRenderLodVisibility(
      critter,
      false
    );
  }

  return Object.freeze({
    selected:
      retained,
    removed:
      Object.freeze(
        removed
      ),
    removedCount:
      removed.length
  });
}

/**
 * Deterministically trim a cohort when its ceiling falls.
 *
 * A higher ceiling never tops the cohort up during the same epoch.
 *
 * @returns {Readonly<object>} Trimmed cohort and removed members.
 */
function trimRenderLodCohortToBudget({
  selected,
  budget
}) {
  if (
    selected.size <=
      budget
  ) {
    return Object.freeze({
      selected,
      removed:
        Object.freeze([]),
      removedCount:
        0
    });
  }

  const ordered =
    Array.from(
      selected
    )
      .map(
        critter => ({
          critter,
          priority:
            resolveRenderLodPriority(
              critter
            )
        })
      )
      .sort(
        compareRenderLodEntries
      );

  const retainedEntries =
    ordered.slice(
      0,
      budget
    );

  const removed =
    ordered.slice(
      budget
    )
      .map(
        entry =>
          entry.critter
      );

  for (const critter of removed) {
    setCritterRenderLodVisibility(
      critter,
      false
    );
  }

  return Object.freeze({
    selected:
      new Set(
        retainedEntries.map(
          entry =>
            entry.critter
        )
      ),
    removed:
      Object.freeze(
        removed
      ),
    removedCount:
      removed.length
  });
}

/** Clear LOD membership for members omitted by a genuine cohort rebuild. */
function clearDepartedRenderLodCohortMembers({
  previousSelected,
  selected
}) {
  if (!(previousSelected instanceof Set)) {
    return;
  }

  for (const critter of previousSelected) {
    if (selected.has(critter)) {
      continue;
    }

    setCritterRenderLodVisibility(
      critter,
      false
    );
  }
}

/** Store newly admitted cohort members for one-time reveal handling. */
function storePendingRenderLodRevealMembers({
  runtime,
  selected,
  previousSelected
}) {
  const pending =
    new Set();

  for (const critter of selected) {
    if (
      !(previousSelected instanceof Set) ||
      !previousSelected.has(critter)
    ) {
      pending.add(
        critter
      );
    }
  }

  if (pending.size > 0) {
    renderLodPendingRevealByRuntime.set(
      runtime,
      pending
    );
  } else {
    renderLodPendingRevealByRuntime.delete(
      runtime
    );
  }
}

/** Remove departed or trimmed members from pending reveal state. */
function removePendingRenderLodRevealMembers(
  runtime,
  removed
) {
  const pending =
    renderLodPendingRevealByRuntime.get(
      runtime
    );

  if (!pending) {
    return;
  }

  for (const critter of removed) {
    pending.delete(
      critter
    );
  }

  if (pending.size === 0) {
    renderLodPendingRevealByRuntime.delete(
      runtime
    );
  }
}

/** @returns {Readonly<string[]>} Stable diagnostic cohort identifiers. */
function createRenderLodCohortIds(
  selected
) {
  return Object.freeze(
    Array.from(
      selected
    )
      .map(
        critter =>
          String(
            critter?.id ??
            critter?.index ??
            ""
          )
      )
      .sort()
  );
}

/** @returns {string} Stable Scene identity for cohort epochs. */
function resolveRenderLodSceneEpochId(
  runtime
) {
  return String(
    globalThis.canvas?.scene?.id ??
    runtime?.scene?.id ??
    ""
  );
}

/** @returns {string} Stable active-viewed-level signature. */
function resolveRenderLodLevelEpochSignature(
  runtime
) {
  let liveViewedLevel;

  try {
    liveViewedLevel =
      resolveActiveViewedLevel(
        globalThis.canvas?.scene ??
        runtime?.scene ??
        null
      );
  } catch (_error) {
    liveViewedLevel =
      null;
  }

  const state =
    runtime?.levelAwareness ??
    null;

  const level =
    liveViewedLevel ??
    state?.activeViewedLevel ??
    null;

  const elevationBand =
    level?.elevationBand ??
    state?.activeElevationBand ??
    null;

  return [
    String(
      level?.provider ??
      state?.provider ??
      state?.levelProvider ??
      "base"
    ),
    String(
      level?.levelId ??
      level?.id ??
      "base"
    ),
    formatRenderLodEpochNumber(
      elevationBand?.bottom
    ),
    formatRenderLodEpochNumber(
      elevationBand?.top
    )
  ].join(
    "|"
  );
}

/** @returns {string} Stable finite/infinite epoch number. */
function formatRenderLodEpochNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (numericValue === Number.POSITIVE_INFINITY) {
    return "+inf";
  }

  if (numericValue === Number.NEGATIVE_INFINITY) {
    return "-inf";
  }

  return Number.isFinite(
    numericValue
  )
    ? String(
        numericValue
      )
    : "none";
}

/** @returns {string|null} Stable screen-cell key or null. */
function resolveRenderLodCellKey(
  screenPoint
) {
  const screenX =
    Number(
      screenPoint?.x
    );

  const screenY =
    Number(
      screenPoint?.y
    );

  if (
    !Number.isFinite(
      screenX
    ) ||
    !Number.isFinite(
      screenY
    )
  ) {
    return null;
  }

  const cellX =
    Math.floor(
      screenX /
      RENDER_LOD_SCREEN_CELL_SIZE_PX
    );

  const cellY =
    Math.floor(
      screenY /
      RENDER_LOD_SCREEN_CELL_SIZE_PX
    );

  return `${cellX}:${cellY}`;
}

/**
 * Resolve one stable unsigned priority for LOD selection.
 *
 * @param {object} critter - Mutable critter state.
 * @returns {number} Unsigned 32-bit priority.
 */
export function resolveRenderLodPriority(
  critter
) {
  const cached =
    renderLodPriorityByCritter.get(
      critter
    );

  if (
    Number.isInteger(
      cached
    )
  ) {
    return cached;
  }

  const text =
    [
      critter?.populationId ??
        critter?.populationEntryId ??
        "",
      critter?.id ??
        critter?.index ??
        ""
    ].join(
      ":"
    );

  let hash =
    2166136261;

  for (
    let index = 0;
    index <
      text.length;
    index +=
      1
  ) {
    hash ^=
      text.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  const priority =
    hash >>>
    0;

  renderLodPriorityByCritter.set(
    critter,
    priority
  );

  return priority;
}

/** @returns {number} Sort order for deterministic LOD candidates. */
function compareRenderLodEntries(
  first,
  second
) {
  if (
    first.priority !==
      second.priority
  ) {
    return first.priority -
      second.priority;
  }

  return String(
    first.critter?.id ??
    ""
  ).localeCompare(
    String(
      second.critter?.id ??
      ""
    )
  );
}

/**
 * Store cheap diagnostics for console/runtime inspection.
 *
 * The object is replaced only when a diagnostic value changed, avoiding one
 * frozen allocation on every render frame while a selection is reused.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object} state - LOD state.
 */
function storeRuntimeRenderLodState(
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
        "renderLodState"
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
    renderedCount:
      Math.max(
        0,
        Number(
          state.renderedCount
        ) ||
        0
      ),
    budget:
      Math.max(
        0,
        Number(
          state.budget
        ) ||
        0
      ),
    configuredMaximum:
      Math.max(
        0,
        Number(
          state.configuredMaximum ??
          state.baseBudget ??
          state.budget
        ) ||
        0
      ),
    baseBudget:
      Math.max(
        0,
        Number(
          state.baseBudget ??
          state.budget
        ) ||
        0
      ),
    adaptiveScale:
      Math.max(
        RENDER_LOD_ADAPTIVE_MINIMUM_SCALE,
        Math.min(
          1,
          Number(
            state.adaptiveScale
          ) ||
          1
        )
      ),
    averageCostMs:
      normaliseNonNegativeFiniteNumber(
        state.averageCostMs
      ),
    averageFrameDeltaMs:
      normaliseNonNegativeFiniteNumber(
        state.averageFrameDeltaMs
      ),
    adaptiveEligible:
      state.adaptiveEligible ===
        true,
    cellSizeScreenPx:
      RENDER_LOD_SCREEN_CELL_SIZE_PX,
    refreshIntervalMs:
      RENDER_LOD_REFRESH_INTERVAL_MS,
    viewportAdmissionMarginScreenPx:
      VIEWPORT_ADMISSION_MARGIN_SCREEN_PX,
    viewportRetentionMarginScreenPx:
      VIEWPORT_RETENTION_MARGIN_SCREEN_PX,
    selectionReused:
      state.selectionReused ===
        true,
    selectedCohortCount:
      Math.max(
        0,
        Number(
          state.selectedCohortCount
        ) ||
        0
      ),
    activeSelectedCount:
      Math.max(
        0,
        Number(
          state.activeSelectedCount ??
          state.renderedCount
        ) ||
        0
      ),
    inactiveSelectedCount:
      Math.max(
        0,
        Number(
          state.inactiveSelectedCount
        ) ||
        0
      ),
    cohortEpoch:
      Math.max(
        0,
        Number(
          state.cohortEpoch
        ) ||
        0
      ),
    cohortRebuilt:
      state.cohortRebuilt ===
        true,
    cohortRebuildReason:
      typeof state.cohortRebuildReason ===
        "string"
        ? state.cohortRebuildReason
        : null,
    cohortTrimmed:
      state.cohortTrimmed ===
        true,
    cohortPrunedCount:
      Math.max(
        0,
        Number(
          state.cohortPrunedCount
        ) ||
        0
      ),
    replacementPromotionCount:
      Math.max(
        0,
        Number(
          state.replacementPromotionCount
        ) ||
        0
      ),
    cohortIds:
      Array.isArray(
        state.cohortIds
      )
        ? state.cohortIds
        : EMPTY_RENDER_LOD_COHORT_IDS
  };

  const previousState =
    runtime.renderLodState;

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

  runtime.renderLodState =
    Object.freeze(
      nextState
    );
}
