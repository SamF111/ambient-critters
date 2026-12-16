// scripts/spatial/regionRestrictionDiagnostics.js
// Purpose: Create immutable index summaries and point-probe diagnostics.

import {
  normaliseRegionRestrictionIndex
} from "./regionRestrictionBuilder.js";

import {
  resolveRegionRestrictionAtPoint,
  getMatchingRegionRestrictionRegionsAtPoint
} from "./regionRestrictionQueries.js";

import {
  normaliseOptionalString,
  deepFreeze
} from "./regionRestrictionValues.js";

/**
 * Create a compact diagnostic summary of one Region restriction index.
 *
 * @param {object|null} index - Region restriction index.
 * @returns {Readonly<object>} Diagnostic summary.
 */
export function createRegionRestrictionDiagnostics(
  index
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  return deepFreeze({
    active:
      normalisedIndex.active,
    configuredTags:
      normalisedIndex.configuredTags,
    confineTags:
      normalisedIndex.confineTags,
    spawnTags:
      normalisedIndex.spawnTags,
    occludedTags:
      normalisedIndex.occludedTags,
    excludeTags:
      normalisedIndex.excludeTags,
    hardExcludeTags:
      normalisedIndex.hardExcludeTags,
    confineActive:
      normalisedIndex.confineActive,
    spawnActive:
      normalisedIndex.spawnActive,
    occludedActive:
      normalisedIndex.occludedActive,
    excludeActive:
      normalisedIndex.excludeActive,
    sceneId:
      normalisedIndex.sceneId,
    sceneName:
      normalisedIndex.sceneName,
    regionCount:
      normalisedIndex.regionCount,
    taggedRegionCount:
      normalisedIndex.taggedRegionCount,
    matchingRegionCount:
      normalisedIndex.matchingRegionCount,
    confineRegionCount:
      normalisedIndex.confineRegions.length,
    spawnRegionCount:
      normalisedIndex.spawnRegions.length,
    occludedRegionCount:
      normalisedIndex.occludedRegions.length,
    allowedRegionCount:
      normalisedIndex.allowedRegions.length,
    excludeRegionCount:
      normalisedIndex.excludeRegions.length,
    ignoredRegionCount:
      normalisedIndex.ignoredRegionCount,
    regionsByTag:
      createRegionNameListByTag(
        normalisedIndex.regionsByTag
      ),
    matchingRegionsByTag:
      createRegionNameListByTag(
        normalisedIndex.matchingRegionsByTag
      ),
    ignoredRegions:
      normalisedIndex.ignoredRegions.map(
        (
          region
        ) =>
          Object.freeze({
            regionId:
              region.regionId,
            regionName:
              region.regionName,
            tags:
              region.tags,
            hierarchyTags:
              region.hierarchyTags,
            priority:
              region.priority,
            ignoredReason:
              region.ignoredReason,
            elevationBand:
              region.elevationBand
          })
      )
    ,
    regions:
      normalisedIndex.regions.map(
        (
          region
        ) =>
          Object.freeze({
            regionId:
              region.regionId,
            regionName:
              region.regionName,
            tags:
              region.tags,
            hierarchyTags:
              region.hierarchyTags,
            priority:
              region.priority,
            levelCompatible:
              region.levelCompatible,
            elevationBand:
              region.elevationBand
          })
      )
  });
}

/**
 * Build point probes against an index for console/debug checks.
 *
 * @param {object|null} index - Region restriction index.
 * @param {readonly object[]} points - Candidate points with x/y.
 * @returns {readonly Readonly<object>[]} Probe results.
 */
export function probeRegionRestrictionPoints(
  index,
  points
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      index
    );

  const probePoints =
    Array.isArray(
      points
    )
      ? points
      : [];

  return Object.freeze(
    probePoints.map(
      (
        point,
        indexValue
      ) => {
        const x =
          Number(
            point?.x
          );

        const y =
          Number(
            point?.y
          );

        const valid =
          Number.isFinite(
            x
          ) &&
            Number.isFinite(
              y
            );

        const hierarchy =
          valid
            ? resolveRegionRestrictionAtPoint(
                normalisedIndex,
                x,
                y
              )
            : null;

        return Object.freeze({
          index:
            indexValue,
          label:
            normaliseOptionalString(
              point?.label
            ),
          x:
            valid
              ? x
              : null,
          y:
            valid
              ? y
              : null,
          valid,
          allowed:
            hierarchy?.allowed ===
              true,
          tags:
            hierarchy?.activeRegion?.tags ??
              Object.freeze([]),
          matchingRegions:
            valid
              ? getMatchingRegionRestrictionRegionsAtPoint(
                  normalisedIndex,
                  x,
                  y
                ).map(
                  (
                    region
                  ) =>
                    region.regionName ??
                    region.regionId
                )
              : Object.freeze([])
          ,
          hierarchy:
            hierarchy
              ? Object.freeze({
                  overlappingRegions:
                    hierarchy.overlappingRegions,
                  activeRegion:
                    hierarchy.activeRegion,
                  occludingRegions:
                    hierarchy.occludingRegions,
                  restricted:
                    hierarchy.restricted,
                  excluded:
                    hierarchy.excluded,
                  hardExcluded:
                    hierarchy.hardExcluded,
                  spawn:
                    hierarchy.spawn,
                  allowed:
                    hierarchy.allowed,
                  spawnable:
                    hierarchy.spawnable,
                  occluded:
                    hierarchy.occluded,
                  conflict:
                    hierarchy.conflict
                })
              : null
        });
      }
    )
  );
}

/**
 * Convert tag -> Region records to tag -> Region display names.
 *
 * @param {object} regionsByTag - Tag map.
 * @returns {Readonly<object>} Tag -> name list.
 */
function createRegionNameListByTag(
  regionsByTag
) {
  const output =
    Object.create(
      null
    );

  for (
    const [
      tag,
      regions
    ] of Object.entries(
      regionsByTag ??
      {}
    )
  ) {
    output[tag] =
      Object.freeze(
        regions.map(
          (
            region
          ) =>
            region.regionName ??
            region.regionId
        )
      );
  }

  return Object.freeze(
    output
  );
}
