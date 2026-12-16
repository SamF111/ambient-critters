// scripts/ui/regionConfigTagOptions.js
// Purpose: Resolve generic and enabled-species Region tag options from the configured Scene.

import {
  REGION_BEHAVIOUR_TAG_IDS
} from "../config/regionTagConfiguration.js";

import {
  getSceneCritterConfiguration
} from "../config/sceneCritterConfiguration.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getCritterPreset
} from "../critters/registry/critterPresetRegistry.js";

const GENERIC_REGION_TAG_OPTIONS =
  Object.freeze([
    Object.freeze({
      id:
        REGION_BEHAVIOUR_TAG_IDS.LAND,

      label:
        "Land",

      hint:
        "Marks this Region as land terrain. Habitat compatibility still depends on population Region tags."
    }),
    Object.freeze({
      id:
        REGION_BEHAVIOUR_TAG_IDS.WATER,

      label:
        "Water",

      hint:
        "Marks this Region as water terrain. Habitat compatibility still depends on population Region tags."
    })
  ]);

const CRITTER_REGION_TAG_DEFINITIONS =
  Object.freeze([
    Object.freeze({
      id:
        REGION_BEHAVIOUR_TAG_IDS.ANT_TWO_SIDED_ENTRY,

      typeId:
        "ant",

      label:
        "Ant two-sided entry",

      hint:
        "Ants using this Region as a Spawn role can enter from both sides. Outside Spawn, the marker preserves same-side source behaviour."
    }),
    Object.freeze({
      id:
        REGION_BEHAVIOUR_TAG_IDS.BAT_ROOST,

      typeId:
        "bat",

      label:
        "Bat roost",

      hint:
        "Bats prefer walls and perch points inside this Region when roosting."
    }),
    Object.freeze({
      id:
        REGION_BEHAVIOUR_TAG_IDS.COCKROACH_HARBOURAGE,

      typeId:
        "cockroach",

      label:
        "Cockroach harbourage",

      hint:
        "Cockroaches can use this Region as a home harbourage and source area."
    })
  ]);

/**
 * Resolve Region behaviour tag options for the current Scene.
 *
 * Generic tags are always available. Critter-specific tags are shown only
 * when an enabled Scene population resolves to that critter type.
 *
 * @param {object} application - RegionConfig application instance.
 * @param {object|null} regionDocument - Region document or Region-like object.
 * @returns {readonly object[]} Available tag options.
 */
export function resolveAvailableRegionTagOptions(
  application,
  regionDocument
) {
  const options = [
    ...GENERIC_REGION_TAG_OPTIONS
  ];

  const scene =
    resolveConfiguredRegionScene(
      application,
      regionDocument
    );

  if (!scene) {
    return Object.freeze(
      options
    );
  }

  let configuration;

  try {
    configuration =
      getSceneCritterConfiguration(
        scene
      );
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.region-config.scene-roles-resolution-failed",
      severity:
        "warn",
      message:
        "Scene critter roles could not be resolved for Region Configuration.",
      context: {
        sceneId:
          scene?.id ?? null,
        regionId:
          regionDocument?.id ?? null
      },
      nextAction:
        "Check the Scene Ambient Critters configuration; Region Configuration will show only generic Region role tags.",
      error
    });

    return Object.freeze(
      options
    );
  }

  const enabledTypeIds =
    resolveEnabledSceneCritterTypeIds(
      configuration
    );

  for (
    const tagDefinition of
    CRITTER_REGION_TAG_DEFINITIONS
  ) {
    if (
      enabledTypeIds.has(
        tagDefinition.typeId
      )
    ) {
      options.push(
        tagDefinition
      );
    }
  }

  return Object.freeze(
    options
  );
}

/**
 * Resolve the Scene associated with one RegionConfig render.
 *
 * @param {object} application - RegionConfig application instance.
 * @param {object|null} regionDocument - Region document or Region-like object.
 * @returns {object|null} Scene-like object or null.
 */
function resolveConfiguredRegionScene(
  application,
  regionDocument
) {
  const candidates = [
    regionDocument?.parent,
    regionDocument?.scene,
    regionDocument?.collection?.document,
    regionDocument?.collection?.parent,
    application?.scene,
    application?.document?.parent,
    application?.object?.parent,
    application?.options?.scene,
    globalThis.canvas?.scene
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object"
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolve enabled critter type IDs from a normalised Scene configuration.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @returns {ReadonlySet<string>} Enabled critter type IDs.
 */
function resolveEnabledSceneCritterTypeIds(
  configuration
) {
  const enabledTypeIds =
    new Set();

  if (
    configuration?.enabled !==
      true
  ) {
    return enabledTypeIds;
  }

  const entries =
    Array.isArray(
      configuration.populationEntries
    )
      ? configuration.populationEntries
      : [];

  for (
    const entry of
    entries
  ) {
    if (
      entry?.enabled !==
        true
    ) {
      continue;
    }

    try {
      const preset =
        getCritterPreset(
          entry.presetId
        );

      if (
        typeof preset?.typeId ===
          "string" &&
        preset.typeId.trim().length >
          0
      ) {
        enabledTypeIds.add(
          preset.typeId.trim()
        );
      }
    } catch (error) {
      reportDiagnostic({
        code:
          "ui.region-config.population-preset-resolution-failed",
        severity:
          "warn",
        message:
          "Scene population preset could not be resolved for Region Configuration roles.",
        context: {
          presetId:
            entry?.presetId ?? null
        },
        nextAction:
          "Check the Scene population preset ID; Region Configuration will omit critter-specific role tags for that population.",
        error
      });
    }
  }

  return enabledTypeIds;
}
