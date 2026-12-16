// scripts/debug/debugOverlaySummaryStatus.js

import {
  normaliseOptionalString
} from "./debugOverlayValueUtils.js";

const DEBUG_OVERLAY_STATUS_LEVELS =
  Object.freeze({
    OK:
      "ok",

    INFO:
      "info",

    WARNING:
      "warning",

    CRITICAL:
      "critical"
  });

const DEBUG_OVERLAY_STATUS_ROW_LIMIT =
  6;

/**
 * Create the high-priority GM status summary shown at the top of the overlay.
 *
 * @param {object} snapshot - Debug draw snapshot.
 * @param {object} critterSummary - Critter diagnostic summary.
 * @param {object} populationSummary - Population diagnostic summary.
 * @returns {Readonly<object>} Status summary.
 */
export function createDebugOverlayStatusSummary(
  snapshot,
  critterSummary,
  populationSummary
) {
  const rows =
    [];
  const wallPolicy =
    normaliseOptionalString(
      snapshot?.wallPolicy
    );
  if (
    populationSummary.requestedPopulation >
      0 &&
    critterSummary.renderedCount ===
      0
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.CRITICAL,
      `No rendered critters (${populationSummary.requestedPopulationLabel} requested)`
    );
  }

  if (
    critterSummary.renderedCount >
      0 &&
    critterSummary.livingCount ===
      0
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.CRITICAL,
      "No living critters"
    );
  }

  if (
    populationSummary.capApplied ===
      true
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.WARNING,
      `Population capped at ${critterSummary.renderedCount}/${populationSummary.requestedPopulationLabel}`
    );
  }

  const timeSensitivitySummary =
    critterSummary.timeSensitivitySummary;

  if (
    timeSensitivitySummary?.dormantCount >
      0
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.INFO,
      timeSensitivitySummary.activeCount >
        0
        ? `${timeSensitivitySummary.dormantCount} critter${timeSensitivitySummary.dormantCount === 1 ? "" : "s"} dormant by time activity (${timeSensitivitySummary.activeCount} active)`
        : `All ${timeSensitivitySummary.dormantCount} critter${timeSensitivitySummary.dormantCount === 1 ? "" : "s"} dormant by time activity`
    );
  }

  if (
    critterSummary.levelHiddenCount >
      0 &&
    critterSummary.levelVisibleCount ===
      0
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.WARNING,
      "All critters hidden by viewed level"
    );
  } else if (
    critterSummary.levelHiddenCount >
      0
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.INFO,
      `${critterSummary.levelHiddenCount} critter${critterSummary.levelHiddenCount === 1 ? "" : "s"} hidden by viewed level`
    );
  }

  if (
    wallPolicy &&
    wallPolicy !==
      "ignore" &&
    snapshot.blockingWallSegments.length ===
      0
  ) {
    addStatusRow(
      rows,
      DEBUG_OVERLAY_STATUS_LEVELS.INFO,
      "Wall policy is active but no blocking wall segments were found"
    );
  }

  const visibleRows =
    rows.slice(
      0,
      DEBUG_OVERLAY_STATUS_ROW_LIMIT
    );

  return Object.freeze({
    level:
      resolveWorstStatusLevel(
        visibleRows
      ),

    label:
      createStatusLabel(
        visibleRows
      ),

    rows:
      Object.freeze(
        visibleRows
      ),

    hiddenRowCount:
      Math.max(
        0,
        rows.length -
          visibleRows.length
      )
  });
}

/**
 * Add one status row.
 *
 * @param {object[]} rows - Mutable rows.
 * @param {string} level - Severity level.
 * @param {string} message - Status message.
 */
function addStatusRow(
  rows,
  level,
  message
) {
  rows.push(
    Object.freeze({
      level,
      message
    })
  );
}

/**
 * Resolve the worst severity in a status row collection.
 *
 * @param {readonly object[]} rows - Status rows.
 * @returns {string} Worst level.
 */
function resolveWorstStatusLevel(
  rows
) {
  if (
    rows.some(
      (row) =>
        row.level ===
          DEBUG_OVERLAY_STATUS_LEVELS.CRITICAL
    )
  ) {
    return DEBUG_OVERLAY_STATUS_LEVELS.CRITICAL;
  }

  if (
    rows.some(
      (row) =>
        row.level ===
          DEBUG_OVERLAY_STATUS_LEVELS.WARNING
    )
  ) {
    return DEBUG_OVERLAY_STATUS_LEVELS.WARNING;
  }

  if (
    rows.some(
      (row) =>
        row.level ===
          DEBUG_OVERLAY_STATUS_LEVELS.INFO
    )
  ) {
    return DEBUG_OVERLAY_STATUS_LEVELS.INFO;
  }

  return DEBUG_OVERLAY_STATUS_LEVELS.OK;
}

/**
 * Create the display label for a status row collection.
 *
 * @param {readonly object[]} rows - Status rows.
 * @returns {string} Status label.
 */
function createStatusLabel(
  rows
) {
  const level =
    resolveWorstStatusLevel(
      rows
    );

  switch (
    level
  ) {
    case DEBUG_OVERLAY_STATUS_LEVELS.CRITICAL:
      return "Critical";

    case DEBUG_OVERLAY_STATUS_LEVELS.WARNING:
      return "Warning";

    case DEBUG_OVERLAY_STATUS_LEVELS.INFO:
      return "Notice";

    default:
      return "OK";
  }
}
