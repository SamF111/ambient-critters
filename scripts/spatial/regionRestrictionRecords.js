// scripts/spatial/regionRestrictionRecords.js
// Purpose: Create Region records and preserve population-level and elevation compatibility.

import {
  getRegionPriority,
  getRegionTags
} from "../config/regionTagConfiguration.js";

import {
  intersectRegionHierarchyTags,
  normaliseRegionHierarchyTags
} from "./regionHierarchyResolver.js";

import {
  resolveRegionDocumentShapes,
  resolveRegionLevelMetadata
} from "../foundry/foundryCompatibility.js";

import {
  elevationBandsOverlap
} from "./levelAwareness.js";

import {
  normaliseElevationBoundaryWithFallback as normaliseElevationBoundary
} from "./elevationBoundaryNormalisation.js";

import {
  createRegionContainmentBounds,
  createRegionContainmentStrategy
} from "./regionRestrictionContainment.js";

import {
  normaliseOptionalString,
  deepFreeze
} from "./regionRestrictionValues.js";

/**
 * Create one Region record for the index.
 *
 * @param {object} options - Record inputs.
 * @returns {Readonly<object>} Region record.
 */
export function createRegionRestrictionRecord({
  regionDocument,
  index,
  configuredTags,
  confineTags,
  spawnTags,
  occludedTags,
  excludeTags,
  populationLevel
}) {
  const tags =
    getRegionTags(
      regionDocument
    );

  const hierarchyTags =
    normaliseRegionHierarchyTags(
      tags
    );

  const matchingTags =
    intersectRegionHierarchyTags(
      tags,
      configuredTags
    );

  const matchingConfineTags =
    intersectRegionHierarchyTags(
      tags,
      confineTags
    );

  const matchingSpawnTags =
    intersectRegionHierarchyTags(
      tags,
      spawnTags
    );

  const matchingOccludedTags =
    intersectRegionHierarchyTags(
      tags,
      occludedTags
    );

  const matchingExcludeTags =
    intersectRegionHierarchyTags(
      tags,
      excludeTags
    );

  const levelMetadata =
    resolveRegionLevelMetadata(
      regionDocument
    );

  const levelCompatible =
    isRegionCompatibleWithPopulationLevel({
      levelMetadata,
      populationLevel
    });

  const containmentElevation =
    resolvePopulationContainmentElevation(
      populationLevel
    );

  const shapes =
    resolveRegionDocumentShapes(
      regionDocument
    );

  const containmentBounds =
    createRegionContainmentBounds(
      shapes,
      regionDocument
    );

  const containmentStrategy =
    createRegionContainmentStrategy(
      regionDocument
    );

  const priority =
    getRegionPriority(
      regionDocument
    );

  const regionId =
    normaliseOptionalString(
      regionDocument?.id ??
      regionDocument?._id ??
      regionDocument?.documentId ??
      regionDocument?._source?._id
    ) ??
    `region-${index}`;

  const regionName =
    normaliseOptionalString(
      regionDocument?.name ??
      regionDocument?._source?.name
    ) ??
    regionId;

  return deepFreeze({
    regionDocument,
    regionId,
    regionName,
    index,
    tags,
    hierarchyTags,
    priority,
    matchingTags,
    matchingConfineTags,
    matchingSpawnTags,
    matchingOccludedTags,
    matchingExcludeTags,
    matchesConfiguredTags:
      matchingTags.length >
        0,
    matchesConfineTags:
      matchingConfineTags.length >
        0,
    matchesSpawnTags:
      matchingSpawnTags.length >
        0,
    matchesOccludedTags:
      matchingOccludedTags.length >
        0,
    matchesExcludeTags:
      matchingExcludeTags.length >
        0,
    levelMetadata,
    elevationBand:
      levelMetadata.elevationBand,
    levelProvider:
      levelMetadata.levelProvider ??
      null,
    levelId:
      levelMetadata.levelId ??
      null,
    levelLabel:
      levelMetadata.levelLabel ??
      null,
    levelSource:
      levelMetadata.levelSource ??
      null,
    containmentElevation,
    levelCompatible,
    ignoredReason:
      levelCompatible
        ? null
        : "level-mismatch",
    shapeCount:
      shapes.length,
    containmentBounds,
    containmentStrategy
  });
}

/**
 * Determine whether Region elevation is compatible with population elevation.
 *
 * @param {object} options - Level values.
 * @returns {boolean} True when compatible.
 */
