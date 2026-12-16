// scripts/spatial/regionMovementBroadPhase.js

const EPSILON =
  0.000001;

const INTERVAL_EPSILON =
  0.000000001;

const STRICT_BOUNDARY_MARGIN_PX =
  0.001;

/**
 * Compile authored Region shapes into conservative movement geometry.
 *
 * Positive shapes form a union. Hole/subtractive shapes are retained
 * separately and veto a fast path whenever a movement segment could touch
 * them. Unknown or rotated shapes mark the geometry incomplete so callers
 * fall back to authoritative detailed Region probing.
 *
 * @param {Iterable<object>|readonly object[]} shapes - Authored Region shapes.
 * @returns {Readonly<object>} Immutable movement geometry.
 */
export function createRegionMovementBroadPhaseGeometry(
  shapes
) {
  const sourceShapes =
    normaliseShapeCollection(
      shapes
    );

  const additiveShapes = [];
  const holeShapes = [];

  let unsupportedShapeCount =
    0;

  for (const shape of sourceShapes) {
    const normalisedShape =
      normaliseMovementShape(
        shape
      );

    if (!normalisedShape) {
      unsupportedShapeCount +=
        1;

      continue;
    }

    if (isSubtractiveShape(shape)) {
      holeShapes.push(
        normalisedShape
      );
    } else {
      additiveShapes.push(
        normalisedShape
      );
    }
  }

  return Object.freeze({
    additiveShapes:
      Object.freeze(
        additiveShapes
      ),

    holeShapes:
      Object.freeze(
        holeShapes
      ),

    sourceShapeCount:
      sourceShapes.length,

    unsupportedShapeCount,

    complete:
      sourceShapes.length > 0 &&
      additiveShapes.length > 0 &&
      unsupportedShapeCount === 0
  });
}

/**
 * Backwards-compatible additive-shape helper.
 *
 * @param {Iterable<object>|readonly object[]} shapes - Authored Region shapes.
 * @returns {readonly Readonly<object>[]} Additive movement shapes.
 */
export function createRegionMovementBroadPhaseShapes(
  shapes
) {
  return createRegionMovementBroadPhaseGeometry(
    shapes
  ).additiveShapes;
}

/**
 * Determine whether one Region-restricted movement segment requires detailed
 * point probing.
 *
 * @param {object|null} index - Region restriction index.
 * @param {number} startX - Segment start X.
 * @param {number} startY - Segment start Y.
 * @param {number} endX - Segment end X.
 * @param {number} endY - Segment end Y.
 * @returns {boolean} True when detailed probing remains necessary.
 */
export function doesIndexedRegionMovementRequireDetailedProbing(
  index,
  startX,
  startY,
  endX,
  endY
) {
  if (!isIndexCandidate(index)) {
    return true;
  }

  if (index.active !== true) {
    return false;
  }

  const segment =
    normaliseSegment(
      startX,
      startY,
      endX,
      endY
    );

  if (!segment) {
    return true;
  }

  if (
    Array.isArray(index.confineTags) &&
    index.confineTags.length > 0
  ) {
    return !isConfineSegmentProvablyAllowed(
      index,
      segment
    );
  }

  if (
    !Array.isArray(index.excludeTags) ||
    index.excludeTags.length === 0
  ) {
    return false;
  }

  return doesSegmentOverlapAnyRegion(
    segment,
    index.excludeRegions
  );
}

function isConfineSegmentProvablyAllowed(
  index,
  segment
) {
  const candidates =
    Array.isArray(index?.confineRegions)
      ? index.confineRegions
      : [];

  for (const region of candidates) {
    if (!isConfineProofCandidate(region)) {
      continue;
    }

    if (
      !isSegmentCoveredByRegionGeometry(
        region,
        segment
      )
    ) {
      continue;
    }

    if (
      doesSegmentOverlapHierarchyConflict(
        index,
        region,
        segment
      )
    ) {
      continue;
    }

    return true;
  }

  return false;
}

