// Align only rendered slots whose confirmed lifecycle advanced during loading.
import {reportDiagnostic} from "../diagnostics/diagnosticReporter.js";

export function synchroniseRenderedSceneLifecycles(runtime, state, {resetCritter = null} = {}) {
  if (runtime?.sceneId !== state?.sceneId || !(state?.critterLifecycles instanceof Map) ||
      !(state.critterRespawnSeeds instanceof Map)) return 0;
  if (!resetCritter) {
    const behind = (runtime.critters ?? []).some(critter =>
      (state.critterLifecycles.get(critter.id) ?? 0) > (critter.lifecycle ?? 0) && state.critterRespawnSeeds.has(critter.id));
    if (!behind) return 0;
    // Loading this renderer at network bootstrap would initialise presets
    // before their CritterTypes are registered. Rendered slots imply readiness.
    const generation = runtime.generationId;
    return import("../rendering/renderer/critter/respawnRendering.js").then(({resetRenderedCritterForRespawn}) =>
      runtime.sceneId === state.sceneId && runtime.generationId === generation
        ? synchroniseRenderedSceneLifecycles(runtime, state, {resetCritter: resetRenderedCritterForRespawn}) : 0
    ).catch(error => {
      reportDiagnostic({code: "scene-state.rendered-lifecycle-loader-failed", severity: "warn",
        message: "The renderer could not synchronise recovered critter lifecycles.", context: {sceneId: state.sceneId},
        nextAction: "Reload the Scene if rendered critters remain inconsistent.", error});
      return 0;
    });
  }
  let replaced = 0;
  for (const critter of runtime.critters ?? []) {
    const lifecycle = state.critterLifecycles.get(critter.id);
    const respawnSeed = state.critterRespawnSeeds.get(critter.id);
    if (!Number.isInteger(lifecycle) || lifecycle <= (critter.lifecycle ?? 0) || respawnSeed == null) continue;
    try {
      if (resetCritter(runtime, {sceneId: state.sceneId, critterId: critter.id,
        typeId: critter.typeId, presetId: critter.preset?.id,
        previousLifecycle: lifecycle - 1, lifecycle, respawnSeed,
        respawnAt: state.lastSynchronisedAt ?? Date.now()}, {fromSnapshot: true})) replaced++;
    } catch (error) {
      reportDiagnostic({code: "scene-state.rendered-lifecycle-sync-failed", severity: "warn",
        message: "A rendered critter could not be aligned with its confirmed lifecycle.",
        context: {sceneId: state.sceneId, critterId: critter.id, lifecycle},
        nextAction: "Request Scene state again or reload the Scene if the critter remains inconsistent.", error});
    }
  }
  return replaced;
}
