// scripts/debug/debugOverlaySummaryLabel.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  createEmptyCritterDebugSummary
} from "./debugOverlayCritterDiagnostics.js";

import {
  createEmptyPopulationDebugSummary
} from "./debugOverlayPopulationDiagnostics.js";

import {
  createDebugOverlayStatusSummary
} from "./debugOverlaySummaryStatus.js";

import {
  formatDurationMs,
  normaliseOptionalString,
  resolveNonNegativeInteger,
  resolveNullableFiniteNumber,
  resolveNullableNonNegativeInteger
} from "./debugOverlayValueUtils.js";

export const DEBUG_OVERLAY_SUMMARY_MODES =
  Object.freeze({
    COMPACT:
      "compact",

    DETAIL:
      "detail"
  });

const DETAIL_SUMMARY_LINE_LIMIT =
  42;

const COMPACT_SUMMARY_LINE_LIMIT =
  22;

/**
 * Create the GM-facing debug overlay summary label.
 *
 * @param {object} snapshot - Debug draw snapshot.
 * @param {object} [options={}] - Summary options.
 * @param {string} [options.mode] - compact or detail.
 * @returns {string} Multiline label text.
 */
export function createDebugOverlaySummaryLabel(
  snapshot,
  options = {}
) {
  const critterSummary =
    snapshot.critterSummary ??
    createEmptyCritterDebugSummary();

  const populationSummary =
    snapshot.populationSummary ??
    createEmptyPopulationDebugSummary(
      critterSummary
    );

  const mode =
    resolveDebugOverlaySummaryMode(
      options.mode ??
      snapshot.summaryMode ??
      snapshot.debugOverlaySummaryMode
    );

  if (
    mode ===
      DEBUG_OVERLAY_SUMMARY_MODES.COMPACT
  ) {
    return createCompactDebugOverlaySummaryLabel(
      snapshot,
      critterSummary,
      populationSummary
    );
  }

  return createDetailDebugOverlaySummaryLabel(
    snapshot,
    critterSummary,
    populationSummary
  );
}

/**
 * Create a detailed debug overlay summary.
 *
 * @param {object} snapshot - Debug draw snapshot.
 * @param {object} critterSummary - Critter summary.
 * @param {object} populationSummary - Population summary.
 * @returns {string} Multiline label text.
 */
function createDetailDebugOverlaySummaryLabel(
  snapshot,
  critterSummary,
  populationSummary
) {
  const lines = [
    `${MODULE_TITLE} Debug`
  ];

  const statusSummary =
    createDebugOverlayStatusSummary(
      snapshot,
      critterSummary,
      populationSummary
    );

  appendDebugSummarySection(
    lines,
    `Status: ${statusSummary.label}`,
    [
      ...statusSummary.rows.map(
        formatStatusRow
      ),
      statusSummary.hiddenRowCount >
        0
        ? `... ${statusSummary.hiddenRowCount} more status row${statusSummary.hiddenRowCount === 1 ? "" : "s"}`
        : null
    ],
    {
      allowEmpty:
        true
    }
  );

  appendDebugSummarySectionsWithBudget(
    lines,
    createDetailSummarySections(
      snapshot,
      critterSummary,
      populationSummary
    ),
    DETAIL_SUMMARY_LINE_LIMIT
  );

  return lines.filter(
    Boolean
  ).join(
    "\n"
  );
}

/**
 * Create a compact debug overlay summary.
 *
 * @param {object} snapshot - Debug draw snapshot.
 * @param {object} critterSummary - Critter summary.
 * @param {object} populationSummary - Population summary.
 * @returns {string} Multiline label text.
 */