function isConfineProofCandidate(
  region
) {
  const tags =
    Array.isArray(region?.hierarchyTags)
      ? region.hierarchyTags
      : [];

  return (
    region?.levelCompatible === true &&
    region?.matchesConfineTags === true &&
    region?.matchesExcludeTags !== true &&
    region?.matchesOccludedTags !== true &&
    region?.movementBroadPhaseComplete === true &&
    Array.isArray(region?.movementBroadPhaseShapes) &&
    region.movementBroadPhaseShapes.length > 0 &&
    !(
      tags.includes("land") &&
      tags.includes("water")
    )
  );
}

function isSegmentCoveredByRegionGeometry(
  region,
  segment
) {
  const additiveShapes =
    Array.isArray(region?.movementBroadPhaseShapes)
      ? region.movementBroadPhaseShapes
      : [];

  const coverageIntervals =
    mergeIntervals(
      additiveShapes.flatMap(
        (shape) =>
          resolveStrictSegmentInteriorIntervals(
            segment,
            shape
          )
      )
    );

  if (!intervalsCoverCompleteSegment(coverageIntervals)) {
    return false;
  }

  const holeShapes =
    Array.isArray(region?.movementBroadPhaseHoleShapes)
      ? region.movementBroadPhaseHoleShapes
      : [];

  return !holeShapes.some(
    (shape) =>
      doesSegmentOverlapShape(
        segment,
        shape
      )
  );
}

function doesSegmentOverlapHierarchyConflict(
  index,
  candidate,
  segment
) {
  const candidatePriority =
    finiteNumber(
      candidate?.priority,
      0
    );

  for (
    const region of
    Array.isArray(index?.regions)
      ? index.regions
      : []
  ) {
    if (
      region === candidate ||
      region?.levelCompatible !== true ||
      isPureOcclusionRegion(region)
    ) {
      continue;
    }

    const priority =
      finiteNumber(
        region?.priority,
        0
      );

    if (
      region?.matchesExcludeTags !== true &&
      priority < candidatePriority
    ) {
      continue;
    }

    if (
      doesSegmentOverlapRegion(
        segment,
        region
      )
    ) {
      return true;
    }
  }

  return false;
}

function isPureOcclusionRegion(
  region
) {
  return (
    region?.matchesOccludedTags === true &&
    region?.matchesConfineTags !== true &&
    region?.matchesExcludeTags !== true
  );
}

function doesSegmentOverlapAnyRegion(
  segment,
  regions
) {
  for (
    const region of
    Array.isArray(regions)
      ? regions
      : []
  ) {
    if (
      region?.levelCompatible === true &&
      doesSegmentOverlapRegion(
        segment,
        region
      )
    ) {
      return true;
    }
  }

  return false;
}

function doesSegmentOverlapRegion(
  segment,
  region
) {
  const additiveShapes =
    Array.isArray(region?.movementBroadPhaseShapes)
      ? region.movementBroadPhaseShapes
      : [];

  if (
    region?.movementBroadPhaseComplete === true &&
    additiveShapes.length > 0
  ) {
    const additiveOverlap =
      additiveShapes.some(
        (shape) =>
          doesSegmentOverlapShape(
            segment,
            shape
          )
      );

    if (!additiveOverlap) {
      return false;
    }

    const holeShapes =
      Array.isArray(region?.movementBroadPhaseHoleShapes)
        ? region.movementBroadPhaseHoleShapes
        : [];

    if (
      holeShapes.some(
        (shape) =>
          isSegmentStrictlyInsideShape(
            segment,
            shape
          )
      )
    ) {
      return false;
    }

    return true;
  }

  const boundsList =
    Array.isArray(region?.containmentBounds)
      ? region.containmentBounds
      : [];

  if (boundsList.length === 0) {
    return true;
  }

  return boundsList.some(
    (bounds) =>
      doBoundsOverlap(
        segment,
        bounds
      )
  );
}

function normaliseShapeCollection(
  shapes
) {
  if (Array.isArray(shapes)) {
    return shapes;
  }

  if (
    shapes &&
    typeof shapes[Symbol.iterator] ===
      "function"
  ) {
    try {
      return Array.from(shapes);
    } catch (_error) {
      return [];
    }
  }

  return [];
}

