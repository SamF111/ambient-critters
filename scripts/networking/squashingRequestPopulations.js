// Purpose: Resolve configured populations, presets, stable slot identifiers and authoritative levels.

import {
  resolveSceneCritterPopulationEntries
} from "../config/sceneCritterConfiguration.js";

import {
  reportSquashingInteractionDiagnostic,
  resolveLevelAwarenessProviderModeForDiagnostics
} from "./squashingRequestDiagnostics.js";

import {
  normaliseOptionalIdentifier
} from "./socketShared.js";

import {
  hasCritterPreset,
  getCritterPreset,
  getCritterTypeForPreset
} from "../critters/registry/critterPresetRegistry.js";

import {
  normaliseSquashLevelMetadata,
  derivePresetIdFromCritterId
} from "./squashingRequestValues.js";

import {
  resolveSceneCritterLevel
} from "../spatial/levelAwareness.js";

import {
  getLevelAwarenessProviderMode
} from "../config/moduleSettings.js";

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL
} from "../module/moduleConstants.js";

/**
 * Resolve the configured population that owns one squash request.
 *
 * Multi-population Scenes no longer have a single authoritative preset,
 * population size, or critter elevation. The stable critter ID and optional
 * population ID in the request are therefore matched against the resolved
 * Scene population entries before any preset, level, or slot validation runs.
 *
 * @param {object} options - Population resolution values.
 * @returns {Readonly<object>|null} Resolved population or null.
 */
export function resolveAuthoritativePopulationForRequest({
  scene,
  sceneSelection,
  request,
  requestedPreset
}) {
  const entries =
    collectAuthoritativePopulationEntries({
      scene,
      sceneSelection
    });

  for (
    const entry of
    entries
  ) {
    if (
      entry?.enabled !==
        true ||
      Number(
        entry?.requestedPopulation
      ) <=
        0
    ) {
      continue;
    }

    const preset =
      resolvePopulationEntryPreset(
        entry
      );

    if (
      !preset ||
      preset.id !==
        requestedPreset.id
    ) {
      continue;
    }

    const populationId =
      resolvePopulationEntryId(
        entry,
        preset
      );

    if (
      !doesRequestIdentifyPopulation({
        request,
        populationId,
        preset
      })
    ) {
      continue;
    }

    const critterType =
      resolvePopulationEntryCritterType(
        entry,
        preset
      );

    if (!critterType) {
      continue;
    }

    return Object.freeze({
      entry,
      populationId,
      preset,
      critterType,
      requestedPopulation:
        entry.requestedPopulation,
      populationLevel:
        resolveAuthoritativePopulationLevel({
          scene,
          sceneSelection,
          entry
        })
    });
  }

  return null;
}

/**
 * Collect resolved population entries from the active Scene selection.
 *
 * @param {object} options - Collection values.
 * @returns {object[]} Resolved population entries.
 */
function collectAuthoritativePopulationEntries({
  scene,
  sceneSelection
}) {
  try {
    const entries =
      resolveSceneCritterPopulationEntries({
        configuration:
          sceneSelection?.configuration,
        sceneOrContext:
          sceneSelection?.populationContext ??
          scene
      });

    return Array.isArray(
      entries
    )
      ? entries
      : [];
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.authority.population-entries-invalid",
      message:
        "Scene population entries could not be resolved for authoritative interaction validation.",
      context: {
        sceneId:
          scene?.id ??
          null,
        configurationEnabled:
          sceneSelection?.configuration?.enabled ===
          true,
        requestedPopulation:
          sceneSelection?.totalRequestedPopulation ??
          null
      },
      nextAction:
        "Check Scene population rows, preset IDs, intensity settings, and active population context.",
      error
    });
  }

  return [];
}

/**
 * Resolve a registered preset for one population entry.
 *
 * @param {object} entry - Population entry.
 * @returns {object|null} Registered preset or null.
 */
function resolvePopulationEntryPreset(
  entry
) {
  const directPreset =
    entry?.preset;

  if (
    directPreset &&
    typeof directPreset ===
      "object" &&
    normaliseOptionalIdentifier(
      directPreset.id
    )
  ) {
    return directPreset;
  }

  const presetId =
    normaliseOptionalIdentifier(
      entry?.presetId ??
      entry?.configuration?.presetId
    );

  if (!presetId) {
    return null;
  }

  try {
    return hasCritterPreset(
      presetId
    )
      ? getCritterPreset(
          presetId
        )
      : null;
  } catch (_error) {
    return null;
  }
}

