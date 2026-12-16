// scripts/foundry/regionContainmentCompatibility.js

import {
  firstFiniteNumber,
  firstFinitePositiveNumber
} from "./compatibilityNumbers.js";

import {
  readObjectPropertySafely
} from "./documentPropertyAccess.js";

import {
  iterateCollectionValues,
  normaliseOptionalString,
  readDocumentField,
  resolveDocumentLike,
  safeToObject
} from "./levelSupportCompatibility.js";

/**
 * Resolve shape records from one resolved Region document.
 *
 * The returned records are plain immutable objects. They are intentionally
 * tolerant of native Region shape documents, serialised shape data, PIXI-like
 * shapes, and reduced test objects.
 *
 * @param {object|null} regionDocument - Region document-like object.
 * @returns {readonly Readonly<object>[]} Plain shape records.
 */
export function resolveRegionShapeRecords(
  regionDocument
) {
  if (!regionDocument) {
    return Object.freeze([]);
  }

  const rawShapes = [];

  for (
    const source of
    createRegionShapeDocumentSources(
      regionDocument
    )
  ) {
    for (
      const shape of
      iterateCollectionValues(
        readObjectPropertySafely(
          source,
          "shapes"
        )
      )
    ) {
      if (shape) {
        rawShapes.push(
          shape
        );
      }
    }
  }

  if (
    rawShapes.length ===
      0
  ) {
    const fallbackBounds =
      resolveRegionBounds(
        regionDocument
      );

    if (fallbackBounds) {
      rawShapes.push(
        Object.freeze({
          type:
            "rectangle",
          x:
            fallbackBounds.x,
          y:
            fallbackBounds.y,
          width:
            fallbackBounds.width,
          height:
            fallbackBounds.height,
          source:
            "bounds"
        })
      );
    }
  }

  return Object.freeze(
    rawShapes
      .map(
        normaliseRegionShapeRecord
      )
      .filter(Boolean)
  );
}

/**
 * Test whether one world-space point is inside a resolved Region document.
 *
 * Native Region APIs are attempted first. Shape and bounds fallbacks keep this
 * usable in v13/v14 test worlds where Region internals vary or are serialised.
 *
 * Foundry's client Region placeable exposes the authoritative
 * Region#testPoint(point, elevation) API. The optional elevation allows Region
 * holes and elevation ranges to be handled by Foundry rather than by Ambient
 * Critters' fallback geometry parser.
 *
 * @param {object|null} regionDocument - Region document-like object.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @param {object|number|null} [options=null] - Optional elevation or options.
 * @param {number} [options.elevation] - Point elevation for native Region tests.
 * @param {object} [options.elevationBand] - Elevation band fallback.
 * @returns {boolean} True when the point is inside the Region.
 */
export function isPointInsideResolvedRegionDocument(
  regionDocument,
  x,
  y,
  options = null
) {
  const point =
    normalisePointCoordinates(
      x,
      y
    );

  if (
    !regionDocument ||
    !point
  ) {
    return false;
  }

  const elevation =
    normaliseRegionContainmentElevation(
      options
    );

  const nativeResult =
    testRegionNativeContainment(
      regionDocument,
      point.x,
      point.y,
      elevation
    );

  if (
    nativeResult !==
      null
  ) {
    return nativeResult;
  }

  for (
    const shape of
    resolveRegionShapeRecords(
      regionDocument
    )
  ) {
    if (
      isPointInsideRegionShape(
        shape,
        point.x,
        point.y
      )
    ) {
      return true;
    }
  }

  const bounds =
    resolveRegionBounds(
      regionDocument
    );

  return bounds
    ? isPointInsideRectangleBounds(
        point.x,
        point.y,
        bounds
      )
    : false;
}
/**
 * Create read sources for Region shape records without touching the deprecated
 * Region placeable `shapes` accessor.
 *
 * Foundry v13 deprecates Region#shapes in favour of RegionDocument#shapes, and
 * reading the placeable getter emits a compatibility warning. Shape records are
 * only needed for diagnostics and fallback containment. Native point tests use
 * the Region placeable directly through testRegionNativeContainment().
 *
 * @param {object} regionDocument - Region document-like object.
 * @returns {object[]} Candidate document/source records that may own shapes.
 */
