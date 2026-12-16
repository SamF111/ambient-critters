// scripts/spatial/regionRestrictionSampling.js
// Purpose: Sample allowed habitat or tagged spawn Regions using canonical point queries.

import {
  doesRegionTagMatchConfiguredTag,
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

import {
  normaliseRegionRestrictionIndex
} from "./regionRestrictionBuilder.js";

import {
  doesRegionContainPoint
} from "./regionRestrictionContainment.js";

import {
  isPointAllowedByRegionRestriction,
  resolveRegionRestrictionAtPoint,
  isAllowedRegionRestrictionActive
} from "./regionRestrictionQueries.js";

import {
  createRegionRestrictionSamplingCandidates,
  chooseWeightedSamplingCandidate,
  samplePointFromSamplingCandidate,
  samplePointInsideSamplingBounds
} from "./regionRestrictionCandidates.js";

import {
  normaliseOptionalSamplingBounds
} from "./regionRestrictionBounds.js";

import {
  normaliseRandomSource,
  normalisePositiveIntegerWithFallback
} from "./regionRestrictionValues.js";

/**
 * Sample a point which satisfies an active Region restriction index.
 *
 * This is used by spawn placement when Region restrictions are active. It
 * avoids whole-Scene rejection sampling by drawing from the bounds of matching
 * Regions first and then using the same containment predicate as ordinary
 * point checks. Polygon and unknown shapes still use a small local rejection
 * test inside their Region bounds, but the search area is the Region, not the
 * entire Scene.
 *
 * Confine Regions can be sampled directly from matching Regions. Exclude-only
 * rules sample from Scene bounds and veto forbidden Region hits.
 *
 * @param {object} [options={}] - Sampling options.
 * @param {object|null} [options.index=null] - Region restriction index.
 * @param {Function|object|null} [options.random=null] - Random source.
 * @param {object|null} [options.sceneRect=null] - Optional Scene bounds.
 * @param {number} [options.maximumAttempts=128] - Local retry cap.
 * @returns {Readonly<{x:number,y:number}>|null} Allowed point or null.
 */
export function samplePointAllowedByRegionRestriction(
  options = {}
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      options?.index ??
      null
    );

  const random =
    normaliseRandomSource(
      options?.random
    );

  const maximumAttempts =
    normalisePositiveIntegerWithFallback(
      options?.maximumAttempts,
      128,
      4096
    );

  const sceneBounds =
    normaliseOptionalSamplingBounds(
      options?.sceneRect ??
      options?.bounds ??
      null
    );

  if (
    normalisedIndex.active !==
      true
  ) {
    return samplePointInsideSamplingBounds(
      sceneBounds,
      random
    );
  }

  if (
    isAllowedRegionRestrictionActive(
      normalisedIndex
    )
  ) {
    return samplePointAllowedByRegionRole({
      index:
        normalisedIndex,
      random,
      sceneBounds,
      maximumAttempts
    });
  }

  if (
    Array.isArray(
      normalisedIndex.excludeTags
    ) &&
    normalisedIndex.excludeTags.length >
      0
  ) {
    return samplePointOutsideExcludeRegions({
      index:
        normalisedIndex,
      random,
      sceneBounds,
      maximumAttempts
    });
  }

  return samplePointInsideSamplingBounds(
    sceneBounds,
    random
  );
}

/**
 * Sample a point from Regions matching ordinary or internal Region tags.
 *
 * This is used for spawn/source Regions. It deliberately does not apply
 * Confine containment, because a configured spawn Region is allowed to sit
 * outside the movement constraint. Exclude Regions still veto the sampled point.
 *
 * @param {object} [options={}] - Sampling options.
 * @param {object|null} [options.index=null] - Region restriction index.
 * @param {unknown} [options.tags=[]] - Region tags to match.
 * @param {boolean} [options.preserveInternalTags=false]
 *   Whether leading underscore internal tags should be preserved.
 * @param {Function|object|null} [options.random=null] - Random source.
 * @param {object|null} [options.sceneRect=null] - Optional Scene bounds.
 * @param {number} [options.maximumAttempts=128] - Local retry cap.
 * @returns {Readonly<{x:number,y:number,regionId:string|null,regionName:string|null,tags:readonly string[],allowedByRegionRestriction:boolean,regionRestrictionFree:boolean}>|null}
 *   Sampled point or null.
 */
