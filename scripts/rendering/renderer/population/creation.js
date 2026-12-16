// scripts/rendering/renderer/population/creation.js

import {logDebug} from '../../../diagnostics/loggingPolicy.js';

/**
 * Purpose
 *
 * This renderer module creates the local mutable critter states and their PIXI
 * sprites for the active Scene population. It owns population-size clamping,
 * stable slot identity, lifecycle/squish state application, and warmup
 * attachment. It does not own Scene configuration, wall snapshot construction,
 * critter behaviour updates, or long-lived authoritative squashing state.
 */

import {
  MODULE_ID
} from "../../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  runCritterWarmupAsync
} from "../../warmup/populationWarmup.js";

import { WarmupCancelledError } from "../../warmup/warmupScheduler.js";

import {destroyCritterSprites} from "./disposal.js";

import {
  bindRenderedPopulationSharedState
} from "./sharedStateBinding.js";

import {
  bindRenderedPopulationRuntime,
  setRenderedPopulationRuntimeBinding
} from "./runtimeBinding.js";

import {
  createRenderedCritterStateSlots
} from "../critter/stateCreation.js";

import {
  applyFinalWarmupRenderStateAndAttach
} from "../critter/spriteApplication.js";

import {
  prepareContainerRegionOcclusionMask
} from "../critter/regionOcclusionMask.js";

import {
  recordRuntimePopulationCompletion,
  recordRuntimePopulationRequest
} from "./creationDiagnostics.js";

import {
  formatPopulationSceneAreaForLog
} from "./contextResolution.js";

import {
  createRenderedPopulationCreationContext,
  finishRenderedPopulationCreationContext
} from "./creationContext.js";

import {
  beginRenderedPopulationCreation,
  getPendingRenderedPopulationCreationBoundary,
  stageRenderedPopulationCreation,
  isRenderedPopulationCreationCurrent,
  prepareRenderedPopulationCommit,
  commitRenderedPopulationCreation,
  rollbackStagedRenderedPopulationCreation
} from "./creationRollback.js";

import {
  refreshPopulationTimeSensitivityState
} from "../../../time/timeSensitivityRuntime.js";

/** Prepare immutable eligible demand without sprites, containers or warm-up. */
export function prepareRenderedPopulationAllocation(runtime, preset, frames, requestedPopulation, populationEntry) {
  const entry = requirePopulationEntryForRendering(populationEntry);
  return createRenderedPopulationCreationContext({runtime,
    preset: createPopulationPresetView({preset, populationEntry: entry}), frames,
    requestedPopulation, populationEntry: entry, prepareOnly: true});
}

/**
 * Populate the active container through the preset's registered CritterType.
 *
 * The requested population has already been resolved from the active Scene's
 * semantic intensity, active Scene size, and registered CritterType density
 * rules. The renderer does not reinterpret intensity. It only applies:
 *
 * - The local device safety ceiling.
 * - The critter type's supported stable-population maximum.
 *
 * Every permitted stable slot is created, including slots with an active death
 * record. Dead critters are never skipped or replaced by later indices.
 *
 * For each slot the renderer resolves, in order:
 *
 * - Stable critter ID.
 * - Current local lifecycle number.
 * - Current authoritative respawn seed.
 * - Current lifecycle-bound squish progress.
 * - Type-specific initial state and PIXI sprite.
 * - Unscaled species size, Scene scale, and grid-size scale composition.
 * - Active authoritative death record, when present.
 * - Current death-hold or fading render state.
 *
 * Different clients may render different population counts, but an equal
 * preset index always identifies the same stable slot.
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @param {object} preset - Registered immutable critter preset.
 * @param {object[]} frames - Loaded populated frame textures.
 * @param {number} requestedPopulation
 *   Scene/type-resolved population before local limits.
 * @param {object} options - Population creation options.
 * @param {object} options.populationEntry - Resolved Scene population entry.
 * @returns {Promise<object[]>} Created local critter runtime states.
 */
