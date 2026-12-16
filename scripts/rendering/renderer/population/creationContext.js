// scripts/rendering/renderer/population/creationContext.js

/**
 * Purpose
 *
 * This renderer helper prepares the stable inputs needed to create one local
 * rendered population. It owns runtime, preset, frame, container, Scene
 * rectangle, environment, scale, and population-cap validation so population
 * creation can orchestrate construction without tunnelling setup details.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  getSceneRect
} from "../../../foundry/foundryCompatibility.js";

import {
  getLevelAwarenessProviderMode,
  getMaximumCritterCount
} from "../../../config/moduleSettings.js";

import {
  resolveSceneCritterSelection
} from "../../../config/sceneCritterConfiguration.js";

import {
  createPopulationEnvironmentForRuntime
} from "../../../runtime/population/PopulationEnvironmentFactory.js";

import {
  resolveSceneCritterLevel
} from "../../../spatial/levelAwareness.js";

import {
  previewPopulationTimeSensitivityState
} from "../../../time/timeSensitivityRuntime.js";

import {
  buildRegionRestrictionIndex,
  createRegionRestrictionDiagnostics,
  estimateAllowedRegionRestrictionArea
} from "../../../spatial/regionRestrictionIndex.js";

import {
  createPopulationWallContextSnapshot
} from "./wallContextSnapshot.js";

import {
  createCritterContainer
} from "../layers/critterContainerLifecycle.js";

import {
  resolveRenderingPolicy
} from "../support/renderingPolicyResolution.js";

import {
  resolveRuntimeSceneScale,
  resolveRuntimeGridSizeScale
} from "../support/runtimeScaleResolution.js";

import {
  normalisePositivePopulationLimit,
  normaliseRequestedPopulation,
  resolveAndValidateCritterType,
  validateFrames,
  validateRuntime
} from "../support/rendererValidation.js";

import {
  normaliseRequiredIdentifier
} from "../support/rendererNumberUtils.js";

const INITIAL_REGION_PLACEMENT_ATTEMPTS =
  256;

/**
 * Create the immutable setup context for one rendered population.
 *
 * @param {object} options - Creation context options.
 * @returns {Readonly<object>} Prepared creation context.
 */
export function createRenderedPopulationCreationContext({
  runtime,
  preset,
  frames,
  requestedPopulation,
  populationEntry = null,
  replaceExisting = true,
  prepareOnly = false
}) {
  validateRuntime(
    runtime
  );

  const critterType =
    resolveAndValidateCritterType(
      preset
    );

  validateFrames(
    frames,
    preset
  );

  const sceneId =
    normaliseRequiredIdentifier(
      runtime.sceneId,
      "runtime.sceneId"
    );

  const populationConfiguration =
    resolvePopulationConfiguration({
      populationEntry,
      preset
    });

  const populationRuntime =
    createPopulationRuntimeView({
      runtime,
      populationConfiguration
    });

  const sceneRect =
    resolveRenderableSceneRect();

  const sceneScale =
    resolvePopulationSceneScale({
      runtime,
      populationConfiguration
    });

  const gridSizeScale =
    resolveRuntimeGridSizeScale(
      runtime
    );

  const initialEnvironment =
    createPopulationEnvironmentForRuntime({
      runtime:
        populationRuntime,
      sceneRect
    });

  const populationLevel =
    resolveRuntimePopulationLevel({
      runtime:
        populationRuntime,
      environment:
        initialEnvironment,
      sceneRect,
      populationConfiguration
    });

  const regionRestrictionIndex =
    createRuntimeRegionRestrictionIndex({
      runtime:
        populationRuntime,
      populationLevel,
      populationConfiguration
    });

  const environment =
    createPopulationEnvironmentForRuntime({
      runtime:
        populationRuntime,
      sceneRect,
      level:
        populationLevel,
      regionRestrictionIndex
    });

  const renderPolicy =
    resolveRenderingPolicy({
      runtime:
        populationRuntime,
      preset,
      critterType,
      environment
    });

  const populationId =
    populationConfiguration.id ??
    populationConfiguration.populationId ??
    preset.populationId ??
    preset.id;

  const wallContextSnapshot =
    createPopulationWallContextSnapshot({
      wallGeometry:
        runtime.wallGeometry ??
        null,
      populationLevel,
      levelRevision:
        runtime.levelAwareness?.revision ??
        null,
      wallGeometryRevision:
        runtime.wallGeometry?.revision ??
        environment?.wallGeometryRevision ??
        null
    });

  const validRequestedPopulation =
    normaliseRequestedPopulation(
      requestedPopulation
    );

  const typeMaximum =
    normalisePositivePopulationLimit(
      critterType.maximumStablePopulation,
      `Critter type "${critterType.typeId}" maximumStablePopulation`
    );

  const regionDensityAdjustedPopulation =
    resolveRegionDensityAdjustedPopulation({
      requestedPopulation:
        validRequestedPopulation,
      sceneRect,
      regionRestrictionIndex
    });

  // Measure eligible demand before dividing the device ceiling. Region/type
  // resolution and placement checks are reused, never repeated per allocation.
  const clientMaximum = typeMaximum;

  const cappedRenderedPopulation =
    Math.min(
      regionDensityAdjustedPopulation,
      clientMaximum,
      typeMaximum
    );

  const timeSensitivityPreview =
    previewPopulationTimeSensitivityState({
      runtime,
      preset,
      critterType,
      renderedPopulation:
        cappedRenderedPopulation
    });

  const regionPlacementEligibility =
    cappedRenderedPopulation >
      0
      ? resolveInitialRegionPlacementEligibility({
          critterType,
          environment,
          sceneRect,
          regionRestrictionIndex
        })
      : createInitialEligibilityResult(
          true,
          "empty-population"
        );

  const renderedPopulation =
    timeSensitivityPreview.initiallyRenderable ===
      true &&
    regionPlacementEligibility.eligible ===
      true
      ? cappedRenderedPopulation
      : 0;

  const prepared = Object.freeze({
    runtime,
    preset,
    frames,
    critterType,
    container: null,
    sceneId,
    sceneRect,
    sceneScale,
    gridSizeScale,
    environment,
    renderPolicy,
    populationEntry:
      populationConfiguration,
    populationConfiguration,
    populationId,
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
    renderedPopulation,
    eligiblePopulation: renderedPopulation
  });
  return prepareOnly ? prepared : finishRenderedPopulationCreationContext(prepared, {replaceExisting});
}

