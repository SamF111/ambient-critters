// Purpose: Resolve canonical polygon fill/cut operations and warn about unresolved holes.

import {
  normaliseRectangle,
  resolveShapeUnionBounds,
  createPolygonTreeShapeSignature,
  resolvePolygonBounds
} from "./regionOcclusionMaskGeometry.js";

import {
  POLYGON_TREE_SHAPE_TYPE,
  POLYGON_TREE_FILL_OPERATION,
  POLYGON_TREE_CUT_OPERATION
} from "./regionOcclusionMaskConstants.js";

import {
  resolveRegionDocumentShapes
} from "../../../foundry/foundryCompatibility.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

const REPORTED_UNRESOLVED_REGION_HOLE_WARNINGS =
  new Set();

export function createResolvedPolygonTreeOcclusionEntry(
  regionDocument
) {
  const polygonTree =
    resolveRegionPolygonTree(
      regionDocument
    );

  if (!polygonTree) {
    return null;
  }

  const operations =
    createPolygonTreeOcclusionOperations(
      polygonTree
    );

  if (
    operations.length ===
      0 ||
    !shouldUseResolvedPolygonTreeOcclusion({
      regionDocument,
      operations
    })
  ) {
    return null;
  }

  const bounds =
    normaliseRectangle(
      polygonTree?.bounds ??
      regionDocument?.bounds
    ) ??
    resolveShapeUnionBounds(
      operations
    );

  if (!bounds) {
    return null;
  }

  return Object.freeze({
    shape:
      Object.freeze({
        type:
          POLYGON_TREE_SHAPE_TYPE,
        operations,
        signature:
          createPolygonTreeShapeSignature(
            operations
          )
      }),
    bounds
  });
}

function shouldUseResolvedPolygonTreeOcclusion({
  regionDocument,
  operations
}) {
  return operations.some(
    (
      operation
    ) =>
      operation.operation ===
        POLYGON_TREE_FILL_OPERATION
  ) ||
    doesRegionDocumentDeclareHoleShapes(
      regionDocument
    );
}

function createPolygonTreeOcclusionOperations(
  polygonTree
) {
  return Object.freeze(
    iteratePolygonTreeNodes(
      polygonTree
    )
      .map(
        createPolygonTreeOcclusionOperation
      )
      .filter(Boolean)
  );
}

function createPolygonTreeOcclusionOperation(
  node
) {
  const points =
    normalisePolygonTreeNodePoints(
      node
    );

  if (
    points.length <
      3
  ) {
    return null;
  }

  const bounds =
    resolvePolygonBounds(
      points
    );

  if (!bounds) {
    return null;
  }

  return Object.freeze({
    operation:
      node?.isHole ===
        true
        ? POLYGON_TREE_FILL_OPERATION
        : POLYGON_TREE_CUT_OPERATION,
    points:
      Object.freeze(
        points
      ),
    bounds
  });
}

function iteratePolygonTreeNodes(
  polygonTree
) {
  if (
    !polygonTree ||
    typeof polygonTree !==
      "object"
  ) {
    return [];
  }

  if (
    typeof polygonTree[
      Symbol.iterator
    ] ===
      "function"
  ) {
    try {
      return [
        ...polygonTree
      ];
    } catch (_error) {
      // Fall through to explicit children traversal.
    }
  }

  const nodes = [];

  appendPolygonTreeNodes(
    nodes,
    polygonTree
  );

  return nodes;
}

function appendPolygonTreeNodes(
  nodes,
  node
) {
  if (
    !node ||
    typeof node !==
      "object"
  ) {
    return;
  }

  nodes.push(
    node
  );

  const children =
    Array.isArray(
      node.children
    )
      ? node.children
      : [];

  for (const child of children) {
    appendPolygonTreeNodes(
      nodes,
      child
    );
  }
}

function normalisePolygonTreeNodePoints(
  node
) {
  return normalisePolygonPointCollection(
    node?.points ??
    node?.path ??
    node?.polygon?.points ??
    node?.polygon?.path
  );
}

function normalisePolygonPointCollection(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return [];
  }

  if (
    value.every(
      (
        point
      ) =>
        Number.isFinite(
          Number(
            point
          )
        )
    )
  ) {
    const points = [];

    for (
      let index = 0;
      index +
        1 <
      value.length;
      index +=
        2
    ) {
      points.push(
        Object.freeze({
          x:
            Number(
              value[
                index
              ]
            ),
          y:
            Number(
              value[
                index +
                  1
              ]
            )
        })
      );
    }

    return points;
  }

  return value
    .map(
      (
        point
      ) =>
        Object.freeze({
          x:
            Number(
              point?.x
            ),
          y:
            Number(
              point?.y
            )
        })
    )
    .filter(
      (
        point
      ) =>
        Number.isFinite(
          point.x
        ) &&
        Number.isFinite(
          point.y
        )
    );
}

function resolveRegionPolygonTree(
  regionDocument
) {
  const candidates = [
    regionDocument?.polygonTree,
    regionDocument?.document?.polygonTree,
    regionDocument?.object?.document?.polygonTree,
    regionDocument?.region?.document?.polygonTree
  ];

  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate ===
        "object"
    ) {
      return candidate;
    }
  }

  return null;
}

function doesRegionDocumentDeclareHoleShapes(
  regionDocument
) {
  return resolveRegionDocumentShapes(
    regionDocument
  ).some(
    (
      shape
    ) =>
      shape?.isHole ===
        true ||
      shape?.hole ===
        true ||
      shape?.source?.isHole ===
        true ||
      shape?.source?.hole ===
        true ||
      shape?.source?.data?.hole ===
        true ||
      shape?.source?.data?.isHole ===
        true
  );
}

export function reportUnresolvedRegionHoleGeometryIfNeeded(
  regionDocument
) {
  if (
    !doesRegionDocumentDeclareHoleShapes(
      regionDocument
    )
  ) {
    return;
  }

  const key =
    String(
      regionDocument?.uuid ??
      regionDocument?.id ??
      regionDocument?._id ??
      regionDocument?.name ??
      "unknown"
    );

  if (
    REPORTED_UNRESOLVED_REGION_HOLE_WARNINGS.has(
      key
    )
  ) {
    return;
  }

  REPORTED_UNRESOLVED_REGION_HOLE_WARNINGS.add(
    key
  );

  reportDiagnostic({
    code:
      "render.region-hole-geometry-unresolved",
    message:
      `Region occlusion mask cannot resolve edited Region holes for "${key}". Partial occlusion may use raw Region shape bounds until Foundry exposes polygonTree geometry.`,
    context:
      {
        regionKey: key,
        regionId: regionDocument?.id ?? regionDocument?._id ?? null,
        regionUuid: regionDocument?.uuid ?? null,
        regionName: regionDocument?.name ?? null
      },
    nextAction:
      "Reload the Scene and inspect this Region's polygonTree geometry. If holes remain incorrect, capture the Region ID and Foundry version for a bug report."
  });
}