export async function populateCritters(
  runtime,
  preset,
  frames,
  requestedPopulation,
  options = {}
) {
  const safeOptions =
    options &&
    typeof options ===
      "object" &&
    !Array.isArray(
      options
    )
      ? options
      : {};

  const populationEntry =
    requirePopulationEntryForRendering(
      safeOptions.populationEntry
    );

  const populationPreset =
    createPopulationPresetView({
      preset,
      populationEntry
    });

  const populationLoadStartedAt =
    readRendererTimingNow();

  const replaceExisting =
    safeOptions.replaceExisting !==
      false;

  const creationContextStartedAt =
    readRendererTimingNow();

  const prepared = safeOptions.preparedCreationContext;
  if (prepared && (prepared.runtime !== runtime || prepared.preset?.id !== populationPreset.id ||
      prepared.populationId !== populationPreset.populationId || prepared.validRequestedPopulation !== Number(requestedPopulation))) {
    throw new TypeError("Prepared population creation context does not match this population request.");
  }

  if (safeOptions.isCancelled?.()) throw new WarmupCancelledError();
  const boundary = getPendingRenderedPopulationCreationBoundary(runtime);
  if (boundary) {
    const generationId = runtime.generationId, sceneId = runtime.sceneId;
    await boundary;
    if (safeOptions.isCancelled?.() || runtime.generationId !== generationId || runtime.sceneId !== sceneId) throw new WarmupCancelledError();
  }
  const rollbackState = beginRenderedPopulationCreation(runtime, {replaceExisting});
  let critters = [], container = null, populationId = null;
  try {

    const creationContext =
      safeOptions.preparedCreationContext
        ? finishRenderedPopulationCreationContext(safeOptions.preparedCreationContext, {
            replaceExisting, clientAllocation: safeOptions.clientAllocation ?? null
          })
        : createRenderedPopulationCreationContext({
        runtime,
        preset:
          populationPreset,
        frames,
        requestedPopulation,
        populationEntry,
        replaceExisting
      });

    const populationLoadTimings =
      {
        creationContextMs:
          resolveElapsedRendererTimingMs(
            creationContextStartedAt
          ),
        sharedStateMs:
          0,
        stateSlotsMs:
          0,
        initialPopulationStateMs:
          0,
        runtimeBindingMs:
          0,
        warmupMs:
          0,
        attachmentMs:
          0
      };

    const {
      critterType,
      container: createdContainer,
      sceneId,
      sceneRect,
      sceneScale,
      gridSizeScale,
      environment,
      renderPolicy,
      populationEntry:
        resolvedPopulationEntry,
      populationId: createdPopulationId,
      populationLevel,
      regionRestrictionIndex,
      wallContextSnapshot,
      validRequestedPopulation,
      regionDensityAdjustedPopulation,
      cappedRenderedPopulation,
      timeSensitivityPreview,
      regionPlacementEligibility,
      clientMaximum,
      typeMaximum,
      renderedPopulation
    } = creationContext;
    container = createdContainer;
    populationId = createdPopulationId;

    if (replaceExisting) {
      rollbackState.replacementStarted = true;
      destroyCritterSprites(
        runtime
      );
    }

    recordRuntimePopulationRequest({
      runtime,
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      requestedPopulation:
        validRequestedPopulation,
      renderedPopulation,
      clientMaximum,
      typeMaximum,
      populationLevel,
      renderPolicy,
      wallContextSnapshot
    });

    reportZeroRenderedPopulationFailure({
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      preset:
        populationPreset,
      critterType,
      populationLevel,
      validRequestedPopulation,
      regionDensityAdjustedPopulation,
      cappedRenderedPopulation,
      renderedPopulation,
      clientAllocation: creationContext.clientAllocation,
      clientMaximum,
      typeMaximum,
      timeSensitivityPreview,
      regionPlacementEligibility
    });

    if (replaceExisting) {
      setRenderedPopulationRuntimeBinding(
        runtime,
        0
      );
    }

    if (replaceExisting) {
      runtime.warmupResult =
        null;
      runtime.warmupResultsByPopulationId =
        new Map();
    } else if (!(runtime.warmupResultsByPopulationId instanceof Map)) {
      runtime.warmupResultsByPopulationId =
        new Map();
    }

    const currentTime =
      Date.now();

    const initialEntropySeed =
      createInitialRenderEntropySeed(
        currentTime
      );

    const previousRuntimeTrails =
      replaceExisting
        ? []
        : normaliseRuntimeCritterArray(
            runtime.trails
          );

    const sharedStateStartedAt =
      readRendererTimingNow();

    const sharedStateBinding =
      bindRenderedPopulationSharedState({
        runtime,
        preset:
          populationPreset,
        populationPreset,
        population:
          resolvedPopulationEntry,
        populationEntry:
          resolvedPopulationEntry,
        critterType,
        sceneRect,
        renderedPopulation,
        environment,
        regionRestrictionIndex,
        populationLevel,
        renderPolicy,
        wallContextSnapshot
      });

    populationLoadTimings.sharedStateMs =
      resolveElapsedRendererTimingMs(
        sharedStateStartedAt
      );

    const {
      sharedPopulationState,
      trails
    } = sharedStateBinding;

    if (!replaceExisting) {
      runtime.trails =
        [
          ...previousRuntimeTrails,
          ...normaliseRuntimeCritterArray(
            trails
          )
        ];
    }

    const stateSlotsStartedAt =
      readRendererTimingNow();

    critters =
      createRenderedCritterStateSlots({
        critters,
        runtime,
        sceneId,
        preset:
          populationPreset,
        populationPreset,
        population:
          resolvedPopulationEntry,
        populationEntry:
          resolvedPopulationEntry,
        critterType,
        frames,
        sceneRect,
        renderedPopulation,
        sharedPopulationState,
        environment,
        populationLevel,
        renderPolicy,
        trails,
        sceneScale,
        gridSizeScale,
        initialEntropySeed,
        currentTime
      });

    populationLoadTimings.stateSlotsMs =
      resolveElapsedRendererTimingMs(
        stateSlotsStartedAt
      );

    applyRenderedCritterPopulationIdentity({
      critters,
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      preset:
        populationPreset,
      populationLevel,
      renderPolicy
    });

    const initialPopulationStateStartedAt =
      readRendererTimingNow();

    prepareCritterTypeInitialPopulationState({
      critterType,
      runtime,
      critters,
      preset:
        populationPreset,
      populationEntry:
        resolvedPopulationEntry,
      environment,
      populationLevel,
      renderPolicy,
      sceneRect,
      sharedPopulationState,
      currentTime
    });

    populationLoadTimings.initialPopulationStateMs =
      resolveElapsedRendererTimingMs(
        initialPopulationStateStartedAt
      );

    runtime.critters =
      replaceExisting
        ? critters
        : [
            ...normaliseRuntimeCritterArray(
              runtime.critters
            ),
            ...critters
          ];

    if (replaceExisting || !runtime.activePreset) {
      runtime.activePreset =
        populationPreset;
    }

    const runtimeBindingStartedAt =
      readRendererTimingNow();

    const critterPopulation =
      bindRenderedPopulationRuntime({
        runtime,
        preset:
          populationPreset,
        populationPreset,
        critterType,
        critters,
        sharedPopulationState,
        environment,
        populationLevel,
        renderPolicy,
        wallContextSnapshot,
        populationEntry:
          resolvedPopulationEntry,
        replaceExisting,
        deferRetirement: true,
        requestedPopulation:
          validRequestedPopulation,
        renderedPopulation
      });

    critterPopulation.renderCreationPending = true;

    refreshPopulationTimeSensitivityState({
      runtime,
      population:
        critterPopulation,
      currentTime
    });

    populationLoadTimings.runtimeBindingMs =
      resolveElapsedRendererTimingMs(
        runtimeBindingStartedAt
      );

    const warmupStartedAt =
      readRendererTimingNow();

    stageRenderedPopulationCreation(rollbackState, populationId, {container, critters});

    const warmupResult =
      await runCritterWarmupAsync({
        runtime,
        critterType,
        preset:
          populationPreset,
        populationPreset,
        population:
          critterPopulation,
        populationEntry:
          resolvedPopulationEntry,
        critters,
        sceneRect,
        environment:
          environment,

        populationLevel,

        renderPolicy,

        sharedPopulationState,

        trails,

        currentTime
      }, {isCancelled: () => safeOptions.isCancelled?.() || !isRenderedPopulationCreationCurrent(rollbackState)});

    if (safeOptions.isCancelled?.() || !isRenderedPopulationCreationCurrent(rollbackState)) throw new WarmupCancelledError();

    populationLoadTimings.warmupMs =
      resolveElapsedRendererTimingMs(
        warmupStartedAt
      );

    applyRenderedCritterPopulationIdentity({
      critters,
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      preset:
        populationPreset,
      populationLevel,
      renderPolicy
    });

    runtime.warmupResult =
      warmupResult;

    runtime.warmupResultsByPopulationId.set(
      populationId,
      warmupResult
    );

    const attachmentStartedAt =
      readRendererTimingNow();

    /*
     * Scene-edge clipping and Occluded Region geometry belong to the
     * population container. Prepare the one static mask after replacement
     * disposal but before sprite attachment, so even the initial render-state
     * pass avoids per-critter Region queries and mask redraws.
     */
    prepareContainerRegionOcclusionMask({
      container,
      environment
    });

    applyFinalWarmupRenderStateAndAttach({
      container,
      critters,
      frames,
      renderContext:
        runtime
    });

    applyPopulationLevelToRenderedDisplayObjects({
      container,
      critters,
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      preset:
        populationPreset,
      populationLevel,
      renderPolicy
    });

    populationLoadTimings.attachmentMs =
      resolveElapsedRendererTimingMs(
        attachmentStartedAt
      );

    runtime.critters =
      replaceExisting
        ? critters
        : normaliseRuntimeCritterArray(
            runtime.critters
          );

    if (replaceExisting || !runtime.activePreset) {
      runtime.activePreset =
        preset;
    }

    prepareRenderedPopulationCommit(rollbackState);
    setRenderedPopulationRuntimeBinding(
      runtime,
      countRuntimeCritters(
        runtime
      )
    );

    recordRuntimePopulationCompletion({
      runtime,
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      requestedPopulation:
        validRequestedPopulation,
      renderedPopulation,
      clientMaximum,
      typeMaximum,
      populationLevel,
      renderPolicy,
      wallContextSnapshot
    });

    logDebug(
      `${MODULE_ID} | Renderer population "${populationId}" request ${validRequestedPopulation}, rendered ${renderedPopulation}, local maximum ${clientMaximum}, type maximum ${typeMaximum}, Scene area ${formatPopulationSceneAreaForLog(runtime.populationContext)}.`
    );

    reportPopulationLoadingTimings({
      populationId,
      populationEntry:
        resolvedPopulationEntry,
      preset:
        populationPreset,
      critters,
      requestedPopulation:
        validRequestedPopulation,
      regionDensityAdjustedPopulation,
      cappedRenderedPopulation,
      renderedPopulation,
      timings:
        {
          ...populationLoadTimings,
          totalMs:
            resolveElapsedRendererTimingMs(
              populationLoadStartedAt
            )
        },
      warmupResult:
        runtime.warmupResultsByPopulationId?.get(
          populationId
        ) ??
        runtime.warmupResult ??
        null
    });

    runtime.textureRefreshRequested =
      true;

    commitRenderedPopulationCreation(rollbackState);
    critterPopulation.renderCreationPending = false;
    return critters;
  } catch (error) {
    rollbackStagedRenderedPopulationCreation(rollbackState, {container, critters, populationId});
    throw error;
  }
}


