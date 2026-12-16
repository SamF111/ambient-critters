// Purpose: Normalize bounds, polygons, sprites and deterministic geometry signatures.

import {
  POLYGON_TREE_SHAPE_TYPE
} from "./regionOcclusionMaskConstants.js";

export function resolveSceneBounds(
  environment,
  shapes
) {
  return normaliseRectangle(
    environment?.sceneRect ??
    environment?.bounds ??
    globalThis.canvas?.dimensions?.sceneRect ??
    globalThis.canvas?.scene?.dimensions?.sceneRect
  ) ??
    resolveShapeUnionBounds(
      shapes
    );
}

export function resolveShapeUnionBounds(
  shapes
) {
  const boundsList =
    (
      Array.isArray(
        shapes
      )
        ? shapes
        : []
    )
      .map(
        (
          shape
        ) =>
          shape?.bounds
      )
      .filter(Boolean);

  if (
    boundsList.length ===
      0
  ) {
    return null;
  }

  const x =
    Math.min(
      ...boundsList.map(
        (
          bounds
        ) =>
          bounds.x
      )
    );

  const y =
    Math.min(
      ...boundsList.map(
        (
          bounds
        ) =>
          bounds.y
      )
    );

  const right =
    Math.max(
      ...boundsList.map(
        (
          bounds
        ) =>
          bounds.x +
          bounds.width
      )
    );

  const bottom =
    Math.max(
      ...boundsList.map(
        (
          bounds
        ) =>
          bounds.y +
          bounds.height
      )
    );

  return Object.freeze({
    x,
    y,
    width:
      right -
      x,
    height:
      bottom -
      y
  });
}

export function createShapeSignature(
  shape,
  bounds
) {
  if (
    shape?.type ===
      POLYGON_TREE_SHAPE_TYPE
  ) {
    return [
      shape.type,
      bounds?.x,
      bounds?.y,
      bounds?.width,
      bounds?.height,
      shape.signature
    ].join(",");
  }

  return [
    shape?.type,
    bounds?.x,
    bounds?.y,
    bounds?.width,
    bounds?.height,
    flattenPolygonPoints(
      shape?.points
    ).join(",")
  ].join(",");
}

export function createPolygonTreeShapeSignature(
  operations
) {
  return (
    Array.isArray(
      operations
    )
      ? operations
      : []
  )
    .map(
      (
        operation
      ) =>
        [
          operation.operation,
          operation.bounds?.x,
          operation.bounds?.y,
          operation.bounds?.width,
          operation.bounds?.height,
          flattenPolygonPoints(
            operation.points
          ).join(",")
        ].join(":")
    )
    .join("|");
}

export function doesSpriteIntersectOcclusionBounds(
  spriteBounds,
  maskData
) {
  if (
    !spriteBounds ||
    !maskData?.occlusionBounds ||
    !doRectanglesOverlap(
      spriteBounds,
      maskData.occlusionBounds
    )
  ) {
    return false;
  }

  if (
    maskData.shapes.length ===
      1
  ) {
    return true;
  }

  return maskData.shapes.some(
    (
      shape
    ) =>
      doRectanglesOverlap(
        spriteBounds,
        shape.bounds
      )
  );
}

export function resolveSpriteWorldBounds(
  critter,
  sprite
) {
  const width =
    firstFinitePositiveNumber(
      sprite?.width,
      critter?.width,
      1
    );

  const height =
    firstFinitePositiveNumber(
      sprite?.height,
      critter?.height,
      1
    );

  const x =
    firstFiniteNumber(
      sprite?.x,
      critter?.x,
      0
    );

  const y =
    firstFiniteNumber(
      sprite?.y,
      critter?.y,
      0
    );

  const anchorX =
    firstFiniteNumber(
      sprite?.anchor?.x,
      0.5
    );

  const anchorY =
    firstFiniteNumber(
      sprite?.anchor?.y,
      0.5
    );

  return Object.freeze({
    x:
      x -
      width *
        anchorX,
    y:
      y -
      height *
        anchorY,
    width,
    height
  });
}

