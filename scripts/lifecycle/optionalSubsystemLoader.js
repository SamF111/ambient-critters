// scripts/lifecycle/optionalSubsystemLoader.js
// Purpose: isolate optional subsystem evaluation and contract failures from mandatory startup.
import {reportDiagnostic} from "../diagnostics/diagnosticReporter.js";

/**
 * Isolate optional UI import and export-validation failures from core startup.
 * @returns {Promise<object|null>} Loaded namespace, or null after a diagnostic.
 */
export async function loadOptionalSubsystem(load, functionName, subsystem) {
  try {
    const module = await load();
    if (typeof module?.[functionName] !== "function") {
      throw new TypeError(`The ${subsystem} subsystem does not export ${functionName}().`);
    }
    return module;
  } catch (error) {
    reportDiagnostic({
      code: "bootstrap.optional-subsystem-load-failed",
      severity: "warn",
      message: `Optional subsystem could not load: ${subsystem}.`,
      context: {subsystem},
      nextAction: "Inspect the original error and reload after repairing the optional subsystem; core rendering remains available.",
      error
    });
    return null;
  }
}

