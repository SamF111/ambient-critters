// Purpose: Choose spawn, harbourage, restricted or stratified Scene placement.

import {
  normaliseSceneRectangle,
  randomRange
} from "./cockroachTypeValues.js";

import {
  normaliseCockroachPlacementRestriction,
  createAllowedCockroachPlacement
} from "./cockroachPlacementRestriction.js";

import {
  REGION_BEHAVIOUR_TAG_IDS
} from "../../../config/regionTagConfiguration.js";

import {
  createStratifiedAllowedCockroachRegionPoint
} from "./cockroachRegionPlacementCells.js";

import {
  samplePointAllowedByRegionRestriction
} from "../../../spatial/regionRestrictionIndex.js";

/**
 * Create a cockroach placement.
 *
 * Region placement is preferred when configured. Random Scene placement is
 * retained as a safe fallback when no Region placement is available.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<object>} Placement result.
 */
export function createCockroachPlacement({
  random,
  preset,
  sceneRect,
  index,
  renderedPopulation = null,
  placementRestriction = null
}) {
  const rectangle =
    normaliseSceneRectangle(
      sceneRect
    );

  const validRestriction =
    normaliseCockroachPlacementRestriction(
      placementRestriction
    );

  return createAllowedCockroachPlacement({
    createCandidate:
      () =>
        createRandomCockroachScenePlacement({
          random,
          sceneRect:
            rectangle,
          index,
          renderedPopulation
        }),
    createSpawnRegionCandidate:
      () =>
        createSpawnRegionCockroachPlacement({
          random,
          sceneRect:
            rectangle,
          placementRestriction:
            validRestriction
        }),
    createHarbourageRegionCandidate:
      null,
    createFallbackCandidate:
      null,
    createRestrictedCandidate:
      () =>
        createRegionRestrictedRandomCockroachPlacement({
          random,
          sceneRect:
            rectangle,
          index,
          renderedPopulation,
          placementRestriction:
            validRestriction
        }),
    placementRestriction:
      validRestriction,
    preset,
    contextLabel:
      "cockroach placement"
  });
}

/**
 * Create placement from configured user spawn Region tags.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<object>|null} Placement or null.
 */
function createSpawnRegionCockroachPlacement({
  random,
  sceneRect,
  placementRestriction
}) {
  if (
    typeof placementRestriction?.sampleSpawnRegionPoint !==
      "function"
  ) {
    return null;
  }

  const point =
    placementRestriction.sampleSpawnRegionPoint({
      random,
      sceneRect,
      maximumAttempts:
        128
    });

  if (!point) {
    return null;
  }

  const isHarbourageRegion =
    Array.isArray(
      point.tags
    ) &&
    point.tags.includes(
      REGION_BEHAVIOUR_TAG_IDS.COCKROACH_HARBOURAGE
    );

  const regionRestrictionFree =
    point.regionRestrictionFree ===
      true;

  return createCockroachRegionPlacement({
    random,
    point,
    placementMode:
      "spawn-region",
    spawnRegionSpawn:
      true,
    harbourageRegionSpawn:
      isHarbourageRegion,
    hasHarbourage:
      isHarbourageRegion,
    regionRestrictionFree
  });
}

/**
 * Build cockroach placement metadata for a Region-sampled point.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<object>} Placement.
 */
function createCockroachRegionPlacement({
  random,
  point,
  placementMode,
  spawnRegionSpawn,
  harbourageRegionSpawn,
  hasHarbourage,
  regionRestrictionFree = false
}) {
  return Object.freeze({
    x:
      point.x,

    y:
      point.y,

    rotation:
      randomRange(
        random,
        -Math.PI,
        Math.PI
      ),

    cockroachPlacementMode:
      placementMode,

    spawnRegionSpawn:
      spawnRegionSpawn ===
        true,

    spawnRegionId:
      point.regionId ??
      null,

    harbourageRegionSpawn:
      harbourageRegionSpawn ===
        true,

    cockroachHarbourageRegionId:
      hasHarbourage ===
        true
        ? point.regionId ??
          null
        : null,

    spawnRegionFree:
      regionRestrictionFree ===
        true,

    regionRestrictionFree:
      regionRestrictionFree ===
        true,

    cockroachHasHarbourage:
      hasHarbourage ===
        true,

    cockroachHarbourageX:
      hasHarbourage ===
        true
        ? point.x
        : null,

    cockroachHarbourageY:
      hasHarbourage ===
        true
        ? point.y
        : null,

    cockroachHarbourageWallId:
      null,

    cockroachHarbourageNormalX:
      0,

    cockroachHarbourageNormalY:
      0
  });
}

/**
 * Create direct Region-aware random placement for a cockroach.
 *
 * This avoids whole-Scene rejection sampling when the active Scene uses
 * Confine Regions.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<object>|null} Region placement or null.
 */
