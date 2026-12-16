// scripts/ui/squashingStatisticsChat.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getCritterType
} from "../critters/registry/critterTypeRegistry.js";

import {
  SQUASHING_STATISTICS_PRINTED_HOOK,
  SQUASHING_STATISTICS_REPORT_READY_HOOK,
  SQUASHING_STATISTICS_RESET_HOOK
} from "../records/squashingStatistics.js";

/**
 * Prevent duplicate statistics-chat hook registration.
 */
let statisticsChatHooksRegistered =
  false;

/**
 * Prevent overlapping report-ready hooks from creating duplicate public
 * ChatMessages.
 */
let statisticsReportInProgress =
  false;

/**
 * Register public fatal-squash statistics presentation.
 *
 * The statistics layer emits immutable report and reset data. This UI module
 * alone owns:
 *
 * - Public ChatMessage creation.
 * - User-facing report HTML.
 * - Display labels and tables.
 * - Date and count formatting.
 * - Notifications.
 * - Diagnostic console presentation.
 *
 * Registration is idempotent.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerStatisticsChatHooks() {
  if (statisticsChatHooksRegistered) {
    return false;
  }

  const hooks =
    globalThis.Hooks;

  if (
    !hooks ||
    typeof hooks.on !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry Hooks are unavailable during statistics chat registration.`
    );
  }

  statisticsChatHooksRegistered =
    true;

  hooks.on(
    SQUASHING_STATISTICS_REPORT_READY_HOOK,
    handleStatisticsReportReady
  );

  hooks.on(
    SQUASHING_STATISTICS_RESET_HOOK,
    handleStatisticsReset
  );

  console.log(
    `${MODULE_ID} | Fatal-squash statistics chat hooks registered.`
  );

  return true;
}

/**
 * Post one immutable report snapshot to public chat.
 *
 * @param {Readonly<object>} snapshot - Immutable statistics snapshot.
 */
function handleStatisticsReportReady(
  snapshot
) {
  if (statisticsReportInProgress) {
    return;
  }

  statisticsReportInProgress =
    true;

  void postStatisticsReport(
    snapshot
  )
    .catch(
      (error) => {
        reportDiagnostic({
          code:
            "ui.statistics-chat.post-failed",
          severity:
            "error",
          message:
            "Fatal-squash statistics could not be posted to public chat.",
          context: {
            totalFatalSquashEvents:
              snapshot?.totalFatalSquashEvents ?? null,
            generatedAt:
              snapshot?.generatedAt ?? null
          },
          nextAction:
            "Check ChatMessage creation and statistics snapshot formatting; the statistics report notification will still be shown.",
          error
        });

        globalThis.ui
          ?.notifications
          ?.error?.(
            `${MODULE_TITLE} fatal-squash statistics could not be posted.`
          );
      }
    )
    .finally(
      () => {
        statisticsReportInProgress =
          false;
      }
    );
}

/**
 * Create the public report, print a diagnostic copy, and emit completion.
 *
 * @param {Readonly<object>} snapshot - Immutable statistics snapshot.
 * @returns {Promise<void>}
 */
async function postStatisticsReport(
  snapshot
) {
  const content =
    formatSquashingStatisticsChatCard(
      snapshot
    );

  await createPublicStatisticsChatMessage(
    content
  );

  printStatisticsDiagnosticCopy(
    snapshot
  );

  globalThis.Hooks?.callAll?.(
    SQUASHING_STATISTICS_PRINTED_HOOK,
    snapshot
  );
}

/**
 * Present completion of an authoritative destructive statistics reset.
 *
 * @param {Readonly<object>} resetSnapshot - Immutable reset metadata.
 */
function handleStatisticsReset(
  resetSnapshot
) {
  console.info(
    `${MODULE_TITLE} | Fatal-squash statistics and related lifecycle state were reset.`,
    resetSnapshot
  );

  globalThis.ui
    ?.notifications
    ?.info?.(
      `${MODULE_TITLE} fatal-squash statistics were reset.`
    );
}

