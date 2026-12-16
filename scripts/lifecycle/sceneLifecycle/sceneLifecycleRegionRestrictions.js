// scripts/lifecycle/sceneLifecycle/sceneLifecycleRegionRestrictions.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  getSceneCritterConfiguration
} from "../../config/sceneCritterConfiguration.js";

import {
  doesRegionTagMatchConfiguredTag,
  doesRegionUpdateAffectCritters,
  getRegionTags
} from "../../config/regionTagConfiguration.js";

import {
  isRegionTerrainSensitiveCritterConfiguration
} from "../../critters/critterTerrainRules.js";

import {
  isCanvasUsable
} from "../../foundry/foundryCompatibility.js";

import {
  getRuntime
} from "./sceneLifecycleRuntimeBinding.js";

import {
  objectContainsPathPrefix
} from "./sceneLifecycleUpdatePaths.js";

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

export const ACTIVE_SCENE_REGION_CHANGE_ACTIONS =
  Object.freeze({
    NONE:
      "none",
    REFRESH_OCCLUSION_MASKS:
      "refresh-occlusion-masks",
    REBUILD_POPULATIONS:
      "rebuild-populations"
  });

const PROTECTED_TERRAIN_REGION_TAGS =
  new Set([
    "_land",
    "land",
    "_water",
    "water"
  ]);

const REGION_RESTRICTION_UPDATE_PATH_PREFIXES =
  new Set([
    "shapes",
    "shape",
    "x",
    "y",
    "width",
    "height",
    "elevation",
    "elevationBottom",
    "elevationTop",
    "bottom",
    "top",
    "rangeBottom",
    "rangeTop",
    "level",
    "levelId",
    "floorId",
    "flags.levels",
    "flags.wall-height",
    `flags.${MODULE_ID}.levelId`
  ]);

/**
 * Resolve the least disruptive safe response to one active Scene Region hook.
 *
 * Geometry and level edits on a Region used only by the Occluded role can
 * redraw static masks in place. Structural roles, terrain participation, and
 * tag/priority changes still require a full population rebuild.
 *
 * @param {object} options - Region change values.
 * @returns {string} One ACTIVE_SCENE_REGION_CHANGE_ACTIONS value.
 */
export function resolveActiveSceneRegionChangeAction({
  regionDocument,
  changed = null,
  operation = "update"
} = {}) {
  const runtime =
    getRuntime();

  const scene =
    globalThis.canvas?.scene;

  const sceneId =
    normaliseIdentifier(
      scene?.id
    );

  if (
    !runtime ||
    runtime.ready !==
      true ||
    !scene ||
    !sceneId ||
    runtime.sceneId !==
      sceneId ||
    !isCanvasUsable()
  ) {
    return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.NONE;
  }

  try {
    const configuration =
      getSceneCritterConfiguration(
        scene
      );

    return classifySceneRegionChangeForCritters({
      configuration,
      regionDocument,
      changed,
      operation
    });
  } catch (error) {
    reportDiagnostic({
      code:
        "lifecycle.region-change-classification-failed",
      severity:
        "warn",
      message:
        "Could not classify an active Scene Region change.",
      context: {
        sceneId,
        runtimeSceneId:
          runtime.sceneId ??
          null,
        operation
      },
      nextAction:
        "Ambient Critters will use a full population rebuild for this Region change.",
      error
    });

    return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.REBUILD_POPULATIONS;
  }
}

/**
 * Classify one Region change against a resolved Scene critter configuration.
 *
 * @param {object} options - Classification values.
 * @returns {string} One ACTIVE_SCENE_REGION_CHANGE_ACTIONS value.
 */