/**
 * Resolve a population entry's stable ID.
 *
 * @param {object} entry - Population entry.
 * @param {object} preset - Registered preset.
 * @returns {string} Population ID.
 */
function resolvePopulationEntryId(
  entry,
  preset
) {
  return normaliseOptionalIdentifier(
    entry?.id ??
    entry?.populationId ??
    entry?.populationEntryId ??
    entry?.configuration?.id ??
    entry?.configuration?.populationId
  ) ??
    preset.id;
}

/**
 * Resolve a CritterType for one population entry.
 *
 * @param {object} entry - Population entry.
 * @param {object} preset - Registered preset.
 * @returns {object|null} CritterType or null.
 */
function resolvePopulationEntryCritterType(
  entry,
  preset
) {
  if (
    entry?.critterType &&
    typeof entry.critterType ===
      "object"
  ) {
    return entry.critterType;
  }

  try {
    return getCritterTypeForPreset(
      preset
    );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.authority.critter-type-unresolved",
      message:
        "Critter type could not be resolved for authoritative interaction validation.",
      context: {
        populationEntryId:
          entry?.id ??
          null,
        presetId:
          preset?.id ??
          entry?.presetId ??
          null,
        typeId:
          preset?.typeId ??
          entry?.typeId ??
          null
      },
      nextAction:
        "Check that the requested population preset still has a registered CritterType.",
      error
    });

    return null;
  }
}

/**
 * Determine whether a request identifies one population entry.
 *
 * @param {object} options - Match values.
 * @returns {boolean} True when the request belongs to the population.
 */
function doesRequestIdentifyPopulation({
  request,
  populationId,
  preset
}) {
  const requestedPopulationId =
    normaliseOptionalIdentifier(
      request?.populationId
    ) ??
    normaliseOptionalIdentifier(
      request?.populationEntryId
    );

  if (
    requestedPopulationId &&
    requestedPopulationId ===
      populationId
  ) {
    return true;
  }

  return resolveCritterIndexForPopulationIds(
    request?.critterId,
    populationId,
    preset?.id
  ) !==
    null;
}

/**
 * Resolve the authoritative level for one population entry.
 *
 * @param {object} options - Level values.
 * @returns {Readonly<object>} Level metadata.
 */
function resolveAuthoritativePopulationLevel({
  scene,
  sceneSelection,
  entry
}) {
  const directLevel =
    entry?.populationLevel ??
    entry?.level ??
    null;

  if (
    directLevel &&
    typeof directLevel ===
      "object"
  ) {
    return normaliseSquashLevelMetadata(
      directLevel
    );
  }

  if (
    entry?.elevationBand &&
    typeof entry.elevationBand ===
      "object"
  ) {
    return normaliseSquashLevelMetadata({
      levelId:
        entry.levelId,
      levelLabel:
        entry.levelLabel,
      elevationBand:
        entry.elevationBand
    });
  }

  return resolveAuthoritativeSceneCritterLevel({
    scene,
    configuration: {
      ...(sceneSelection?.configuration ?? {}),
      levelSelectionMode:
        entry?.levelSelectionMode ??
        sceneSelection?.configuration?.levelSelectionMode,
      levelId:
        entry?.levelId ??
        sceneSelection?.configuration?.levelId,
      critterElevation:
        entry?.critterElevation ??
        sceneSelection?.configuration?.critterElevation
    }
  });
}

/**
 * Resolve a stable critter index for accepted population ID prefixes.
 *
 * @param {string} critterId - Stable critter identifier.
 * @param {...unknown} prefixIds - Candidate population or preset IDs.
 * @returns {number|null} Stable index or null.
 */
function resolveCritterIndexForPopulationIds(
  critterId,
  ...prefixIds
) {
  const validCritterId =
    normaliseOptionalIdentifier(
      critterId
    );

  if (!validCritterId) {
    return null;
  }

  for (
    const prefixId of
    prefixIds
  ) {
    const validPrefixId =
      normaliseOptionalIdentifier(
        prefixId
      );

    if (!validPrefixId) {
      continue;
    }

    const prefix =
      `${validPrefixId}-`;

    if (
      !validCritterId.startsWith(
        prefix
      )
    ) {
      continue;
    }

    const indexText =
      validCritterId.slice(
        prefix.length
      );

    if (
      /^\d+$/.test(
        indexText
      )
    ) {
      return Number(
        indexText
      );
    }
  }

  return null;
}

