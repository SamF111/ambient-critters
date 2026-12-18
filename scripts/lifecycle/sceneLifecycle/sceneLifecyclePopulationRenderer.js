// scripts/lifecycle/sceneLifecycle/sceneLifecyclePopulationRenderer.js

import {
  CRITTER_LEVEL_PROVIDERS, CRITTER_LEVEL_SELECTION_MODES, MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  getSceneCritterConfiguration,
  resolveSceneCritterPreset,
  resolveSceneCritterSelection
} from "../../config/sceneCritterConfiguration.js";

import {
  loadPresetFrames
} from "../../rendering/assets/textureAssets.js";

import {
  isCanvasUsable
} from "../../foundry/foundryCompatibility.js";

import {
  populateCritters,
  prepareRenderedPopulationAllocation
} from "../../rendering/renderer/population/creation.js";

import { WarmupCancelledError, drainWarmupWork } from "../../rendering/warmup/warmupScheduler.js";
import {getLevelAwarenessProviderMode, getMaximumCritterCount} from "../../config/moduleSettings.js";
import {allocateClientPopulationSlots} from "../../rendering/renderer/population/clientPopulationAllocation.js";
import {resolveSceneCritterLevel} from "../../spatial/levelAwareness.js";

import {
  startAnimationTicker
} from "../../rendering/animation/animationController.js";

import {
  doSceneConfigurationsStillMatch
} from "./sceneLifecycleConfigurationComparison.js";

import {
  formatPopulationEntriesForLog,
  formatPopulationSceneAreaForLog,
  formatRuntimePopulationLevelForLog
} from "./sceneLifecycleLogging.js";

import {
  advanceRuntime,
  isRuntimeGenerationStillCurrent,
  requireRuntime,
  resetRuntime,
  setActiveRuntimeSceneConfiguration,
  synchroniseRuntimeEcologySceneConfiguration
} from "./sceneLifecycleRuntimeBinding.js";

import {
  clearRenderedState
} from "./sceneLifecycleRenderedState.js";

import {
  reapplyLocalSceneLifecycleState
} from "./sceneLifecycleSquashingState.js";

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

/** Rebuild only populations whose viewed floor moved on the current canvas. */
export async function refreshViewedLevelPopulations() {
  const runtime = requireRuntime();
  const scene = globalThis.canvas?.scene;
  if (!scene || !isCanvasUsable() || scene.id !== runtime.sceneId) return false;

  const generation = runtime.generationId;
  const isCancelled = () => !isRuntimeGenerationStillCurrent(runtime, generation, scene.id) ||
    globalThis.canvas?.scene?.id !== scene.id || !isCanvasUsable();
  let refreshed = false;
  for (const entry of runtime.activeScenePopulationEntries ?? []) {
    if (entry.levelSelectionMode !== CRITTER_LEVEL_SELECTION_MODES.VIEWED || entry.requestedPopulation <= 0) continue;
    const previous = runtime.populations.get(entry.id)?.populationLevel;
    const next = resolveSceneCritterLevel({
      scene, providerMode: entry.levelProviderMode ?? getLevelAwarenessProviderMode(),
      selectionMode: entry.levelSelectionMode
    });
    if (next.provider !== CRITTER_LEVEL_PROVIDERS.LEVELS_V13 || (
      previous?.levelId === next.levelId && previous?.elevationBand?.bottom === next.elevationBand?.bottom &&
      previous?.elevationBand?.top === next.elevationBand?.top
    )) continue;

    const preset = entry.preset;
    const frames = await loadPresetFrames(preset);
    if (isCancelled()) return refreshed;
    try {
      await populateCritters(runtime, preset, frames, entry.requestedPopulation, {
        populationEntry: entry, replaceExisting: false, isCancelled
      });
      refreshed = true;
    } catch (error) {
      if (error instanceof WarmupCancelledError) return refreshed;
      throw error;
    }
  }
  return refreshed;
}

/**
 * Build and start the current Scene-configured critter population without
 * concurrency management.
 *
 * @param {object} services - Lifecycle services supplied by sceneLifecycle.js.
 * @param {Function} services.installRuntimeWallGeometryRebuildHook - Install runtime wall rebuild hook.
 * @param {Function} services.rebuildActiveSceneWallSnapshot - Rebuild active Scene wall snapshot.
 * @param {Function} services.refreshDebugOverlaySafely - Safe debug overlay refresh helper.
 * @returns {Promise<boolean>} True when a configured population starts.
 */
