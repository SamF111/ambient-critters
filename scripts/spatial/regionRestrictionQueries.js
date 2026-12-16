// scripts/spatial/regionRestrictionQueries.js
// Purpose: Resolve exact point membership and bounded hierarchy caches for owned indexes.

import {
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

import {
  RegionHierarchyResolver
} from "./regionHierarchyResolver.js";

import {
  normaliseRegionRestrictionIndex,
  hierarchyCaches
} from "./regionRestrictionBuilder.js";

import {
  doesRegionContainPoint
} from "./regionRestrictionContainment.js";

import {
  normalisePointCoordinates
} from "./regionRestrictionValues.js";

const REGION_HIERARCHY_RESOLVER =
  new RegionHierarchyResolver();

const MAX_CACHED_HIERARCHY_COMBINATIONS = 128;

/**
 * Determine whether one point is allowed by a Region restriction index.
 *
 * Unconfigured restrictions allow every finite point. Exclude Regions reject
 * points first; Confine Regions then require membership in at least one
 * matching Region.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {boolean} True when allowed.
 */
export function isPointAllowedByRegionRestriction(
  index,
  x,
  y
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const point =
    normalisePointCoordinates(
      x,
      y
    );

  if (!point) {
    return false;
  }

  return resolveNormalisedRegionRestrictionAtPoint(
    normalisedIndex,
    point,
    {},
    false
  ).allowed;
}

/**
 * Determine whether one point is outside prohibited/exclude Regions.
 *
 * This deliberately ignores confine Regions. Spawn/source Regions may sit
 * outside a confining Region, but Exclude and protected terrain vetoes still win.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {boolean} True when the point is not inside an exclude Region.
 */
export function isPointAllowedByRegionExclusion(
  index,
  x,
  y
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const point =
    normalisePointCoordinates(
      x,
      y
    );

  if (!point) {
    return false;
  }

  if (
    !Array.isArray(
      normalisedIndex.excludeTags
    )
  ) {
    return true;
  }

  const resolution =
    resolveRegionRestrictionAtPoint(
      normalisedIndex,
      point.x,
      point.y
    );

  if (
    resolution.conflict
  ) {
    return false;
  }

  return !resolution.excluded.matched &&
    !resolution.hardExcluded.matched;
}

/**
 * Determine whether one point is visually occluded by configured Occluded tags.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {boolean} True when an Occluded Region was skipped.
 */
export function isPointOccludedByRegionRestriction(
  index,
  x,
  y
) {
  return resolveRegionRestrictionAtPoint(
    index,
    x,
    y
  ).occluded;
}

/**
 * Resolve hierarchy diagnostics for one point.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @param {object} [options={}] - Optional resolution values.
 * @param {unknown} [options.spawnTags] - Spawn tags for spawn checks.
 * @returns {Readonly<object>} Hierarchy result.
 */
export function resolveRegionRestrictionAtPoint(
  index,
  x,
  y,
  options = {}
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const point =
    normalisePointCoordinates(
      x,
      y
    );

  return resolveNormalisedRegionRestrictionAtPoint(normalisedIndex, point, options, true);
}

/**
 * Share exact geometry and hierarchy resolution between boolean movement queries
 * and public diagnostic snapshots. Boolean callers do not expose the cached point;
 * full results always receive the current point and retain immutable snapshots.
 */
function resolveNormalisedRegionRestrictionAtPoint(normalisedIndex, point, options, includePoint) {

  if (!point) {
    return REGION_HIERARCHY_RESOLVER.resolve({
      point:
        null,
      regions:
        [],
      restrictedTags:
        normalisedIndex.confineTags,
      excludedTags:
        normalisedIndex.excludeTags,
      hardExcludedTags:
        normalisedIndex.hardExcludeTags,
      occludedTags:
        normalisedIndex.occludedTags,
      spawnTags:
        options?.spawnTags ??
        normalisedIndex.spawnTags
    });
  }

  // Geometry is always tested afresh, including holes and exact boundaries.
  // Only the hierarchy result for an identical ordered membership set is reused.
  const regions = getLevelCompatibleRegionRestrictionRegionsAtPoint(
    normalisedIndex, point.x, point.y
  );
  const spawnTags = options?.spawnTags ?? normalisedIndex.spawnTags;
  const cache = spawnTags === normalisedIndex.spawnTags
    ? hierarchyCaches.get(normalisedIndex)
    : null;
  const key = cache ? regions.map((region) => region.index).join(",") : null;
  const cached = cache?.get(key);
  if (cached) {
    return includePoint ? Object.freeze({ ...cached, point: Object.freeze(point) }) : cached;
  }

  const result = REGION_HIERARCHY_RESOLVER.resolve({
    point,
    regions,
    restrictedTags:
      normalisedIndex.confineTags,
    excludedTags:
      normalisedIndex.excludeTags,
    hardExcludedTags:
      normalisedIndex.hardExcludeTags,
    occludedTags:
      normalisedIndex.occludedTags,
    spawnTags
  });

  if (cache) {
    // Bound even pathological scenes with many distinct overlap combinations.
    if (cache.size >= MAX_CACHED_HIERARCHY_COMBINATIONS) {
      cache.delete(cache.keys().next().value);
    }
    cache.set(key, result);
  }
  return result;
}

/**
 * Determine whether one point is spawnable after hierarchy resolution.
 * An effective matching Spawn tag bypasses Confine, while ordinary spawn
 * validation without Spawn tags keeps Confine containment. Exclusions and
 * protected terrain conflicts remain authoritative in both cases.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @param {object} [options={}] - Spawn options.
 * @param {unknown} [options.spawnTags] - Spawn tags to evaluate.
 * @returns {boolean} True when the spawn point is valid.
 */
export function isPointSpawnableByRegionRestriction(
  index,
  x,
  y,
  options = {}
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const spawnTags =
    normaliseRegionRoleTags(
      options?.spawnTags ??
      normalisedIndex.spawnTags ??
      []
    );

  const resolution =
    resolveRegionRestrictionAtPoint(
      normalisedIndex,
      x,
      y,
      {
        ...options,
        spawnTags
      }
    );

  if (
    resolution.conflict
  ) {
    return false;
  }

  if (
    spawnTags.length ===
      0 &&
    (
      !Array.isArray(
        normalisedIndex.confineTags
      ) ||
      normalisedIndex.confineTags.length ===
        0
    )
  ) {
    return resolution.allowed;
  }

  return resolution.spawnable;
}

/**
 * Return all effective Region tags at one point.
 *
 * The returned tags come from level-compatible tagged Regions that contain the
 * point. The list is canonical, deduplicated, and sorted by first encounter.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {readonly string[]} Tags at the point.
 */
export function getRegionRestrictionTagsAtPoint(
  index,
  x,
  y
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const point =
    normalisePointCoordinates(
      x,
      y
    );

  if (!point) {
    return Object.freeze([]);
  }

  return resolveRegionRestrictionAtPoint(
    normalisedIndex,
    point.x,
    point.y
  ).activeRegion?.tags ??
    Object.freeze([]);
}

/**
 * Return matching restriction Region records at one point.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {readonly Readonly<object>[]} Matching Region records.
 */
export function getMatchingRegionRestrictionRegionsAtPoint(
  index,
  x,
  y
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const point =
    normalisePointCoordinates(
      x,
      y
    );

  if (!point) {
    return Object.freeze([]);
  }

  return Object.freeze(
    normalisedIndex.matchingRegions.filter(
      (
        region
      ) =>
        doesRegionContainPoint(
          region,
          point.x,
          point.y
        )
    )
  );
}

/**
 * Return all level-compatible Region records containing one point.
 *
 * @param {object} index - Normalised Region restriction index.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @returns {readonly Readonly<object>[]} Overlapping Region records.
 */
function getLevelCompatibleRegionRestrictionRegionsAtPoint(
  index,
  x,
  y
) {
  return Object.freeze(
    (
      Array.isArray(
        index?.regions
      )
        ? index.regions
        : []
    ).filter(
      (
        region
      ) =>
        region.levelCompatible ===
          true &&
        doesRegionContainPoint(
          region,
          x,
          y
        )
    )
  );
}

export function isAllowedRegionRestrictionActive(
  index
) {
  return (
    Array.isArray(
      index?.confineTags
    ) &&
    index.confineTags.length >
      0
  );
}