/**
 * Format one immutable statistics snapshot as a public chat card.
 *
 * @param {object} snapshot - Immutable statistics snapshot.
 * @returns {string} Public chat-card HTML.
 */
export function formatSquashingStatisticsChatCard(
  snapshot
) {
  const validSnapshot =
    normaliseStatisticsSnapshotForFormatting(
      snapshot
    );

  const summaryRows = [
    createSummaryRow(
      "Total fatal squash events",
      formatCount(
        validSnapshot
          .totalFatalSquashEvents
      )
    ),

    createSummaryRow(
      "First fatal squash",
      formatTimestamp(
        validSnapshot
          .firstFatalSquashAt
      )
    ),

    createSummaryRow(
      "Most recent fatal squash",
      formatTimestamp(
        validSnapshot
          .lastFatalSquashAt
      )
    )
  ].join("");

  const sections = [
    createCountSectionHtml({
      heading:
        "By critter type",

      countObject:
        validSnapshot.byType,

      labelResolver:
        resolveCritterTypeLabel
    })
  ];

  if (
    Object.keys(
      validSnapshot.byVariant
    ).length >
      0
  ) {
    sections.push(
      createCountSectionHtml({
        heading:
          "By variant",

        countObject:
          validSnapshot.byVariant,

        labelResolver:
          resolveVariantLabel
      })
    );
  }

  sections.push(
    createCountSectionHtml({
      heading:
        "By token",

      countObject:
        validSnapshot.byToken,

      labelResolver:
        resolveTokenLabel
    }),

    createCountSectionHtml({
      heading:
        "By Scene",

      countObject:
        validSnapshot.byScene,

      labelResolver:
        resolveSceneLabel
    })
  );

  return [
    '<div class="ambient-critters-statistics">',
    `<h2>${escapeHtml(MODULE_TITLE)} - Fatal Squash Statistics</h2>`,
    "<table>",
    "<tbody>",
    summaryRows,
    "</tbody>",
    "</table>",
    sections.join(""),
    "</div>"
  ].join("");
}

/**
 * Create one public Foundry ChatMessage containing the report card.
 *
 * @param {string} content - Safe formatted report HTML.
 * @returns {Promise<object>} Created ChatMessage document.
 */
