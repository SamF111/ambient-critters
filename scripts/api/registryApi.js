// scripts/api/registryApi.js

import {
  getCritterType as getRegisteredCritterType,
  getCritterTypeLabel,
  getRegisteredCritterTypes
} from "../critters/registry/critterTypeRegistry.js";

import {
  getCritterTypeForPreset,
  getRegisteredCritterPresets
} from "../critters/registry/critterPresetRegistry.js";

import {
  createPublicRenderingPolicySnapshot,
  deepFreezeClone,
  normaliseOptionalIdentifier,
  requireIdentifier,
  resolvePresetPopulationId
} from "./publicData.js";

/**
 * Return immutable plain snapshots of all registered presets.
 *
 * Registration order is retained.
 *
 * @returns {readonly Readonly<object>[]} Frozen preset snapshots.
 */
export function getPublicRegisteredPresets() {
  const presets =
    getRegisteredCritterPresets()
      .map(
        (
          preset
        ) =>
          createPresetSnapshot(
            preset
          )
      );

  return Object.freeze(
    presets
  );
}

/**
 * Create one immutable registered-preset snapshot.
 *
 * The complete preset is cloned because registered presets contain plain
 * deeply frozen configuration only. Runtime textures and sprites are never
 * present in registered preset data.
 *
 * @param {object} preset - Registered immutable preset.
 * @returns {Readonly<object>} Frozen preset snapshot.
 */
function createPresetSnapshot(
  preset
) {
  const critterType =
    getCritterTypeForPreset(
      preset
    );

  return deepFreezeClone({
    ...preset,

    presetId:
      normaliseOptionalIdentifier(
        preset.id
      ),

    populationId:
      resolvePresetPopulationId(
        preset
      ),

    typeId:
      normaliseOptionalIdentifier(
        preset.typeId
      ),

    variantId:
      normaliseOptionalIdentifier(
        preset.variant
      ),

    rendering:
      createPublicRenderingPolicySnapshot(
        preset.rendering
      ),

    typeLabel:
      getCritterTypeLabel(
        preset.typeId
      ),

    maximumStablePopulation:
      critterType
        .getMaximumStablePopulation(
          preset
        )
  });
}

/**
 * Return immutable diagnostic snapshots for every registered CritterType.
 *
 * @returns {readonly Readonly<object>[]} Frozen type snapshots.
 */
export function getPublicCritterTypes() {
  const snapshots =
    getRegisteredCritterTypes()
      .map(
        createCritterTypeSnapshot
      );

  return Object.freeze(
    snapshots
  );
}

/**
 * Return one immutable CritterType diagnostic snapshot.
 *
 * @param {string} typeId - Stable critter-type identifier.
 * @returns {Readonly<object>} Frozen type snapshot.
 */
export function getPublicCritterType(
  typeId
) {
  const validTypeId =
    requireIdentifier(
      typeId,
      "Critter type"
    );

  return createCritterTypeSnapshot(
    getRegisteredCritterType(
      validTypeId
    )
  );
}

/**
 * Create one deeply frozen plain CritterType snapshot.
 *
 * @param {object} critterType - Registered CritterType singleton.
 * @returns {Readonly<object>} Frozen diagnostic snapshot.
 */
function createCritterTypeSnapshot(
  critterType
) {
  const configuration =
    critterType
      .configuration;

  const registeredPresetSnapshots =
    getRegisteredCritterPresets()
      .filter(
        (
          preset
        ) =>
          preset?.typeId ===
          critterType.typeId
      )
      .map(
        (
          preset
        ) =>
          ({
            presetId:
              normaliseOptionalIdentifier(
                preset.id
              ),

            populationId:
              resolvePresetPopulationId(
                preset
              ),

            label:
              normaliseOptionalIdentifier(
                preset.label
              ),

            variantId:
              normaliseOptionalIdentifier(
                preset.variant
              )
          })
      );

  return deepFreezeClone({
    typeId:
      critterType.typeId,

    label:
      getCritterTypeLabel(
        critterType.typeId
      ),

    registryRole:
      "registered-critter-type",

    registeredPresetCount:
      registeredPresetSnapshots.length,

    registeredPresetIds:
      registeredPresetSnapshots
        .map(
          (
            preset
          ) =>
            preset.presetId
        )
        .filter(
          Boolean
        ),

    registeredPresets:
      registeredPresetSnapshots,

    maximumStablePopulation:
      critterType
        .getMaximumStablePopulation(
          configuration
        ),

    defaultRendering:
      createPublicRenderingPolicySnapshot(
        configuration?.defaultRendering
    ),

    squashing: {
      threshold:
        critterType
          .getSquishThreshold(
            configuration
          ),

      damagePerInteraction:
        critterType
          .getSquishDamagePerInteraction(
            configuration
          ),

      immune:
        critterType
          .isSquishImmune(
            configuration
          )
    },

    configuration
  });
}