/** Attach a prepared population only after its client share is known. Legacy
 * direct/append callers without a share retain the remaining-cap safety guard. */
export function finishRenderedPopulationCreationContext(prepared, {replaceExisting = true, clientAllocation = null} = {}) {
  const {runtime, preset, critterType, populationConfiguration, populationId,
    populationLevel, regionRestrictionIndex, renderPolicy, regionDensityAdjustedPopulation,
    typeMaximum, regionPlacementEligibility} = prepared;
  const remaining = resolveRemainingClientPopulationLimit({runtime, replaceExisting, populationId});
  const clientMaximum = clientAllocation === null ? remaining
    : Math.min(remaining, normaliseRequestedPopulation(clientAllocation));
  const cappedRenderedPopulation = Math.min(regionDensityAdjustedPopulation, typeMaximum, clientMaximum);
  const timeSensitivityPreview = previewPopulationTimeSensitivityState({runtime, preset, critterType,
    renderedPopulation: cappedRenderedPopulation});
  // A small fair share can round today's active fraction to zero. Keep its
  // allocated stable slots dormant rather than discarding the share; the normal
  // activity refresh still applies the actual allocated-size active cap.
  // Legacy direct callers retain their existing initial-render suppression.
  const initiallyRenderable = clientAllocation === null ? timeSensitivityPreview.initiallyRenderable
    : prepared.timeSensitivityPreview.initiallyRenderable;
  const renderedPopulation = initiallyRenderable && regionPlacementEligibility.eligible
    ? cappedRenderedPopulation : 0;
  synchroniseRuntimePopulationLevel({runtime, populationLevel});
  synchroniseRuntimeRegionRestrictionIndex({runtime, regionRestrictionIndex});
  runtime.renderPolicy = renderPolicy;
  runtime.renderLayerMode = renderPolicy.layerMode;
  runtime.renderDepthBand = renderPolicy.depthBand;
  runtime.renderZIndex = renderPolicy.zIndex;
  const container = createCritterContainer(runtime, {renderPolicy, populationId,
    populationEntryId: populationConfiguration.populationEntryId ?? populationId,
    population: populationConfiguration, populationLevel});
  applyContainerPopulationElevation({container, populationLevel});
  return Object.freeze({...prepared, container, clientMaximum, cappedRenderedPopulation,
    timeSensitivityPreview, renderedPopulation, clientAllocation});
}

/**
 * Resolve whether a population has at least one valid initial placement before
 * critter slots and sprites are constructed.
 *
 * @param {object} options - Eligibility inputs.
 * @returns {Readonly<{eligible:boolean,reason:string}>} Eligibility result.
 */
