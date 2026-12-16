// Purpose: Draw Scene and inverse Region masks through legacy and modern PIXI APIs.

import {
  subtractOcclusionRectanglesFromVisibleBounds
} from "./regionOcclusionMaskRectangles.js";

import {
  POLYGON_TREE_SHAPE_TYPE,
  POLYGON_TREE_CUT_OPERATION,
  POLYGON_TREE_FILL_OPERATION
} from "./regionOcclusionMaskConstants.js";

import {
  resolveEllipseValues,
  flattenPolygonPoints
} from "./regionOcclusionMaskGeometry.js";

export function doesGraphicsSupportContainerVisibilityMask({
  graphics,
  shapes,
  allShapesAreRectangles
}) {
  if (
    !Array.isArray(
      shapes
    ) ||
    shapes.length ===
      0
  ) {
    return doesGraphicsSupportSceneBoundaryMask(
      graphics
    );
  }

  if (
    canDrawRectangleVisibilityMask(
      graphics,
      shapes,
      allShapesAreRectangles
    )
  ) {
    return true;
  }

  return doesGraphicsSupportInverseMask(
    graphics
  );
}

function doesGraphicsSupportSceneBoundaryMask(
  graphics
) {
  return Boolean(
    (
      typeof graphics?.beginFill ===
        "function" &&
      typeof graphics.drawRect ===
        "function"
    ) ||
    (
      typeof graphics?.rect ===
        "function" &&
      typeof graphics.fill ===
        "function"
    )
  );
}

function doesGraphicsSupportInverseMask(
  graphics
) {
  return doesGraphicsSupportLegacyHoles(
    graphics
  ) ||
    doesGraphicsSupportModernCuts(
      graphics
    );
}

function doesGraphicsSupportLegacyHoles(
  graphics
) {
  return Boolean(
    graphics &&
      typeof graphics.beginFill ===
        "function" &&
      typeof graphics.drawRect ===
        "function" &&
      typeof graphics.beginHole ===
        "function" &&
      typeof graphics.endHole ===
        "function"
  );
}

function doesGraphicsSupportModernCuts(
  graphics
) {
  return Boolean(
    graphics &&
      typeof graphics.rect ===
        "function" &&
      typeof graphics.fill ===
        "function" &&
      typeof graphics.cut ===
        "function"
  );
}

export function drawSceneBoundaryMask({
  graphics,
  visibleBounds
}) {
  if (
    typeof graphics.clear ===
      "function"
  ) {
    graphics.clear();
  }

  if (
    typeof graphics.beginFill ===
      "function" &&
    typeof graphics.drawRect ===
      "function"
  ) {
    graphics.beginFill(
      0xffffff,
      1
    );

    graphics.drawRect(
      visibleBounds.x,
      visibleBounds.y,
      visibleBounds.width,
      visibleBounds.height
    );

    if (
      typeof graphics.endFill ===
        "function"
    ) {
      graphics.endFill();
    }

    return 1;
  }

  graphics.rect(
    visibleBounds.x,
    visibleBounds.y,
    visibleBounds.width,
    visibleBounds.height
  );

  graphics.fill({
    color:
      0xffffff,
    alpha:
      1
  });

  return 1;
}

export function drawInverseRegionOcclusionMask({
  graphics,
  visibleBounds,
  shapes,
  allShapesAreRectangles = null
}) {
  if (
    typeof graphics.clear ===
      "function"
  ) {
    graphics.clear();
  }

  if (
    canDrawRectangleVisibilityMask(
      graphics,
      shapes,
      allShapesAreRectangles
    )
  ) {
    return drawRectangleVisibilityMask({
      graphics,
      visibleBounds,
      shapes
    });
  }

  if (
    doesGraphicsSupportLegacyHoles(
      graphics
    )
  ) {
    return drawLegacyInverseRegionOcclusionMask({
      graphics,
      visibleBounds,
      shapes
    });
  }

  return drawModernInverseRegionOcclusionMask({
    graphics,
    visibleBounds,
    shapes
  });
}