export function resolveShapeBounds(
  shape
) {
  if (
    shape?.bounds
  ) {
    const bounds =
      normaliseRectangle(
        shape.bounds
      );

    if (bounds) {
      return bounds;
    }
  }

  if (
    shape?.type ===
      "polygon"
  ) {
    return resolvePolygonBounds(
      shape.points
    );
  }

  return normaliseRectangle(
    shape
  );
}

export function resolvePolygonBounds(
  points
) {
  const normalisedPoints =
    Array.isArray(
      points
    )
      ? points.filter(
          (
            point
          ) =>
            Number.isFinite(
              Number(
                point?.x
              )
            ) &&
            Number.isFinite(
              Number(
                point?.y
              )
            )
        )
      : [];

  if (
    normalisedPoints.length ===
      0
  ) {
    return null;
  }

  const xs =
    normalisedPoints.map(
      (
        point
      ) =>
        Number(
          point.x
        )
    );

  const ys =
    normalisedPoints.map(
      (
        point
      ) =>
        Number(
          point.y
        )
    );

  const x =
    Math.min(
      ...xs
    );

  const y =
    Math.min(
      ...ys
    );

  const right =
    Math.max(
      ...xs
    );

  const bottom =
    Math.max(
      ...ys
    );

  return Object.freeze({
    x,
    y,
    width:
      right -
      x,
    height:
      bottom -
      y
  });
}

export function normaliseRectangle(
  value
) {
  const x =
    Number(
      value?.x ??
      value?.left
    );

  const y =
    Number(
      value?.y ??
      value?.top
    );

  const width =
    firstFinitePositiveNumberOrNull(
      value?.width,
      Number.isFinite(
        Number(
          value?.right
        )
      )
        ? Number(
            value.right
          ) -
          x
        : null
    );

  const height =
    firstFinitePositiveNumberOrNull(
      value?.height,
      Number.isFinite(
        Number(
          value?.bottom
        )
      )
        ? Number(
            value.bottom
          ) -
          y
        : null
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      width
    ) ||
    !Number.isFinite(
      height
    ) ||
    width <=
      0 ||
    height <=
      0
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y,
    width,
    height
  });
}

function doRectanglesOverlap(
  first,
  second
) {
  return first.x <
    second.x +
      second.width &&
    first.x +
      first.width >
      second.x &&
    first.y <
      second.y +
        second.height &&
    first.y +
      first.height >
      second.y;
}

export function resolveEllipseValues(
  shape
) {
  const radiusX =
    firstFinitePositiveNumber(
      shape?.radius,
      Number(
        shape?.width
      ) /
        2,
      1
    );

  const radiusY =
    firstFinitePositiveNumber(
      shape?.radius,
      Number(
        shape?.height
      ) /
        2,
      radiusX
    );

  return Object.freeze({
    x:
      Number(
        shape?.x
      ) +
      radiusX,
    y:
      Number(
        shape?.y
      ) +
      radiusY,
    radiusX,
    radiusY
  });
}

export function flattenPolygonPoints(
  points
) {
  const output = [];

  for (
    const point of Array.isArray(
      points
    )
      ? points
      : []
  ) {
    const x =
      Number(
        point?.x
      );

    const y =
      Number(
        point?.y
      );

    if (
      Number.isFinite(
        x
      ) &&
      Number.isFinite(
        y
      )
    ) {
      output.push(
        x,
        y
      );
    }
  }

  return output;
}

function firstFiniteNumber(
  ...values
) {
  for (const value of values) {
    const numberValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numberValue
      )
    ) {
      return numberValue;
    }
  }

  return 0;
}

function firstFinitePositiveNumberOrNull(
  ...values
) {
  for (const value of values) {
    const numberValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numberValue
      ) &&
      numberValue >
        0
    ) {
      return numberValue;
    }
  }

  return null;
}

function firstFinitePositiveNumber(
  ...values
) {
  for (const value of values) {
    const numberValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numberValue
      ) &&
      numberValue >
        0
    ) {
      return numberValue;
    }
  }

  return 1;
}
