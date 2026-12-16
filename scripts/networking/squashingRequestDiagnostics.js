// Purpose: Report request failures with bounded context and level-provider diagnostics.

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getLevelAwarenessProviderMode
} from "../config/moduleSettings.js";

export function reportSquashingInteractionDiagnostic({
  code,
  severity = "warn",
  message,
  context = null,
  nextAction = null,
  error = null
}) {
  reportDiagnostic({
    code,
    severity,
    message,
    context,
    nextAction,
    error
  });
}

export function createRequestDiagnosticContext(
  request
) {
  return {
    requestId:
      request?.requestId ??
      null,
    sceneId:
      request?.sceneId ??
      null,
    critterId:
      request?.critterId ??
      null,
    lifecycle:
      request?.lifecycle ??
      null,
    tokenId:
      request?.tokenId ??
      null,
    requestingUserId:
      request?.requestingUserId ??
      null,
    populationId:
      request?.populationId ??
      null,
    populationEntryId:
      request?.populationEntryId ??
      null
  };
}

export function resolveLevelAwarenessProviderModeForDiagnostics() {
  try {
    return getLevelAwarenessProviderMode();
  } catch (_error) {
    return null;
  }
}
