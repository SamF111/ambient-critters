// Purpose: Gate verbose local console traces without suppressing actionable diagnostics.
import {MODULE_ID} from '../module/moduleConstants.js';
import {reportDiagnostic} from './diagnosticReporter.js';

export const DEBUG_LOGGING_SETTING = 'debugLogging';
let debugLoggingEnabled = false;

export function registerDebugLoggingSetting(settings) {
  settings.register(MODULE_ID, DEBUG_LOGGING_SETTING, {
    name: 'Debug Logging',
    hint: "Shows verbose compatibility, asset, and timing details in this client's browser console. Warnings and errors are always reported.",
    scope: 'client', config: true, type: Boolean, default: false,
    onChange(value) {debugLoggingEnabled = value === true;}
  });
  debugLoggingEnabled = false;
  try {
    debugLoggingEnabled = settings.get?.(MODULE_ID, DEBUG_LOGGING_SETTING) === true;
  } catch (error) {
    reportDiagnostic({code: 'logging.preference-read-failed', severity: 'warn',
      message: 'The local debug logging preference could not be read; verbose logging is disabled.',
      context: {setting: DEBUG_LOGGING_SETTING},
      nextAction: 'Open Ambient Critters settings and save Debug Logging again, then reload if the preference cannot be read.', error});
  }
}

export function isDebugLoggingEnabled() {
  return debugLoggingEnabled;
}

export function logDebug(...args) {
  if (!debugLoggingEnabled) return false;
  const consoleObject = globalThis.console;
  if (typeof consoleObject?.debug !== 'function') return false;
  consoleObject.debug(...args);
  return true;
}