function createRegionRestrictedRandomCockroachPlacement({
  random,
  sceneRect,
  index,
  renderedPopulation = null,
  placementRestriction
}) {
  const stratifiedPoint =
    createStratifiedAllowedCockroachRegionPoint({
      random,
      sceneRect,
      index,
      renderedPopulation,
      placementRestriction
    });

  if (stratifiedPoint) {
    return createRandomFreeCockroachPlacement({
      random,
      point:
        stratifiedPoint,
      placementMode:
        "region-restricted-stratified"
    });
  }

  const point =
    samplePointAllowedByRegionRestriction({
      index:
        resolveCockroachPlacementRestrictionIndex(
          placementRestriction
        ),
      random,
      sceneRect,
      maximumAttempts:
        128
    });

  if (!point) {
    return null;
  }

  return createRandomFreeCockroachPlacement({
    random,
    point,
    placementMode:
      "region-restricted-random"
  });
}

/**
 * Resolve the Region index exposed by a placement restriction capability.
 *
 * @param {object|null} placementRestriction - Restriction capability.
 * @returns {Readonly<object>|null} Region restriction index or null.
 */
function resolveCockroachPlacementRestrictionIndex(
  placementRestriction
) {
  if (!placementRestriction) {
    return null;
  }

  if (
    typeof placementRestriction.getRegionRestrictionIndex ===
      "function"
  ) {
    return placementRestriction.getRegionRestrictionIndex();
  }

  return placementRestriction.regionRestrictionIndex ??
    placementRestriction.index ??
    null;
}

/**
 * Create ordinary random Scene placement for a cockroach.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<object>} Random Scene placement.
 */
function createRandomCockroachScenePlacement({
  random,
  sceneRect,
  index,
  renderedPopulation = null
}) {
  const stratifiedPoint =
    createStratifiedCockroachScenePoint({
      random,
      sceneRect,
      index,
      renderedPopulation
    });

  const point =
    stratifiedPoint ??
    Object.freeze({
      x:
        randomRange(
          random,
          sceneRect.left,
          sceneRect.right
        ),

      y:
        randomRange(
          random,
          sceneRect.top,
          sceneRect.bottom
        )
    });

  return createRandomFreeCockroachPlacement({
    random,
    point,
    placementMode:
      stratifiedPoint
        ? "scene-stratified"
        : "scene-random"
  });
}

/**
 * Create a slot-aware point that spreads one rendered population across cells.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<{x:number,y:number}>|null} Stratified point or null.
 */
function createStratifiedCockroachScenePoint({
  random,
  sceneRect,
  index,
  renderedPopulation = null
}) {
  const validIndex =
    Number(
      index
    );

  const slotCount =
    Number(
      renderedPopulation
    );

  if (
    !Number.isInteger(
      validIndex
    ) ||
    validIndex <
      0 ||
    !Number.isInteger(
      slotCount
    ) ||
    slotCount <=
      1
  ) {
    return null;
  }

  const width =
    sceneRect.right -
    sceneRect.left;

  const height =
    sceneRect.bottom -
    sceneRect.top;

  const columns =
    Math.max(
      1,
      Math.ceil(
        Math.sqrt(
          slotCount *
            width /
            height
        )
      )
    );

  const rows =
    Math.max(
      1,
      Math.ceil(
        slotCount /
          columns
      )
    );

  const slot =
    validIndex %
    slotCount;

  const column =
    slot %
    columns;

  const row =
    Math.floor(
      slot /
      columns
    ) %
    rows;

  const cellWidth =
    width /
    columns;

  const cellHeight =
    height /
    rows;

  return Object.freeze({
    x:
      sceneRect.left +
      cellWidth *
        (
          column +
          randomRange(
            random,
            0.2,
            0.8
          )
        ),

    y:
      sceneRect.top +
      cellHeight *
        (
          row +
          randomRange(
            random,
            0.2,
            0.8
          )
        )
  });
}

/**
 * Build common metadata for non-Region cockroach placement.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<object>} Placement result.
 */
function createRandomFreeCockroachPlacement({
  random,
  point,
  placementMode
}) {
  return Object.freeze({
    x:
      point.x,

    y:
      point.y,

    rotation:
      randomRange(
        random,
        -Math.PI,
        Math.PI
      ),

    cockroachPlacementMode:
      placementMode,

    spawnRegionSpawn:
      false,

    spawnRegionId:
      null,

    harbourageRegionSpawn:
      false,

    cockroachHarbourageRegionId:
      null,

    spawnRegionFree:
      false,

    regionRestrictionFree:
      false,

    cockroachHasHarbourage:
      false,

    cockroachHarbourageX:
      null,

    cockroachHarbourageY:
      null,

    cockroachHarbourageWallId:
      null,

    cockroachHarbourageNormalX:
      0,

    cockroachHarbourageNormalY:
      0
  });
}