function canDrawRectangleVisibilityMask(
  graphics,
  shapes,
  allShapesAreRectangles = null
) {
  return Boolean(
    Array.isArray(
      shapes
    ) &&
      shapes.length >
        0 &&
      (
        allShapesAreRectangles ===
          true ||
        shapes.every(
          (
            shape
          ) =>
            shape?.type ===
              "rectangle"
        )
      ) &&
      (
        (
          typeof graphics?.beginFill ===
            "function" &&
          typeof graphics.drawRect ===
            "function"
        ) ||
        (
          typeof graphics?.rect ===
            "function" &&
          typeof graphics.fill ===
            "function"
        )
      )
  );
}

function drawRectangleVisibilityMask({
  graphics,
  visibleBounds,
  shapes
}) {
  const visibleRectangles =
    subtractOcclusionRectanglesFromVisibleBounds({
      visibleBounds,
      shapes
    });

  if (
    typeof graphics.beginFill ===
      "function" &&
    typeof graphics.drawRect ===
      "function"
  ) {
    graphics.beginFill(
      0xffffff,
      1
    );

    for (const rectangle of visibleRectangles) {
      graphics.drawRect(
        rectangle.x,
        rectangle.y,
        rectangle.width,
        rectangle.height
      );
    }

    if (
      typeof graphics.endFill ===
        "function"
    ) {
      graphics.endFill();
    }

    return visibleRectangles.length;
  }

  for (const rectangle of visibleRectangles) {
    graphics.rect(
      rectangle.x,
      rectangle.y,
      rectangle.width,
      rectangle.height
    );

    graphics.fill({
      color:
        0xffffff,
      alpha:
        1
    });
  }


  return visibleRectangles.length;
}

function drawLegacyInverseRegionOcclusionMask({
  graphics,
  visibleBounds,
  shapes
}) {
  graphics.beginFill(
    0xffffff,
    1
  );

  graphics.drawRect(
    visibleBounds.x,
    visibleBounds.y,
    visibleBounds.width,
    visibleBounds.height
  );

  for (const shape of shapes) {
    drawLegacyInverseOcclusionShape(
      graphics,
      shape
    );
  }

  if (
    typeof graphics.endFill ===
      "function"
  ) {
    graphics.endFill();
  }


  return 1 +
    countOcclusionShapePrimitives(
      shapes
    );
}

function drawModernInverseRegionOcclusionMask({
  graphics,
  visibleBounds,
  shapes
}) {
  graphics.rect(
    visibleBounds.x,
    visibleBounds.y,
    visibleBounds.width,
    visibleBounds.height
  );

  graphics.fill({
    color:
      0xffffff,
    alpha:
      1
  });

  for (const shape of shapes) {
    drawModernInverseOcclusionShape(
      graphics,
      shape
    );
  }


  return 1 +
    countOcclusionShapePrimitives(
      shapes
    );
}

function drawLegacyInverseOcclusionShape(
  graphics,
  shape
) {
  if (
    shape?.type ===
      POLYGON_TREE_SHAPE_TYPE
  ) {
    drawLegacyPolygonTreeInverseOperations(
      graphics,
      shape
    );

    return;
  }

  graphics.beginHole();
  drawLegacyShapePath(
    graphics,
    shape
  );
  graphics.endHole();
}

function drawModernInverseOcclusionShape(
  graphics,
  shape
) {
  if (
    shape?.type ===
      POLYGON_TREE_SHAPE_TYPE
  ) {
    drawModernPolygonTreeInverseOperations(
      graphics,
      shape
    );

    return;
  }

  drawModernShapePath(
    graphics,
    shape
  );

  graphics.cut();
}

function drawLegacyPolygonTreeInverseOperations(
  graphics,
  shape
) {
  for (
    const operation of Array.isArray(
      shape?.operations
    )
      ? shape.operations
      : []
  ) {
    if (
      operation.operation ===
        POLYGON_TREE_CUT_OPERATION
    ) {
      graphics.beginHole();
      drawLegacyPolygonPointsPath(
        graphics,
        operation.points
      );
      graphics.endHole();

      continue;
    }

    if (
      operation.operation ===
        POLYGON_TREE_FILL_OPERATION
    ) {
      drawLegacyPolygonPointsPath(
        graphics,
        operation.points
      );
    }
  }
}