export function samplePointInTaggedRegions(
  options = {}
) {
  const normalisedIndex =
    normaliseRegionRestrictionIndex(
      options?.index ??
      null
    );

  const tags =
    normaliseRegionRoleTags(
      options?.tags ??
      [],
      {
        preserveInternalTags:
          options?.preserveInternalTags ===
            true
      }
    );

  if (
    tags.length ===
      0
  ) {
    return null;
  }

  const matchingRegions =
    normalisedIndex.regions.filter(
      (
        region
      ) =>
        region.levelCompatible ===
          true &&
        region.hierarchyTags.some(
          (
            tag
          ) =>
            tags.some(
              (
                configuredTag
              ) =>
                doesRegionTagMatchConfiguredTag(
                  tag,
                  configuredTag
                )
            )
        )
    );

  if (
    matchingRegions.length ===
      0
  ) {
    return null;
  }

  const random =
    normaliseRandomSource(
      options?.random
    );

  const maximumAttempts =
    normalisePositiveIntegerWithFallback(
      options?.maximumAttempts,
      128,
      4096
    );

  const sceneBounds =
    normaliseOptionalSamplingBounds(
      options?.sceneRect ??
      options?.bounds ??
      null
    );

  const candidates =
    createRegionRestrictionSamplingCandidates({
      regions:
        matchingRegions,
      sceneBounds
    });

  if (
    candidates.length ===
      0
  ) {
    return null;
  }

  for (
    let attempt = 0;
    attempt < maximumAttempts;
    attempt += 1
  ) {
    const candidate =
      chooseWeightedSamplingCandidate(
        candidates,
        random
      );

    const point =
      samplePointFromSamplingCandidate(
        candidate,
        random
      );

    if (
      !point ||
      !doesRegionContainPoint(
        candidate?.region,
        point.x,
        point.y
      )
    ) {
      continue;
    }

    const resolution =
      resolveRegionRestrictionAtPoint(
        normalisedIndex,
        point.x,
        point.y,
        {
          spawnTags:
            tags
        }
      );

    if (
      resolution.spawnable !==
        true
    ) {
      continue;
    }

    return Object.freeze({
      x:
        point.x,
      y:
        point.y,
      regionId:
        candidate?.region?.regionId ??
        null,
      regionName:
        candidate?.region?.regionName ??
        null,
      tags:
        resolution.activeRegion?.tags ??
        candidate?.region?.hierarchyTags ??
        candidate?.region?.tags ??
        Object.freeze([]),
      allowedByRegionRestriction:
        resolution.allowed,
      spawnable:
        resolution.spawnable,
      hierarchy:
        resolution,
      regionRestrictionFree:
        isAllowedRegionRestrictionActive(
          normalisedIndex
        ) &&
        !resolution.allowed
    });
  }

  return null;
}

/**
 * Sample a point from allowed Region roles.
 *
 * This draws from matching Region bounds first, then asks the canonical point
 * predicate whether the sampled point is actually allowed. Foundry Region
 * containment therefore remains authoritative for polygons, holes, and future
 * shape types.
 *
 * @param {object} options - Sampling options.
 * @returns {Readonly<{x:number,y:number}>|null} Allowed point or null.
 */
function samplePointAllowedByRegionRole({
  index,
  random,
  sceneBounds,
  maximumAttempts
}) {
  const candidates =
    createRegionRestrictionSamplingCandidates({
      regions:
        index.allowedRegions,
      sceneBounds
    });

  if (
    candidates.length ===
      0
  ) {
    return null;
  }

  for (
    let attempt = 0;
    attempt < maximumAttempts;
    attempt += 1
  ) {
    const candidate =
      chooseWeightedSamplingCandidate(
        candidates,
        random
      );

    const point =
      samplePointFromSamplingCandidate(
        candidate,
        random
      );

    if (
      point &&
      isPointAllowedByRegionRestriction(
        index,
        point.x,
        point.y
      )
    ) {
      return Object.freeze({
        x:
          point.x,
        y:
          point.y
      });
    }
  }

  return null;
}

/**
 * Sample a point outside Exclude Regions.
 *
 * Exclusion Regions define forbidden islands inside the ordinary Scene habitat.
 * There is no single Region union to sample from directly, so this deliberately
 * samples from Scene bounds and vetoes points using the same canonical predicate
 * used by spawning and movement containment. This is also what lets runtime
 * recovery move a critter out of an excluded Region when it starts there after a
 * configuration change or warmup.
 *
 * @param {object} options - Sampling options.
 * @returns {Readonly<{x:number,y:number}>|null} Allowed point or null.
 */
function samplePointOutsideExcludeRegions({
  index,
  random,
  sceneBounds,
  maximumAttempts
}) {
  if (!sceneBounds) {
    return null;
  }

  const attempts =
    Math.max(
      maximumAttempts,
      256
    );

  for (
    let attempt = 0;
    attempt < attempts;
    attempt += 1
  ) {
    const point =
      samplePointInsideSamplingBounds(
        sceneBounds,
        random
      );

    if (
      point &&
      isPointAllowedByRegionRestriction(
        index,
        point.x,
        point.y
      )
    ) {
      return Object.freeze({
        x:
          point.x,
        y:
          point.y
      });
    }
  }

  return null;
}