function normaliseMovementShape(
  shape
) {
  if (
    !shape ||
    typeof shape !== "object" ||
    hasUnsupportedRotation(shape)
  ) {
    return null;
  }

  const type =
    String(
      readShapeValue(
        shape,
        "type",
        "shapeType"
      ) ??
      ""
    )
      .trim()
      .toLowerCase();

  if (
    type === "rectangle" ||
    type === "rect"
  ) {
    const bounds =
      normaliseBoundsFromShape(
        shape
      );

    return bounds
      ? Object.freeze({
          type:
            "rectangle",
          bounds
        })
      : null;
  }

  if (
    type === "ellipse" ||
    type === "circle"
  ) {
    const bounds =
      normaliseEllipseBounds(
        shape
      );

    return bounds
      ? Object.freeze({
          type:
            "ellipse",
          bounds
        })
      : null;
  }

  if (type === "polygon") {
    const points =
      normalisePolygonPoints(
        shape
      );

    return points.length >= 3
      ? Object.freeze({
          type:
            "polygon",
          points:
            Object.freeze(
              points.map(
                (point) =>
                  Object.freeze(point)
              )
            )
        })
      : null;
  }

  return null;
}

function readShapeValue(
  shape,
  ...keys
) {
  const candidates = [
    shape,
    shape?._source,
    shape?.source,
    shape?.source?._source
  ];

  for (const candidate of candidates) {
    if (
      !candidate ||
      typeof candidate !== "object"
    ) {
      continue;
    }

    for (const key of keys) {
      if (
        candidate[key] !== undefined &&
        candidate[key] !== null
      ) {
        return candidate[key];
      }
    }
  }

  return null;
}

function isSubtractiveShape(
  shape
) {
  if (
    readShapeValue(
      shape,
      "hole",
      "isHole",
      "negative"
    ) === true
  ) {
    return true;
  }

  const operation =
    String(
      readShapeValue(
        shape,
        "operation",
        "mode"
      ) ??
      ""
    )
      .trim()
      .toLowerCase();

  return [
    "subtract",
    "difference",
    "hole",
    "cutout",
    "negative"
  ].some(
    (word) =>
      operation.includes(word)
  );
}

function hasUnsupportedRotation(
  shape
) {
  const rotation =
    Number(
      readShapeValue(
        shape,
        "rotation"
      ) ??
      0
    );

  return (
    Number.isFinite(rotation) &&
    Math.abs(rotation) > EPSILON
  );
}

function resolveStrictSegmentInteriorIntervals(
  segment,
  shape
) {
  if (shape?.type === "rectangle") {
    const interval =
      resolveRectangleSegmentInterval(
        segment,
        shape.bounds,
        true
      );

    return interval
      ? [interval]
      : [];
  }

  if (shape?.type === "ellipse") {
    const interval =
      resolveEllipseSegmentInterval(
        segment,
        shape.bounds,
        true
      );

    return interval
      ? [interval]
      : [];
  }

  if (
    shape?.type === "polygon" &&
    isSegmentStrictlyInsideShape(
      segment,
      shape
    )
  ) {
    return [
      Object.freeze({
        start: 0,
        end: 1
      })
    ];
  }

  return [];
}

function isSegmentStrictlyInsideShape(
  segment,
  shape
) {
  if (shape?.type === "rectangle") {
    const interval =
      resolveRectangleSegmentInterval(
        segment,
        shape.bounds,
        true
      );

    return Boolean(
      interval &&
      interval.start <= INTERVAL_EPSILON &&
      interval.end >= 1 - INTERVAL_EPSILON
    );
  }

  if (shape?.type === "ellipse") {
    const interval =
      resolveEllipseSegmentInterval(
        segment,
        shape.bounds,
        true
      );

    return Boolean(
      interval &&
      interval.start <= INTERVAL_EPSILON &&
      interval.end >= 1 - INTERVAL_EPSILON
    );
  }

  if (shape?.type === "polygon") {
    return (
      isPointStrictlyInsidePolygon(
        segment.startX,
        segment.startY,
        shape.points
      ) &&
      isPointStrictlyInsidePolygon(
        segment.endX,
        segment.endY,
        shape.points
      ) &&
      !doesSegmentTouchPolygonBoundary(
        segment,
        shape.points
      )
    );
  }

  return false;
}

