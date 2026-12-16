// scripts/spatial/regionRestrictionArea.js
// Purpose: Estimate allowed habitat area using density policies and geometry fallbacks.

import {
  normaliseRegionRestrictionIndex
} from "./regionRestrictionBuilder.js";

import {
  isAllowedRegionRestrictionActive
} from "./regionRestrictionQueries.js";

import {
  createDensityRegionRestrictionAreaIndex,
  isRegionRestrictionAllowedAtPointForArea
} from "./regionRestrictionDensity.js";

import {
  createRegionRestrictionSamplingCandidates,
  estimateSamplingCandidateArea,
  estimateSamplingBoundsArea
} from "./regionRestrictionCandidates.js";

import {
  normaliseOptionalSamplingBounds,
  intersectSamplingBounds
} from "./regionRestrictionBounds.js";

import {
  clampNumber,
  normalisePositiveIntegerWithFallback
} from "./regionRestrictionValues.js";

const DEFAULT_HIERARCHY_AREA_SAMPLE_GRID_SIZE =
  64;

const DEFAULT_DENSITY_AREA_SAMPLE_GRID_SIZE =
  128;

/**
 * Estimate the world-space area allowed by a Region restriction index.
 *
 * This is used during population creation to preserve density when a Scene
 * restriction confines critters to a small habitat. When Scene bounds are
 * known, the area is quantified through the same hierarchy/containment
 * predicate used by movement and spawning so polygon-tree holes, islands, and
 * priority rules are represented. Spawn and Occluded Regions are removed from
 * this density-only view before area is measured.
 *
 * @param {object} [options={}] - Area options.
 * @param {object|null} [options.index=null] - Region restriction index.
 * @param {object|null} [options.sceneRect=null] - Scene rectangle.
 * @returns {number|null} Estimated allowed area, or null when unavailable.
 */
export function estimateAllowedRegionRestrictionArea(
  options = {}
) {
  const normalisedIndex =
    createDensityRegionRestrictionAreaIndex(
      normaliseRegionRestrictionIndex(
        options?.index ??
        null
      )
    );

  const sceneBounds =
    normaliseOptionalSamplingBounds(
      options?.sceneRect ??
      options?.bounds ??
      null
    );

  const sceneArea =
    estimateSamplingBoundsArea(
      sceneBounds
    );

  if (
    normalisedIndex.active !==
      true
  ) {
    return sceneArea;
  }

  const pointResolvedArea =
    estimateAllowedRegionRestrictionAreaByPointResolution({
      index:
        normalisedIndex,
      sceneBounds,
      sceneArea,
      gridSize:
        DEFAULT_DENSITY_AREA_SAMPLE_GRID_SIZE
    });

  if (
    Number.isFinite(
      pointResolvedArea
    )
  ) {
    return pointResolvedArea;
  }

  if (
    shouldUseHierarchyAwareAreaEstimate({
      index:
        normalisedIndex,
      sceneBounds
    })
  ) {
    const hierarchyArea =
      estimateAllowedRegionRestrictionAreaByPointResolution({
        index:
          normalisedIndex,
        sceneBounds,
        sceneArea,
        gridSize:
          DEFAULT_HIERARCHY_AREA_SAMPLE_GRID_SIZE
      });

    if (
      Number.isFinite(
        hierarchyArea
      )
    ) {
      return hierarchyArea;
    }
  }

  if (
    isAllowedRegionRestrictionActive(
      normalisedIndex
    )
  ) {
    const allowedArea =
      estimateRegionRecordsArea({
        regions:
          normalisedIndex.allowedRegions,
        sceneBounds
      });

    if (
      !Number.isFinite(
        allowedArea
      )
    ) {
      return null;
    }

    const excludedOverlapArea =
      estimateRegionRecordsOverlapArea({
        regions:
          normalisedIndex.allowedRegions,
        subtractRegions:
          normalisedIndex.excludeRegions,
        sceneBounds
      });

    const adjustedAllowedArea =
      Number.isFinite(
        excludedOverlapArea
      )
        ? allowedArea -
          excludedOverlapArea
        : allowedArea;

    return Number.isFinite(
      sceneArea
    )
      ? clampNumber(
          adjustedAllowedArea,
          0,
          sceneArea
        )
      : Math.max(
          0,
          adjustedAllowedArea
        );
  }

  if (
    Array.isArray(
      normalisedIndex.excludeTags
    ) &&
    normalisedIndex.excludeTags.length >
      0
  ) {
    if (
      !Number.isFinite(
        sceneArea
      )
    ) {
      return null;
    }

    const pointResolvedArea =
      estimateAllowedRegionRestrictionAreaByPointResolution({
        index:
          normalisedIndex,
        sceneBounds,
        sceneArea,
        gridSize:
          DEFAULT_HIERARCHY_AREA_SAMPLE_GRID_SIZE
      });

    if (
      Number.isFinite(
        pointResolvedArea
      )
    ) {
      return pointResolvedArea;
    }

    const excludedArea =
      estimateRegionRecordsArea({
        regions:
          normalisedIndex.excludeRegions,
        sceneBounds
      });

    if (
      !Number.isFinite(
        excludedArea
      )
    ) {
      return sceneArea;
    }

    return clampNumber(
      sceneArea -
        excludedArea,
      0,
      sceneArea
    );
  }

  return sceneArea;
}