function createRegionShapeDocumentSources(
  regionDocument
) {
  const sources =
    [
      regionDocument,
      regionDocument._source,
      regionDocument.source,
      regionDocument.data,
      regionDocument.system
    ];

  const serialised =
    safeToObject(
      regionDocument
    );

  if (serialised) {
    sources.push(
      serialised
    );
  }

  return sources.filter(Boolean);
}

/**
 * Normalise a Region shape record into a plain shape object.
 *
 * @param {unknown} value - Candidate shape.
 * @returns {Readonly<object>|null} Plain shape or null.
 */
function normaliseRegionShapeRecord(
  value
) {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return null;
  }

  const source =
    resolveDocumentLike(
      value
    ) ??
    value;

  const type =
    normaliseRegionShapeType(
      readDocumentField(
        source,
        [
          "type",
          "shapeType",
          "kind"
        ]
      )
    );

  const points =
    normaliseRegionPolygonPoints(
      readDocumentField(
        source,
        [
          "points",
          "vertices"
        ]
      ) ??
      readDocumentField(
        source?.polygon,
        [
          "points",
          "vertices"
        ]
      )
    );

  const bounds =
    resolveRegionBounds(
      source
    );

  const x =
    firstFiniteNumber(
      readDocumentField(
        source,
        [
          "x"
        ]
      ),
      bounds?.x
    );

  const y =
    firstFiniteNumber(
      readDocumentField(
        source,
        [
          "y"
        ]
      ),
      bounds?.y
    );

  const width =
    firstFinitePositiveNumber(
      readDocumentField(
        source,
        [
          "width",
          "w"
        ]
      ),
      bounds?.width
    );

  const height =
    firstFinitePositiveNumber(
      readDocumentField(
        source,
        [
          "height",
          "h"
        ]
      ),
      bounds?.height
    );

  const radius =
    firstFinitePositiveNumber(
      readDocumentField(
        source,
        [
          "radius",
          "r"
        ]
      )
    );

  return Object.freeze({
    source,
    type:
      type ??
      inferRegionShapeType({
        points,
        radius,
        width,
        height
      }),
    x:
      x ??
      0,
    y:
      y ??
      0,
    width:
      width ??
      (
        radius !== null
          ? radius *
            2
          : 0
      ),
    height:
      height ??
      (
        radius !== null
          ? radius *
            2
          : 0
      ),
    radius:
      radius ??
      null,
    points:
      Object.freeze(
        points
      ),
    bounds:
      bounds ??
      null
  });
}

/**
 * Normalise a Region shape type.
 *
 * @param {unknown} value - Candidate shape type.
 * @returns {string|null} Shape type or null.
 */
function normaliseRegionShapeType(
  value
) {
  const text =
    normaliseOptionalString(
      value
    )?.toLowerCase() ??
    null;

  if (!text) {
    return null;
  }

  if (
    text.includes(
      "rect"
    )
  ) {
    return "rectangle";
  }

  if (
    text.includes(
      "ellipse"
    ) ||
    text.includes(
      "circle"
    )
  ) {
    return "ellipse";
  }

  if (
    text.includes(
      "poly"
    )
  ) {
    return "polygon";
  }

  return text;
}

/**
 * Infer a simple shape type from available fields.
 *
 * @param {object} options - Shape values.
 * @returns {string} Inferred shape type.
 */
function inferRegionShapeType({
  points,
  radius,
  width,
  height
}) {
  if (
    Array.isArray(
      points
    ) &&
    points.length >=
      3
  ) {
    return "polygon";
  }

  if (radius !== null) {
    return "ellipse";
  }

  if (
    width !== null &&
    height !== null
  ) {
    return "rectangle";
  }

  return "unknown";
}

/**
 * Resolve Region/document bounds into a simple rectangle.
 *
 * @param {object|null} value - Candidate shape or Region.
 * @returns {{x:number,y:number,width:number,height:number,right:number,bottom:number}|null} Bounds.
 */