function isRegionCompatibleWithPopulationLevel({
  levelMetadata,
  populationLevel
}) {
  if (
    !populationLevel?.elevationBand
  ) {
    return true;
  }

  if (
    isUnresolvedExplicitRegionLevelMetadata(
      levelMetadata
    )
  ) {
    return false;
  }

  if (
    isUnscopedRegionLevelMetadata(
      levelMetadata
    )
  ) {
    return true;
  }

  return elevationBandsOverlap(
    levelMetadata?.elevationBand,
    populationLevel.elevationBand,
    0
  );
}

/**
 * Resolve the point elevation used for Foundry Region#testPoint.
 *
 * Ambient Critters are currently point-like for Region membership. Population
 * levels usually resolve to a single elevation such as 0 or 10. If a provider
 * returns a finite band, the midpoint is used as the safest representative
 * point elevation for native Foundry Region containment tests.
 *
 * @param {object|null} populationLevel - Population level descriptor.
 * @returns {number|null} Point elevation or null when unknown.
 */
function resolvePopulationContainmentElevation(
  populationLevel
) {
  if (
    !populationLevel?.elevationBand
  ) {
    return null;
  }

  const band =
    normaliseElevationBand(
      populationLevel.elevationBand
    );

  if (
    Number.isFinite(
      band.bottom
    ) &&
    Number.isFinite(
      band.top
    )
  ) {
    return (band.bottom +
      band.top) /
      2;
  }

  if (
    Number.isFinite(
      band.bottom
    )
  ) {
    return band.bottom;
  }

  if (
    Number.isFinite(
      band.top
    )
  ) {
    return band.top;
  }

  return null;
}

/**
 * Determine whether one tagged Region should participate in the configured
 * role.
 *
 * Explicit level metadata remains level-aware: a tagged Region only affects a
 * population on the same elevation band. Unscoped Regions are different: when
 * Ambient Critters cannot find explicit level/elevation metadata, the Region is
 * treated as a flat Scene area rather than a deliberately Base-only feature. It
 * therefore participates for elevated populations. Explicit foreign-level
 * Regions remain ignored.
 *
 * @param {object} options - Restriction values.
 * @param {object|null} options.record - Region record.
 * @returns {boolean} True when the record constrains the configured role.
 */
export function doesRegionRecordConstrainConfiguredRestriction({
  record
}) {
  if (
    record?.matchesConfiguredTags !==
      true
  ) {
    return false;
  }

  return record.levelCompatible ===
    true;
}

/**
 * Determine whether level metadata represents an unresolved explicit Region
 * level. These Regions should not constrain any population until the provider
 * level can be resolved to an elevation band.
 *
 * @param {object|null} levelMetadata - Region level metadata.
 * @returns {boolean} True when the Region has an explicit but unresolved level.
 */
function isUnresolvedExplicitRegionLevelMetadata(
  levelMetadata
) {
  const levelSource =
    normaliseOptionalString(
      levelMetadata?.levelSource
    );

  return levelSource ===
    "unresolved-region-level";
}

/**
 * Determine whether level metadata represents an unscoped Region level.
 *
 * @param {object|null} levelMetadata - Region level metadata.
 * @returns {boolean} True when the Region has no explicit provider metadata.
 */
function isUnscopedRegionLevelMetadata(
  levelMetadata
) {
  const levelSource =
    normaliseOptionalString(
      levelMetadata?.levelSource
    );

  return levelSource ===
    "base-fallback" ||
    levelSource ===
      "missing-region";
}

/**
 * Normalise optional population level data.
 *
 * @param {object|null} value - Candidate population level.
 * @returns {Readonly<object>|null} Population level or null.
 */
export function normalisePopulationLevel(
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

  if (!value.elevationBand) {
    return null;
  }

  return deepFreeze({
    provider:
      normaliseOptionalString(
        value.provider ??
        value.levelProvider
      ),
    levelProvider:
      normaliseOptionalString(
        value.provider ??
        value.levelProvider
      ),
    levelId:
      normaliseOptionalString(
        value.levelId ??
        value.id
      ),
    levelLabel:
      normaliseOptionalString(
        value.levelLabel ??
        value.label ??
        value.name
      ),
    elevationBand:
      normaliseElevationBand(
        value.elevationBand
      )
  });
}

/**
 * Normalise a minimal elevation band.
 *
 * @param {unknown} value - Candidate band.
 * @returns {Readonly<{bottom:number,top:number}>} Elevation band.
 */
function normaliseElevationBand(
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

  const bottom =
    normaliseElevationBoundary(
      source.bottom,
      0
    );

  const top =
    normaliseElevationBoundary(
      source.top,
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