function resolveInitialRegionPlacementEligibility({
  critterType,
  environment,
  sceneRect,
  regionRestrictionIndex
}) {
  const placementRestriction =
    resolveInitialPlacementRestriction({
      critterType,
      environment
    });

  const spawnRegionTags =
    Array.isArray(
      environment?.spawnRegionTags
    )
      ? environment.spawnRegionTags
      : [];

  if (
    spawnRegionTags.length >
      0
  ) {
    const point =
      sampleInitialSpawnRegionPoint({
        placementRestriction,
        environment,
        sceneRect
      });

    return createInitialEligibilityResult(
      Boolean(
        point
      ),
      point
        ? "spawn-region"
        : "no-spawn-region-point"
    );
  }

  if (
    placementRestriction?.active ===
      true
  ) {
    const point =
      sampleInitialPlacementPoint({
        placementRestriction,
        environment,
        sceneRect
      });

    return createInitialEligibilityResult(
      Boolean(
        point
      ),
      point
        ? "placement-restriction"
        : "no-placement-restriction-point"
    );
  }

  if (
    regionRestrictionIndex?.active ===
      true ||
    environment?.isRegionRestrictionActive?.() ===
      true
  ) {
    const point =
      sampleInitialAllowedRegionPoint({
        environment,
        sceneRect
      });

    return createInitialEligibilityResult(
      Boolean(
        point
      ),
      point
        ? "region-restriction"
        : "no-region-restriction-point"
    );
  }

  return createInitialEligibilityResult(
    true,
    "unrestricted"
  );
}

/**
 * Resolve species placement restriction capability when one is exposed.
 *
 * @param {object} options - Restriction inputs.
 * @returns {object|null} Placement restriction or null.
 */
function resolveInitialPlacementRestriction({
  critterType,
  environment
}) {
  if (
    typeof critterType?.resolvePlacementRestriction !==
      "function"
  ) {
    return null;
  }

  try {
    const restriction =
      critterType.resolvePlacementRestriction({
        environment,
        services:
          null
      });

    return restriction &&
      typeof restriction ===
        "object" &&
      !Array.isArray(
        restriction
      )
      ? restriction
      : null;
  } catch (_error) {
    return null;
  }
}

/**
 * Probe configured Spawn Regions through the species placement wrapper when
 * available, otherwise through the population environment.
 *
 * @param {object} options - Sampling values.
 * @returns {object|null} Sampled point or null.
 */
function sampleInitialSpawnRegionPoint({
  placementRestriction,
  environment,
  sceneRect
}) {
  const sampler =
    typeof placementRestriction?.sampleSpawnRegionPoint ===
      "function"
      ? placementRestriction.sampleSpawnRegionPoint.bind(
          placementRestriction
        )
      : typeof environment?.sampleSpawnRegionPoint ===
        "function"
        ? environment.sampleSpawnRegionPoint.bind(
            environment
          )
        : null;

  if (!sampler) {
    return null;
  }

  try {
    const point =
      sampler({
        sceneRect,
        maximumAttempts:
          INITIAL_REGION_PLACEMENT_ATTEMPTS
      });

    return isInitialPlacementPointAllowed({
      point,
      placementRestriction
    })
      ? point
      : null;
  } catch (_error) {
    return null;
  }
}

/**
 * Probe general Region placement through the environment and, where needed,
 * by sampling ordinary Scene points against a species restriction.
 *
 * @param {object} options - Sampling values.
 * @returns {object|null} Sampled point or null.
 */
function sampleInitialPlacementPoint({
  placementRestriction,
  environment,
  sceneRect
}) {
  const regionPoint =
    sampleInitialAllowedRegionPoint({
      environment,
      sceneRect
    });

  if (
    isInitialPlacementPointAllowed({
      point:
        regionPoint,
      placementRestriction
    })
  ) {
    return regionPoint;
  }

  const bounds =
    normaliseInitialSamplingBounds(
      sceneRect
    );

  if (
    !bounds ||
    typeof placementRestriction?.isPointAllowed !==
      "function"
  ) {
    return null;
  }

  for (
    let attempt = 0;
    attempt < INITIAL_REGION_PLACEMENT_ATTEMPTS;
    attempt += 1
  ) {
    const point =
      sampleInitialScenePoint(
        bounds
      );

    if (
      isInitialPlacementPointAllowed({
        point,
        placementRestriction
      })
    ) {
      return point;
    }
  }

  return null;
}

/**
 * Sample an allowed point directly from the Region-aware environment.
 *
 * @param {object} options - Sampling values.
 * @returns {object|null} Sampled point or null.
 */
function sampleInitialAllowedRegionPoint({
  environment,
  sceneRect
}) {
  if (
    typeof environment?.sampleAllowedRegionPoint !==
      "function"
  ) {
    return null;
  }

  try {
    return environment.sampleAllowedRegionPoint({
      sceneRect,
      maximumAttempts:
        INITIAL_REGION_PLACEMENT_ATTEMPTS
    });
  } catch (_error) {
    return null;
  }
}

/**
 * Determine whether a sampled point passes any species placement restriction.
 *
 * @param {object} options - Point/restriction values.
 * @returns {boolean} True when usable.
 */
function isInitialPlacementPointAllowed({
  point,
  placementRestriction
}) {
  if (
    !isFinitePoint(
      point
    )
  ) {
    return false;
  }

  if (
    typeof placementRestriction?.isSampledPointAllowed ===
      "function" &&
    placementRestriction.isSampledPointAllowed(
      point
    ) !==
      true
  ) {
    return false;
  }

  if (
    typeof placementRestriction?.isPointAllowed ===
      "function"
  ) {
    return placementRestriction.isPointAllowed(
      point.x,
      point.y
    ) ===
      true;
  }

  return true;
}