async function createPublicStatisticsChatMessage(
  content
) {
  const chatMessageClass =
    globalThis.ChatMessage;

  if (
    !chatMessageClass ||
    typeof chatMessageClass.create !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ChatMessage.create() is unavailable.`
    );
  }

  return chatMessageClass.create({
    speaker: {
      alias:
        MODULE_TITLE
    },

    content
  });
}

/**
 * Print a diagnostic console copy of one posted report.
 *
 * @param {object} snapshot - Immutable statistics snapshot.
 */
function printStatisticsDiagnosticCopy(
  snapshot
) {
  const validSnapshot =
    normaliseStatisticsSnapshotForFormatting(
      snapshot
    );

  console.groupCollapsed(
    `${MODULE_TITLE} | Fatal Squash Statistics`
  );

  console.table([
    {
      "Total fatal squash events":
        validSnapshot
          .totalFatalSquashEvents,

      "First fatal squash":
        formatTimestamp(
          validSnapshot
            .firstFatalSquashAt
        ),

      "Most recent fatal squash":
        formatTimestamp(
          validSnapshot
            .lastFatalSquashAt
        )
    }
  ]);

  printCountSectionToConsole(
    "Fatal Squashes by Critter Type",
    validSnapshot.byType,
    resolveCritterTypeLabel
  );

  if (
    Object.keys(
      validSnapshot.byVariant
    ).length >
      0
  ) {
    printCountSectionToConsole(
      "Fatal Squashes by Variant",
      validSnapshot.byVariant,
      resolveVariantLabel
    );
  }

  printCountSectionToConsole(
    "Fatal Squashes by Token",
    validSnapshot.byToken,
    resolveTokenLabel
  );

  printCountSectionToConsole(
    "Fatal Squashes by Scene",
    validSnapshot.byScene,
    resolveSceneLabel
  );

  console.groupEnd();
}

/**
 * Create one summary-table row.
 *
 * @param {string} label - Row label.
 * @param {string} value - Row value.
 * @returns {string} Table-row HTML.
 */
function createSummaryRow(
  label,
  value
) {
  return (
    "<tr>" +
    `<th scope="row">${escapeHtml(label)}</th>` +
    `<td>${escapeHtml(value)}</td>` +
    "</tr>"
  );
}

/**
 * Create one sorted count section for the public chat card.
 *
 * @param {object} options - Section values.
 * @param {string} options.heading - Section heading.
 * @param {object} options.countObject - Plain count object.
 * @param {Function} options.labelResolver - Readable label resolver.
 * @returns {string} Section HTML.
 */
function createCountSectionHtml({
  heading,
  countObject,
  labelResolver
}) {
  const rows =
    createSortedCountRows(
      countObject,
      labelResolver
    );

  const body =
    rows.length >
      0
      ? (
          "<ul>" +
          rows
            .map(
              (row) =>
                (
                  "<li>" +
                  `<strong>${escapeHtml(row.label)}:</strong> ` +
                  `${escapeHtml(formatCount(row.count))}` +
                  "</li>"
                )
            )
            .join("") +
          "</ul>"
        )
      : "<p>None recorded.</p>";

  return (
    `<h3>${escapeHtml(heading)}</h3>` +
    body
  );
}

/**
 * Create sorted readable rows from one count object.
 *
 * @param {object} countObject - Plain count object.
 * @param {Function} labelResolver - Readable label resolver.
 * @returns {Array<{identifier: string, label: string, count: number}>} Rows.
 */
function createSortedCountRows(
  countObject,
  labelResolver
) {
  return Object.entries(
    countObject ??
      {}
  )
    .map(
      ([
        identifier,
        count
      ]) => ({
        identifier,

        label:
          labelResolver(
            identifier
          ),

        count:
          normaliseNonNegativeInteger(
            count
          )
      })
    )
    .filter(
      (row) =>
        row.count >
          0
    )
    .sort(
      (
        firstRow,
        secondRow
      ) =>
        secondRow.count -
          firstRow.count ||
        firstRow.label.localeCompare(
          secondRow.label
        )
    );
}

/**
 * Print one grouped count table to the diagnostic console.
 *
 * @param {string} title - Console group title.
 * @param {object} countObject - Plain count object.
 * @param {Function} labelResolver - Readable label resolver.
 */
function printCountSectionToConsole(
  title,
  countObject,
  labelResolver
) {
  const rows =
    createSortedCountRows(
      countObject,
      labelResolver
    )
      .map(
        (row) => ({
          Name:
            row.label,

          ID:
            row.identifier,

          "Fatal squashes":
            row.count
        })
      );

  console.groupCollapsed(
    `${title} (${rows.length})`
  );

  if (
    rows.length >
      0
  ) {
    console.table(
      rows
    );
  } else {
    console.info(
      "No fatal squash events recorded."
    );
  }

  console.groupEnd();
}

/**
 * Validate the minimum snapshot fields required for presentation.
 *
 * @param {unknown} snapshot - Candidate snapshot.
 * @returns {object} Safe plain formatting values.
 */
function normaliseStatisticsSnapshotForFormatting(
  snapshot
) {
  if (
    !snapshot ||
    typeof snapshot !==
      "object" ||
    Array.isArray(
      snapshot
    )
  ) {
    return createEmptyFormattingSnapshot();
  }

  return {
    totalFatalSquashEvents:
      normaliseNonNegativeInteger(
        snapshot
          .totalFatalSquashEvents
      ),

    firstFatalSquashAt:
      normaliseNullableTimestamp(
        snapshot
          .firstFatalSquashAt
      ),

    lastFatalSquashAt:
      normaliseNullableTimestamp(
        snapshot
          .lastFatalSquashAt
      ),

    byScene:
      normaliseCountObject(
        snapshot.byScene
      ),

    byVariant:
      normaliseCountObject(
        snapshot.byVariant
      ),

    byType:
      normaliseCountObject(
        snapshot.byType
      ),

    byToken:
      normaliseCountObject(
        snapshot.byToken
      )
  };
}

/**
 * Create empty formatting data.
 *
 * @returns {object} Empty report values.
 */
function createEmptyFormattingSnapshot() {
  return {
    totalFatalSquashEvents: 0,
    firstFatalSquashAt: null,
    lastFatalSquashAt: null,
    byScene: {},
    byVariant: {},
    byType: {},
    byToken: {}
  };
}

/**
 * Normalise a plain count object.
 *
 * @param {unknown} value - Candidate count object.
 * @returns {object} Safe plain count object.
 */
function normaliseCountObject(
  value
) {
  const result =
    {};

  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return result;
  }

  for (
    const [
      identifier,
      count
    ] of Object.entries(
      value
    )
  ) {
    const validIdentifier =
      normaliseIdentifier(
        identifier
      );

    const validCount =
      normaliseNonNegativeInteger(
        count
      );

    if (
      validIdentifier &&
      validCount >
        0
    ) {
      result[
        validIdentifier
      ] =
        validCount;
    }
  }

  return result;
}

/**
 * Resolve a registered critter type ID into a readable label.
 *
 * @param {string} typeId - Registered critter type ID.
 * @returns {string} Readable type label.
 */
function resolveCritterTypeLabel(
  typeId
) {
  try {
    const critterType =
      getCritterType(
        typeId
      );

    const configuredLabel =
      normaliseIdentifier(
        critterType
          ?.configuration
          ?.typeLabel
      ) ??
      normaliseIdentifier(
        critterType
          ?.configuration
          ?.label
      ) ??
      normaliseIdentifier(
        critterType?.label
      );

    if (configuredLabel) {
      return configuredLabel;
    }
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.statistics-chat.critter-type-resolution-failed",
      severity:
        "warn",
      message:
        `Critter type "${String(typeId)}" could not be resolved while formatting statistics.`,
      context: {
        typeId:
          String(
            typeId
          )
      },
      nextAction:
        "Check the critter type registry; statistics formatting will fall back to the type ID.",
      error
    });
  }

  return humaniseIdentifier(
    typeId
  );
}

/**
 * Resolve a preset or visual variant identifier into a readable label.
 *
 * @param {string} variantId - Preset or variant identifier.
 * @returns {string} Readable variant label.
 */
function resolveVariantLabel(
  variantId
) {
  return humaniseIdentifier(
    variantId
  );
}

/**
 * Resolve a Scene ID into a readable label.
 *
 * @param {string} sceneId - Scene identifier.
 * @returns {string} Scene name or fallback.
 */
function resolveSceneLabel(
  sceneId
) {
  const scene =
    getSceneById(
      sceneId
    );

  return (
    normaliseIdentifier(
      scene?.name
    ) ??
    `Unknown Scene (${sceneId})`
  );
}

/**
 * Resolve a Scene-qualified token statistics key into a readable label.
 *
 * @param {string} tokenStatisticsKey - Scene-qualified token key.
 * @returns {string} Token and Scene label.
 */
function resolveTokenLabel(
  tokenStatisticsKey
) {
  const parsedKey =
    parseTokenStatisticsKey(
      tokenStatisticsKey
    );

  if (!parsedKey) {
    return (
      normaliseIdentifier(
        tokenStatisticsKey
      ) ??
      "Unknown Token"
    );
  }

  const scene =
    getSceneById(
      parsedKey.sceneId
    );

  const tokenDocument =
    getTokenDocument(
      scene,
      parsedKey.tokenId
    );

  const tokenName =
    normaliseIdentifier(
      tokenDocument?.name
    ) ??
    normaliseIdentifier(
      tokenDocument?.actor?.name
    ) ??
    `Unknown Token (${parsedKey.tokenId})`;

  const sceneName =
    normaliseIdentifier(
      scene?.name
    ) ??
    `Unknown Scene (${parsedKey.sceneId})`;

  return `${tokenName} - ${sceneName}`;
}

/**
 * Parse one Scene-qualified token statistics key.
 *
 * @param {unknown} value - Candidate key.
 * @returns {{sceneId: string, tokenId: string}|null} Parsed key or null.
 */
function parseTokenStatisticsKey(
  value
) {
  const key =
    normaliseIdentifier(
      value
    );

  if (!key) {
    return null;
  }

  const separatorIndex =
    key.indexOf(
      ":"
    );

  if (
    separatorIndex <=
      0 ||
    separatorIndex >=
      key.length -
      1
  ) {
    return null;
  }

  const sceneId =
    normaliseIdentifier(
      key.slice(
        0,
        separatorIndex
      )
    );

  const tokenId =
    normaliseIdentifier(
      key.slice(
        separatorIndex +
        1
      )
    );

  if (
    !sceneId ||
    !tokenId
  ) {
    return null;
  }

  return {
    sceneId,
    tokenId
  };
}

/**
 * Return one Scene document by stable ID.
 *
 * @param {string} sceneId - Scene identifier.
 * @returns {object|null} Scene document or null.
 */
function getSceneById(
  sceneId
) {
  const scenes =
    globalThis.game?.scenes;

  if (
    typeof scenes?.get ===
      "function"
  ) {
    return scenes.get(
      sceneId
    ) ??
    null;
  }

  return (
    globalThis.canvas?.scene?.id ===
      sceneId
      ? globalThis.canvas.scene
      : null
  );
}

/**
 * Return one embedded TokenDocument from a Scene.
 *
 * @param {object|null} scene - Scene document.
 * @param {string} tokenId - Token identifier.
 * @returns {object|null} TokenDocument or null.
 */
function getTokenDocument(
  scene,
  tokenId
) {
  const tokens =
    scene?.tokens;

  if (
    typeof tokens?.get ===
      "function"
  ) {
    return tokens.get(
      tokenId
    ) ??
      null;
  }

  if (
    Array.isArray(
      tokens?.contents
    )
  ) {
    return (
      tokens.contents.find(
        (token) =>
          token?.id ===
          tokenId
      ) ??
      null
    );
  }

  return null;
}

/**
 * Convert a stable identifier into a readable title.
 *
 * @param {string} identifier - Stable identifier.
 * @returns {string} Readable title.
 */
function humaniseIdentifier(
  identifier
) {
  const words =
    String(
      identifier
    )
      .split(
        /[-_]+/
      )
      .filter(
        Boolean
      );

  if (
    words.length ===
      0
  ) {
    return "Unknown";
  }

  return words
    .map(
      (word) =>
        word.charAt(
          0
        ).toUpperCase() +
        word.slice(
          1
        )
    )
    .join(
      " "
    );
}

/**
 * Format a non-negative count using British grouping conventions.
 *
 * @param {number} count - Count value.
 * @returns {string} Formatted count.
 */
function formatCount(
  count
) {
  return normaliseNonNegativeInteger(
    count
  ).toLocaleString(
    "en-GB"
  );
}

/**
 * Format a fatal-squash timestamp for chat and console output.
 *
 * @param {number|null} timestamp - Millisecond timestamp.
 * @returns {string} Human-readable timestamp.
 */
function formatTimestamp(
  timestamp
) {
  const validTimestamp =
    normaliseNullableTimestamp(
      timestamp
    );

  if (
    validTimestamp ===
      null
  ) {
    return "Never";
  }

  return new Date(
    validTimestamp
  ).toLocaleString(
    "en-GB"
  );
}

/**
 * Escape text for safe insertion into public chat HTML.
 *
 * @param {unknown} value - Candidate text.
 * @returns {string} HTML-safe text.
 */
function escapeHtml(
  value
) {
  return String(
    value
  )
    .replaceAll(
      "&",
      "&amp;"
    )
    .replaceAll(
      "<",
      "&lt;"
    )
    .replaceAll(
      ">",
      "&gt;"
    )
    .replaceAll(
      '"',
      "&quot;"
    )
    .replaceAll(
      "'",
      "&#039;"
    );
}

/**
 * Normalise a non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}

/**
 * Normalise a nullable timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
function normaliseNullableTimestamp(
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

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
      ? numericValue
      : null
  );
}

/**
 * Normalise a non-negative whole number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Safe non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    return 0;
  }

  return Math.floor(
    numericValue
  );
}
