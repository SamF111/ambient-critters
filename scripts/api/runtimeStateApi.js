// scripts/api/runtimeStateApi.js

import {
  deepFreezeClone,
  normaliseNonNegativeInteger,
  normaliseOptionalFiniteNumber,
  normaliseOptionalIdentifier,
  normaliseOptionalPositiveNumber,
  resolvePresetPopulationId,
  validateRuntime
} from "./publicData.js";

import {
  normaliseWallPolicyIdentifier
} from "./wallData.js";

import {
  getBlockingWallCount,
  getVisionWallCount,
  normaliseWallGeometryBuiltAt,
  normaliseWallGeometryRevision,
  resolveRuntimeWallPolicy
} from "./wallRuntimeApi.js";

import {
  createPublicSceneConfigurationPopulationSnapshots
} from "./sceneConfigurationApi.js";

import {
  getPublicEcologyState
} from "./ecologyStateApi.js";

import {
  getRuntimeLocalSquashingSceneState
} from "./squashingRuntimeAccess.js";

import {
  createPublicRuntimeCritterSnapshots
} from "./runtimeCritterSnapshots.js";

import {
  createPublicRenderingDiagnostics
} from "./renderDiagnostics.js";

import {
  createPublicLevelAwarenessDiagnostics
} from "./levelAwarenessDiagnostics.js";

import {
  createPublicPopulationMetadataSnapshot,
  createPublicPopulationMetadataSnapshots,
  resolveRuntimeActivePopulationId
} from "./populationMetadataApi.js";

import {
  createPublicDebugOverlayDiagnostics
} from "./debugOverlayDiagnostics.js";

import {
  getRegisteredCritterTypes
} from "../critters/registry/critterTypeRegistry.js";

import {
  getRegisteredCritterPresets
} from "../critters/registry/critterPresetRegistry.js";

/**
 * Return a read-only diagnostic snapshot of the current runtime.
 *
 * Mutable implementation details are deliberately excluded.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Frozen diagnostic snapshot.
 */