function doesSegmentOverlapShape(
  segment,
  shape
) {
  if (shape?.type === "rectangle") {
    return Boolean(
      resolveRectangleSegmentInterval(
        segment,
        shape.bounds,
        false
      )
    );
  }

  if (shape?.type === "ellipse") {
    return Boolean(
      resolveEllipseSegmentInterval(
        segment,
        shape.bounds,
        false
      )
    );
  }

  if (shape?.type === "polygon") {
    return (
      isPointInsideOrOnPolygon(
        segment.startX,
        segment.startY,
        shape.points
      ) ||
      isPointInsideOrOnPolygon(
        segment.endX,
        segment.endY,
        shape.points
      ) ||
      doesSegmentTouchPolygonBoundary(
        segment,
        shape.points
      )
    );
  }

  return true;
}

function resolveRectangleSegmentInterval(
  segment,
  bounds,
  strict
) {
  const margin =
    strict
      ? STRICT_BOUNDARY_MARGIN_PX
      : -EPSILON;

  const left =
    bounds.left + margin;

  const top =
    bounds.top + margin;

  const right =
    bounds.right - margin;

  const bottom =
    bounds.bottom - margin;

  if (
    right <= left ||
    bottom <= top
  ) {
    return null;
  }

  let start =
    0;

  let end =
    1;

  const deltaX =
    segment.endX -
    segment.startX;

  const deltaY =
    segment.endY -
    segment.startY;

  const constraints = [
    [-deltaX, segment.startX - left],
    [deltaX, right - segment.startX],
    [-deltaY, segment.startY - top],
    [deltaY, bottom - segment.startY]
  ];

  for (const [coefficient, distance] of constraints) {
    if (Math.abs(coefficient) <= EPSILON) {
      if (distance < 0) {
        return null;
      }

      continue;
    }

    const ratio =
      distance /
      coefficient;

    if (coefficient < 0) {
      start =
        Math.max(
          start,
          ratio
        );
    } else {
      end =
        Math.min(
          end,
          ratio
        );
    }

    if (start > end + EPSILON) {
      return null;
    }
  }

  return Object.freeze({
    start:
      clampUnit(start),
    end:
      clampUnit(end)
  });
}

function resolveEllipseSegmentInterval(
  segment,
  bounds,
  strict
) {
  const radiusX =
    bounds.width /
    2;

  const radiusY =
    bounds.height /
    2;

  if (
    radiusX <= EPSILON ||
    radiusY <= EPSILON
  ) {
    return null;
  }

  const centreX =
    bounds.left +
    radiusX;

  const centreY =
    bounds.top +
    radiusY;

  const startX =
    (segment.startX - centreX) /
    radiusX;

  const startY =
    (segment.startY - centreY) /
    radiusY;

  const deltaX =
    (segment.endX - segment.startX) /
    radiusX;

  const deltaY =
    (segment.endY - segment.startY) /
    radiusY;

  const threshold =
    strict
      ? 1 - EPSILON
      : 1 + EPSILON;

  const a =
    deltaX * deltaX +
    deltaY * deltaY;

  const b =
    2 *
    (
      startX * deltaX +
      startY * deltaY
    );

  const c =
    startX * startX +
    startY * startY -
    threshold;

  if (a <= EPSILON * EPSILON) {
    return c <= 0
      ? Object.freeze({
          start: 0,
          end: 1
        })
      : null;
  }

  const discriminant =
    b * b -
    4 * a * c;

  if (discriminant < 0) {
    return c <= 0
      ? Object.freeze({
          start: 0,
          end: 1
        })
      : null;
  }

  const root =
    Math.sqrt(
      Math.max(
        0,
        discriminant
      )
    );

  const first =
    (-b - root) /
    (2 * a);

  const second =
    (-b + root) /
    (2 * a);

  const start =
    Math.max(
      0,
      Math.min(first, second)
    );

  const end =
    Math.min(
      1,
      Math.max(first, second)
    );

  if (start > end + EPSILON) {
    return null;
  }

  return Object.freeze({
    start:
      clampUnit(start),
    end:
      clampUnit(end)
  });
}