/**
 * Let the registered critter type prepare its complete freshly created
 * population before hidden warm-up.
 *
 * This is deliberately a generic type hook. Renderer orchestration does not
 * import spider, fish, bird, or other species modules directly.
 *
 * @param {object} options - Initial population values.
 * @returns {unknown} Optional type-owned preparation result.
 */
function prepareCritterTypeInitialPopulationState({
  critterType,
  runtime,
  critters,
  preset,
  populationEntry,
  environment,
  populationLevel,
  renderPolicy,
  sceneRect,
  sharedPopulationState,
  currentTime
}) {
  if (
    typeof critterType?.prepareInitialPopulationState !==
      "function"
  ) {
    return null;
  }

  return critterType.prepareInitialPopulationState({
    runtime,
    critters,
    preset,
    population:
      populationEntry,
    populationEntry,
    environment,
    populationLevel,
    renderPolicy,
    sceneRect,
    sharedPopulationState,
    wallSegments:
      typeof environment?.getMovementWalls ===
        "function"
        ? environment.getMovementWalls()
        : environment?.walls?.movement ??
          [],
    currentTime
  });
}


/**
 * Emit a clear console error when a requested population cannot create slots.
 *
 * Time-sensitivity dormancy can intentionally suppress initial rendering, so
 * this only reports configuration/placement/cap failures that otherwise look
 * like silent spawn failure.
 *
 * @param {object} options - Population creation diagnostics.
 */