export async function renderConfiguredSceneCrittersInternal({
  installRuntimeWallGeometryRebuildHook,
  rebuildActiveSceneWallSnapshot,
  refreshDebugOverlaySafely
}) {
  const runtime =
    requireRuntime();

  installRuntimeWallGeometryRebuildHook(
    runtime
  );

  const generationId =
    advanceRuntime(
      runtime
    );

  clearRenderedState(
    runtime,
    refreshDebugOverlaySafely
  );

  if (!isCanvasUsable()) {
    resetRuntime(
      runtime
    );

    reportPopulationRenderUnavailable({
      code:
        "population.canvas-not-ready",
      message:
        "The canvas is not ready for Ambient Critters.",
      context: {
        phase:
          "render-start",
        hadCanvas:
          Boolean(
            globalThis.canvas
          ),
        canvasReady:
          globalThis.canvas?.ready ===
            true,
        hadScene:
          Boolean(
            globalThis.canvas?.scene
          ),
        hadTicker:
          Boolean(
            globalThis.canvas?.app?.ticker
          )
      },
      nextAction:
        "Wait for Foundry canvasReady before rebuilding Ambient Critters. If this repeats, inspect canvas readiness and Primary Canvas Group availability."
    });

    return false;
  }

  const scene =
    globalThis.canvas?.scene;

  const sceneId =
    normaliseIdentifier(
      scene?.id
    );

  if (
    !scene ||
    !sceneId
  ) {
    resetRuntime(
      runtime
    );

    reportPopulationRenderUnavailable({
      code:
        "population.no-active-scene",
      message:
        "No active Scene is available for Ambient Critters.",
      context: {
        phase:
          "render-start",
        hadScene:
          Boolean(scene),
        sceneId
      },
      nextAction:
        "Confirm an active Scene is loaded before rebuilding Ambient Critters."
    });

    return false;
  }

  runtime.sceneId =
    sceneId;

  let configuration;
  let preset;
  let requestedPopulation;
  let populationContext;
  let populationEntries;

  try {
    const selection =
      resolveSceneCritterSelection(
        scene
      );

    configuration =
      selection.configuration;

    preset =
      resolveActiveSceneSelectionPreset(
        selection
      );

    requestedPopulation =
      selection.totalRequestedPopulation;

    populationContext =
      selection.populationContext;

    populationEntries =
      Array.isArray(
        selection.populationEntries
      )
        ? selection.populationEntries
        : [];

    setActiveRuntimeSceneConfiguration(
      runtime,
      {
        configuration,
        preset,
        requestedPopulation,
        populationContext,
        populationEntries
      }
    );

    await rebuildActiveSceneWallSnapshot(
      "render-configuration"
    );
    if(!isRuntimeGenerationStillCurrent(runtime,generationId,sceneId))return false;

  } catch (error) {
    if (
      isRuntimeGenerationStillCurrent(
        runtime,
        generationId,
        sceneId
      )
    ) {
      clearRenderedState(
        runtime,
        refreshDebugOverlaySafely
      );

      resetRuntime(
        runtime,
        {
          preserveWebs:
            true
        }
      );
    }

    reportPopulationRenderFailure({
      code:
        "population.scene-configuration-invalid",
      message:
        "The active Scene critter configuration is invalid.",
      context: {
        sceneId,
        phase:
          "configuration-resolution"
      },
      nextAction:
        "Open Scene Configuration and save Ambient Critters settings again. If this persists, inspect the Scene flags.",
      error
    });

    return false;
  }

  if (populationEntries.length === 0) {
    console.log(
      `${MODULE_ID} | No Ambient Critters populations are configured on Scene ${sceneId}.`
    );

    return false;
  }

  const renderablePopulationEntries =
    populationEntries.filter(
      (entry) =>
        Number.isInteger(
          Number(
            entry.requestedPopulation
          )
        ) &&
        Number(
          entry.requestedPopulation
        ) >
          0
    );

  if (renderablePopulationEntries.length === 0) {
    logNoEnabledPopulationEntriesError({
      sceneId,
      requestedPopulation,
      populationContext,
      populationEntries
    });

    return false;
  }

  try {
    const firstEnabledPreset =
      renderablePopulationEntries[0]?.preset;

    const loadedFramesByPresetId =
      new Map();

    for (
      const entry of renderablePopulationEntries
    ) {
      const entryPreset =
        entry.preset;

      const presetId =
        normaliseIdentifier(
          entryPreset?.id
        ) ??
        entry.presetId;

      if (
        !loadedFramesByPresetId.has(
          presetId
        )
      ) {
        loadedFramesByPresetId.set(
          presetId,
          await loadPresetFrames(
            entryPreset
          )
        );
      }
    }

    if (
      !isRuntimeGenerationStillCurrent(
        runtime,
        generationId,
        sceneId
      )
    ) {
      return false;
    }

    if (
      normaliseIdentifier(
        globalThis.canvas?.scene?.id
      ) !==
        sceneId ||
      !isCanvasUsable()
    ) {
      return false;
    }

    const currentConfiguration =
      getSceneCritterConfiguration(
        globalThis.canvas.scene
      );

    if (
      !doSceneConfigurationsStillMatch(
        currentConfiguration,
        configuration
      )
    ) {
      return false;
    }

    await rebuildActiveSceneWallSnapshot(
      "pre-population"
    );
    if(!isRuntimeGenerationStillCurrent(runtime,generationId,sceneId))return false;

    const isCancelled = () => !isRuntimeGenerationStillCurrent(runtime, generationId, sceneId) ||
      normaliseIdentifier(globalThis.canvas?.scene?.id) !== sceneId || !isCanvasUsable();
    const {preparedContexts} = await drainWarmupWork(preparePopulationAllocationContexts({
      runtime, entries: renderablePopulationEntries, loadedFramesByPresetId
    }), {isCancelled});
    const clientAllocations = allocateClientPopulationSlots(renderablePopulationEntries.map(entry => ({
      id: entry.id, demand: preparedContexts.get(entry.id).eligiblePopulation
    })), getMaximumCritterCount());

    let renderedPopulationEntryCount =
      0;

    for (
      const [
        entryIndex,
        entry
      ] of renderablePopulationEntries.entries()
    ) {
      const entryPreset =
        entry.preset;

      const presetId =
        normaliseIdentifier(
          entryPreset?.id
        ) ??
        entry.presetId;

      const frames =
        loadedFramesByPresetId.get(
          presetId
        );

      await populateCritters(
        runtime,
        entryPreset,
        frames,
        entry.requestedPopulation,
        {
          populationEntry:
            entry,
          replaceExisting:
            entryIndex ===
              0,
          preparedCreationContext: preparedContexts.get(entry.id),
          clientAllocation: clientAllocations.get(entry.id),
          isCancelled
        }
      );

      renderedPopulationEntryCount +=
        1;

      if (!isRuntimeGenerationStillCurrent(runtime, generationId, sceneId)) return false;
    }

    if (
      normaliseRuntimeCritterCount(
        runtime
      ) ===
        0
    ) {
      logNoRenderedCrittersError({
        sceneId,
        requestedPopulation,
        renderablePopulationEntries,
        loadedFramesByPresetId,
        runtime
      });

      return false;
    }

    reapplyLocalSceneLifecycleState(
      sceneId
    );

    synchroniseRuntimeEcologySceneConfiguration(
      runtime,
      runtime.activeSceneConfiguration ??
      {
        configuration,
        preset,
        requestedPopulation,
        populationContext,
        populationEntries
      }
    );

    startAnimationTicker(
      runtime,
      firstEnabledPreset
    );

    const populationLevelSummary =
      formatRuntimePopulationLevelForLog(
        runtime
      );

    console.log(
      `${MODULE_ID} | Started ${runtime.critters.length} critters across ${renderedPopulationEntryCount} population${renderedPopulationEntryCount === 1 ? "" : "s"} from ${formatPopulationEntriesForLog(renderablePopulationEntries)} with requested population ${requestedPopulation}, Scene area ${formatPopulationSceneAreaForLog(populationContext)}, ${populationLevelSummary}, and ${runtime.trails.length} procedural trails on Scene ${sceneId}.`
    );

    return true;
  } catch (error) {
    if (
      isRuntimeGenerationStillCurrent(
        runtime,
        generationId,
        sceneId
      )
    ) {
      clearRenderedState(
        runtime,
        refreshDebugOverlaySafely
      );

      resetRuntime(
        runtime,
        {
          preserveWebs:
            true
        }
      );
    }

    if (error instanceof WarmupCancelledError) return false;

    reportPopulationRenderFailure({
      code:
        "population.start-failed",
      message:
        "Failed to start the configured critter population.",
      context: {
        sceneId,
        requestedPopulation,
        enabledPopulationEntryCount:
          renderablePopulationEntries.length,
        populationEntries:
          normalisePopulationEntryDiagnostics(
            renderablePopulationEntries
          )
      },
      nextAction:
        "Check the original error stack plus asset loading, Region placement, wall snapshots, and population renderer diagnostics.",
      error
    });

    return false;
  }
}