export function getPublicState(
  runtime
) {
  validateRuntime(
    runtime
  );

  const sceneId =
    normaliseOptionalIdentifier(
      runtime.sceneId
    );

  const activePreset =
    runtime.activePreset;

  const activeConfiguration =
    runtime.activeSceneConfiguration;

  const localSceneState =
    sceneId
      ? getRuntimeLocalSquashingSceneState(
          runtime,
          sceneId
        )
      : null;

  const critterCount =
    Array.isArray(
      runtime.critters
    )
      ? runtime.critters.length
      : 0;

  const populationSnapshots =
    createPublicPopulationMetadataSnapshots(
      runtime
    );

  return deepFreezeClone({
    ready:
      runtime.ready ===
        true,

    running:
      runtime.running ===
        true,

    sceneId,

    generationId:
      normaliseNonNegativeInteger(
        runtime.generationId
      ),

    activeSceneConfiguration:
      activeConfiguration
        ? {
            enabled:
              activeConfiguration.enabled ===
                true,

            presetId:
              normaliseOptionalIdentifier(
                activeConfiguration.presetId
              ),

            populationId:
              resolvePresetPopulationId(
                activePreset
              ),

            typeId:
              normaliseOptionalIdentifier(
                activePreset?.typeId
              ),

            intensity:
              normaliseOptionalIdentifier(
                activeConfiguration.intensity
              ),

            scale:
              normaliseOptionalPositiveNumber(
                activeConfiguration.scale
              ),

            wallPolicy:
              normaliseWallPolicyIdentifier(
                activeConfiguration.wallPolicy
              ),

            renderOverrideMode:
              normaliseOptionalIdentifier(
                activeConfiguration.renderOverrideMode
              ),

            renderLayerMode:
              normaliseOptionalIdentifier(
                activeConfiguration.renderLayerMode
              ),

            renderDepthBand:
              normaliseOptionalIdentifier(
                activeConfiguration.renderDepthBand
              ),

            renderZIndex:
              normaliseOptionalFiniteNumber(
                activeConfiguration.renderZIndex
              ),

            levelProviderMode:
              normaliseOptionalIdentifier(
                activeConfiguration.levelProviderMode
              ),

            levelSelectionMode:
              normaliseOptionalIdentifier(
                activeConfiguration.levelSelectionMode
              ),

            levelId:
              normaliseOptionalIdentifier(
                activeConfiguration.levelId
              ),

            naturalFoodSourceMode:
              normaliseOptionalIdentifier(
                activeConfiguration.naturalFoodSourceMode
              ),

            populationCount:
              createPublicSceneConfigurationPopulationSnapshots(
                activeConfiguration
              ).length,

            populations:
              createPublicSceneConfigurationPopulationSnapshots(
                activeConfiguration
              )
          }
        : null,

    activeSceneScale:
      activeConfiguration
        ? normaliseOptionalPositiveNumber(
            activeConfiguration.scale
          )
        : null,

    rendering:
      createPublicRenderingDiagnostics(
        runtime
      ),

    levelAwareness:
      createPublicLevelAwarenessDiagnostics(
        runtime
      ),

    ecology:
      getPublicEcologyState(
        runtime
      ),

    activePopulation:
      createPublicPopulationMetadataSnapshot(
        runtime
      ),

    populationCount:
      populationSnapshots.length,

    populations:
      populationSnapshots,

    debugOverlay:
      createPublicDebugOverlayDiagnostics(
        runtime
      ),

    wallPolicy:
      resolveRuntimeWallPolicy(
        runtime
      ),

    blockingWallCount:
      getBlockingWallCount(
        runtime
      ),

    visionWallCount:
      getVisionWallCount(
        runtime
      ),

    threatOcclusionWallCount:
      getVisionWallCount(
        runtime
      ),

    wallGeometryRevision:
      normaliseWallGeometryRevision(
        runtime.wallGeometry?.revision
      ),

    wallGeometryBuiltAt:
      normaliseWallGeometryBuiltAt(
        runtime.wallGeometry?.builtAt
      ),

    trailWallRevision:
      normaliseWallGeometryRevision(
        runtime.trailWallRevision
      ),

    activePresetId:
      normaliseOptionalIdentifier(
        activePreset?.id
      ),

    activePopulationId:
      resolveRuntimeActivePopulationId(
        runtime,
        activePreset
      ),

    activePresetLabel:
      normaliseOptionalIdentifier(
        activePreset?.label
      ),

    activeCritterTypeId:
      normaliseOptionalIdentifier(
        activePreset?.typeId
      ),

    activeTypeId:
      normaliseOptionalIdentifier(
        activePreset?.typeId
      ),

    requestedPopulation:
      normaliseNonNegativeInteger(
        runtime.requestedPopulation
      ),

    renderedPopulation:
      normaliseNonNegativeInteger(
        runtime.renderedPopulation
      ),

    critterCount,

    critters:
      createPublicRuntimeCritterSnapshots(
        runtime
      ),

    locallyKnownActiveDeaths:
      localSceneState
        ?.critterDeaths instanceof
        Map
        ? localSceneState
            .critterDeaths
            .size
        : 0,

    locallyKnownLifecycleSlots:
      localSceneState
        ?.critterLifecycles instanceof
        Map
        ? localSceneState
            .critterLifecycles
            .size
        : 0,

    locallyKnownSquishProgressSlots:
      localSceneState
        ?.critterSquishProgress instanceof
        Map
        ? localSceneState
            .critterSquishProgress
            .size
        : 0,

    lifecycleStateSynchronised:
      localSceneState
        ?.synchronised ===
        true,

    lifecycleRevision:
      normaliseNonNegativeInteger(
        localSceneState?.revision
      ),

    registeredPresetCount:
      getRegisteredCritterPresets()
        .length,

    registeredCritterTypeCount:
      getRegisteredCritterTypes()
        .length,

    hasContainer:
      hasLiveRenderLayerContainer(
        runtime
      ),

    hasTicker:
      typeof runtime.tickerCallback ===
        "function",

    cachedTextureCount:
      runtime.textures instanceof
        Map
        ? runtime.textures.size
        : 0,

    cachedFrameSetCount:
      runtime.frames instanceof
        Map
        ? runtime.frames.size
        : 0
  });
}

/**
 * @param {object} runtime - Runtime owner.
 * @returns {boolean} True when a keyed render-layer container is live.
 */
function hasLiveRenderLayerContainer(
  runtime
) {
  const containers =
    runtime?.renderLayerContainers;

  if (
    !containers ||
    typeof containers !==
      "object" ||
    Array.isArray(
      containers
    )
  ) {
    return false;
  }

  return Object.values(
    containers
  ).some(
    (
      container
    ) =>
      container &&
      container.destroyed !==
        true
  );
}