function drawModernPolygonTreeInverseOperations(
  graphics,
  shape
) {
  for (
    const operation of Array.isArray(
      shape?.operations
    )
      ? shape.operations
      : []
  ) {
    if (
      operation.operation ===
        POLYGON_TREE_CUT_OPERATION
    ) {
      drawModernPolygonPointsPath(
        graphics,
        operation.points
      );

      graphics.cut();

      continue;
    }

    if (
      operation.operation ===
        POLYGON_TREE_FILL_OPERATION
    ) {
      drawModernPolygonPointsPath(
        graphics,
        operation.points
      );

      graphics.fill({
        color:
          0xffffff,
        alpha:
          1
      });
    }
  }
}

function drawLegacyShapePath(
  graphics,
  shape
) {
  switch (shape?.type) {
    case "rectangle":
      graphics.drawRect(
        shape.x,
        shape.y,
        shape.width,
        shape.height
      );
      break;

    case "ellipse":
      drawLegacyEllipsePath(
        graphics,
        shape
      );
      break;

    case "polygon":
      drawLegacyPolygonPath(
        graphics,
        shape
      );
      break;

    default:
      break;
  }
}

function drawModernShapePath(
  graphics,
  shape
) {
  switch (shape?.type) {
    case "rectangle":
      graphics.rect(
        shape.x,
        shape.y,
        shape.width,
        shape.height
      );
      break;

    case "ellipse":
      drawModernEllipsePath(
        graphics,
        shape
      );
      break;

    case "polygon":
      drawModernPolygonPath(
        graphics,
        shape
      );
      break;

    default:
      break;
  }
}

function drawLegacyEllipsePath(
  graphics,
  shape
) {
  if (
    typeof graphics.drawEllipse !==
      "function"
  ) {
    return;
  }

  const ellipse =
    resolveEllipseValues(
      shape
    );

  graphics.drawEllipse(
    ellipse.x,
    ellipse.y,
    ellipse.radiusX,
    ellipse.radiusY
  );
}

function drawModernEllipsePath(
  graphics,
  shape
) {
  if (
    typeof graphics.ellipse !==
      "function"
  ) {
    return;
  }

  const ellipse =
    resolveEllipseValues(
      shape
    );

  graphics.ellipse(
    ellipse.x,
    ellipse.y,
    ellipse.radiusX,
    ellipse.radiusY
  );
}

function drawLegacyPolygonPath(
  graphics,
  shape
) {
  drawLegacyPolygonPointsPath(
    graphics,
    shape?.points
  );
}

function drawLegacyPolygonPointsPath(
  graphics,
  pointsSource
) {
  if (
    typeof graphics.drawPolygon !==
      "function"
  ) {
    return;
  }

  const points =
    flattenPolygonPoints(
      pointsSource
    );

  if (
    points.length >=
      6
  ) {
    graphics.drawPolygon(
      points
    );
  }
}

function drawModernPolygonPath(
  graphics,
  shape
) {
  drawModernPolygonPointsPath(
    graphics,
    shape?.points
  );
}

function drawModernPolygonPointsPath(
  graphics,
  pointsSource
) {
  if (
    typeof graphics.poly !==
      "function"
  ) {
    return;
  }

  const points =
    flattenPolygonPoints(
      pointsSource
    );

  if (
    points.length >=
      6
  ) {
    graphics.poly(
      points
    );
  }
}

function countOcclusionShapePrimitives(
  shapes
) {
  let count =
    0;

  for (
    const shape of Array.isArray(
      shapes
    )
      ? shapes
      : []
  ) {
    if (
      shape?.type ===
        POLYGON_TREE_SHAPE_TYPE
    ) {
      count +=
        Array.isArray(
          shape.operations
        )
          ? shape.operations.length
          : 0;

      continue;
    }

    count +=
      1;
  }

  return count;
}