function createCompactDebugOverlaySummaryLabel(
  snapshot,
  critterSummary,
  populationSummary
) {
  const statusSummary =
    createDebugOverlayStatusSummary(
      snapshot,
      critterSummary,
      populationSummary
    );

  const lines = [
    `${MODULE_TITLE} Debug`,
    `Status: ${statusSummary.label}`
  ];

  for (
    const statusRow of
    statusSummary.rows.slice(
      0,
      3
    )
  ) {
    lines.push(
      formatStatusRow(
        statusRow
      )
    );
  }

  const renderedTypeRows =
    createRenderedTypeRows(
      critterSummary
    );

  appendDebugSummarySectionsWithBudget(
    lines,
    [
      {
        label:
          "Population",
        priority:
          1,
        lines:
          [
            `Critters: ${critterSummary.renderedCount}/${critterSummary.requestedCount}`,
            `Living: ${critterSummary.livingCount}`,
            critterSummary.timeSensitivitySummary?.dormantCount >
              0
              ? `Dormant: ${critterSummary.timeSensitivitySummary.dormantCount}`
              : null,
            critterSummary.levelHiddenCount >
              0
              ? `Hidden by level: ${critterSummary.levelHiddenCount}`
              : null
          ]
      },
      {
        label:
          "Active Selection",
        priority:
          1,
        lines:
          [
            `Type: ${critterSummary.activeTypeLabel}`,
            `Preset: ${critterSummary.activePresetLabel}`
          ]
      },
      {
        label:
          "Rendered Types",
        priority:
          1,
        lines:
          renderedTypeRows
      },
      {
        label:
          "Scene",
        priority:
          2,
        lines:
          [
            `Viewed level: ${snapshot.levelSummary.activeViewedLevelLabel}`,
            `Walls: ${snapshot.blockingWallSegments.length} blocking`,
            `Trails: ${snapshot.trails.length}`,
            `Food: ${critterSummary.foodInterestedCount} interested / ${critterSummary.foodFeedingCount} feeding`
          ]
      }
    ],
    COMPACT_SUMMARY_LINE_LIMIT
  );

  return lines.filter(
    Boolean
  ).join(
    "\n"
  );
}

/**
 * Create the detailed summary sections.
 *
 * @param {object} snapshot - Debug draw snapshot.
 * @param {object} critterSummary - Critter summary.
 * @param {object} populationSummary - Population summary.
 * @returns {object[]} Section definitions.
 */
function createDetailSummarySections(
  snapshot,
  critterSummary,
  populationSummary
) {
  return [
    {
      label:
        "Population",
      priority:
        1,
      lines:
        [
          `Critters: ${critterSummary.renderedCount} rendered / ${critterSummary.requestedCount} requested`,
          `Density request: ${populationSummary.requestedPopulationLabel} at ${populationSummary.sceneAreaLabel}`,
          `Density basis: ${populationSummary.densityBasisLabel}`,
          `Population caps: local ${populationSummary.clientMaximumLabel} / type ${populationSummary.typeMaximumLabel}${populationSummary.capApplied ? " (cap applied)" : ""}`
        ]
    },
    {
      label:
        "Critters",
      priority:
        1,
      lines:
        [
          `Living: ${critterSummary.livingCount}`,
          ...createTimeSensitivityRows(
            critterSummary.timeSensitivitySummary
          ),
          `Level visibility: ${critterSummary.levelVisibleCount} visible / ${critterSummary.levelHiddenCount} hidden`,
          `Food interest: ${critterSummary.foodInterestedCount} interested / ${critterSummary.foodFeedingCount} feeding`
        ]
    },
    {
      label:
        "Active Selection",
      priority:
        1,
      lines:
        [
          `Type: ${critterSummary.activeTypeLabel}`,
          `Preset: ${critterSummary.activePresetLabel}`
        ]
    },
    {
      label:
        "Rendered Types",
      priority:
        1,
      lines:
        createRenderedTypeRows(
          critterSummary
        )
    },
    {
      label:
        "Behavior",
      priority:
        2,
      lines:
        createBehaviorRows(
          critterSummary
        )
    },
    {
      label:
        "Levels / Render",
      priority:
        2,
      lines:
        [
          `Population level: ${snapshot.levelSummary.populationLevelLabel}`,
          `Viewed level: ${snapshot.levelSummary.activeViewedLevelLabel}`,
          `Render: ${snapshot.renderSummary.renderLayerModeLabel} / ${snapshot.renderSummary.renderDepthBandLabel} z=${snapshot.renderSummary.baseZIndexLabel}`,
          `Moving tokens: ${snapshot.tokenMovementContext?.segmentCount ?? 0}`
        ]
    },
    {
      label:
        "Walls",
      priority:
        2,
      lines:
        [
          `Wall policy: ${snapshot.wallPolicy ?? "unknown"}`,
          `Blocking walls: ${snapshot.blockingWallSegments.length}`,
          `Ignored walls: ${snapshot.ignoredWallSegments.length}`,
          snapshot.wallGeometryRevision !== null
            ? `Wall revision: ${String(snapshot.wallGeometryRevision)}`
            : null
        ]
    },
    {
      label:
        "Trails / Ecology",
      priority:
        3,
      lines:
        [
          `Trails: ${snapshot.trails.length}`,
          `Trail sources: ${snapshot.trailSummary.sourceEndpointCount} (${snapshot.trailSummary.offSceneSourceEndpointCount} off-scene)`,
          `Trail sinks: ${snapshot.trailSummary.sinkEndpointCount} (${snapshot.trailSummary.offSceneSinkEndpointCount} off-scene)`,
          `Trail states: ${snapshot.trailSummary.activeTrailCount} active / ${snapshot.trailSummary.fadingTrailCount} fading / ${snapshot.trailSummary.retiredTrailCount} retired`,
          `Trail avg strength: ${snapshot.trailSummary.averageStrengthLabel}`,
          `Trail influences: +${snapshot.trailSummary.positiveInfluenceCount} / -${snapshot.trailSummary.negativeInfluenceCount}`,
          `Ecology nodes: ${snapshot.resourceNodes.length}`,
          `Natural food: ${createNaturalFoodSourceSummaryLabel(snapshot.naturalFoodSourceSummary)}`
        ]
    }
  ];
}