export function classifySceneRegionChangeForCritters({
  configuration,
  regionDocument,
  changed = null,
  operation = "update"
} = {}) {
  if (
    !configuration ||
    typeof configuration !==
      "object" ||
    configuration.enabled !==
      true
  ) {
    return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.NONE;
  }

  const normalisedOperation =
    String(
      operation ??
      "update"
    ).trim().toLowerCase();

  if (
    normalisedOperation ===
      "update"
  ) {
    if (
      !doesRegionUpdateAffectActiveRegionRestriction(
        changed
      )
    ) {
      return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.NONE;
    }

    /*
     * Tag and module-priority updates can remove a structural role which is no
     * longer visible on the post-update document. Preserve correctness by
     * rebuilding whenever the Region metadata itself changed.
     */
    if (
      doesRegionUpdateAffectCritters(
        changed
      )
    ) {
      return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.REBUILD_POPULATIONS;
    }
  }

  const regionTags =
    getRegionTags(
      regionDocument
    );

  if (
    regionTags.length ===
      0
  ) {
    return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.NONE;
  }

  let matchesOccludedRole =
    false;

  let matchesStructuralRole =
    false;

  for (
    const candidate of resolveEnabledRegionConfigurationCandidates(
      configuration
    )
  ) {
    matchesOccludedRole =
      matchesOccludedRole ||
      doRegionTagsMatchConfiguredTags(
        regionTags,
        candidate?.occludedRegionTags
      );

    matchesStructuralRole =
      matchesStructuralRole ||
      doRegionTagsMatchConfiguredTags(
        regionTags,
        candidate?.confineRegionTags
      ) ||
      doRegionTagsMatchConfiguredTags(
        regionTags,
        candidate?.spawnRegionTags
      ) ||
      doRegionTagsMatchConfiguredTags(
        regionTags,
        candidate?.excludeRegionTags
      ) ||
      (
        isRegionTerrainSensitiveCritterConfiguration(
          candidate
        ) &&
        doesRegionContainProtectedTerrainTag(
          regionTags
        )
      );

    if (matchesStructuralRole) {
      return ACTIVE_SCENE_REGION_CHANGE_ACTIONS.REBUILD_POPULATIONS;
    }
  }

  return matchesOccludedRole
    ? ACTIVE_SCENE_REGION_CHANGE_ACTIONS.REFRESH_OCCLUSION_MASKS
    : ACTIVE_SCENE_REGION_CHANGE_ACTIONS.NONE;
}

function resolveEnabledRegionConfigurationCandidates(
  configuration
) {
  const entries =
    Array.isArray(
      configuration?.populationEntries
    )
      ? configuration.populationEntries.filter(
          (
            entry
          ) =>
            entry?.enabled ===
              true
        )
      : [];

  return [
    ...entries,
    configuration
  ];
}

function doRegionTagsMatchConfiguredTags(
  regionTags,
  configuredTags
) {
  const candidates =
    Array.isArray(
      configuredTags
    )
      ? configuredTags
      : [];

  return regionTags.some(
    (
      regionTag
    ) =>
      candidates.some(
        (
          configuredTag
        ) =>
          doesRegionTagMatchConfiguredTag(
            regionTag,
            configuredTag
          )
      )
  );
}

function doesRegionContainProtectedTerrainTag(
  regionTags
) {
  return regionTags.some(
    (
      tag
    ) =>
      PROTECTED_TERRAIN_REGION_TAGS.has(
        tag
      )
  );
}

/**
 * Determine whether one Region update should rebuild an active restricted
 * population.
 *
 * Ambient Critters tag updates are detected through the Region tag
 * configuration boundary. Geometry and level/elevation updates are detected
 * here because they affect Region containment and level compatibility even
 * when tags are unchanged.
 *
 * @param {unknown} changed - updateRegion differential data.
 * @returns {boolean} True when a rebuild is useful.
 */
export function doesRegionUpdateAffectActiveRegionRestriction(
  changed
) {
  if (
    doesRegionUpdateAffectCritters(
      changed
    )
  ) {
    return true;
  }

  return objectContainsPathPrefix({
    value:
      changed,

    pathPrefixes:
      REGION_RESTRICTION_UPDATE_PATH_PREFIXES
  });
}