/** Resolve expensive Region/type/placement inputs once per population, yielding
 * between entries before any sprites or warm-up are created. */
function* preparePopulationAllocationContexts({runtime, entries, loadedFramesByPresetId}) {
  const preparedContexts = new Map();
  for (const entry of entries) {
    const presetId = normaliseIdentifier(entry.preset?.id) ?? entry.presetId;
    preparedContexts.set(entry.id, prepareRenderedPopulationAllocation(runtime, entry.preset,
      loadedFramesByPresetId.get(presetId), entry.requestedPopulation, entry));
    yield;
  }
  return {preparedContexts};
}

function reportPopulationRenderUnavailable({
  code,
  message,
  context,
  nextAction
}) {
  reportDiagnostic({
    code,
    severity:
      "warn",
    message,
    context,
    nextAction
  });
}

function reportPopulationRenderFailure({
  code,
  message,
  context,
  nextAction,
  error
}) {
  reportDiagnostic({
    code,
    severity:
      "error",
    message,
    context,
    nextAction,
    error
  });
}

/**
 * Resolve the runtime active preset from the resolved population entries.
 *
 * The active runtime snapshot still carries one preset for diagnostics and
 * older animation paths. The Scene-selection object no longer exposes a
 * single-population preset alias, so this derives that value from the first
 * resolved population entry and falls back to the Scene-level configuration
 * preset only for empty configurations.
 *
 * @param {object} selection - Resolved Scene selection.
 * @returns {Readonly<object>} Registered immutable preset.
 */