function mergeIntervals(
  intervals
) {
  const sorted =
    intervals
      .filter(
        (interval) =>
          interval &&
          Number.isFinite(interval.start) &&
          Number.isFinite(interval.end) &&
          interval.end >= interval.start
      )
      .map(
        (interval) => ({
          start:
            clampUnit(interval.start),
          end:
            clampUnit(interval.end)
        })
      )
      .sort(
        (first, second) =>
          first.start -
          second.start
      );

  const merged = [];

  for (const interval of sorted) {
    const previous =
      merged[
        merged.length -
        1
      ];

    if (
      !previous ||
      interval.start >
        previous.end +
        EPSILON
    ) {
      merged.push({
        start:
          interval.start,
        end:
          interval.end
      });

      continue;
    }

    previous.end =
      Math.max(
        previous.end,
        interval.end
      );
  }

  return merged;
}

function intervalsCoverCompleteSegment(
  intervals
) {
  if (intervals.length === 0) {
    return false;
  }

  const first =
    intervals[0];

  return (
    first.start <= INTERVAL_EPSILON &&
    first.end >= 1 - INTERVAL_EPSILON
  );
}

function isPointStrictlyInsidePolygon(
  x,
  y,
  points
) {
  if (
    doesPointTouchPolygonBoundary(
      x,
      y,
      points
    )
  ) {
    return false;
  }

  return isPointInsidePolygon(
    x,
    y,
    points
  );
}

function isPointInsideOrOnPolygon(
  x,
  y,
  points
) {
  return (
    doesPointTouchPolygonBoundary(
      x,
      y,
      points
    ) ||
    isPointInsidePolygon(
      x,
      y,
      points
    )
  );
}

function isPointInsidePolygon(
  x,
  y,
  points
) {
  let inside =
    false;

  for (
    let index = 0,
      previousIndex =
        points.length -
        1;
    index < points.length;
    previousIndex = index++
  ) {
    const current =
      points[index];

    const previous =
      points[previousIndex];

    const intersects =
      (current.y > y) !==
        (previous.y > y) &&
      x <
        (previous.x - current.x) *
          (y - current.y) /
          (previous.y - current.y) +
        current.x;

    if (intersects) {
      inside =
        !inside;
    }
  }

  return inside;
}

function doesPointTouchPolygonBoundary(
  x,
  y,
  points
) {
  for (
    let index = 0;
    index < points.length;
    index += 1
  ) {
    const first =
      points[index];

    const second =
      points[
        (index + 1) %
        points.length
      ];

    if (
      distancePointToSegmentSquared(
        x,
        y,
        first.x,
        first.y,
        second.x,
        second.y
      ) <=
        EPSILON * EPSILON
    ) {
      return true;
    }
  }

  return false;
}

function doesSegmentTouchPolygonBoundary(
  segment,
  points
) {
  for (
    let index = 0;
    index < points.length;
    index += 1
  ) {
    const first =
      points[index];

    const second =
      points[
        (index + 1) %
        points.length
      ];

    if (
      segmentsIntersectOrTouch(
        segment.startX,
        segment.startY,
        segment.endX,
        segment.endY,
        first.x,
        first.y,
        second.x,
        second.y
      )
    ) {
      return true;
    }
  }

  return false;
}

