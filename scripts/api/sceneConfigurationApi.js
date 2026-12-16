// scripts/api/sceneConfigurationApi.js

import {
  resolveSceneCritterSelection
} from "../config/sceneCritterConfiguration.js";

import {
  deepFreezeClone,
  normaliseOptionalFiniteNumber,
  normaliseOptionalIdentifier,
  normaliseOptionalPositiveNumber,
  requireIdentifier,
  validateRuntime
} from "./publicData.js";

import {
  resolveSceneDocument
} from "./foundryAccess.js";

import {
  normaliseWallPolicyIdentifier
} from "./wallData.js";

/**
 * Return one resolved Scene-owned configuration snapshot.
 *
 * The Scene document is read on every call. Scenes without configured
 * populations return a requested population of zero.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|null} sceneId - Scene ID or null for the active Scene.
 * @returns {Readonly<object>} Frozen resolved configuration snapshot.
 */
export function getPublicSceneConfiguration(
  runtime,
  sceneId
) {
  validateRuntime(
    runtime
  );

  const scene =
    resolveSceneDocument(
      runtime,
      sceneId
    );

  const selection =
    resolveSceneCritterSelection(
      scene
    );

  const populationSnapshots =
    createPublicSceneConfigurationPopulationSnapshots(
      selection.configuration
    );

  const primaryPopulationEntry =
    Array.isArray(
      selection.populationEntries
    )
      ? selection.populationEntries[0] ??
        null
      : null;

  return deepFreezeClone({
    sceneId:
      requireIdentifier(
        scene.id,
        "Scene"
      ),

    enabled:
      selection
        .configuration
        .enabled,

    presetId:
      selection
        .configuration
        .presetId,

    populationId:
      populationSnapshots[0]?.populationId ??
      null,

    intensity:
      selection
        .configuration
        .intensity,

    scale:
      selection
        .configuration
        .scale,

    wallPolicy:
      normaliseWallPolicyIdentifier(
        selection
          .configuration
          .wallPolicy
      ),

    typeId:
      primaryPopulationEntry?.typeId ??
      primaryPopulationEntry?.preset?.typeId ??
      null,

    requestedPopulation:
      selection.totalRequestedPopulation,

    presetLabel:
      normaliseOptionalIdentifier(
        primaryPopulationEntry?.preset?.label
      ),

    populationCount:
      populationSnapshots.length,

    populations:
      populationSnapshots
  });
}

/**
 * Create public snapshots for Scene configuration population entries.
 *
 * @param {object|null} configuration - Scene configuration.
 * @returns {object[]} Population-entry snapshots.
 */
export function createPublicSceneConfigurationPopulationSnapshots(
  configuration
) {
  const entries =
    Array.isArray(
      configuration?.populations
    )
      ? configuration.populations
      : Array.isArray(
          configuration?.populationEntries
        )
        ? configuration.populationEntries
        : [];

  return entries
    .filter(
      (entry) =>
        entry &&
        typeof entry ===
          "object" &&
        !Array.isArray(
          entry
        )
    )
    .map(
      (entry, index) =>
        createPublicSceneConfigurationPopulationSnapshot(
          entry,
          index
        )
    );
}

/**
 * Create one public Scene configuration population-entry snapshot.
 *
 * @param {object} entry - Candidate entry.
 * @param {number} index - Entry index.
 * @returns {object} Plain snapshot.
 */
function createPublicSceneConfigurationPopulationSnapshot(
  entry,
  index
) {
  const presetId =
    normaliseOptionalIdentifier(
      entry.presetId
    );

  const populationId =
    normaliseOptionalIdentifier(
      entry.populationId ??
      entry.id ??
      entry.entryId
    ) ??
    (presetId
      ? `${presetId}-${index + 1}`
      : null);

  return {
    id:
      populationId,

    populationId,

    presetId,

    websEnabled: entry.websEnabled === true,
    webSize: normaliseOptionalPositiveNumber(entry.webSize),
    webDensity: normaliseOptionalFiniteNumber(entry.webDensity),
    spiderHunting: normaliseOptionalFiniteNumber(entry.spiderHunting) ?? 1,

    enabled:
      true,

    intensity:
      normaliseOptionalIdentifier(
        entry.intensity
      ),

    scale:
      normaliseOptionalPositiveNumber(
        entry.scale
      ),

    wallPolicy:
      normaliseWallPolicyIdentifier(
        entry.wallPolicy
      ),

    confineRegionTags:
      Array.isArray(
        entry.confineRegionTags
      )
        ? entry.confineRegionTags
            .map(
              normaliseOptionalIdentifier
            )
            .filter(
              Boolean
            )
        : [],

    spawnRegionTags:
      Array.isArray(
        entry.spawnRegionTags
      )
        ? entry.spawnRegionTags
            .map(
              normaliseOptionalIdentifier
            )
            .filter(
              Boolean
            )
        : [],

    excludeRegionTags:
      Array.isArray(
        entry.excludeRegionTags
      )
        ? entry.excludeRegionTags
            .map(
              normaliseOptionalIdentifier
            )
            .filter(
              Boolean
            )
        : [],

    occludedRegionTags:
      Array.isArray(
        entry.occludedRegionTags
      )
        ? entry.occludedRegionTags
            .map(
              normaliseOptionalIdentifier
            )
            .filter(
              Boolean
            )
        : [],

    critterElevation:
      normaliseOptionalFiniteNumber(
        entry.critterElevation
      ),

    renderOverrideMode:
      normaliseOptionalIdentifier(
        entry.renderOverrideMode
      ),

    renderLayerMode:
      normaliseOptionalIdentifier(
        entry.renderLayerMode
      ),

    renderDepthBand:
      normaliseOptionalIdentifier(
        entry.renderDepthBand
      ),

    renderZIndex:
      normaliseOptionalFiniteNumber(
        entry.renderZIndex
      ),

    levelProviderMode:
      normaliseOptionalIdentifier(
        entry.levelProviderMode
      ),

    levelSelectionMode:
      normaliseOptionalIdentifier(
        entry.levelSelectionMode
      ),

    levelId:
      normaliseOptionalIdentifier(
        entry.levelId
      )
  };
}