/**
 * Create rendered type rows.
 *
 * @param {object} critterSummary - Critter summary.
 * @returns {string[]} Type rows.
 */
function createRenderedTypeRows(
  critterSummary
) {
  if (
    critterSummary.typeSummaries.length ===
      0
  ) {
    return [
      "none rendered"
    ];
  }

  return [
    `Types: ${critterSummary.typeCount}`,
    ...critterSummary.typeSummaries.map(
      createCritterTypeSummaryLabel
    ),
    critterSummary.hasAdditionalTypes
      ? `- Other types: ${critterSummary.additionalTypeCount}`
      : null
  ].filter(
    Boolean
  );
}

/**
 * Create behavior rows.
 *
 * @param {object} critterSummary - Critter summary.
 * @returns {Array<string|null>} Behavior rows.
 */
function createBehaviorRows(
  critterSummary
) {
  return [
    `Simulation cadence: ${critterSummary.foregroundSimulationCount} foreground / ${critterSummary.backgroundSimulationCount} background`,
    critterSummary.motivationSummary?.visible === true
      ? `Motivation: ${critterSummary.motivationSummary.profileLabel}, ${critterSummary.motivationSummary.activeCount}/${critterSummary.livingCount} active, ${critterSummary.motivationSummary.nonZeroCount} stimulated, hunger ${critterSummary.motivationSummary.averageHungerLabel} / fear ${critterSummary.motivationSummary.averageFearLabel} / fatigue ${critterSummary.motivationSummary.averageFatigueLabel}`
      : null,
    critterSummary.motivationSummary?.visible === true
      ? `Motivation decisions: ${critterSummary.motivationSummary.hungryCount} hungry / ${critterSummary.motivationSummary.satiatedCount} satiated / ${critterSummary.motivationSummary.fleeCount} flee / ${critterSummary.motivationSummary.restCount} rest / ${critterSummary.motivationSummary.huntCount} hunt`
      : null,
    critterSummary.perceptionSummary?.visible === true
      ? `Perception: avg ${critterSummary.perceptionSummary.averageNearbyLabel} nearby @${critterSummary.perceptionSummary.radiusLabel}px, max ${critterSummary.perceptionSummary.maxNearbyCount}, isolated ${critterSummary.perceptionSummary.isolatedCount}/${critterSummary.perceptionSummary.sampleCount}`
      : null
  ];
}