export function reportZeroRenderedPopulationFailure({
  populationId = null,
  populationEntry = null,
  preset = null,
  critterType = null,
  populationLevel = null,
  validRequestedPopulation,
  regionDensityAdjustedPopulation,
  cappedRenderedPopulation,
  renderedPopulation,
  clientAllocation = null,
  clientMaximum,
  typeMaximum,
  timeSensitivityPreview = null,
  regionPlacementEligibility = null
}) {
  if (
    Number(
      validRequestedPopulation
    ) <=
      0 ||
    Number(
      renderedPopulation
    ) >
      0
  ) {
    return;
  }

  // A zero share is an intentional device-cap decision when fewer slots than
  // eligible populations are available. Keep placement/Region failure diagnostics.
  if (clientAllocation === 0 && regionDensityAdjustedPopulation > 0 &&
      regionPlacementEligibility?.eligible !== false) return;

  const reason =
    resolveZeroRenderedPopulationReason({
      regionDensityAdjustedPopulation,
      cappedRenderedPopulation,
      timeSensitivityPreview,
      regionPlacementEligibility
    });

  if (!reason) {
    return;
  }

  const resolvedPopulationId =
    populationId ??
    populationEntry?.id ??
    populationEntry?.populationId ??
    "unknown";

  const typeId =
    preset?.typeId ??
    critterType?.typeId ??
    populationEntry?.typeId ??
    "unknown";

  const presetId =
    preset?.id ??
    populationEntry?.presetId ??
    "unknown";

  reportDiagnostic({
    code:
      "rendering.population.zero-rendered",
    severity:
      "error",
    message:
      `Population "${resolvedPopulationId}" (${typeId}/${presetId}) requested ${validRequestedPopulation} critters but rendered 0. ${reason}`,
    context: {
      populationId:
        resolvedPopulationId,
      typeId,
      presetId,
      requestedPopulation:
        validRequestedPopulation,
      regionDensityAdjustedPopulation,
      cappedRenderedPopulation,
      clientMaximum,
      typeMaximum,
      level:
        formatPopulationLevelForDiagnostics(
          populationLevel
        )
    },
    nextAction:
      "Check population limits, Region restrictions, and Scene area configuration; this population could not render any critters."
  });
}

/**
 * Emit population load and warm-up timing details for console diagnostics.
 *
 * @param {object} options - Timing values.
 */
