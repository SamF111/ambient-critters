// Purpose: Merge occlusion rectangles and subtract them from visible Scene bounds.

import {
  normaliseRectangle
} from "./regionOcclusionMaskGeometry.js";

import {
  RECTANGLE_MERGE_TOLERANCE
} from "./regionOcclusionMaskConstants.js";

export function mergeAdjacentOcclusionRectangles(
  entries
) {
  const rectangles = [];
  const passthrough = [];

  for (
    const entry of Array.isArray(
      entries
    )
      ? entries
      : []
  ) {
    const rectangle =
      normaliseMergeableRectangleEntry(
        entry
      );

    if (rectangle) {
      rectangles.push(
        rectangle
      );
    } else {
      passthrough.push(
        entry
      );
    }
  }

  if (
    rectangles.length ===
      0
  ) {
    return passthrough;
  }

  const rowMerged =
    mergeRectangleRuns({
      rectangles,
      primaryStart:
        "x",
      primarySize:
        "width",
      secondaryStart:
        "y",
      secondarySize:
        "height"
    });

  const fullyMerged =
    mergeRectangleRuns({
      rectangles:
        rowMerged,
      primaryStart:
        "y",
      primarySize:
        "height",
      secondaryStart:
        "x",
      secondarySize:
        "width"
    });

  return [
    ...fullyMerged.map(
      createRectangleOcclusionEntry
    ),
    ...passthrough
  ];
}

function mergeRectangleRuns({
  rectangles,
  primaryStart,
  primarySize,
  secondaryStart,
  secondarySize
}) {
  const sorted =
    [
      ...rectangles
    ].sort(
      (
        first,
        second
      ) =>
        first[secondaryStart] -
          second[secondaryStart] ||
        first[secondarySize] -
          second[secondarySize] ||
        first[primaryStart] -
          second[primaryStart]
    );

  const merged = [];

  for (const rectangle of sorted) {
    const previous =
      merged[
        merged.length -
          1
      ];

    if (
      previous &&
      areNumbersClose(
        previous[secondaryStart],
        rectangle[secondaryStart]
      ) &&
      areNumbersClose(
        previous[secondarySize],
        rectangle[secondarySize]
      ) &&
      doIntervalsTouchOrOverlap(
        previous[primaryStart],
        previous[primaryStart] +
          previous[primarySize],
        rectangle[primaryStart],
        rectangle[primaryStart] +
          rectangle[primarySize]
      )
    ) {
      const start =
        Math.min(
          previous[primaryStart],
          rectangle[primaryStart]
        );

      const end =
        Math.max(
          previous[primaryStart] +
            previous[primarySize],
          rectangle[primaryStart] +
            rectangle[primarySize]
        );

      previous[primaryStart] =
        start;

      previous[primarySize] =
        end -
        start;

      continue;
    }

    merged.push({
      ...rectangle
    });
  }

  return merged;
}

function normaliseMergeableRectangleEntry(
  entry
) {
  if (
    entry?.shape?.type !==
      "rectangle"
  ) {
    return null;
  }

  const bounds =
    normaliseRectangle(
      entry.bounds ??
      entry.shape
    );

  if (!bounds) {
    return null;
  }

  return {
    x:
      bounds.x,
    y:
      bounds.y,
    width:
      bounds.width,
    height:
      bounds.height
  };
}

function createRectangleOcclusionEntry(
  rectangle
) {
  const shape =
    Object.freeze({
      type:
        "rectangle",
      x:
        rectangle.x,
      y:
        rectangle.y,
      width:
        rectangle.width,
      height:
        rectangle.height
    });

  return Object.freeze({
    shape,
    bounds:
      shape
  });
}

function areNumbersClose(
  first,
  second
) {
  return Math.abs(
    first -
      second
  ) <=
    RECTANGLE_MERGE_TOLERANCE;
}

function doIntervalsTouchOrOverlap(
  firstStart,
  firstEnd,
  secondStart,
  secondEnd
) {
  return secondStart <=
    firstEnd +
      RECTANGLE_MERGE_TOLERANCE &&
    secondEnd >=
      firstStart -
        RECTANGLE_MERGE_TOLERANCE;
}

export function subtractOcclusionRectanglesFromVisibleBounds({
  visibleBounds,
  shapes
}) {
  let visibleRectangles =
    [
      visibleBounds
    ];

  for (const shape of shapes) {
    const occlusionRectangle =
      normaliseRectangle(
        shape
      );

    if (!occlusionRectangle) {
      continue;
    }

    visibleRectangles =
      visibleRectangles.flatMap(
        (
          visibleRectangle
        ) =>
          subtractRectangle(
            visibleRectangle,
            occlusionRectangle
          )
      );
  }

  return visibleRectangles;
}

function subtractRectangle(
  visibleRectangle,
  occlusionRectangle
) {
  const intersection =
    intersectRectangles(
      visibleRectangle,
      occlusionRectangle
    );

  if (!intersection) {
    return [
      visibleRectangle
    ];
  }

  const visibleRight =
    visibleRectangle.x +
    visibleRectangle.width;

  const visibleBottom =
    visibleRectangle.y +
    visibleRectangle.height;

  const intersectionRight =
    intersection.x +
    intersection.width;

  const intersectionBottom =
    intersection.y +
    intersection.height;

  return [
    normaliseRectangle({
      x:
        visibleRectangle.x,
      y:
        visibleRectangle.y,
      width:
        visibleRectangle.width,
      height:
        intersection.y -
        visibleRectangle.y
    }),
    normaliseRectangle({
      x:
        visibleRectangle.x,
      y:
        intersectionBottom,
      width:
        visibleRectangle.width,
      height:
        visibleBottom -
        intersectionBottom
    }),
    normaliseRectangle({
      x:
        visibleRectangle.x,
      y:
        intersection.y,
      width:
        intersection.x -
        visibleRectangle.x,
      height:
        intersection.height
    }),
    normaliseRectangle({
      x:
        intersectionRight,
      y:
        intersection.y,
      width:
        visibleRight -
        intersectionRight,
      height:
        intersection.height
    })
  ].filter(Boolean);
}

function intersectRectangles(
  first,
  second
) {
  const x =
    Math.max(
      first.x,
      second.x
    );

  const y =
    Math.max(
      first.y,
      second.y
    );

  const right =
    Math.min(
      first.x +
        first.width,
      second.x +
        second.width
    );

  const bottom =
    Math.min(
      first.y +
        first.height,
      second.y +
        second.height
    );

  return normaliseRectangle({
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