function resolveRegionBounds(
  value
) {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return null;
  }

  const bounds =
    readDocumentField(
      value,
      [
        "bounds"
      ]
    ) ??
    readDocumentField(
      value?.object,
      [
        "bounds"
      ]
    ) ??
    readDocumentField(
      value?.region,
      [
        "bounds"
      ]
    );

  const x =
    firstFiniteNumber(
      bounds?.x,
      bounds?.left,
      readDocumentField(
        value,
        [
          "x"
        ]
      )
    );

  const y =
    firstFiniteNumber(
      bounds?.y,
      bounds?.top,
      readDocumentField(
        value,
        [
          "y"
        ]
      )
    );

  const width =
    firstFinitePositiveNumber(
      bounds?.width,
      readDocumentField(
        value,
        [
          "width",
          "w"
        ]
      ),
      (
        Number.isFinite(
          Number(
            bounds?.right
          )
        ) &&
        Number.isFinite(
          Number(
            bounds?.left
          )
        )
          ? Number(
              bounds.right
            ) -
            Number(
              bounds.left
            )
          : null
      )
    );

  const height =
    firstFinitePositiveNumber(
      bounds?.height,
      readDocumentField(
        value,
        [
          "height",
          "h"
        ]
      ),
      (
        Number.isFinite(
          Number(
            bounds?.bottom
          )
        ) &&
        Number.isFinite(
          Number(
            bounds?.top
          )
        )
          ? Number(
              bounds.bottom
            ) -
            Number(
              bounds.top
            )
          : null
      )
    );

  if (
    x === null ||
    y === null ||
    width === null ||
    height === null
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y,
    width,
    height,
    right:
      x +
      width,
    bottom:
      y +
      height
  });
}

/**
 * Test native Region containment helpers when available.
 *
 * Foundry v13 exposes the authoritative point-in-Region answer through
 * RegionDocument#testPoint(). Some candidate receivers and argument shapes may
 * return false even when another official shape returns true for the same world
 * point. A false result is therefore treated as an answered miss, not as a
 * reason to stop probing every remaining official call shape. True wins over
 * false; false is returned only when at least one native helper answered and no
 * native helper accepted the point.
 *
 * @param {object} regionDocument - Region document-like object.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {number|null} elevation - Optional point elevation.
 * @returns {boolean|null} Result or null when no helper answered.
 */
function testRegionNativeContainment(
  regionDocument,
  x,
  y,
  elevation = null
) {
  const documentCandidates =
    deduplicateObjects([
      regionDocument?.document,
      regionDocument
    ]).filter(
      (
        candidate
      ) =>
        !isRegionPlaceableCandidate(
          candidate
        )
    );

  const fallbackCandidates =
    deduplicateObjects([
      regionDocument,
      regionDocument?.object,
      regionDocument?._object,
      regionDocument?.region
    ]);

  const pointCandidates =
    createRegionTestPointCandidates(
      x,
      y,
      elevation
    );

  let sawFalseResult =
    false;

  /**
   * Foundry v13+ deprecates Region placeable #testPoint in favour of
   * RegionDocument#testPoint. Only document candidates are called here. If the
   * document helper is unavailable, the shape and non-testPoint fallbacks below
   * can still answer without emitting the v14 compatibility warning.
   */
  for (
    const candidate of
    documentCandidates
  ) {
    const testPoint =
      candidate?.testPoint;

    if (
      typeof testPoint !==
        "function"
    ) {
      continue;
    }

    const result =
      callRegionTestPointCandidates({
        owner:
          candidate,
        method:
          testPoint,
        pointCandidates,
        x,
        y,
        elevation
      });

    if (
      result === true
    ) {
      return true;
    }

    if (
      result === false
    ) {
      sawFalseResult =
        true;
    }
  }

  for (
    const candidate of
    fallbackCandidates
  ) {
    for (
      const methodName of
      [
        "containsPoint",
        "contains"
      ]
    ) {
      const method =
        candidate?.[
          methodName
        ];

      if (
        typeof method !==
          "function"
      ) {
        continue;
      }

      const result =
        callPointContainmentMethodCandidates({
          owner:
            candidate,
          method,
          pointCandidates,
          x,
          y
        });

      if (
        result === true
      ) {
        return true;
      }

      if (
        result === false
      ) {
        sawFalseResult =
          true;
      }
    }
  }

  return sawFalseResult
    ? false
    : null;
}