/**
 * Determine whether raw Region-bounds area math could disagree with hierarchy
 * resolution.
 *
 * @param {object} options - Index and bounds values.
 * @returns {boolean} True when priority-aware sampling should be used.
 */
function shouldUseHierarchyAwareAreaEstimate({
  index,
  sceneBounds
}) {
  if (
    !sceneBounds ||
    (
      !isAllowedRegionRestrictionActive(
        index
      ) &&
      (
        !Array.isArray(
          index?.excludeTags
        ) ||
        index.excludeTags.length ===
          0
      )
    )
  ) {
    return false;
  }

  const candidates =
    createRegionRestrictionSamplingCandidates({
      regions:
        index?.regions,
      sceneBounds
    });

  for (
    let firstIndex = 0;
    firstIndex < candidates.length;
    firstIndex += 1
  ) {
    const firstCandidate =
      candidates[
        firstIndex
      ];

    for (
      let secondIndex = firstIndex + 1;
      secondIndex < candidates.length;
      secondIndex += 1
    ) {
      const secondCandidate =
        candidates[
          secondIndex
        ];

      if (
        Number(
          firstCandidate?.region?.priority
        ) ===
          Number(
            secondCandidate?.region?.priority
          )
      ) {
        continue;
      }

      const overlap =
        intersectSamplingBounds(
          firstCandidate.bounds,
          secondCandidate.bounds
        );

      const overlapArea =
        estimateSamplingBoundsArea(
          overlap
        );

      if (
        Number.isFinite(
          overlapArea
        ) &&
        overlapArea >
          0
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Estimate allowed area by sampling through authoritative point resolution.
 *
 * This is intentionally used for cases that simple shape-area arithmetic cannot
 * model, especially exclude-only habitat where the valid area is negative space
 * between Regions rather than a Region shape of its own.
 *
 * @param {object} options - Index and bounds values.
 * @returns {number|null} Area estimate or null when unavailable.
 */
function estimateAllowedRegionRestrictionAreaByPointResolution({
  index,
  sceneBounds,
  sceneArea,
  gridSize =
    DEFAULT_HIERARCHY_AREA_SAMPLE_GRID_SIZE
}) {
  if (
    !sceneBounds ||
    !Number.isFinite(
      sceneArea
    ) ||
    sceneArea <=
      0
  ) {
    return null;
  }

  const sampleGrid =
    resolveAreaSampleGrid({
      sceneBounds,
      gridSize
    });

  const columns =
    sampleGrid.columns;

  const rows =
    sampleGrid.rows;

  let allowedSamples =
    0;

  let totalSamples =
    0;

  for (
    let row = 0;
    row < rows;
    row += 1
  ) {
    const y =
      sceneBounds.y +
      (
        row +
        0.5
      ) *
        sceneBounds.height /
        rows;

    for (
      let column = 0;
      column < columns;
      column += 1
    ) {
      const x =
        sceneBounds.x +
        (
          column +
          0.5
        ) *
          sceneBounds.width /
          columns;

      totalSamples +=
        1;

      if (
        isRegionRestrictionAllowedAtPointForArea(
          index,
          x,
          y
        ) === true
      ) {
        allowedSamples +=
          1;
      }
    }
  }

  if (
    totalSamples <=
      0
  ) {
    return null;
  }

  return clampNumber(
    sceneArea *
      allowedSamples /
      totalSamples,
    0,
    sceneArea
  );
}

function resolveAreaSampleGrid({
  sceneBounds,
  gridSize
}) {
  const fallbackGridSize =
    normalisePositiveIntegerWithFallback(
      gridSize,
      DEFAULT_HIERARCHY_AREA_SAMPLE_GRID_SIZE,
      2048
    );

  const sceneWidth =
    Number(
      sceneBounds?.width
    );

  const sceneHeight =
    Number(
      sceneBounds?.height
    );

  const pixelColumns =
    Number.isInteger(
      sceneWidth
    ) &&
    sceneWidth >
      0 &&
    sceneWidth <=
      fallbackGridSize
      ? sceneWidth
      : null;

  const pixelRows =
    Number.isInteger(
      sceneHeight
    ) &&
    sceneHeight >
      0 &&
    sceneHeight <=
      fallbackGridSize
      ? sceneHeight
      : null;

  return Object.freeze({
    columns:
      pixelColumns ??
      fallbackGridSize,
    rows:
      pixelRows ??
      fallbackGridSize
  });
}

/**
 * Estimate the area covered by Region records after optional Scene clipping.
 *
 * @param {object} options - Area options.
 * @returns {number|null} Estimated area or null.
 */
function estimateRegionRecordsArea({
  regions,
  sceneBounds
}) {
  const candidates =
    createRegionRestrictionSamplingCandidates({
      regions,
      sceneBounds
    });

  if (
    candidates.length ===
      0
  ) {
    return 0;
  }

  const area =
    candidates.reduce(
      (
        total,
        candidate
      ) =>
        total +
        estimateSamplingCandidateArea(
          candidate
        ),
      0
    );

  return Number.isFinite(
    area
  )
    ? Math.max(
        0,
        area
      )
    : null;
}

function estimateRegionRecordsOverlapArea({
  regions,
  subtractRegions,
  sceneBounds
}) {
  const candidates =
    createRegionRestrictionSamplingCandidates({
      regions,
      sceneBounds
    });

  const subtractCandidates =
    createRegionRestrictionSamplingCandidates({
      regions:
        subtractRegions,
      sceneBounds
    });

  if (
    candidates.length ===
      0 ||
    subtractCandidates.length ===
      0
  ) {
    return 0;
  }

  let overlapArea =
    0;

  for (
    const candidate of
    candidates
  ) {
    for (
      const subtractCandidate of
      subtractCandidates
    ) {
      const overlapBounds =
        intersectSamplingBounds(
          candidate.bounds,
          subtractCandidate.bounds
        );

      const overlapBoundsArea =
        estimateSamplingBoundsArea(
          overlapBounds
        );

      if (
        !Number.isFinite(
          overlapBoundsArea
        ) ||
        overlapBoundsArea <=
          0
      ) {
        continue;
      }

      overlapArea +=
        Math.min(
          overlapBoundsArea,
          estimateSamplingCandidateArea(
            candidate
          ),
          estimateSamplingCandidateArea(
            subtractCandidate
          )
        );
    }
  }

  return Number.isFinite(
    overlapArea
  )
    ? Math.max(
        0,
        overlapArea
      )
    : null;
}