/**
 * Determine whether Region changes can affect Ambient Critters on the
 * displayed Scene.
 *
 * @returns {boolean} True when the active Scene has Region-dependent rules.
 */
export function isActiveSceneRegionRestrictionEnabled() {
  const runtime =
    getRuntime();

  const scene =
    globalThis.canvas?.scene;

  const sceneId =
    normaliseIdentifier(
      scene?.id
    );

  if (
    !runtime ||
    runtime.ready !==
      true ||
    !scene ||
    !sceneId ||
    runtime.sceneId !==
      sceneId ||
    !isCanvasUsable()
  ) {
    return false;
  }

  try {
    const configuration =
      getSceneCritterConfiguration(
        scene
      );

    if (configuration.enabled !==
      true) {
      return false;
    }

    return doesSceneCritterConfigurationDependOnRegions(
      configuration
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "lifecycle.region-restriction.configuration-invalid",
      severity:
        "warn",
      message:
        "Could not resolve active Region restriction configuration.",
      context: {
        sceneId,
        runtimeSceneId:
          runtime.sceneId ??
          null
      },
      nextAction:
        "Open Scene Configuration and save Ambient Critters settings again before relying on Region-triggered rebuilds.",
      error
    });

    return false;
  }
}

/**
 * Determine whether one Scene critter configuration depends on Region data.
 *
 * Explicit population Region roles count, as before. Built-in protected
 * terrain behaviour also counts for species that read land/water tags even
 * when the user has not configured population Region fields.
 *
 * @param {object|null} configuration - Scene critter configuration.
 * @returns {boolean} True when Region changes can affect this configuration.
 */
export function doesSceneCritterConfigurationDependOnRegions(
  configuration
) {
  if (
    !configuration ||
    typeof configuration !==
      "object" ||
    Array.isArray(
      configuration
    )
  ) {
    return false;
  }

  const entries =
    Array.isArray(
      configuration.populationEntries
    )
      ? configuration.populationEntries
      : [];

  if (
    entries.some(
      (entry) =>
        entry?.enabled ===
          true &&
        (
          isRegionTagConfigurationActive(
            entry
          ) ||
          isRegionTerrainSensitiveCritterConfiguration(
            entry
          )
        )
    )
  ) {
    return true;
  }

  if (
    isRegionTagConfigurationActive(
      configuration
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Determine whether any Region role tag list is active.
 *
 * @param {object|null} configuration - Scene or population configuration.
 * @returns {boolean} True when Region updates can affect critters.
 */
function isRegionTagConfigurationActive(
  configuration
) {
  if (
    hasRegionTags(
      configuration?.confineRegionTags
    ) ||
    hasRegionTags(
      configuration?.spawnRegionTags
    ) ||
    hasRegionTags(
      configuration?.excludeRegionTags
    ) ||
    hasRegionTags(
      configuration?.occludedRegionTags
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Determine whether one Region tag list contains at least one tag.
 *
 * @param {unknown} value - Candidate tag list.
 * @returns {boolean} True when non-empty.
 */
function hasRegionTags(
  value
) {
  return Array.isArray(
    value
  ) &&
    value.length >
      0;
}

/**
 * Determine whether a RegionDocument hook belongs to the active Scene.
 *
 * @param {object} regionDocument - RegionDocument or Region placeable.
 * @returns {boolean} True when the Region belongs to the active Scene.
 */
export function doesRegionBelongToActiveScene(
  regionDocument
) {
  const activeSceneId =
    normaliseIdentifier(
      globalThis.canvas?.scene?.id
    );

  if (!activeSceneId) {
    return false;
  }

  const region =
    regionDocument?.document ??
    regionDocument;

  const parentSceneId =
    normaliseIdentifier(
      region?.parent?.id
    ) ??
    normaliseIdentifier(
      region?.scene?.id
    ) ??
    normaliseIdentifier(
      region?.parentScene?.id
    );

  if (parentSceneId) {
    return parentSceneId ===
      activeSceneId;
  }

  return true;
}

