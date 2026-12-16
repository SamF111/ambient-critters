// scripts/spatial/regionRestrictionBuilder.js
// Purpose: Build immutable indexes, register ownership, and normalize index/configuration inputs.

import {
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

import {
  isWaterExcludedCritterConfiguration
} from "../critters/critterTerrainRules.js";

import {
  collectSceneRegionDocuments
} from "../foundry/foundryCompatibility.js";

import {
  createRegionRestrictionRecord,
  doesRegionRecordConstrainConfiguredRestriction,
  normalisePopulationLevel
} from "./regionRestrictionRecords.js";

import {
  normaliseOptionalString,
  deepFreeze
} from "./regionRestrictionValues.js";

export const hierarchyCaches = new WeakMap();

const PROTECTED_WATER_TAG =
  "water";

/** Identify indexes whose immutable policy and replacement lifecycle we own. */
export function isOwnedRegionRestrictionIndex(index) {
  return hierarchyCaches.has(index);
}

/**
 * Build a Region restriction index for one Scene/configuration pair.
 *
 * @param {object} [options={}] - Index inputs.
 * @param {object|null} [options.scene=null] - Scene document or Scene-like object.
 * @param {object|null} [options.configuration=null] - Normalised Scene configuration or selection.
 * @param {object|null} [options.populationLevel=null] - Optional population level descriptor.
 * @returns {Readonly<object>} Immutable Region restriction index.
 */
export function buildRegionRestrictionIndex(
  options = {}
) {
  const scene =
    options?.scene ??
    globalThis.canvas?.scene ??
    null;

  const configuration =
    normaliseRegionRestrictionConfiguration(
      options?.configuration ??
      options?.selection ??
      null
    );

  const populationLevel =
    normalisePopulationLevel(
      options?.populationLevel ??
      options?.configuration?.populationLevel ??
      options?.configuration?.level ??
      null
    );

  const regionRecords =
    collectSceneRegionDocuments(
      scene
    )
      .map(
        (
          regionDocument,
          index
        ) =>
          createRegionRestrictionRecord({
            regionDocument,
            index,
            configuredTags:
              configuration.tags,
            confineTags:
              configuration.confineTags,
            spawnTags:
              configuration.spawnTags,
            occludedTags:
              configuration.occludedTags,
            excludeTags:
              configuration.excludeTags,
            populationLevel
          })
      );

  const confineRegions =
    regionRecords.filter(
      (
        record
      ) =>
        record.matchesConfineTags &&
        doesRegionRecordConstrainConfiguredRestriction({
          record
        })
    );

  const excludeRegions =
    regionRecords.filter(
      (
        record
      ) =>
        record.matchesExcludeTags &&
        doesRegionRecordConstrainConfiguredRestriction({
          record
        })
    );

  const occludedRegions =
    regionRecords.filter(
      (
        record
      ) =>
        record.matchesOccludedTags &&
        doesRegionRecordConstrainConfiguredRestriction({
          record
        })
    );

  const spawnRegions =
    regionRecords.filter(
      (
        record
      ) =>
        record.matchesSpawnTags &&
        doesRegionRecordConstrainConfiguredRestriction({
          record
        })
    );

  const allowedRegions =
    createUniqueRegionRecordList(
      confineRegions
    );

  const matchingRegions =
    regionRecords.filter(
      (
        record
      ) =>
        (
          record.matchesConfineTags ||
          record.matchesSpawnTags ||
          record.matchesOccludedTags ||
          record.matchesExcludeTags
        ) &&
        record.levelCompatible ===
          true
    );

  const ignoredRegions =
    regionRecords.filter(
      (
        record
      ) =>
        record.matchesConfiguredTags &&
        !doesRegionRecordConstrainConfiguredRestriction({
          record
        })
    );

  const regionsByTag =
    createRegionsByTag(
      regionRecords
    );

  const matchingRegionsByTag =
    createRegionsByTag(
      matchingRegions
    );

  const active =
    configuration.tags.length >
      0;

  const index = deepFreeze({
    active,
    configuredTags:
      configuration.tags,
    confineTags:
      configuration.confineTags,
    spawnTags:
      configuration.spawnTags,
    occludedTags:
      configuration.occludedTags,
    excludeTags:
      configuration.excludeTags,
    hardExcludeTags:
      configuration.hardExcludeTags,
    confineActive:
      configuration.confineTags.length >
        0,
    spawnActive:
      configuration.spawnTags.length >
        0,
    occludedActive:
      configuration.occludedTags.length >
        0,
    excludeActive:
      configuration.excludeTags.length >
        0,
    sceneId:
      normaliseOptionalString(
        scene?.id ??
        scene?._id
      ),
    sceneName:
      normaliseOptionalString(
        scene?.name
      ),
    populationLevel,
    regionCount:
      regionRecords.length,
    taggedRegionCount:
      regionRecords.filter(
        (
          record
        ) =>
          record.tags.length >
            0
      ).length,
    matchingRegionCount:
      matchingRegions.length,
    ignoredRegionCount:
      ignoredRegions.length,
    regions:
      regionRecords,
    matchingRegions,
    confineRegions,
    occludedRegions,
    spawnRegions,
    allowedRegions,
    excludeRegions,
    ignoredRegions,
    regionsByTag,
    matchingRegionsByTag
  });

  hierarchyCaches.set(index, new Map());
  return index;
}

/**
 * Create tag -> Region record lists.
 *
 * @param {readonly object[]} regions - Region records.
 * @returns {Readonly<object>} Tag map.
 */
function createRegionsByTag(
  regions
) {
  const map =
    Object.create(
      null
    );

  for (
    const region of
    regions
  ) {
    for (
      const tag of
      region.tags
    ) {
      if (!map[tag]) {
        map[tag] = [];
      }

      map[tag].push(
        region
      );
    }
  }

  for (
    const tag of
    Object.keys(
      map
    )
  ) {
    map[tag] =
      Object.freeze(
        map[tag]
      );
  }

  return Object.freeze(
    map
  );
}

/**
 * Return Region records once, preserving first encounter order.
 *
 * @param {readonly object[]} regions - Candidate Region records.
 * @returns {readonly object[]} Unique Region records.
 */
function createUniqueRegionRecordList(
  regions
) {
  const uniqueRegions = [];
  const seenKeys =
    new Set();

  for (
    const region of Array.isArray(
      regions
    )
      ? regions
      : []
  ) {
    const key =
      region?.regionId ??
      region?.index ??
      uniqueRegions.length;

    if (
      seenKeys.has(
        key
      )
    ) {
      continue;
    }

    seenKeys.add(
      key
    );

    uniqueRegions.push(
      region
    );
  }

  return Object.freeze(
    uniqueRegions
  );
}

/**
 * Normalise configuration values accepted by the index builder.
 *
 * @param {object|null} value - Scene configuration or selection-like object.
 * @returns {Readonly<{tags:readonly string[],confineTags:readonly string[],occludedTags:readonly string[],excludeTags:readonly string[]}>} Normalised config.
 */
function normaliseRegionRestrictionConfiguration(
  value
) {
  const source =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const nestedConfiguration =
    source.configuration &&
    typeof source.configuration === "object"
      ? source.configuration
      : null;

  const confineTags =
    normaliseRegionRoleTags(
      source.confineRegionTags ??
      nestedConfiguration?.confineRegionTags ??
      []
    );

  const excludeTags =
    normaliseRegionRoleTags(
      [
        ...normaliseRegionRoleTags(
          source.excludeRegionTags ??
          nestedConfiguration?.excludeRegionTags ??
          []
        ),
        ...resolveBuiltInExcludedRegionTags(
          source,
          nestedConfiguration
        )
      ]
    );

  const hardExcludeTags =
    resolveBuiltInExcludedRegionTags(
      source,
      nestedConfiguration
    );

  const spawnTags =
    normaliseRegionRoleTags(
      source.spawnRegionTags ??
      nestedConfiguration?.spawnRegionTags ??
      []
    );

  const occludedTags =
    normaliseRegionRoleTags(
      source.occludedRegionTags ??
      nestedConfiguration?.occludedRegionTags ??
      []
    );

  const combinedTags =
    normaliseRegionRoleTags([
      ...confineTags,
      ...spawnTags,
      ...occludedTags,
      ...excludeTags
    ]);

  return Object.freeze({
    tags:
      combinedTags,
    confineTags,
    spawnTags,
    occludedTags,
    excludeTags,
    hardExcludeTags
  });
}

/**
 * Resolve built-in species Region exclusions.
 *
 * These are runtime defaults only. They do not rewrite population storage or
 * add new population fields.
 *
 * @param {object} source - Population/source configuration.
 * @param {object|null} nestedConfiguration - Nested fallback config.
 * @returns {readonly string[]} Built-in excluded tags.
 */
function resolveBuiltInExcludedRegionTags(
  source,
  nestedConfiguration
) {
  if (
    !isWaterExcludedCritterConfiguration(
      source
    ) &&
    !isWaterExcludedCritterConfiguration(
      nestedConfiguration
    )
  ) {
    return Object.freeze([]);
  }

  return Object.freeze([
    PROTECTED_WATER_TAG
  ]);
}

/**
 * Normalise an index or fall back to an inert empty index.
 *
 * @param {object|null} value - Candidate index.
 * @returns {Readonly<object>} Index.
 */
export function isRegionRestrictionIndexCandidate(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Array.isArray(
      value.regions
    ) &&
    Array.isArray(
      value.matchingRegions
    )
  );
}

export function normaliseRegionRestrictionIndex(
  value
) {
  if (
    isRegionRestrictionIndexCandidate(
      value
    )
  ) {
    return value;
  }

  return buildRegionRestrictionIndex({
    scene:
      null,
    configuration:
      null
  });
}