function reportPopulationLoadingTimings({
  populationId = null,
  populationEntry = null,
  preset = null,
  critters = [],
  requestedPopulation,
  regionDensityAdjustedPopulation,
  cappedRenderedPopulation,
  renderedPopulation,
  timings = null,
  warmupResult = null
}) {
  const resolvedPopulationId =
    populationId ??
    populationEntry?.id ??
    populationEntry?.populationId ??
    "unknown";

  const typeId =
    preset?.typeId ??
    populationEntry?.typeId ??
    "unknown";

  const presetId =
    preset?.id ??
    populationEntry?.presetId ??
    "unknown";

  const critterCount =
    normaliseRuntimeCritterArray(
      critters
    ).length;

  logDebug(
    `${MODULE_ID} | Population "${resolvedPopulationId}" (${typeId}/${presetId}) load timing: total ${formatRendererTimingMs(timings?.totalMs)}; context ${formatRendererTimingMs(timings?.creationContextMs)}, shared state ${formatRendererTimingMs(timings?.sharedStateMs)}, state slots ${formatRendererTimingMs(timings?.stateSlotsMs)}, initial population state ${formatRendererTimingMs(timings?.initialPopulationStateMs)}, runtime bind ${formatRendererTimingMs(timings?.runtimeBindingMs)}, warm-up ${formatRendererTimingMs(timings?.warmupMs)}, attach ${formatRendererTimingMs(timings?.attachmentMs)}. Requested ${formatPopulationDiagnosticCount(requestedPopulation)}, region-adjusted ${formatPopulationDiagnosticCount(regionDensityAdjustedPopulation)}, capped ${formatPopulationDiagnosticCount(cappedRenderedPopulation)}, rendered ${formatPopulationDiagnosticCount(renderedPopulation)}, local critters ${critterCount}.`
  );

  logDebug(
    `${MODULE_ID} | Population "${resolvedPopulationId}" warm-up timing: ${formatWarmupStatusForLog(warmupResult)} in ${formatRendererTimingMs(timings?.warmupMs)}; simulated ${formatRendererTimingMs(warmupResult?.simulatedMs)}, steps ${formatWarmupStepsForLog(warmupResult)}, step size ${formatRendererTimingMs(warmupResult?.configuration?.stepMs)}, update budget ${formatWarmupUpdateBudgetForLog(warmupResult)}, critters ${critterCount}, yields ${warmupResult?.yieldCount ?? 0}, maximum slice ${formatRendererTimingMs(warmupResult?.maximumSliceMs)}, reason ${String(warmupResult?.reason ?? "unknown")}.`
  );
}

function formatWarmupStatusForLog(
  warmupResult
) {
  if (
    warmupResult?.enabled !==
      true
  ) {
    return "disabled";
  }

  return warmupResult.skipped ===
    true
    ? "skipped"
    : "completed";
}

function formatWarmupStepsForLog(
  warmupResult
) {
  const completedSteps =
    formatPopulationDiagnosticCount(
      warmupResult?.stepCount
    );

  const configuredSteps =
    formatPopulationDiagnosticCount(
      warmupResult?.configuration?.stepCount
    );

  return `${completedSteps}/${configuredSteps}`;
}

function formatWarmupUpdateBudgetForLog(
  warmupResult
) {
  const maximumUpdates =
    Number(
      warmupResult?.configuration?.maximumUpdates
    );

  return Number.isFinite(
    maximumUpdates
  ) &&
    maximumUpdates >
      0
    ? String(
        Math.floor(
          maximumUpdates
        )
      )
    : "unbounded";
}

function resolveZeroRenderedPopulationReason({
  regionDensityAdjustedPopulation,
  cappedRenderedPopulation,
  timeSensitivityPreview,
  regionPlacementEligibility
}) {
  if (
    Number(
      regionDensityAdjustedPopulation
    ) <=
      0
  ) {
    return "Region density adjustment resolved to 0 allowed critters; check Confine/Exclude Region tags and the population level.";
  }

  if (
    regionPlacementEligibility?.eligible === false
  ) {
    return `No legal initial placement point was found (${String(regionPlacementEligibility.reason ?? "unknown reason")}); check Spawn/Confine/Exclude Regions, species habitat rules, and population level/elevation.`;
  }

  if (
    Number(
      cappedRenderedPopulation
    ) <=
      0
  ) {
    return "Population limits capped the render count to 0.";
  }

  if (
    timeSensitivityPreview?.initiallyRenderable ===
      false
  ) {
    return null;
  }

  return "Population creation preflight resolved to 0 for an unknown reason.";
}

function formatPopulationDiagnosticCount(
  value
) {
  const count =
    Number(
      value
    );

  return Number.isFinite(
    count
  )
    ? String(
        count
      )
    : "unknown";
}