function resolveActiveSceneSelectionPreset(
  selection
) {
  const firstEntry =
    Array.isArray(
      selection?.populationEntries
    )
      ? selection.populationEntries.find(
          (entry) =>
            entry?.enabled ===
              true
        ) ??
        selection.populationEntries[0]
      : null;

  return firstEntry?.preset ??
    resolveSceneCritterPreset(
      selection.configuration
    );
}

/**
 * Log a configured Scene whose population resolution collapsed to zero.
 *
 * @param {object} options - Diagnostic values.
 * @param {string|null} options.sceneId - Active Scene identifier.
 * @param {number} options.requestedPopulation - Total requested population.
 * @param {object|null} options.populationContext - Scene-size population context.
 * @param {readonly object[]} options.populationEntries - Resolved entries.
 */
export function logNoEnabledPopulationEntriesError({
  sceneId,
  requestedPopulation,
  populationContext,
  populationEntries
}) {
  const message =
    populationContext?.hasSceneSize === false
      ? `Ambient Critters has configured populations on Scene ${sceneId}, but Scene size could not be resolved, so density-based populations requested 0 critters.`
      : `Ambient Critters has configured populations on Scene ${sceneId}, but none resolved to a positive requested population.`;

  reportDiagnostic({
    code:
      populationContext?.hasSceneSize === false
        ? "population.scene-size-unresolved"
        : "population.no-positive-request",
    severity:
      "error",
    message,
    nextAction:
      populationContext?.hasSceneSize === false
        ? "Check the active Scene dimensions and padding; Ambient Critters could not resolve a positive Scene area for density-based population scaling."
        : "Check configured population rows, preset IDs, intensity/density settings, active time-sensitivity, Region restrictions, and local/type population caps.",
    context:
      {
      sceneId,
      configuredPopulationCount:
        Array.isArray(
          populationEntries
        )
          ? populationEntries.length
          : 0,
      requestedPopulation,
      populationContext:
        normalisePopulationContextDiagnostics(
          populationContext
        ),
      populationEntryCount:
        Array.isArray(
          populationEntries
        )
          ? populationEntries.length
          : 0,
      populationEntries:
        normalisePopulationEntryDiagnostics(
          populationEntries
        )
      }
  });
}