/**
 * Create a frozen initial eligibility result.
 *
 * @param {boolean} eligible - Eligibility value.
 * @param {string} reason - Diagnostic reason.
 * @returns {Readonly<{eligible:boolean,reason:string}>} Result.
 */
function createInitialEligibilityResult(
  eligible,
  reason
) {
  return Object.freeze({
    eligible:
      eligible ===
        true,
    reason
  });
}

/**
 * @param {object|null} point - Candidate point.
 * @returns {boolean} True when finite x/y exist.
 */
function isFinitePoint(
  point
) {
  return Boolean(
    point &&
    typeof point ===
      "object" &&
    Number.isFinite(
      Number(
        point.x
      )
    ) &&
    Number.isFinite(
      Number(
        point.y
      )
    )
  );
}

/**
 * @param {object|null} sceneRect - Scene rectangle.
 * @returns {{left:number,top:number,right:number,bottom:number}|null} Bounds.
 */
function normaliseInitialSamplingBounds(
  sceneRect
) {
  const left =
    Number(
      sceneRect?.left ?? sceneRect?.x
    );

  const top =
    Number(
      sceneRect?.top ?? sceneRect?.y
    );

  const right =
    Number(
      sceneRect?.right ??
        (
          Number.isFinite(
            left
          )
            ? left +
              Number(
                sceneRect?.width
              )
            : NaN
        )
    );

  const bottom =
    Number(
      sceneRect?.bottom ??
        (
          Number.isFinite(
            top
          )
            ? top +
              Number(
                sceneRect?.height
              )
            : NaN
        )
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom
  });
}

/**
 * @param {object} bounds - Normalised bounds.
 * @returns {Readonly<{x:number,y:number}>} Sampled point.
 */
function sampleInitialScenePoint(
  bounds
) {
  return Object.freeze({
    x:
      bounds.left +
      Math.random() *
        (
          bounds.right -
          bounds.left
        ),
    y:
      bounds.top +
      Math.random() *
        (
          bounds.bottom -
          bounds.top
        )
  });
}


/**
 * Resolve the population-specific configuration consumed by renderer services.
 *
 * @param {object} options - Resolution values.
 * @returns {Readonly<object>} Population configuration.
 */