/**
 * Determine whether one candidate is a Region placeable rather than a
 * RegionDocument. Foundry v13+ still exposes Region#testPoint for backwards
 * compatibility, but calling it emits a compatibility warning in v14 and will
 * stop working in v15.
 *
 * @param {unknown} value - Candidate Region receiver.
 * @returns {boolean} True when the value looks like a Region placeable.
 */
function isRegionPlaceableCandidate(
  value
) {
  return Boolean(
    value &&
      typeof value ===
        "object" &&
      value.document &&
      typeof value.document ===
        "object" &&
      value.document !==
        value
  );
}

/**
 * Normalise the optional elevation passed into native Region containment tests.
 *
 * @param {object|number|null} value - Elevation or options object.
 * @returns {number|null} Finite point elevation or null.
 */
function normaliseRegionContainmentElevation(
  value
) {
  if (
    typeof value ===
      "number" ||
    typeof value ===
      "string"
  ) {
    return firstFiniteNumber(
      value
    );
  }

  if (
    !value ||
    typeof value !== "object"
  ) {
    return null;
  }

  const directElevation =
    firstFiniteNumber(
      value.elevation,
      value.pointElevation,
      value.z
    );

  if (
    directElevation !==
      null
  ) {
    return directElevation;
  }

  const elevationBand =
    value.elevationBand ??
    value.populationLevel?.elevationBand ??
    value.level?.elevationBand;

  const bottom =
    firstFiniteNumber(
      elevationBand?.bottom,
      elevationBand?.minimum,
      elevationBand?.min
    );

  const top =
    firstFiniteNumber(
      elevationBand?.top,
      elevationBand?.maximum,
      elevationBand?.max
    );

  if (
    bottom === null &&
    top === null
  ) {
    return null;
  }

  if (
    bottom !== null &&
    top !== null
  ) {
    return (bottom + top) /
      2;
  }

  return bottom ??
    top;
}

/**
 * Create point values accepted by Foundry Region and PIXI containment APIs.
 *
 * RegionDocument#testPoint accepts a point with an optional elevation. The
 * elevation is placed directly on point candidates as well as passed as a
 * second argument so v13/v14-compatible call shapes are both covered.
 *
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {number|null} elevation - Optional point elevation.
 * @returns {object[]} Unique point candidates.
 */
function createRegionTestPointCandidates(
  x,
  y,
  elevation = null
) {
  const candidates =
    [];

  const Point =
    globalThis.PIXI?.Point;

  if (
    typeof Point ===
      "function"
  ) {
    try {
      const pixiPoint =
        new Point(
          x,
          y
        );

      if (
        elevation !== null
      ) {
        pixiPoint.elevation =
          elevation;
      }

      candidates.push(
        pixiPoint
      );
    } catch (_error) {
      // Fall through to the plain point object below.
    }
  }

  candidates.push(
    elevation !== null
      ? {
          x,
          y,
          elevation
        }
      : {
          x,
          y
        }
  );

  return deduplicateObjects(
    candidates
  );
}

/**
 * Call Foundry Region#testPoint using supported argument shapes.
 *
 * @param {object} options - Call options.
 * @returns {boolean|null} Boolean result or null.
 */
function callRegionTestPointCandidates({
  owner,
  method,
  pointCandidates,
  x,
  y,
  elevation
}) {
  const argumentSets =
    [];

  for (
    const point of
    pointCandidates
  ) {
    if (
      elevation !== null
    ) {
      argumentSets.push([
        point,
        elevation
      ]);
    }

    argumentSets.push([
      point
    ]);
  }

  if (
    elevation !== null
  ) {
    argumentSets.push([
      x,
      y,
      elevation
    ]);
  }

  argumentSets.push([
    x,
    y
  ]);

  return callBooleanMethodCandidates({
    owner,
    method,
    argumentSets
  });
}

/**
 * Call PIXI-style point containment helpers using supported argument shapes.
 *
 * @param {object} options - Call options.
 * @returns {boolean|null} Boolean result or null.
 */