function segmentsIntersectOrTouch(
  ax,
  ay,
  bx,
  by,
  cx,
  cy,
  dx,
  dy
) {
  const abc =
    orientation(
      ax,
      ay,
      bx,
      by,
      cx,
      cy
    );

  const abd =
    orientation(
      ax,
      ay,
      bx,
      by,
      dx,
      dy
    );

  const cda =
    orientation(
      cx,
      cy,
      dx,
      dy,
      ax,
      ay
    );

  const cdb =
    orientation(
      cx,
      cy,
      dx,
      dy,
      bx,
      by
    );

  if (
    abc * abd < 0 &&
    cda * cdb < 0
  ) {
    return true;
  }

  return (
    (
      Math.abs(abc) <= EPSILON &&
      pointWithinSegmentBounds(
        cx,
        cy,
        ax,
        ay,
        bx,
        by
      )
    ) ||
    (
      Math.abs(abd) <= EPSILON &&
      pointWithinSegmentBounds(
        dx,
        dy,
        ax,
        ay,
        bx,
        by
      )
    ) ||
    (
      Math.abs(cda) <= EPSILON &&
      pointWithinSegmentBounds(
        ax,
        ay,
        cx,
        cy,
        dx,
        dy
      )
    ) ||
    (
      Math.abs(cdb) <= EPSILON &&
      pointWithinSegmentBounds(
        bx,
        by,
        cx,
        cy,
        dx,
        dy
      )
    )
  );
}

function orientation(
  ax,
  ay,
  bx,
  by,
  px,
  py
) {
  return (
    bx - ax
  ) *
    (
      py - ay
    ) -
    (
      by - ay
    ) *
    (
      px - ax
    );
}

function pointWithinSegmentBounds(
  x,
  y,
  ax,
  ay,
  bx,
  by
) {
  return (
    x >= Math.min(ax, bx) - EPSILON &&
    x <= Math.max(ax, bx) + EPSILON &&
    y >= Math.min(ay, by) - EPSILON &&
    y <= Math.max(ay, by) + EPSILON
  );
}

function distancePointToSegmentSquared(
  x,
  y,
  ax,
  ay,
  bx,
  by
) {
  const deltaX =
    bx - ax;

  const deltaY =
    by - ay;

  const lengthSquared =
    deltaX * deltaX +
    deltaY * deltaY;

  if (lengthSquared <= EPSILON) {
    return (
      (x - ax) ** 2 +
      (y - ay) ** 2
    );
  }

  const ratio =
    Math.min(
      1,
      Math.max(
        0,
        (
          (x - ax) * deltaX +
          (y - ay) * deltaY
        ) /
          lengthSquared
      )
    );

  const nearestX =
    ax +
    deltaX * ratio;

  const nearestY =
    ay +
    deltaY * ratio;

  return (
    (x - nearestX) ** 2 +
    (y - nearestY) ** 2
  );
}

function normaliseSegment(
  startX,
  startY,
  endX,
  endY
) {
  const values = [
    Number(startX),
    Number(startY),
    Number(endX),
    Number(endY)
  ];

  if (!values.every(Number.isFinite)) {
    return null;
  }

  const [
    numericStartX,
    numericStartY,
    numericEndX,
    numericEndY
  ] = values;

  return Object.freeze({
    startX:
      numericStartX,
    startY:
      numericStartY,
    endX:
      numericEndX,
    endY:
      numericEndY,
    left:
      Math.min(
        numericStartX,
        numericEndX
      ),
    top:
      Math.min(
        numericStartY,
        numericEndY
      ),
    right:
      Math.max(
        numericStartX,
        numericEndX
      ),
    bottom:
      Math.max(
        numericStartY,
        numericEndY
      )
  });
}

function normaliseBoundsFromShape(
  shape
) {
  const directBounds =
    readShapeValue(
      shape,
      "bounds"
    );

  const fromBounds =
    normaliseBounds(
      directBounds
    );

  if (fromBounds) {
    return fromBounds;
  }

  return normaliseBounds({
    x:
      readShapeValue(
        shape,
        "x",
        "left"
      ),
    y:
      readShapeValue(
        shape,
        "y",
        "top"
      ),
    width:
      readShapeValue(
        shape,
        "width"
      ),
    height:
      readShapeValue(
        shape,
        "height"
      ),
    right:
      readShapeValue(
        shape,
        "right"
      ),
    bottom:
      readShapeValue(
        shape,
        "bottom"
      )
  });
}

