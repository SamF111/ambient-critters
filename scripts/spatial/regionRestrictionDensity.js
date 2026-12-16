// scripts/spatial/regionRestrictionDensity.js
// Purpose: Apply density-only Region roles, protected terrain, priority, and exclusion rules.

import {
  doesRegionTagMatchConfiguredTag,
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

import {
  doesRegionContainPoint
} from "./regionRestrictionContainment.js";

import {
  normalisePointCoordinates,
  deepFreeze
} from "./regionRestrictionValues.js";

export function createDensityRegionRestrictionAreaIndex(
  index
) {
  const confineTags =
    Array.isArray(
      index?.confineTags
    )
      ? index.confineTags
      : Object.freeze([]);

  const excludeTags =
    Array.isArray(
      index?.excludeTags
    )
      ? index.excludeTags
      : Object.freeze([]);

  const densityRegions =
    normaliseDensityRegionRecords(
      index?.regions
    );

  const confineRegions =
    normaliseDensityRegionRecords(
      index?.confineRegions
    );

  const excludeRegions =
    normaliseDensityRegionRecords(
      index?.excludeRegions
    );

  const matchingRegions =
    Object.freeze(
      densityRegions.filter(
        (
          region
        ) =>
          region.levelCompatible ===
            true &&
          (
            region.matchesConfineTags ===
              true ||
            region.matchesExcludeTags ===
              true
          )
      )
    );

  const configuredTags =
    normaliseRegionRoleTags([
      ...confineTags,
      ...excludeTags
    ]);

  return deepFreeze({
    ...index,
    active:
      configuredTags.length >
        0,
    configuredTags,
    tags:
      configuredTags,
    spawnTags:
      Object.freeze([]),
    occludedTags:
      Object.freeze([]),
    spawnActive:
      false,
    occludedActive:
      false,
    confineActive:
      confineTags.length >
        0,
    excludeActive:
      excludeTags.length >
        0,
    regions:
      densityRegions,
    matchingRegions,
    confineRegions,
    allowedRegions:
      confineRegions,
    excludeRegions,
    spawnRegions:
      Object.freeze([]),
    occludedRegions:
      Object.freeze([]),
    regionCount:
      densityRegions.length,
    matchingRegionCount:
      matchingRegions.length,
    confineRegionCount:
      confineRegions.length,
    allowedRegionCount:
      confineRegions.length,
    excludeRegionCount:
      excludeRegions.length,
    spawnRegionCount:
      0,
    occludedRegionCount:
      0
  });
}

function normaliseDensityRegionRecords(
  regions
) {
  return Object.freeze(
    (
      Array.isArray(
        regions
      )
        ? regions
        : []
    ).filter(
      regionParticipatesInDensityArea
    )
  );
}

function regionParticipatesInDensityArea(
  region
) {
  if (
    !region ||
    typeof region !==
      "object"
  ) {
    return false;
  }

  if (
    region.matchesConfineTags ===
      true ||
    region.matchesExcludeTags ===
      true
  ) {
    return true;
  }

  return region.matchesSpawnTags !==
    true &&
    region.matchesOccludedTags !==
      true;
}

export function isRegionRestrictionAllowedAtPointForArea(
  index,
  x,
  y
) {
  const point =
    normalisePointCoordinates(
      x,
      y
    );

  if (!point) {
    return false;
  }

  const regions =
    Array.isArray(
      index?.regions
    )
      ? index.regions
      : [];

  let activePriority =
    Number.NEGATIVE_INFINITY;

  let activeRegionCount =
    0;

  let activeHasLand =
    false;

  let activeHasWater =
    false;

  let restrictedMatched =
    false;

  let excludedMatched =
    false;

  let hardExcludedMatched =
    false;

  for (const region of regions) {
    if (
      region?.levelCompatible !==
        true ||
      doesRegionContainPoint(
        region,
        point.x,
        point.y
      ) !== true
    ) {
      continue;
    }

    const priority =
      Number.isFinite(
        Number(
          region.priority
        )
      )
        ? Number(
            region.priority
          )
        : 0;

    if (
      priority <
      activePriority
    ) {
      continue;
    }

    if (
      priority >
      activePriority
    ) {
      activePriority =
        priority;

      activeRegionCount =
        0;

      activeHasLand =
        false;

      activeHasWater =
        false;

      restrictedMatched =
        false;

      excludedMatched =
        false;

      hardExcludedMatched =
        false;
    }

    activeRegionCount +=
      1;

    activeHasLand =
      activeHasLand ||
      doRegionTagsContainProtectedTerrain(
        region,
        "land"
      );

    activeHasWater =
      activeHasWater ||
      doRegionTagsContainProtectedTerrain(
        region,
        "water"
      );

    restrictedMatched =
      restrictedMatched ||
      doRegionTagsMatchConfiguredTags(
        region,
        index?.confineTags
      );

    excludedMatched =
      excludedMatched ||
      doRegionTagsMatchConfiguredTags(
        region,
        index?.excludeTags
      );

    hardExcludedMatched =
      hardExcludedMatched ||
      doRegionTagsMatchConfiguredTags(
        region,
        index?.hardExcludeTags
      );
  }

  if (
    activeHasLand &&
    activeHasWater
  ) {
    return false;
  }

  if (
    hardExcludedMatched
  ) {
    return false;
  }

  const restrictedTags =
    Array.isArray(
      index?.confineTags
    )
      ? index.confineTags
      : [];

  const restrictedSatisfied =
    restrictedTags.length ===
      0 ||
    restrictedMatched;

  return (
    restrictedSatisfied &&
    excludedMatched !==
      true &&
    (
      activeRegionCount >
        0 ||
      restrictedTags.length ===
        0
    )
  );
}

function doRegionTagsContainProtectedTerrain(
  region,
  terrainTag
) {
  const tags =
    Array.isArray(
      region?.hierarchyTags
    )
      ? region.hierarchyTags
      : Array.isArray(
          region?.tags
        )
        ? region.tags
        : [];

  return tags.includes(
    terrainTag
  );
}

function doRegionTagsMatchConfiguredTags(
  region,
  configuredTags
) {
  const tags =
    Array.isArray(
      region?.hierarchyTags
    )
      ? region.hierarchyTags
      : Array.isArray(
          region?.tags
        )
        ? region.tags
        : [];

  const normalisedConfiguredTags =
    Array.isArray(
      configuredTags
    )
      ? configuredTags
      : [];

  if (
    tags.length ===
      0 ||
    normalisedConfiguredTags.length ===
      0
  ) {
    return false;
  }

  return tags.some(
    (
      tag
    ) =>
      normalisedConfiguredTags.some(
        (
          configuredTag
        ) =>
          doesRegionTagMatchConfiguredTag(
            tag,
            configuredTag
          )
      )
  );
}