function callPointContainmentMethodCandidates({
  owner,
  method,
  pointCandidates,
  x,
  y
}) {
  const argumentSets =
    [];

  for (
    const point of
    pointCandidates
  ) {
    argumentSets.push([
      point
    ]);
  }

  argumentSets.push([
    x,
    y
  ]);

  return callBooleanMethodCandidates({
    owner,
    method,
    argumentSets
  });
}

/**
 * Call a method with several argument sets and prefer any true answer.
 *
 * Some Foundry Region point-test call shapes can return false while another
 * official call shape returns true for the same point. This helper therefore
 * evaluates every supported argument set. It returns true immediately, returns
 * false only when at least one call answered false and none answered true, and
 * returns null when no call produced a Boolean.
 *
 * @param {object} options - Call options.
 * @returns {boolean|null} Boolean result or null.
 */
function callBooleanMethodCandidates({
  owner,
  method,
  argumentSets
}) {
  let sawFalseResult =
    false;

  for (
    const args of
    argumentSets
  ) {
    try {
      const result =
        method.call(
          owner,
          ...args
        );

      if (
        result === true
      ) {
        return true;
      }

      if (
        result === false
      ) {
        sawFalseResult =
          true;
      }
    } catch (_error) {
      // Try the next supported Foundry/PIXI argument shape.
    }
  }

  return sawFalseResult
    ? false
    : null;
}

/**
 * Remove duplicate object references while ignoring nullish values.
 *
 * @param {unknown[]} values - Candidate objects.
 * @returns {object[]} Unique objects.
 */
function deduplicateObjects(
  values
) {
  const output =
    [];

  for (
    const value of
    values
  ) {
    if (
      !value ||
      typeof value !== "object" ||
      output.includes(
        value
      )
    ) {
      continue;
    }

    output.push(
      value
    );
  }

  return output;
}

/**
 * Test one normalised Region shape.
 *
 * @param {object} shape - Normalised shape record.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @returns {boolean} True when the point is inside the shape.
 */
function isPointInsideRegionShape(
  shape,
  x,
  y
) {
  const nativeResult =
    testNativeShapeContainment(
      shape.source,
      x,
      y
    );

  if (
    nativeResult !==
      null
  ) {
    return nativeResult;
  }

  switch (shape.type) {
    case "rectangle":
      return isPointInsideRectangleBounds(
        x,
        y,
        {
          x:
            shape.x,
          y:
            shape.y,
          width:
            shape.width,
          height:
            shape.height
        }
      );

    case "ellipse":
      return isPointInsideEllipseBounds(
        x,
        y,
        shape
      );

    case "polygon":
      return isPointInsidePolygon(
        x,
        y,
        shape.points
      );

    default:
      return shape.bounds
        ? isPointInsideRectangleBounds(
            x,
            y,
            shape.bounds
          )
        : false;
  }
}

/**
 * Test a native shape containment helper.
 *
 * @param {object|null} shape - Candidate native shape.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @returns {boolean|null} Result or null.
 */
function testNativeShapeContainment(
  shape,
  x,
  y
) {
  if (
    !shape ||
    typeof shape !== "object"
  ) {
    return null;
  }

  for (
    const methodName of
    [
      "contains",
      "containsPoint",
      "testPoint"
    ]
  ) {
    const method =
      shape[
        methodName
      ];

    if (
      typeof method !==
        "function"
    ) {
      continue;
    }

    try {
      const positionalResult =
        method.call(
          shape,
          x,
          y
        );

      if (
        typeof positionalResult ===
          "boolean"
      ) {
        return positionalResult;
      }
    } catch (_error) {
      // Some APIs take a point object.
    }

    try {
      const objectResult =
        method.call(
          shape,
          {
            x,
            y
          }
        );

      if (
        typeof objectResult ===
          "boolean"
      ) {
        return objectResult;
      }
    } catch (_error) {
      // Ignore and continue to fallbacks.
    }
  }

  return null;
}

/**
 * Test point against rectangle bounds.
 *
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {object} bounds - Bounds-like object.
 * @returns {boolean} True when inside.
 */
