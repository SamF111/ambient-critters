// scripts/diagnostics/diagnosticReporter.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

const DIAGNOSTIC_SEVERITIES =
  Object.freeze({
    DEBUG:
      "debug",
    ERROR:
      "error",
    INFO:
      "info",
    LOG:
      "log",
    WARN:
      "warn"
  });

const reportedOnceKeys =
  new Set();

/**
 * Report one actionable diagnostic to the browser console.
 *
 * This is intentionally small. It standardises codes, context payloads,
 * next-action hints, original Error forwarding, and optional once-per-session
 * throttling without hiding real failures behind debug settings.
 *
 * @param {object} diagnostic - Diagnostic values.
 * @param {string} diagnostic.code - Stable diagnostic code.
 * @param {"debug"|"error"|"info"|"log"|"warn"|"warning"} [diagnostic.severity="error"] - Console severity.
 * @param {string} diagnostic.message - Human-readable message.
 * @param {object|null} [diagnostic.context=null] - Structured diagnostic payload.
 * @param {string|null} [diagnostic.nextAction=null] - Short GM/developer action hint.
 * @param {Error|null} [diagnostic.error=null] - Original error, kept for stack traces.
 * @param {string|null} [diagnostic.onceKey=null] - Optional session throttle key.
 * @returns {Readonly<object>} Emission summary.
 */
export function reportDiagnostic(
  diagnostic
) {
  const normalisedDiagnostic =
    normaliseDiagnostic(
      diagnostic
    );

  if (
    normalisedDiagnostic.onceKey &&
    reportedOnceKeys.has(
      normalisedDiagnostic.onceKey
    )
  ) {
    return Object.freeze({
      ...normalisedDiagnostic,
      emitted:
        false
    });
  }

  if (normalisedDiagnostic.onceKey) {
    reportedOnceKeys.add(
      normalisedDiagnostic.onceKey
    );
  }

  emitDiagnostic(
    normalisedDiagnostic
  );

  return Object.freeze({
    ...normalisedDiagnostic,
    emitted:
      true
  });
}

/**
 * Clear once-per-session diagnostic state.
 *
 * Production code should not normally call this; it exists for focused tests
 * and explicit runtime teardown.
 */
export function clearReportedDiagnosticsForTests() {
  reportedOnceKeys.clear();
}

function emitDiagnostic(
  diagnostic
) {
  const logger =
    resolveConsoleMethod(
      diagnostic.severity
    );

  const payload =
    createDiagnosticPayload(
      diagnostic
    );

  if (diagnostic.error) {
    logger(
      diagnostic.formattedMessage,
      payload,
      diagnostic.error
    );

    return;
  }

  logger(
    diagnostic.formattedMessage,
    payload
  );
}

function normaliseDiagnostic(
  diagnostic
) {
  if (
    !diagnostic ||
    typeof diagnostic !==
      "object" ||
    Array.isArray(
      diagnostic
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | A diagnostic object is required.`
    );
  }

  const code =
    normaliseRequiredText(
      diagnostic.code,
      "diagnostic.code"
    );

  const message =
    normaliseRequiredText(
      diagnostic.message,
      "diagnostic.message"
    );

  const severity =
    normaliseSeverity(
      diagnostic.severity
    );

  const nextAction =
    normaliseOptionalText(
      diagnostic.nextAction
    );

  const onceKey =
    normaliseOptionalText(
      diagnostic.onceKey
    );

  return Object.freeze({
    code,
    severity,
    message,
    formattedMessage:
      `${MODULE_ID} | [${code}] ${message}`,
    context:
      normaliseContext(
        diagnostic.context
      ),
    nextAction,
    error:
      diagnostic.error instanceof Error
        ? diagnostic.error
        : diagnostic.error ?? null,
    onceKey
  });
}

function createDiagnosticPayload(
  diagnostic
) {
  return Object.freeze({
    code:
      diagnostic.code,
    severity:
      diagnostic.severity,
    ...diagnostic.context,
    ...(
      diagnostic.nextAction
        ? {
            nextAction:
              diagnostic.nextAction
          }
        : {}
    )
  });
}

function normaliseContext(
  context
) {
  if (
    !context ||
    typeof context !==
      "object" ||
    Array.isArray(
      context
    )
  ) {
    return Object.freeze({});
  }

  return Object.freeze({
    ...context
  });
}

function normaliseSeverity(
  severity
) {
  const value =
    normaliseOptionalText(
      severity
    ) ??
    DIAGNOSTIC_SEVERITIES.ERROR;

  if (
    value ===
      "warning"
  ) {
    return DIAGNOSTIC_SEVERITIES.WARN;
  }

  if (
    Object.values(
      DIAGNOSTIC_SEVERITIES
    ).includes(
      value
    )
  ) {
    return value;
  }

  return DIAGNOSTIC_SEVERITIES.ERROR;
}

function resolveConsoleMethod(
  severity
) {
  const consoleObject =
    globalThis.console ?? {};

  const method =
    typeof consoleObject[severity] ===
      "function"
      ? consoleObject[severity]
      : consoleObject.error;

  return typeof method ===
    "function"
    ? method.bind(
        consoleObject
      )
    : () => undefined;
}

function normaliseRequiredText(
  value,
  label
) {
  const text =
    normaliseOptionalText(
      value
    );

  if (!text) {
    throw new TypeError(
      `${MODULE_ID} | ${label} must be a non-empty string.`
    );
  }

  return text;
}

function normaliseOptionalText(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}