/**
 * Create time-sensitivity rows for the critter summary.
 *
 * @param {object|null} summary - Time-sensitivity summary.
 * @returns {string[]} Display rows.
 */
function createTimeSensitivityRows(
  summary
) {
  if (
    !summary ||
    summary.visible !==
      true
  ) {
    return [];
  }

  const rows = [
    `Time activity: ${summary.activeCount} active / ${summary.dormantCount} dormant, activity ${summary.activityMultiplierLabel}, cap ${summary.activeCapLabel}, ${summary.hourLabel} via ${summary.sourceLabel}`
  ];

  if (
    summary.dormantCount >
      0
  ) {
    rows.push(
      `Dormant: ${summary.dormantCount} total (${summary.roostingCount} roosting / ${summary.suppressedCount} suppressed / ${summary.fadingCount} fading)`
    );
  }

  return rows;
}

/**
 * Append sections while respecting a line budget.
 *
 * @param {string[]} lines - Mutable output lines.
 * @param {readonly object[]} sections - Section definitions.
 * @param {number} maxLines - Maximum preferred line count.
 */
function appendDebugSummarySectionsWithBudget(
  lines,
  sections,
  maxLines
) {
  let hiddenLineCount =
    0;

  for (
    const section of
    sections
  ) {
    const visibleLines =
      section.lines.filter(
        Boolean
      );

    if (
      visibleLines.length ===
        0
    ) {
      continue;
    }

    const sectionLineCost =
      visibleLines.length +
      2;

    if (
      lines.length +
        sectionLineCost >
        maxLines &&
      section.priority >
        1
    ) {
      hiddenLineCount +=
        visibleLines.length;

      continue;
    }

    if (
      lines.length +
        sectionLineCost >
        maxLines
    ) {
      const availableLines =
        Math.max(
          0,
          maxLines -
            lines.length -
            2
        );

      appendDebugSummarySection(
        lines,
        section.label,
        visibleLines.slice(
          0,
          availableLines
        )
      );

      hiddenLineCount +=
        Math.max(
          0,
          visibleLines.length -
            availableLines
        );

      continue;
    }

    appendDebugSummarySection(
      lines,
      section.label,
      visibleLines
    );
  }

  if (
    hiddenLineCount >
      0
  ) {
    appendDebugSummarySection(
      lines,
      "More",
      [
        `${hiddenLineCount} lower-priority row${hiddenLineCount === 1 ? "" : "s"} hidden`
      ]
    );
  }
}

/**
 * Append one grouped section to the summary label.
 *
 * @param {string[]} lines - Mutable output lines.
 * @param {string} sectionLabel - Section heading.
 * @param {readonly (string|null|undefined|false)[]} sectionLines - Rows.
 * @param {object} [options={}] - Append options.
 * @param {boolean} [options.allowEmpty=false] - Append the heading without rows.
 */
function appendDebugSummarySection(
  lines,
  sectionLabel,
  sectionLines,
  options = {}
) {
  const visibleLines =
    sectionLines.filter(
      Boolean
    );

  if (
    visibleLines.length ===
      0 &&
    options.allowEmpty !==
      true
  ) {
    return;
  }

  lines.push(
    "",
    sectionLabel
  );

  for (
    const line of
    visibleLines
  ) {
    lines.push(
      `  ${line}`
    );
  }
}

/**
 * Create one readable critter type summary row.
 *
 * @param {object} typeSummary - Type diagnostic row.
 * @returns {string} Summary row.
 */