function isPointInsideRectangleBounds(
  x,
  y,
  bounds
) {
  const left =
    Number(
      bounds.x ??
      bounds.left
    );

  const top =
    Number(
      bounds.y ??
      bounds.top
    );

  const width =
    Number(
      bounds.width ??
      (
        Number(
          bounds.right
        ) -
        left
      )
    );

  const height =
    Number(
      bounds.height ??
      (
        Number(
          bounds.bottom
        ) -
        top
      )
    );

  if (
    ![
      left,
      top,
      width,
      height
    ].every(
      Number.isFinite
    ) ||
    width <=
      0 ||
    height <=
      0
  ) {
    return false;
  }

  return x >=
    left &&
    x <=
      left +
      width &&
    y >=
      top &&
    y <=
      top +
      height;
}

/**
 * Test point against ellipse bounds.
 *
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {object} shape - Shape record.
 * @returns {boolean} True when inside.
 */
function isPointInsideEllipseBounds(
  x,
  y,
  shape
) {
  const radius =
    shape.radius;

  const width =
    radius !== null
      ? radius *
        2
      : Number(
          shape.width
        );

  const height =
    radius !== null
      ? radius *
        2
      : Number(
          shape.height
        );

  if (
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
    return false;
  }

  const centreX =
    Number(
      shape.x
    ) +
    width /
      2;

  const centreY =
    Number(
      shape.y
    ) +
    height /
      2;

  const radiusX =
    width /
    2;

  const radiusY =
    height /
    2;

  return (
    ((x - centreX) *
      (x - centreX)) /
      (radiusX *
        radiusX) +
    ((y - centreY) *
      (y - centreY)) /
      (radiusY *
        radiusY)
  ) <=
    1;
}

/**
 * Convert polygon coordinate shapes into an array of points.
 *
 * @param {unknown} value - Candidate points.
 * @returns {{x:number,y:number}[]} Plain points.
 */
function normaliseRegionPolygonPoints(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return [];
  }

  const rawPoints =
    Array.isArray(
      value
    )
      ? value
      : iterateCollectionValues(
          value
        );

  if (
    rawPoints.every(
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
      rawPoints.length;
      index +=
        2
    ) {
      points.push({
        x:
          Number(
            rawPoints[
              index
            ]
          ),
        y:
          Number(
            rawPoints[
              index +
                1
            ]
          )
      });
    }

    return points;
  }

  return rawPoints
    .map(
      (
        point
      ) => {
        if (
          Array.isArray(
            point
          ) &&
          point.length >=
            2
        ) {
          return {
            x:
              Number(
                point[0]
              ),
            y:
              Number(
                point[1]
              )
          };
        }

        return {
          x:
            Number(
              point?.x
            ),
          y:
            Number(
              point?.y
            )
        };
      }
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

/**
 * Test point in polygon using ray casting.
 *
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {{x:number,y:number}[]} points - Polygon points.
 * @returns {boolean} True when inside.
 */
function isPointInsidePolygon(
  x,
  y,
  points
) {
  if (
    !Array.isArray(
      points
    ) ||
    points.length <
      3
  ) {
    return false;
  }

  let inside =
    false;

  for (
    let i = 0,
      j = points.length -
        1;
    i <
      points.length;
    j =
      i++
  ) {
    const xi =
      points[i].x;
    const yi =
      points[i].y;
    const xj =
      points[j].x;
    const yj =
      points[j].y;

    const intersects =
      yi > y !==
        yj > y &&
      x <
        ((xj - xi) *
          (y - yi)) /
          (yj - yi) +
          xi;

    if (intersects) {
      inside =
        !inside;
    }
  }

  return inside;
}

/**
 * Normalise finite point coordinates.
 *
 * @param {unknown} x - X coordinate.
 * @param {unknown} y - Y coordinate.
 * @returns {{x:number,y:number}|null} Point or null.
 */
function normalisePointCoordinates(
  x,
  y
) {
  const pointX =
    Number(
      x
    );

  const pointY =
    Number(
      y
    );

  if (
    !Number.isFinite(
      pointX
    ) ||
    !Number.isFinite(
      pointY
    )
  ) {
    return null;
  }

  return {
    x:
      pointX,
    y:
      pointY
  };
}
