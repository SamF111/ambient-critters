// scripts/spatial/regionRestrictionContainment.js
// Purpose: Use native containment strategies and cached bounds with compatibility fallbacks.

import {
  isPointInsideRegionDocument
} from "../foundry/foundryCompatibility.js";

import {
  normaliseSamplingBoundsFromShape,
  normaliseOptionalSamplingBounds
} from "./regionRestrictionBounds.js";

/**
 * Determine whether a Region record contains one point.
 *
 * @param {object} regionRecord - Region record.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @returns {boolean} True when inside.
 */
export function doesRegionContainPoint(
  regionRecord,
  x,
  y
) {
  if (
    Array.isArray(
      regionRecord?.containmentBounds
    ) &&
    regionRecord.containmentBounds.length >
      0 &&
    !isPointInsideAnyContainmentBounds(
      x,
      y,
      regionRecord.containmentBounds
    )
  ) {
    return false;
  }

  const cachedResult =
    testRegionContainmentStrategy(
      regionRecord?.containmentStrategy,
      x,
      y
    );

  if (
    cachedResult !==
      null
  ) {
    return cachedResult;
  }

  return isPointInsideRegionDocument(
    regionRecord?.regionDocument,
    x,
    y,
    {
      elevation:
        regionRecord?.containmentElevation,
      elevationBand:
        regionRecord?.elevationBand
    }
  );
}

/**
 * Create cached shape bounds used for cheap point-containment rejection.
 *
 * @param {readonly object[]} shapes - Normalised Region shape records.
 * @param {object|null} regionDocument - Original Region document.
 * @returns {readonly Readonly<object>[]} Cached shape bounds.
 */
export function createRegionContainmentBounds(
  shapes,
  regionDocument = null
) {
  const regionBounds =
    normaliseOptionalSamplingBounds(
      regionDocument?.polygonTree?.bounds ??
      regionDocument?.bounds
    );

  if (
    regionBounds &&
    typeof regionDocument?.polygonTree?.testPoint ===
      "function"
  ) {
    return Object.freeze([
      regionBounds
    ]);
  }

  if (
    Array.isArray(
      shapes
    )
  ) {
    const shapeBounds =
      shapes
        .map(
          normaliseSamplingBoundsFromShape
        )
        .filter(Boolean);

    if (
      shapeBounds.length >
        0
    ) {
      return Object.freeze(
        shapeBounds
      );
    }
  }

  return Object.freeze(
    regionBounds
      ? [
          regionBounds
        ]
      : []
  );
}

/**
 * Create the fastest safe Region containment strategy available.
 *
 * Foundry v14 exposes RegionDocument#polygonTree and PolygonTree#testPoint.
 * That is a direct point-in-polygon-tree query and avoids the compatibility
 * boundary that tries several RegionDocument and PIXI call shapes.
 *
 * @param {object|null} regionDocument - Original Region document.
 * @returns {Readonly<object>|null} Cached containment strategy.
 */
export function createRegionContainmentStrategy(
  regionDocument
) {
  const polygonTree =
    resolveRegionPolygonTree(
      regionDocument
    );

  return polygonTree
    ? Object.freeze({
        kind:
          "polygonTree",
        polygonTree
      })
    : null;
}

/**
 * Test a point with a cached Region containment strategy.
 *
 * @param {object|null} strategy - Cached strategy.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @returns {boolean|null} Boolean result, or null when unavailable.
 */
function testRegionContainmentStrategy(
  strategy,
  x,
  y
) {
  if (
    strategy?.kind !==
      "polygonTree" ||
    typeof strategy.polygonTree?.testPoint !==
      "function"
  ) {
    return null;
  }

  try {
    const result =
      strategy.polygonTree.testPoint({
        x,
        y
      });

    return typeof result ===
      "boolean"
      ? result
      : null;
  } catch (_error) {
    return null;
  }
}

/**
 * Resolve a Foundry PolygonTree from a Region document-like value.
 *
 * @param {object|null} regionDocument - Region document candidate.
 * @returns {object|null} PolygonTree-like object.
 */
function resolveRegionPolygonTree(
  regionDocument
) {
  const candidates = [
    regionDocument?.polygonTree,
    regionDocument?.document?.polygonTree,
    regionDocument?.object?.document?.polygonTree,
    regionDocument?.region?.document?.polygonTree
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      typeof candidate.testPoint ===
        "function"
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determine whether a point is inside at least one cached containment bound.
 *
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {readonly object[]} boundsList - Cached bounds.
 * @returns {boolean} True when inside any bounds.
 */
function isPointInsideAnyContainmentBounds(
  x,
  y,
  boundsList
) {
  for (
    const bounds of
    boundsList
  ) {
    if (
      x >=
        bounds.x &&
      x <=
        bounds.right &&
      y >=
        bounds.y &&
      y <=
        bounds.bottom
    ) {
      return true;
    }
  }

  return false;
}
