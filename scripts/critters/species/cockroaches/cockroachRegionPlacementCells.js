// Purpose: Cache eligible Region grid cells and sample stratified allowed placements.

import {
  isCockroachPlacementAllowedByRestriction
} from "./cockroachPlacementRestriction.js";

import {
  randomRange
} from "./cockroachTypeValues.js";

const COCKROACH_REGION_PLACEMENT_CELL_CACHE =
  new WeakMap();

/**
 * Create a slot-aware point from cells that satisfy Region restrictions.
 *
 * Full-Scene stratification fails when some slots land inside Exclude Regions:
 * invalid slots fall back to unrelated random sampling, leaving large eligible
 * areas unrepresented. This builds the slot list from eligible cells instead.
 *
 * @param {object} options - Placement values.
 * @returns {Readonly<{x:number,y:number}>|null} Allowed point or null.
 */
export function createStratifiedAllowedCockroachRegionPoint({
  random,
  sceneRect,
  index,
  renderedPopulation = null,
  placementRestriction
}) {
  const validIndex =
    Number(
      index
    );

  if (
    !Number.isInteger(
      validIndex
    ) ||
    validIndex <
      0
  ) {
    return null;
  }

  const cells =
    createAllowedCockroachRegionPlacementCells({
      sceneRect,
      renderedPopulation,
      placementRestriction
    });

  if (
    cells.length ===
      0
  ) {
    return null;
  }

  const startIndex =
    validIndex %
    cells.length;

  for (
    let offset = 0;
    offset < cells.length;
    offset += 1
  ) {
    const cell =
      cells[
        (
          startIndex +
          offset
        ) %
          cells.length
      ];

    const point =
      sampleAllowedCockroachRegionPlacementCell({
        random,
        cell,
        placementRestriction
      });

    if (point) {
      return point;
    }
  }

  return null;
}

function createAllowedCockroachRegionPlacementCells({
  sceneRect,
  renderedPopulation = null,
  placementRestriction
}) {
  const slotCount =
    Number(
      renderedPopulation
    );

  if (
    !Number.isInteger(
      slotCount
    ) ||
    slotCount <=
      1
  ) {
    return Object.freeze([]);
  }

  const cachedCells =
    readCachedCockroachRegionPlacementCells({
      sceneRect,
      slotCount,
      placementRestriction
    });

  if (cachedCells) {
    return cachedCells;
  }

  const cells =
    createCockroachPlacementGridCells({
      sceneRect,
      slotCount
    });

  const eligibleCells =
    Object.freeze(
    cells.filter(
      (
        cell
      ) =>
        isCockroachRegionPlacementCellEligible({
          cell,
          placementRestriction
        })
    )
  );

  writeCachedCockroachRegionPlacementCells({
    sceneRect,
    slotCount,
    placementRestriction,
    cells:
      eligibleCells
  });

  return eligibleCells;
}

function readCachedCockroachRegionPlacementCells({
  sceneRect,
  slotCount,
  placementRestriction
}) {
  if (
    !placementRestriction ||
    typeof placementRestriction !==
      "object"
  ) {
    return null;
  }

  const cacheKey =
    createCockroachRegionPlacementCellCacheKey({
      sceneRect,
      slotCount
    });

  if (!cacheKey) {
    return null;
  }

  const cache =
    COCKROACH_REGION_PLACEMENT_CELL_CACHE.get(
      placementRestriction
    );

  return cache?.get(
    cacheKey
  ) ??
    null;
}

function writeCachedCockroachRegionPlacementCells({
  sceneRect,
  slotCount,
  placementRestriction,
  cells
}) {
  if (
    !placementRestriction ||
    typeof placementRestriction !==
      "object"
  ) {
    return;
  }

  const cacheKey =
    createCockroachRegionPlacementCellCacheKey({
      sceneRect,
      slotCount
    });

  if (!cacheKey) {
    return;
  }

  let cache =
    COCKROACH_REGION_PLACEMENT_CELL_CACHE.get(
      placementRestriction
    );

  if (!cache) {
    cache =
      new Map();

    COCKROACH_REGION_PLACEMENT_CELL_CACHE.set(
      placementRestriction,
      cache
    );
  }

  cache.set(
    cacheKey,
    cells
  );
}

function createCockroachRegionPlacementCellCacheKey({
  sceneRect,
  slotCount
}) {
  const left =
    Number(
      sceneRect?.left
    );

  const top =
    Number(
      sceneRect?.top
    );

  const right =
    Number(
      sceneRect?.right
    );

  const bottom =
    Number(
      sceneRect?.bottom
    );

  const count =
    Number(
      slotCount
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    !Number.isInteger(
      count
    ) ||
    count <=
      1
  ) {
    return null;
  }

  return [
    left,
    top,
    right,
    bottom,
    count
  ].join(
    "|"
  );
}

function createCockroachPlacementGridCells({
  sceneRect,
  slotCount
}) {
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

  const cellWidth =
    width /
    columns;

  const cellHeight =
    height /
    rows;

  const cells = [];

  for (
    let row = 0;
    row < rows;
    row += 1
  ) {
    for (
      let column = 0;
      column < columns;
      column += 1
    ) {
      cells.push(
        Object.freeze({
          left:
            sceneRect.left +
            column *
              cellWidth,
          top:
            sceneRect.top +
            row *
              cellHeight,
          right:
            sceneRect.left +
            (
              column +
              1
            ) *
              cellWidth,
          bottom:
            sceneRect.top +
            (
              row +
              1
            ) *
              cellHeight
        })
      );
    }
  }

  return cells;
}

function isCockroachRegionPlacementCellEligible({
  cell,
  placementRestriction
}) {
  return createCockroachPlacementCellProbePoints(
    cell
  ).some(
    (
      point
    ) =>
      isCockroachPlacementAllowedByRestriction(
        placementRestriction,
        point
      )
  );
}

function sampleAllowedCockroachRegionPlacementCell({
  random,
  cell,
  placementRestriction
}) {
  for (
    let attempt = 0;
    attempt < 24;
    attempt += 1
  ) {
    const point =
      Object.freeze({
        x:
          randomRange(
            random,
            cell.left,
            cell.right
          ),
        y:
          randomRange(
            random,
            cell.top,
            cell.bottom
          )
      });

    if (
      isCockroachPlacementAllowedByRestriction(
        placementRestriction,
        point
      )
    ) {
      return point;
    }
  }

  return createCockroachPlacementCellProbePoints(
    cell
  ).find(
    (
      point
    ) =>
      isCockroachPlacementAllowedByRestriction(
        placementRestriction,
        point
      )
  ) ??
    null;
}

function createCockroachPlacementCellProbePoints(
  cell
) {
  const ratios =
    [
      [
        0.5,
        0.5
      ],
      [
        0.2,
        0.2
      ],
      [
        0.8,
        0.2
      ],
      [
        0.2,
        0.8
      ],
      [
        0.8,
        0.8
      ],
      [
        0.2,
        0.5
      ],
      [
        0.8,
        0.5
      ],
      [
        0.5,
        0.2
      ],
      [
        0.5,
        0.8
      ]
    ];

  return ratios.map(
    (
      [
        xRatio,
        yRatio
      ]
    ) =>
      Object.freeze({
        x:
          cell.left +
          (
            cell.right -
            cell.left
          ) *
            xRatio,
        y:
          cell.top +
          (
            cell.bottom -
            cell.top
          ) *
            yRatio
      })
  );
}
