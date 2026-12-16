// scripts/ui/settingsConfigProfilerControls.js
// Purpose: Offer short, opt-in local captures without profiling normal gameplay.
import {reportDiagnostic} from "../diagnostics/diagnosticReporter.js";

export const QUICK_CAPTURE_OPTIONS = Object.freeze({
  durationMs: 5000, sampleEveryNFrames: 10, maximumSamples: 120, userTiming: false
});

/** A bounded capture also stops while Foundry is paused and no ticker runs. */
export function startQuickCapture(profiler, onComplete, schedule = setTimeout) {
  if (profiler.getStatus().recording) throw new Error("A performance capture is already running.");
  const started = profiler.start(QUICK_CAPTURE_OPTIONS);
  return schedule(() => {
    const current = profiler.getStatus();
    // Never stop a capture started separately through the public API.
    // Capture identity distinguishes restarts in the same millisecond.
    const completed = current.captureId === started.captureId && current.startedAt === started.startedAt;
    if (completed) profiler.stop();
    // Retire this window's timer even after another caller clears or replaces it.
    onComplete({completed, recording: !completed && current.recording});
  }, QUICK_CAPTURE_OPTIONS.durationMs);
}

export function activateSettingsConfigProfilerControls(root) {
  if (!globalThis.game?.user?.isGM || typeof root?.querySelector !== "function" ||
      root.querySelector("[data-ambient-critters-profiler]")) return false;
  const row = root.querySelector('[name="ambient-critters.maximumCritters"]')?.closest?.(".form-group");
  if (!row?.parentNode || !row.ownerDocument?.createElement) return false;
  const doc = row.ownerDocument;
  const group = doc.createElement("div");
  group.className = "form-group stacked";
  group.setAttribute("data-ambient-critters-profiler", "true");
  const label = doc.createElement("label");
  label.textContent = "Local Performance Capture";
  const hint = doc.createElement("p");
  hint.className = "hint";
  hint.textContent = "Unpause Foundry before capturing. Samples one in ten frames for five seconds. Profiling adds overhead; measure normal FPS with profiling stopped.";
  const capture = doc.createElement("button");
  capture.type = "button";
  capture.textContent = "Capture 5 Seconds";
  const show = doc.createElement("button");
  show.type = "button";
  show.textContent = "Show Last Performance Report";
  const simulation = doc.createElement("button");
  simulation.type = "button";
  simulation.textContent = "Read Simulation Status";
  const state = doc.createElement("button");
  state.type = "button";
  state.textContent = "Read Runtime State";
  const status = doc.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = "No capture started from this window.";
  const output = doc.createElement("textarea");
  output.readOnly = true;
  output.rows = 12;
  output.hidden = true;
  output.setAttribute("aria-label", "Ambient Critters performance report");
  const getProfiler = () => globalThis.ambientCritters?.api?.profiler;
  const showReport = () => {
    const profiler = getProfiler();
    const report = profiler?.getReport();
    output.value = JSON.stringify(report ?? {message: "No capture available."}, null, 2);
    output.hidden = false;
    status.textContent = profiler?.getStatus().recording ? "Capture running; report is incomplete." : "Profiling stopped. Report timings include profiling overhead.";
  };
  show.addEventListener("click", showReport);
  simulation.addEventListener("click", () => {
    const snapshot = getProfiler()?.getSimulationStatus?.();
    output.value = JSON.stringify(snapshot ?? {message: "Simulation status is unavailable."}, null, 2);
    output.hidden = false;
    status.textContent = "Latest simulation pass. Pending time excludes normal batching; paused values do not advance. This button does not start profiling.";
  });
  state.addEventListener("click", () => {
    const snapshot = globalThis.ambientCritters?.api?.getState?.();
    output.value = JSON.stringify(snapshot ?? {message: "Runtime state is unavailable."}, null, 2);
    output.hidden = false;
    status.textContent = "Current population, position, and rendering diagnostics. This button does not start profiling.";
  });
  capture.addEventListener("click", () => {
    try {
      const profiler = getProfiler();
      if (!profiler) throw new Error("Ambient Critters is not ready.");
      startQuickCapture(profiler, ({completed, recording}) => {
        capture.disabled = false;
        status.textContent = completed ? "Capture complete. Profiling stopped."
          : recording ? "Quick capture ended. Another performance capture is running."
            : "Quick capture ended. The capture was cleared or replaced.";
      });
      capture.disabled = true;
      output.hidden = true;
      status.textContent = "Capturing for five seconds…";
    } catch (error) {
      status.textContent = error.message;
      reportDiagnostic({code: "profiler.quick-capture-failed", severity: "warn",
        message: "Could not start the local performance capture.", context: {}, error,
        nextAction: "Wait for Ambient Critters to finish loading or the current capture to stop, then retry."});
    }
  });
  group.append(label, hint, capture, show, simulation, state, status, output);
  row.parentNode.insertBefore(group, row.nextSibling);
  return true;
}