function normalisePopulationContextDiagnostics(
  populationContext
) {
  if (
    !populationContext ||
    typeof populationContext !==
      "object"
  ) {
    return null;
  }

  return {
    densityBasis:
      populationContext.densityBasis ??
      null,
    hasSceneSize:
      populationContext.hasSceneSize ===
        true,
    sceneWidthPx:
      normaliseDiagnosticNumber(
        populationContext.sceneWidthPx
      ),
    sceneHeightPx:
      normaliseDiagnosticNumber(
        populationContext.sceneHeightPx
      ),
    sceneAreaPx:
      normaliseDiagnosticNumber(
        populationContext.sceneAreaPx
      )
  };
}

function normaliseDiagnosticNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : null;
}

/**
 * Log a configured Scene whose requested populations created no critter states.
 *
 * @param {object} options - Diagnostic values.
 * @param {string|null} options.sceneId - Active Scene identifier.
 * @param {number} options.requestedPopulation - Total requested population.
 * @param {readonly object[]} options.renderablePopulationEntries - Entries that should render.
 * @param {Map<string, object[]>} options.loadedFramesByPresetId - Loaded frame sets.
 * @param {object|null} options.runtime - Runtime after population creation.
 */
export function logNoRenderedCrittersError({
  sceneId,
  requestedPopulation,
  renderablePopulationEntries,
  loadedFramesByPresetId,
  runtime
}) {
  const message =
    `Ambient Critters requested ${Number(requestedPopulation)} critters on Scene ${sceneId}, but no critter states were rendered.`;

  reportDiagnostic({
    code:
      "population.no-rendered-critters",
    severity:
      "error",
    message,
    nextAction:
      "Check the per-population diagnostics below: frame loading, Region placement eligibility, caps, time-sensitivity, and renderer runtime counts.",
    context:
      {
      sceneId,
      requestedPopulation,
      renderedCritters:
        normaliseRuntimeCritterCount(
          runtime
        ),
      enabledPopulationEntryCount:
        Array.isArray(
          renderablePopulationEntries
        )
          ? renderablePopulationEntries.length
          : 0,
      populationEntries:
        normaliseRenderedPopulationEntryDiagnostics({
          populationEntries:
            renderablePopulationEntries,
          loadedFramesByPresetId
        }),
      runtimeDiagnostics:
        normaliseRuntimePopulationDiagnostics(
          runtime
        )
      }
  });
}

function normalisePopulationEntryDiagnostics(
  populationEntries
) {
  return (
    Array.isArray(
      populationEntries
    )
      ? populationEntries
      : []
  ).map(
    (
      entry
    ) => ({
      id:
        entry?.id ??
        null,
      enabled:
        entry?.enabled ===
          true,
      presetId:
        entry?.presetId ??
        entry?.preset?.id ??
        null,
      requestedPopulation:
        entry?.requestedPopulation ??
        null
    })
  );
}

function normaliseRenderedPopulationEntryDiagnostics({
  populationEntries,
  loadedFramesByPresetId
}) {
  return (
    Array.isArray(
      populationEntries
    )
      ? populationEntries
      : []
  ).map(
    (
      entry
    ) => {
      const presetId =
        normaliseIdentifier(
          entry?.preset?.id
        ) ??
        normaliseIdentifier(
          entry?.presetId
        );

      const loadedFrames =
        presetId &&
        loadedFramesByPresetId instanceof
          Map
          ? loadedFramesByPresetId.get(
              presetId
            )
          : null;

      return {
        id:
          entry?.id ??
          null,
        enabled:
          entry?.enabled ===
            true,
        typeId:
          entry?.preset?.typeId ??
          entry?.typeId ??
          null,
        presetId:
          presetId ??
          null,
        requestedPopulation:
          entry?.requestedPopulation ??
          null,
        loadedFrameCount:
          Array.isArray(
            loadedFrames
          )
            ? loadedFrames.length
            : null
      };
    }
  );
}

function normaliseRuntimeCritterCount(
  runtime
) {
  return Array.isArray(
    runtime?.critters
  )
    ? runtime.critters.length
    : 0;
}

function normaliseRuntimePopulationDiagnostics(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  return {
    requestedPopulation:
      runtime.requestedPopulation ??
      null,
    renderedPopulation:
      runtime.renderedPopulation ??
      runtime.populationRendered ??
      null,
    currentPopulationRequested:
      runtime.currentPopulationRequested ??
      null,
    populationDiagnostics:
      runtime.populationDiagnostics ??
      null,
    populationDiagnosticsList:
      Array.isArray(
        runtime.populationDiagnosticsList
      )
        ? runtime.populationDiagnosticsList
        : null
  };
}