function normaliseEllipseBounds(
  shape
) {
  const rectangularBounds =
    normaliseBoundsFromShape(
      shape
    );

  if (rectangularBounds) {
    return rectangularBounds;
  }

  const radiusX =
    finiteNumber(
      readShapeValue(
        shape,
        "radiusX",
        "rx",
        "radius"
      ),
      Number.NaN
    );

  const radiusY =
    finiteNumber(
      readShapeValue(
        shape,
        "radiusY",
        "ry",
        "radius"
      ),
      radiusX
    );

  const centreX =
    finiteNumber(
      readShapeValue(
        shape,
        "centreX",
        "centerX",
        "cx",
        "x"
      ),
      Number.NaN
    );

  const centreY =
    finiteNumber(
      readShapeValue(
        shape,
        "centreY",
        "centerY",
        "cy",
        "y"
      ),
      Number.NaN
    );

  return normaliseBounds({
    x:
      centreX - radiusX,
    y:
      centreY - radiusY,
    width:
      radiusX * 2,
    height:
      radiusY * 2
  });
}

function normalisePolygonPoints(
  shape
) {
  const source =
    readShapeValue(
      shape,
      "points"
    );

  if (!Array.isArray(source)) {
    return [];
  }

  const points = [];

  if (
    source.length > 0 &&
    source.every(
      (value) =>
        Number.isFinite(
          Number(value)
        )
    )
  ) {
    for (
      let index = 0;
      index + 1 < source.length;
      index += 2
    ) {
      points.push({
        x:
          Number(source[index]),
        y:
          Number(source[index + 1])
      });
    }
  } else {
    for (const value of source) {
      const x =
        Number(
          Array.isArray(value)
            ? value[0]
            : value?.x
        );

      const y =
        Number(
          Array.isArray(value)
            ? value[1]
            : value?.y
        );

      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        return [];
      }

      points.push({
        x,
        y
      });
    }
  }

  const originX =
    Number(
      readShapeValue(
        shape,
        "x"
      )
    );

  const originY =
    Number(
      readShapeValue(
        shape,
        "y"
      )
    );

  const width =
    Number(
      readShapeValue(
        shape,
        "width"
      )
    );

  const height =
    Number(
      readShapeValue(
        shape,
        "height"
      )
    );

  if (
    Number.isFinite(originX) &&
    Number.isFinite(originY) &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    points.every(
      (point) =>
        point.x >= -EPSILON &&
        point.x <= width + EPSILON &&
        point.y >= -EPSILON &&
        point.y <= height + EPSILON
    )
  ) {
    return points.map(
      (point) => ({
        x:
          point.x + originX,
        y:
          point.y + originY
      })
    );
  }

  return points;
}

function doBoundsOverlap(
  segment,
  value
) {
  const bounds =
    normaliseBounds(value);

  if (!bounds) {
    return true;
  }

  return (
    segment.right >= bounds.left &&
    segment.left <= bounds.right &&
    segment.bottom >= bounds.top &&
    segment.top <= bounds.bottom
  );
}

function normaliseBounds(
  value
) {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return null;
  }

  const left =
    finiteNumber(
      value.left ??
      value.x,
      Number.NaN
    );

  const top =
    finiteNumber(
      value.top ??
      value.y,
      Number.NaN
    );

  const right =
    finiteNumber(
      value.right,
      Number.isFinite(Number(value.width))
        ? left + Number(value.width)
        : Number.NaN
    );

  const bottom =
    finiteNumber(
      value.bottom,
      Number.isFinite(Number(value.height))
        ? top + Number(value.height)
        : Number.NaN
    );

  if (
    !Number.isFinite(left) ||
    !Number.isFinite(top) ||
    !Number.isFinite(right) ||
    !Number.isFinite(bottom) ||
    right <= left ||
    bottom <= top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    width:
      right - left,
    height:
      bottom - top
  });
}

function clampUnit(
  value
) {
  return Math.min(
    1,
    Math.max(
      0,
      value
    )
  );
}

function finiteNumber(
  value,
  fallback
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const number =
    Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
}

function isIndexCandidate(
  value
) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Array.isArray(value.regions) &&
    Array.isArray(value.matchingRegions)
  );
}