function resolvePopulationConfiguration({
  populationEntry,
  preset
}) {
  if (
    !populationEntry ||
    typeof populationEntry !==
      "object" ||
    Array.isArray(
      populationEntry
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Renderer population context requires a resolved Scene population entry.`
    );
  }

  const resolvedPopulationId =
    normaliseOptionalIdentifier(
      populationEntry.id
    ) ??
    normaliseOptionalIdentifier(
      populationEntry.populationId
    ) ??
    normaliseOptionalIdentifier(
      preset?.populationId ??
        preset?.id
    ) ??
    "active-population";

  return Object.freeze({
    ...populationEntry,
    id:
      resolvedPopulationId,
    populationId:
      resolvedPopulationId,
    populationEntryId:
      normaliseOptionalIdentifier(
        populationEntry.populationEntryId
      ) ??
      resolvedPopulationId,
    presetId:
      populationEntry.presetId ??
      preset?.id,
    typeId:
      populationEntry.typeId ??
      preset?.typeId
  });
}

/**
 * Create a population-scoped runtime view for read-only resolver helpers.
 *
 * @param {object} options - View values.
 * @returns {object} Runtime view.
 */
function createPopulationRuntimeView({
  runtime,
  populationConfiguration
}) {
  const view =
    Object.create(
      runtime
    );

  const sceneConfiguration =
    resolveSceneConfigurationSnapshot(
      runtime
    );

  view.activeSceneConfiguration =
    Object.freeze({
      ...populationConfiguration,

      configuration:
        sceneConfiguration
    });

  view.sceneConfiguration =
    sceneConfiguration;

  view.populationContext =
    populationConfiguration.populationContext ??
    runtime.populationContext ??
    runtime.activeSceneConfiguration?.populationContext ??
    null;

  view.wallPolicy =
    populationConfiguration.wallPolicy ??
    runtime.wallPolicy ??
    null;

  return view;
}

/**
 * Resolve the Scene-wide configuration retained by one population runtime view.
 *
 * Population resolvers need direct access to population-specific fields, but
 * Scene-wide controls such as ignoreTimeSensitivity must remain available.
 * The lifecycle runtime stores either a configuration object directly or a
 * selection snapshot containing a nested configuration object.
 *
 * @param {object|null} runtime - Parent Ambient Critters runtime.
 * @returns {Readonly<object>|null} Scene configuration snapshot or null.
 */
function resolveSceneConfigurationSnapshot(
  runtime
) {
  const activeConfiguration =
    runtime?.activeSceneConfiguration;

  const candidate =
    activeConfiguration?.configuration ??
    activeConfiguration ??
    runtime?.sceneConfiguration ??
    null;

  if (
    !candidate ||
    typeof candidate !==
      "object" ||
    Array.isArray(
      candidate
    )
  ) {
    return null;
  }

  return candidate;
}

/**
 * Resolve the Scene-scale multiplier for one population.
 *
 * @param {object} options - Scale values.
 * @returns {number} Positive finite scale.
 */
function resolvePopulationSceneScale({
  runtime,
  populationConfiguration
}) {
  const configuredScale =
    Number(
      populationConfiguration?.scale
    );

  if (
    Number.isFinite(
      configuredScale
    ) &&
    configuredScale >
      0
  ) {
    return configuredScale;
  }

  return resolveRuntimeSceneScale(
    runtime
  );
}


/**
 * Resolve the remaining client-wide population budget.
 *
 * The local Maximum Critters setting applies to the whole Scene, not to each
 * population independently. Appended populations therefore receive only the
 * remaining budget after earlier entries have rendered. Replacing an existing
 * entry reuses only that entry's slots that are still present on runtime.
 *
 * @param {object} options - Budget values.
 * @returns {number} Remaining local budget.
 */
function resolveRemainingClientPopulationLimit({
  runtime,
  replaceExisting,
  populationId = null
}) {
  const configuredMaximum =
    normalisePositivePopulationLimit(
      getMaximumCritterCount(),
      "local client maximum"
    );

  if (replaceExisting) {
    return configuredMaximum;
  }

  const previous = runtime?.populations?.get?.(populationId);
  const replacedCritters = new Set(Array.isArray(previous?.critters) ? previous.critters : []);
  const existingCount =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters.reduce((count, critter) => count + (replacedCritters.has(critter) ? 0 : 1), 0)
      : 0;

  return Math.max(
    0,
    configuredMaximum -
      existingCount
  );
}

/**
 * Scale requested population by the active Region restriction area.
 *
 * Scene population is configured as a density rule. When a Region restriction
 * confines critters to a small habitat, preserving the original absolute count
 * makes tiny ponds receive whole-road populations. This keeps density stable by
 * multiplying the requested population by allowed Region area / Scene area.
 *
 * @param {object} options - Population and area values.
 * @returns {number} Region-density-adjusted population.
 */
function resolveRegionDensityAdjustedPopulation({
  requestedPopulation,
  sceneRect,
  regionRestrictionIndex
}) {
  const validRequestedPopulation =
    normaliseRequestedPopulation(
      requestedPopulation
    );

  if (
    validRequestedPopulation <=
      0 ||
    regionRestrictionIndex?.active !==
      true
  ) {
    return validRequestedPopulation;
  }

  /**
   * Preserve density scaling for configured movement habitat.
   *
   * Confine tags define smaller habitat; Exclude tags remove forbidden space
   * from the habitat. Spawn Regions are entry points and Occluded Regions are
   * visibility masks, so neither participates in density scaling.
   */
  if (
    !isRegionRestrictionDensityHabitatActive(
      regionRestrictionIndex
    )
  ) {
    return validRequestedPopulation;
  }

  const sceneArea =
    resolveSceneRectangleArea(
      sceneRect
    );

  const allowedArea =
    estimateAllowedRegionRestrictionArea({
      index:
        regionRestrictionIndex,
      sceneRect
    });

  if (
    !Number.isFinite(
      sceneArea
    ) ||
    sceneArea <=
      0 ||
    !Number.isFinite(
      allowedArea
    )
  ) {
    return validRequestedPopulation;
  }

  if (
    allowedArea <=
      0
  ) {
    return 0;
  }

  const densityRatio =
    clampUnitRatio(
      allowedArea /
        sceneArea
    );

  if (
    densityRatio >=
      0.999
  ) {
    return validRequestedPopulation;
  }

  return Math.min(
    validRequestedPopulation,
    Math.max(
      1,
      Math.round(
        validRequestedPopulation *
          densityRatio
      )
    )
  );
}

/**
 * Determine whether a Region index contains density-relevant Region roles.
 *
 * @param {object|null} regionRestrictionIndex - Region restriction index.
 * @returns {boolean} True when density should scale to allowed Region area.
 */
function isRegionRestrictionDensityHabitatActive(
  regionRestrictionIndex
) {
  return (
    (
      Array.isArray(
        regionRestrictionIndex?.confineTags
      ) &&
      regionRestrictionIndex.confineTags.length >
        0
    ) ||
    (
      Array.isArray(
        regionRestrictionIndex?.excludeTags
      ) &&
      regionRestrictionIndex.excludeTags.length >
        0
    )
  );
}

/**
 * Resolve a Scene rectangle area.
 *
 * @param {object|null} sceneRect - Scene rectangle.
 * @returns {number|null} Area or null.
 */
function resolveSceneRectangleArea(
  sceneRect
) {
  const width =
    Number(
      sceneRect?.width ??
      (
        Number.isFinite(
          Number(
            sceneRect?.right
          )
        ) &&
        Number.isFinite(
          Number(
            sceneRect?.left ??
            sceneRect?.x
          )
        )
          ? Number(
              sceneRect.right
            ) -
            Number(
              sceneRect.left ??
              sceneRect.x
            )
          : null
      )
    );

  const height =
    Number(
      sceneRect?.height ??
      (
        Number.isFinite(
          Number(
            sceneRect?.bottom
          )
        ) &&
        Number.isFinite(
          Number(
            sceneRect?.top ??
            sceneRect?.y
          )
        )
          ? Number(
              sceneRect.bottom
            ) -
            Number(
              sceneRect.top ??
              sceneRect.y
            )
          : null
      )
    );

  if (
    !Number.isFinite(
      width
    ) ||
    !Number.isFinite(
      height
    ) ||
    width <=
      0 ||
    height <=
      0
  ) {
    return null;
  }

  return width *
    height;
}

/**
 * Clamp a ratio to [0, 1].
 *
 * @param {number} value - Candidate ratio.
 * @returns {number} Clamped ratio.
 */
function clampUnitRatio(
  value
) {
  return Number.isFinite(
    value
  )
    ? Math.min(
        1,
        Math.max(
          0,
          value
        )
      )
    : 1;
}

/**
 * Resolve and validate the active Scene rectangle.
 *
 * @returns {object} Active Scene rectangle.
 */
function resolveRenderableSceneRect() {
  const sceneRect =
    getSceneRect();

  if (!sceneRect) {
    throw new Error(
      `${MODULE_TITLE} | The active Scene rectangle is unavailable.`
    );
  }

  return sceneRect;
}

/**
 * Resolve the current population level from runtime level-awareness state.
 *
 * @param {object} options - Runtime/environment values.
 * @returns {Readonly<object>} Population level descriptor.
 */
function resolveRuntimePopulationLevel({
  runtime,
  environment = null,
  sceneRect = null,
  populationConfiguration = null
}) {
  const sceneConfiguration =
    populationConfiguration ??
    resolveRuntimeSceneConfiguration(
      runtime
    );

  const configuredLevel =
    resolveConfiguredPopulationLevel({
      runtime,
      configuration:
        sceneConfiguration,
      sceneRect
    });

  if (configuredLevel) {
    return configuredLevel;
  }

  const candidate =
    environment?.populationLevel ??
    runtime?.populationLevel ??
    runtime?.levelAwareness?.populationLevel ??
    null;

  return normalisePopulationLevelDescriptor(
    candidate
  );
}


/**
 * Build the Region restriction index for this rendered population.
 *
 * Region restrictions are Scene-owned, but Region membership is also elevation
 * aware. The renderer therefore builds the index only after the population
 * level has been resolved. The resulting index is still passive at this stage:
 * it is exposed through the population environment so later spawn placement can
 * test candidate points before committing species state.
 *
 * @param {object} options - Runtime/level values.
 * @returns {Readonly<object>|null} Region restriction index or null.
 */
function createRuntimeRegionRestrictionIndex({
  runtime,
  populationLevel,
  populationConfiguration = null
}) {
  const scene =
    globalThis.canvas?.scene ??
    runtime?.scene ??
    null;

  const configuration =
    populationConfiguration ??
    resolveRuntimeSceneConfiguration(
      runtime
    );

  try {
    return buildRegionRestrictionIndex({
      scene,
      configuration,
      populationLevel
    });
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.population.region-restriction-index-build-failed",
      severity:
        "warn",
      message:
        "Scene Region restriction index could not be built; Region spawn filtering will be inactive for this population.",
      context: {
        sceneId:
          scene?.id ?? runtime?.sceneId ?? null,
        populationLevelId:
          populationLevel?.levelId ?? null,
        provider:
          populationLevel?.provider ??
          populationLevel?.levelProvider ??
          null
      },
      nextAction:
        "Inspect Scene Region restriction configuration; this population will spawn without Region filtering.",
      error
    });

    return buildRegionRestrictionIndex({
      scene:
        null,
      configuration:
        null,
      populationLevel:
        null
    });
  }
}

/**
 * Store Region restriction diagnostics on runtime-facing plain state.
 *
 * This does not perform spawn filtering. It only makes the already-built index
 * discoverable to later population services, public diagnostics, and console
 * tests.
 *
 * @param {object} options - Runtime/index values.
 */
function synchroniseRuntimeRegionRestrictionIndex({
  runtime,
  regionRestrictionIndex
}) {
  if (
    !runtime ||
    typeof runtime !== "object"
  ) {
    return;
  }

  runtime.populationRegionRestrictionIndex =
    regionRestrictionIndex ??
    null;

  runtime.populationRegionRestrictionDiagnostics =
    regionRestrictionIndex
      ? createRegionRestrictionDiagnostics(
          regionRestrictionIndex
        )
      : null;

  const previousState =
    runtime.regionRestrictions &&
    typeof runtime.regionRestrictions === "object" &&
    !Array.isArray(
      runtime.regionRestrictions
    )
      ? runtime.regionRestrictions
      : {};

  runtime.regionRestrictions = {
    ...previousState,
    index:
      regionRestrictionIndex ??
      null,
    diagnostics:
      runtime.populationRegionRestrictionDiagnostics,
    revision:
      normaliseNonNegativeInteger(
        previousState.revision
      ) +
      1,
    builtAt:
      Date.now()
  };
}

/**
 * Resolve the normalised active Scene configuration for population creation.
 *
 * Scene flags are the authoritative source for Region role tags. The runtime
 * bridge can lag behind or contain a transitional selection shape that is
 * missing newer fields, so the live Scene is resolved first. The runtime
 * configuration remains a fallback for tests and creation paths where no
 * Foundry Scene document is available.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {object|null} Scene configuration or selection object, or null.
 */
function resolveRuntimeSceneConfiguration(
  runtime
) {
  const sceneSelection =
    resolveLiveSceneCritterSelection(
      globalThis.canvas?.scene ??
      runtime?.scene ??
      null
    );

  if (sceneSelection) {
    return sceneSelection;
  }

  const activeConfiguration =
    runtime?.activeSceneConfiguration;

  const candidate =
    activeConfiguration?.configuration ??
    activeConfiguration ??
    null;

  return candidate &&
    typeof candidate === "object" &&
    !Array.isArray(
      candidate
    )
    ? candidate
    : null;
}

/**
 * Resolve current Scene-owned Ambient Critters selection data.
 *
 * resolveSceneCritterSelection() returns the same normalised Region role fields
 * used by Scene diagnostics and UI saves. Returning the full selection object
 * is intentional: it exposes level fields, Region role fields, render fields,
 * wall fields, and the nested configuration without relying on
 * runtime.activeSceneConfiguration being up to date.
 *
 * @param {object|null} scene - Foundry Scene document or Scene-like object.
 * @returns {Readonly<object>|null} Resolved selection or null.
 */
function resolveLiveSceneCritterSelection(
  scene
) {
  if (
    !scene ||
    typeof scene !== "object"
  ) {
    return null;
  }

  try {
    const selection =
      resolveSceneCritterSelection(
        scene
      );

    return selection &&
      typeof selection === "object" &&
      !Array.isArray(
        selection
      )
      ? selection
      : null;
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.population.live-scene-configuration-resolution-failed",
      severity:
        "warn",
      message:
        "Live Scene critter configuration could not be resolved; falling back to runtime configuration.",
      context: {
        sceneId:
          scene?.id ?? null
      },
      nextAction:
        "Inspect Ambient Critters Scene configuration flags if live configuration fallback repeats.",
      error
    });

    return null;
  }
}

/**
 * Resolve the population level from Scene-owned configuration.
 *
 * Critter elevation is a Scene choice. Do not use the currently viewed Levels
 * row, a token's level, or the last available Levels row as a fallback. When no
 * explicit Scene selection can be resolved, this returns null and the caller
 * falls back to the Base point elevation 0.
 *
 * @param {object} options - Resolution values.
 * @returns {Readonly<object>|null} Configured population level or null.
 */
function resolveConfiguredPopulationLevel({
  runtime,
  configuration,
  sceneRect = null
}) {
  if (
    !configuration ||
    typeof configuration !== "object"
  ) {
    return null;
  }

  try {
    return normalisePopulationLevelDescriptor(
      resolveSceneCritterLevel({
        scene:
          globalThis.canvas?.scene ??
          runtime?.scene ??
          null,
        sceneRect,
        providerMode:
          configuration.levelProviderMode ??
          getLevelAwarenessProviderMode(),
        selectionMode:
          configuration.levelSelectionMode,
        levelId:
          configuration.levelId,
        critterElevation:
          configuration.critterElevation
      })
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.population.level-resolution-failed",
      severity:
        "warn",
      message:
        "Scene critter elevation could not be resolved; using Base elevation 0.",
      context: {
        sceneId:
          runtime?.sceneId ??
          globalThis.canvas?.scene?.id ??
          null,
        providerMode:
          configuration.levelProviderMode ?? null,
        selectionMode:
          configuration.levelSelectionMode ?? null,
        levelId:
          configuration.levelId ?? null
      },
      nextAction:
        "Inspect Scene critter elevation settings; the population will use Base elevation until this resolves.",
      error
    });

    return createBasePopulationLevel();
  }
}

/**
 * Store the resolved population level on the runtime-facing plain state.
 *
 * The animation, squashing, respawn, and debug layers all consume this value.
 * Stamping it here makes Scene configuration the single source of truth for
 * critter elevation.
 *
 * @param {object} options - Runtime/level values.
 */
function synchroniseRuntimePopulationLevel({
  runtime,
  populationLevel
}) {
  if (
    !runtime ||
    typeof runtime !== "object"
  ) {
    return;
  }

  const level =
    normalisePopulationLevelDescriptor(
      populationLevel
    );

  runtime.populationLevel =
    level;

  const previousState =
    runtime.levelAwareness &&
    typeof runtime.levelAwareness === "object" &&
    !Array.isArray(
      runtime.levelAwareness
    )
      ? runtime.levelAwareness
      : {};

  const activeViewedLevel =
    normaliseOptionalPopulationLevelDescriptor(
      previousState.activeViewedLevel
    );

  runtime.levelAwareness = {
    ...previousState,
    provider:
      level.provider,
    levelProvider:
      level.levelProvider,
    levelId:
      level.levelId,
    levelLabel:
      level.levelLabel,
    elevationBand:
      level.elevationBand,
    populationLevel:
      level,
    activeViewedLevel,
    activeElevationBand:
      normalisePopulationElevationBand(
        activeViewedLevel?.elevationBand ??
        level.elevationBand
      ),
    revision:
      normaliseNonNegativeInteger(
        previousState.revision
      ) +
      1,
    builtAt:
      Date.now()
  };
}

/**
 * Apply the population elevation to the shared display container.
 *
 * Foundry/Levels-aware primary sorting reads elevation from display objects in
 * some versions. The module owns one container per active population, so the
 * container receives the population's point elevation as well as each sprite.
 *
 * @param {object} options - Container and level values.
 */
function applyContainerPopulationElevation({
  container,
  populationLevel
}) {
  if (
    !container ||
    typeof container !== "object"
  ) {
    return;
  }

  const elevation =
    resolvePointElevation(
      populationLevel?.elevationBand
    );

  container.elevation =
    elevation;

  container.ambientCrittersElevation =
    elevation;

  container.sortDirty =
    true;

  if (container.parent) {
    if (
      "sortableChildren" in
      container.parent
    ) {
      container.parent.sortableChildren =
        true;
    }

    container.parent.sortDirty =
      true;

    if (
      "renderDirty" in
      container.parent
    ) {
      container.parent.renderDirty =
        true;
    }

    if (
      typeof container.parent.sortChildren ===
        "function"
    ) {
      container.parent.sortChildren();
    }
  }
}

/**
 * Normalise one level descriptor to the renderer population contract.
 *
 * Missing or invalid elevation data resolves to the Base point 0. It never
 * resolves to an all-levels or currently-viewed-level band.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>} Normalised population level.
 */
function normalisePopulationLevelDescriptor(
  value
) {
  const candidate =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const provider =
    normaliseOptionalIdentifier(
      candidate.provider ??
      candidate.levelProvider
    ) ??
    "base";

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseOptionalIdentifier(
        candidate.levelId ??
        candidate.id
      ) ??
      "base",
    levelLabel:
      normaliseOptionalIdentifier(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name
      ) ??
      "Base Level",
    elevationBand:
      normalisePopulationElevationBand(
        candidate.elevationBand
      ),
    missing:
      candidate.missing ===
        true,
    fallback:
      candidate.fallback ===
        true,
    fallbackReason:
      normaliseOptionalIdentifier(
        candidate.fallbackReason
      )
  });
}

/**
 * @param {unknown} value - Candidate optional level descriptor.
 * @returns {Readonly<object>|null} Level descriptor or null.
 */
function normaliseOptionalPopulationLevelDescriptor(
  value
) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  return normalisePopulationLevelDescriptor(
    value
  );
}

/** @returns {Readonly<object>} Base point level descriptor. */
function createBasePopulationLevel() {
  return normalisePopulationLevelDescriptor({
    provider:
      "base",
    levelProvider:
      "base",
    levelId:
      "base",
    levelLabel:
      "Base Level",
    elevationBand:
      Object.freeze({
        bottom:
          0,
        top:
          0
      })
  });
}

/**
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<{bottom:number,top:number}>} Finite elevation band.
 */
function resolvePointElevation(
  elevationBand
) {
  const band =
    normalisePopulationElevationBand(
      elevationBand
    );

  return Number.isFinite(
    band.bottom
  )
    ? band.bottom
    : 0;
}

function normalisePopulationElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseFiniteElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseFiniteElevationBoundary(
      candidate.top,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

/**
 * @param {unknown} value - Candidate boundary.
 * @param {number} fallback - Fallback boundary.
 * @returns {number} Finite boundary.
 */
function normaliseFiniteElevationBoundary(
  value,
  fallback
) {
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
 * @param {unknown} value - Candidate integer.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

/**
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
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
