// Purpose: Cache Region shape data and adapt environment restrictions into mask geometry.

import {
  isRegionOcclusionMaskPassContext
} from "./regionOcclusionMaskPass.js";

import {
  resolveSceneBounds,
  createShapeSignature,
  resolveShapeUnionBounds,
  normaliseRectangle,
  resolveShapeBounds
} from "./regionOcclusionMaskGeometry.js";

import {
  EMPTY_OCCLUSION_SHAPE_DATA,
  POLYGON_TREE_SHAPE_TYPE
} from "./regionOcclusionMaskConstants.js";

import {
  createResolvedPolygonTreeOcclusionEntry,
  reportUnresolvedRegionHoleGeometryIfNeeded
} from "./regionOcclusionMaskPolygonTree.js";

import {
  resolveRegionDocumentShapes
} from "../../../foundry/foundryCompatibility.js";

import {
  mergeAdjacentOcclusionRectangles
} from "./regionOcclusionMaskRectangles.js";

let REGION_OCCLUSION_SHAPE_CACHE =
  new WeakMap();

/**
 * Clear cached Region occlusion shape data.
 *
 * Region documents may mutate in place when the GM edits shapes. The renderer
 * cache is keyed by the Region restriction index object, so lifecycle code
 * calls this after active Scene Region changes to avoid drawing old mask holes.
 */
export function clearRegionOcclusionShapeCache() {
  REGION_OCCLUSION_SHAPE_CACHE =
    new WeakMap();
}

export function resolveRegionOcclusionMaskData(
  environment,
  passContext = null
) {
  const cache =
    isRegionOcclusionMaskPassContext(
      passContext
    ) &&
    environment &&
    typeof environment ===
      "object"
      ? passContext.maskDataByEnvironment
      : null;

  if (cache) {
    const cached =
      cache.get(
        environment
      );

    if (cached) {
      return cached;
    }
  }

  const index =
    resolveRegionRestrictionIndex(
      environment
    );

  const shapeData =
    resolveCachedOcclusionShapeData(
      index,
      environment
    );

  const sceneBounds =
    resolveSceneBounds(
      environment,
      shapeData.entries
    );

  const maskData =
    Object.freeze({
      sceneBounds,
      shapes:
        shapeData.entries,
      drawShapes:
        shapeData.drawShapes,
      shapeSignature:
        shapeData.shapeSignature,
      occlusionBounds:
        shapeData.occlusionBounds,
      allShapesAreRectangles:
        shapeData.allShapesAreRectangles
    });

  if (cache) {
    cache.set(
      environment,
      maskData
    );
  }

  return maskData;
}

function resolveCachedOcclusionShapeData(
  index,
  environment
) {
  if (
    index &&
    typeof index ===
      "object"
  ) {
    const cached =
      REGION_OCCLUSION_SHAPE_CACHE.get(
        index
      );

    if (cached) {
      return cached;
    }
  }

  const shapes =
    collectOcclusionShapes(
      environment
    );

  const shapeData =
    createOcclusionShapeData(
      shapes
    );

  if (
    index &&
    typeof index ===
      "object"
  ) {
    REGION_OCCLUSION_SHAPE_CACHE.set(
      index,
      shapeData
    );
  }

  return shapeData;
}

function createOcclusionShapeData(
  shapes
) {
  const entries =
    Object.freeze(
      Array.isArray(
        shapes
      )
        ? [
            ...shapes
          ]
        : []
    );

  if (
    entries.length ===
      0
  ) {
    return EMPTY_OCCLUSION_SHAPE_DATA;
  }

  const drawShapes =
    Object.freeze(
      entries.map(
        (
          entry
        ) =>
          createOcclusionDrawShape(
            entry
          )
      )
    );

  return Object.freeze({
    entries,
    drawShapes,
    shapeSignature:
      entries
        .map(
          (
            entry
          ) =>
            createShapeSignature(
              entry.shape,
              entry.bounds
            )
        )
        .join("|"),
    occlusionBounds:
      resolveShapeUnionBounds(
        entries
      ),
    allShapesAreRectangles:
      drawShapes.every(
        (
          shape
        ) =>
          shape?.type ===
            "rectangle"
      )
  });
}

function createOcclusionDrawShape(
  entry
) {
  const shape =
    entry?.shape;

  if (
    shape?.type ===
      POLYGON_TREE_SHAPE_TYPE
  ) {
    return shape;
  }

  const bounds =
    normaliseRectangle(
      entry?.bounds
    );

  if (
    bounds &&
    shape?.type ===
      "rectangle"
  ) {
    return Object.freeze({
      type:
        "rectangle",
      x:
        bounds.x,
      y:
        bounds.y,
      width:
        bounds.width,
      height:
        bounds.height
    });
  }

  if (
    bounds &&
    shape?.type ===
      "ellipse"
  ) {
    return Object.freeze({
      type:
        "ellipse",
      x:
        bounds.x,
      y:
        bounds.y,
      width:
        bounds.width,
      height:
        bounds.height
    });
  }

  return shape;
}

function collectOcclusionShapes(
  environment
) {
  const shapes = [];

  for (const region of resolveOccludingRegionRecords(environment)) {
    const regionDocument =
      region?.regionDocument;

    const resolvedPolygonTreeEntry =
      createResolvedPolygonTreeOcclusionEntry(
        regionDocument
      );

    if (resolvedPolygonTreeEntry) {
      shapes.push(
        resolvedPolygonTreeEntry
      );

      continue;
    }

    reportUnresolvedRegionHoleGeometryIfNeeded(
      regionDocument
    );

    for (
      const shape of
      resolveRegionDocumentShapes(
        regionDocument
      )
    ) {
      const shapeBounds =
        resolveShapeBounds(
          shape
        );

      if (
        !shapeBounds
      ) {
        continue;
      }

      shapes.push(
        Object.freeze({
          shape,
          bounds:
            shapeBounds
        })
      );
    }
  }

  return Object.freeze(
    mergeAdjacentOcclusionRectangles(
      shapes
    )
  );
}

function resolveOccludingRegionRecords(
  environment
) {
  const regions =
    environment?.regionRestrictionIndex?.occludedRegions ??
    environment?.regionRestrictionIndex?.occludingRegions ??
    environment?.regionRestrictions?.index?.occludedRegions ??
    environment?.regionRestriction?.index?.occludedRegions ??
    [];

  return Array.isArray(
    regions
  )
    ? regions
    : [];
}

function resolveRegionRestrictionIndex(
  environment
) {
  return environment?.regionRestrictionIndex ??
    environment?.regionRestrictions?.index ??
    environment?.regionRestriction?.index ??
    null;
}