function formatRendererTimingMs(
  value
) {
  const durationMs =
    Number(
      value
    );

  if (
    !Number.isFinite(
      durationMs
    )
  ) {
    return "unknown";
  }

  const roundedMs =
    durationMs >=
      100
      ? durationMs.toFixed(
          0
        )
      : durationMs >=
          10
        ? durationMs.toFixed(
            1
          )
        : durationMs.toFixed(
            2
          );

  return `${roundedMs}ms`;
}

function readRendererTimingNow() {
  const performanceNow =
    Number(
      globalThis.performance?.now?.()
    );

  if (
    Number.isFinite(
      performanceNow
    )
  ) {
    return performanceNow;
  }

  return Date.now();
}

function resolveElapsedRendererTimingMs(
  startTime
) {
  const start =
    Number(
      startTime
    );

  if (
    !Number.isFinite(
      start
    )
  ) {
    return null;
  }

  return Math.max(
    0,
    readRendererTimingNow() -
      start
  );
}

function formatPopulationLevelForDiagnostics(
  populationLevel
) {
  if (
    !populationLevel ||
    typeof populationLevel !==
      "object"
  ) {
    return "unknown";
  }

  const label =
    populationLevel.levelLabel ??
    populationLevel.levelId ??
    populationLevel.provider ??
    populationLevel.levelProvider ??
    "unknown";

  const band =
    populationLevel.elevationBand;

  if (
    band &&
    typeof band ===
      "object"
  ) {
    const top =
      Number(
        band.top
      );

    const bottom =
      Number(
        band.bottom
      );

    if (
      Number.isFinite(
        top
      ) &&
      Number.isFinite(
        bottom
      )
    ) {
      return `${String(label)} [${bottom},${top}]`;
    }
  }

  return String(
    label
  );
}


/**
 * Create a replacement preset view carrying this population entry id.
 *
 * @param {object} options - Preset view values.
 * @returns {Readonly<object>} Population preset view.
 */
function createPopulationPresetView({
  preset,
  populationEntry
}) {
  const identity =
    resolvePopulationIdentity({
      preset,
      populationEntry
    });

  return Object.freeze({
    ...preset,
    populationId:
      identity.populationId,
    populationEntryId:
      identity.populationEntryId
  });
}



/**
 * Stamp stable population identity and policy metadata onto critter states.
 *
 * Some older renderer paths derive the stable critter id from the population
 * entry id but leave critter.populationId behind on the preset or legacy active
 * population id. Multi-population region, level, squashing, and diagnostics
 * use critter.populationId as an ownership key, so every created state is
 * normalised back to the resolved population entry before warmup and after
 * final render attachment.
 *
 * @param {object} options - Identity values.
 */
function applyRenderedCritterPopulationIdentity({
  critters,
  populationId = null,
  populationEntry = null,
  preset = null,
  populationLevel = null,
  renderPolicy = null
}) {
  const identity =
    resolvePopulationIdentity({
      preset,
      populationEntry,
      populationId
    });

  const presetId =
    normaliseOptionalIdentifier(
      preset?.id ??
      populationEntry?.presetId
    );

  for (
    const critter of normaliseRuntimeCritterArray(
      critters
    )
  ) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      continue;
    }

    critter.populationId =
      identity.populationId;

    critter.populationEntryId =
      identity.populationEntryId;

    if (presetId) {
      critter.presetId =
        presetId;
    }

    if (populationLevel) {
      critter.populationLevel =
        populationLevel;

      if (populationLevel.elevationBand) {
        critter.elevationBand =
          populationLevel.elevationBand;
      }
    }

    if (renderPolicy) {
      critter.renderPolicy =
        renderPolicy;

      critter.renderLayerMode =
        renderPolicy.layerMode ??
        critter.renderLayerMode ??
        null;

      critter.renderDepthBand =
        renderPolicy.depthBand ??
        critter.renderDepthBand ??
        null;

      critter.zIndex =
        Number.isFinite(
          Number(
            renderPolicy.zIndex
          )
        )
          ? Number(
              renderPolicy.zIndex
            )
          : critter.zIndex ??
            null;
    }

    applyRenderedCritterAppearance({
      critter,
      populationEntry,
      preset
    });
  }
}

/**
 * Stamp population appearance controls onto a critter state.
 *
 * @param {object} options - Appearance values.
 * @param {object} options.critter - Mutable critter state.
 * @param {object|null} options.populationEntry - Scene population entry.
 * @param {object|null} options.preset - Registered preset.
 */