/**
 * Resolve the authoritative Scene critter level for a squash request.
 *
 * Socket payload level data is diagnostic only. The accepting GM re-reads the
 * Scene configuration and resolves the population level locally, so stale or
 * malicious client payloads cannot make off-level tokens squash critters.
 *
 * @param {object} options - Scene and configuration values.
 * @returns {Readonly<object>} Authoritative critter level descriptor.
 */
function resolveAuthoritativeSceneCritterLevel({
  scene,
  configuration
}) {
  try {
    return normaliseSquashLevelMetadata(
      resolveSceneCritterLevel({
        scene,
        providerMode:
          getLevelAwarenessProviderMode(),
        selectionMode:
          configuration?.levelSelectionMode,
        levelId:
          configuration?.levelId,
        critterElevation:
          configuration?.critterElevation
      })
    );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.authority.critter-level-fallback",
      message:
        "Authoritative critter elevation could not be resolved; using Base elevation 0 for validation.",
      context: {
        sceneId:
          scene?.id ??
          null,
        providerMode:
          resolveLevelAwarenessProviderModeForDiagnostics(),
        levelSelectionMode:
          configuration?.levelSelectionMode ??
          null,
        levelId:
          configuration?.levelId ??
          null,
        critterElevation:
          configuration?.critterElevation ??
          null
      },
      nextAction:
        "Check level-awareness settings and Scene critter elevation configuration.",
      error
    });

    return normaliseSquashLevelMetadata({
      levelId:
        BASE_CRITTER_LEVEL_ID,
      levelLabel:
        BASE_CRITTER_LEVEL_LABEL,
      elevationBand:
        Object.freeze({
          bottom:
            0,
          top:
            0
        })
    });
  }
}

/**
 * Resolve a registered preset from explicit identity, a local preset, or the
 * stable critter ID prefix.
 *
 * @param {object} options - Preset resolution values.
 * @returns {object|null} Registered preset or null.
 */
export function resolvePresetSafely({
  requestedPresetOrVariant,
  critterId,
  localPreset
}) {
  if (
    localPreset &&
    typeof localPreset ===
      "object" &&
    hasCritterPreset(
      localPreset.id
    )
  ) {
    return getCritterPreset(
      localPreset.id
    );
  }

  const requestedIdentity =
    normaliseOptionalIdentifier(
      requestedPresetOrVariant
    );

  if (
    requestedIdentity &&
    hasCritterPreset(
      requestedIdentity
    )
  ) {
    return getCritterPreset(
      requestedIdentity
    );
  }

  const derivedPresetId =
    derivePresetIdFromCritterId(
      critterId
    );

  if (
    derivedPresetId &&
    hasCritterPreset(
      derivedPresetId
    )
  ) {
    return getCritterPreset(
      derivedPresetId
    );
  }

  return null;
}

/**
 * Validate that a stable critter ID belongs to the configured Scene population.
 *
 * Stable IDs use:
 *
 *     preset-id-index
 *
 * The Scene/type-resolved population is authoritative. The local device limit
 * is deliberately not used because different clients may render different
 * numbers of stable slots.
 *
 * @param {string} critterId - Stable critter identifier.
 * @param {object} preset - Configured registered preset.
 * @param {number} requestedPopulation - Scene/type-resolved population.
 * @param {number} maximumStablePopulation - Critter-type stable-slot ceiling.
 * @returns {boolean} True when the stable slot belongs to the Scene population.
 */
export function isCritterIdValidForScenePopulation(
  critterId,
  populationId,
  preset,
  requestedPopulation,
  maximumStablePopulation
) {
  const index =
    resolveCritterIndexForPopulationIds(
      critterId,
      populationId,
      preset?.id
    );

  if (index === null) {
    return false;
  }

  const requestedCount =
    Number(
      requestedPopulation
    );

  const typeMaximum =
    Number(
      maximumStablePopulation
    );

  if (
    !Number.isInteger(
      requestedCount
    ) ||
    requestedCount <=
      0 ||
    !Number.isInteger(
      typeMaximum
    ) ||
    typeMaximum <=
      0
  ) {
    return false;
  }

  const authoritativePopulation =
    Math.min(
      requestedCount,
      typeMaximum
    );

  return (
    Number.isInteger(
      index
    ) &&
    index >=
      0 &&
    index <
      authoritativePopulation
  );
}