function createCritterTypeSummaryLabel(
  typeSummary
) {
  const details = [
    `${typeSummary.count} total`,
    `${typeSummary.livingCount} living`
  ];

  if (
    typeSummary.levelHiddenCount >
      0
  ) {
    details.push(
      `${typeSummary.levelHiddenCount} hidden`
    );
  }

  if (
    typeSummary.foodInterestedCount >
      0
  ) {
    details.push(
      `${typeSummary.foodInterestedCount} interested`
    );
  }

  if (
    typeSummary.feedingCount >
      0
  ) {
    details.push(
      `${typeSummary.feedingCount} feeding`
    );
  }

  if (
    typeSummary.dormantCount >
      0
  ) {
    details.push(
      `${typeSummary.dormantCount} dormant`
    );
  }

  if (
    typeSummary.dormantRoostingCount >
      0
  ) {
    details.push(
      `${typeSummary.dormantRoostingCount} roosting`
    );
  }

  if (
    typeSummary.dormantSuppressedCount >
      0
  ) {
    details.push(
      `${typeSummary.dormantSuppressedCount} suppressed`
    );
  }

  if (
    typeSummary.dormantFadingCount >
      0
  ) {
    details.push(
      `${typeSummary.dormantFadingCount} fading`
    );
  }

  return `- ${typeSummary.label}: ${details.join(", ")}`;
}

/**
 * Format one status row for the text summary.
 *
 * @param {object} row - Status row.
 * @returns {string} Formatted row.
 */
function formatStatusRow(
  row
) {
  const prefix =
    row.level ===
      "critical"
      ? "x"
      : row.level ===
        "warning"
        ? "!"
        : "i";

  return `${prefix} ${row.message}`;
}

/**
 * Resolve a summary mode.
 *
 * @param {unknown} value - Candidate mode.
 * @returns {string} Supported mode.
 */
function resolveDebugOverlaySummaryMode(
  value
) {
  const mode =
    normaliseOptionalString(
      value
    );

  return mode ===
    DEBUG_OVERLAY_SUMMARY_MODES.COMPACT
    ? DEBUG_OVERLAY_SUMMARY_MODES.COMPACT
    : DEBUG_OVERLAY_SUMMARY_MODES.DETAIL;
}

/**
 * Create a natural food-source summary label.
 *
 * @param {object|null} summary - Natural food-source diagnostics.
 * @returns {string} Summary label.
 */
function createNaturalFoodSourceSummaryLabel(
  summary
) {
  if (
    !summary ||
    typeof summary !==
      "object"
  ) {
    return "unknown";
  }

  const mode =
    normaliseOptionalString(
      summary.mode
    ) ??
    (summary.enabled === true
      ? "enabled"
      : "off");

  const activeNodeCount =
    resolveNonNegativeInteger(
      summary.activeNodeCount,
      0
    );

  const maximumActiveNodes =
    resolveNonNegativeInteger(
      summary.maximumActiveNodes,
      0
    );

  const spawnedCount =
    resolveNonNegativeInteger(
      summary.spawnedCount,
      0
    );

  const densitySourceCount =
    resolveNullableNonNegativeInteger(
      summary.densitySourceCount
    );

  const spawnedLabel =
    `${spawnedCount} spawned`;

  const densityLabel =
    densitySourceCount ===
      null
      ? null
      : `${densitySourceCount} ants`;

  const nextSpawnLabel =
    createNaturalFoodSourceNextSpawnLabel(
      summary
    );

  return [
    mode,
    `${activeNodeCount}/${maximumActiveNodes} active`,
    spawnedLabel,
    densityLabel,
    nextSpawnLabel
  ].filter(
    Boolean
  ).join(
    ", "
  );
}

/**
 * Create a natural food-source next-spawn label.
 *
 * @param {object} summary - Natural food-source diagnostics.
 * @returns {string|null} Next-spawn label.
 */
function createNaturalFoodSourceNextSpawnLabel(
  summary
) {
  if (
    summary?.enabled !==
      true
  ) {
    return null;
  }

  const nextSpawnInMs =
    resolveNullableFiniteNumber(
      summary.nextSpawnInMs
    );

  if (nextSpawnInMs !== null) {
    return nextSpawnInMs <= 0
      ? "next due"
      : `next in ${formatDurationMs(nextSpawnInMs)}`;
  }

  const nextSpawnAt =
    resolveNullableFiniteNumber(
      summary.nextSpawnAt
    );

  if (nextSpawnAt === null) {
    return null;
  }

  const now =
    Date.now();

  return nextSpawnAt <= now
    ? "next due"
    : `next in ${formatDurationMs(nextSpawnAt - now)}`;
}