function applyRenderedCritterAppearance({
  critter,
  populationEntry = null,
  preset = null
}) {
  const fishOpacity =
    normaliseUnitIntervalRenderValue({
      value:
        populationEntry?.fishOpacity ??
        preset?.fishOpacity,
      fallback:
        1
    });

  const fishDarkness =
    normaliseUnitIntervalRenderValue({
      value:
        populationEntry?.fishDarkness ??
        preset?.fishDarkness,
      fallback:
        0
    });

  const fishTintColor =
    normaliseHexRenderColour({
      value:
        populationEntry?.fishTintColor ??
        preset?.fishTintColor,
      fallback:
        "#6aaec7"
    });

  const fishTintStrength =
    normaliseUnitIntervalRenderValue({
      value:
        populationEntry?.fishTintStrength ??
        preset?.fishTintStrength,
      fallback:
        0
    });

  critter.appearanceOpacityMultiplier =
    fishOpacity;

  critter.fishOpacity =
    fishOpacity;

  critter.underwaterDarkness =
    fishDarkness;

  critter.fishDarkness =
    fishDarkness;

  critter.waterTintColor =
    fishTintColor;

  critter.fishTintColor =
    fishTintColor;

  critter.waterTintStrength =
    fishTintStrength;

  critter.fishTintStrength =
    fishTintStrength;
}

/**
 * Normalise one render appearance value into 0..1.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate value.
 * @param {number} options.fallback - Fallback value.
 * @returns {number} Clamped value.
 */
function normaliseUnitIntervalRenderValue({
  value,
  fallback
}) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return fallback;
  }

  return Math.min(
    1,
    Math.max(
      0,
      numericValue
    )
  );
}

/**
 * Normalise a render colour into #rrggbb.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate colour.
 * @param {string} options.fallback - Fallback colour.
 * @returns {string} Normalised colour.
 */
function normaliseHexRenderColour({
  value,
  fallback
}) {
  if (
    typeof value !==
      "string"
  ) {
    return fallback;
  }

  const text =
    value
      .trim()
      .toLowerCase();

  const shorthand =
    /^#?([0-9a-f]{3})$/u.exec(
      text
    );

  if (shorthand) {
    return `#${shorthand[1]
      .split("")
      .map(
        (
          value
        ) =>
          `${value}${value}`
      )
      .join("")}`;
  }

  const full =
    /^#?([0-9a-f]{6})$/u.exec(
      text
    );

  return full
    ? `#${full[1]}`
    : fallback;
}

/**
 * Resolve the canonical identity for one rendered population.
 *
 * @param {object} options - Identity sources.
 * @returns {Readonly<{populationId:string,populationEntryId:string}>} Identity.
 */
function resolvePopulationIdentity({
  preset = null,
  populationEntry = null,
  populationId = null
}) {
  const resolvedPopulationId =
    normaliseOptionalIdentifier(
      populationId
    ) ??
    normaliseOptionalIdentifier(
      populationEntry?.id
    ) ??
    normaliseOptionalIdentifier(
      populationEntry?.populationId
    ) ??
    normaliseOptionalIdentifier(
      preset?.populationId
    ) ??
    normaliseOptionalIdentifier(
      preset?.id
    ) ??
    "active-population";

  const resolvedPopulationEntryId =
    normaliseOptionalIdentifier(
      populationEntry?.id
    ) ??
    normaliseOptionalIdentifier(
      populationEntry?.populationId
    ) ??
    resolvedPopulationId;

  return Object.freeze({
    populationId:
      resolvedPopulationId,
    populationEntryId:
      resolvedPopulationEntryId
  });
}

/**
 * Reapply population elevation after sprite attachment.
 *
 * The renderer prepares the container before final sprite attachment, but the
 * Foundry compatibility attachment path may reconfigure the container while it
 * is being added to the Primary Canvas Group. v13 Levels sorting and tile
 * occlusion are sensitive to the display object's elevation, so this helper
 * stamps the resolved population point elevation after attachment and mirrors
 * it to each critter sprite where possible.
 *
 * @param {object} options - Display-object values.
 */
function applyPopulationLevelToRenderedDisplayObjects({
  container,
  critters,
  populationId = null,
  populationEntry = null,
  preset = null,
  populationLevel,
  renderPolicy = null
}) {
  applyRenderedCritterPopulationIdentity({
    critters,
    populationId,
    populationEntry,
    preset,
    populationLevel,
    renderPolicy
  });

  const elevation =
    resolvePopulationPointElevation(
      populationLevel?.elevationBand
    );

  applyDisplayObjectElevation(
    container,
    elevation
  );

  for (
    const critter of normaliseRuntimeCritterArray(
      critters
    )
  ) {
    critter.elevation =
      elevation;

    if (
      populationLevel?.elevationBand
    ) {
      critter.elevationBand =
        populationLevel.elevationBand;

      critter.populationLevel =
        populationLevel;
    }

    applyDisplayObjectElevation(
      critter.sprite ??
      critter.displayObject ??
      critter.container ??
      null,
      elevation
    );
  }

  markDisplayParentForSorting(
    container?.parent
  );
}

/**
 * Apply one elevation to a PIXI/Primary display object defensively.
 *
 * @param {object|null} displayObject - Candidate display object.
 * @param {number} elevation - Elevation value.
 */
function applyDisplayObjectElevation(
  displayObject,
  elevation
) {
  if (
    !displayObject ||
    typeof displayObject !== "object"
  ) {
    return;
  }

  displayObject.elevation =
    elevation;

  if (
    "sortDirty" in displayObject
  ) {
    displayObject.sortDirty =
      true;
  }

  markDisplayParentForSorting(
    displayObject.parent
  );
}

/**
 * Mark a display parent for sorting after elevation changes.
 *
 * @param {object|null} parent - Candidate parent.
 */
function markDisplayParentForSorting(
  parent
) {
  if (
    !parent ||
    typeof parent !== "object"
  ) {
    return;
  }

  if (
    "sortDirty" in parent
  ) {
    parent.sortDirty =
      true;
  }

  if (
    "renderDirty" in parent
  ) {
    parent.renderDirty =
      true;
  }

  if (
    typeof parent.sortChildren === "function"
  ) {
    try {
      parent.sortChildren();
    } catch (_error) {
      // Sorting is a best-effort Foundry/PIXI compatibility hint.
    }
  }
}

/**
 * Resolve a representative point elevation from a population band.
 *
 * @param {object|null} elevationBand - Population elevation band.
 * @returns {number} Point elevation.
 */
function resolvePopulationPointElevation(
  elevationBand
) {
  const bottom =
    normaliseElevationBoundary(
      elevationBand?.bottom,
      0
    );

  const top =
    normaliseElevationBoundary(
      elevationBand?.top,
      bottom
    );

  if (
    Number.isFinite(
      bottom
    ) &&
    Number.isFinite(
      top
    )
  ) {
    return (bottom +
      top) /
      2;
  }

  if (
    Number.isFinite(
      bottom
    )
  ) {
    return bottom;
  }

  if (
    Number.isFinite(
      top
    )
  ) {
    return top;
  }

  return 0;
}

/**
 * Normalise one elevation boundary with fallback.
 *
 * @param {unknown} value - Candidate boundary.
 * @param {number} fallback - Fallback elevation.
 * @returns {number} Boundary or fallback.
 */
function normaliseElevationBoundary(
  value,
  fallback
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  if (
    value === Infinity ||
    value === -Infinity
  ) {
    return value;
  }

  const text =
    typeof value === "string"
      ? value.trim().toLowerCase()
      : null;

  if (
    text === "inf" ||
    text === "+inf" ||
    text === "infinity" ||
    text === "+infinity" ||
    text === "∞" ||
    text === "+∞"
  ) {
    return Number.POSITIVE_INFINITY;
  }

  if (
    text === "-inf" ||
    text === "-infinity" ||
    text === "-∞"
  ) {
    return Number.NEGATIVE_INFINITY;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * Count all currently rendered critter states.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {number} Critter count.
 */
function countRuntimeCritters(
  runtime
) {
  return normaliseRuntimeCritterArray(
    runtime?.critters
  ).length;
}

/**
 * Return runtime critters as an array.
 *
 * @param {unknown} value - Candidate critter collection.
 * @returns {object[]} Critter array.
 */
function normaliseRuntimeCritterArray(
  value
) {
  return Array.isArray(
    value
  )
    ? value
    : [];
}

/**
 * Require the resolved Scene population entry for one render pass.
 *
 * @param {unknown} value - Candidate population entry.
 * @returns {object} Population entry.
 */
function requirePopulationEntryForRendering(
  value
) {
  if (
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  ) {
    return value;
  }

  throw new TypeError(
    `${MODULE_ID} | Renderer population creation requires a resolved Scene population entry.`
  );
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseOptionalIdentifier(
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

function createInitialRenderEntropySeed(
  currentTime
) {
  const timePart =
    Number.isFinite(
      Number(
        currentTime
      )
    )
      ? Number(
          currentTime
        )
      : Date.now();

  return [
    "initial-render",
    String(
      timePart
    ),
    resolveHighResolutionEntropyPart(),
    resolveRandomEntropyPart()
  ].join(
    ":"
  );
}

function resolveHighResolutionEntropyPart() {
  try {
    const value =
      globalThis.performance?.now?.();

    return Number.isFinite(
      Number(
        value
      )
    )
      ? String(
          value
        )
      : "no-performance";
  } catch (_error) {
    return "no-performance";
  }
}

function resolveRandomEntropyPart() {
  const cryptoPart =
    resolveCryptoEntropyPart();

  if (cryptoPart !== null) {
    return cryptoPart;
  }

  return String(
    Math.random()
  );
}

function resolveCryptoEntropyPart() {
  try {
    const getRandomValues =
      globalThis.crypto?.getRandomValues;

    if (
      typeof getRandomValues !==
        "function"
    ) {
      return null;
    }

    const values =
      new Uint32Array(
        2
      );

    getRandomValues.call(
      globalThis.crypto,
      values
    );

    return Array.from(
      values
    ).map(
      (value) =>
        value.toString(
          16
        )
    ).join(
      "-"
    );
  } catch (_error) {
    return null;
  }
}
