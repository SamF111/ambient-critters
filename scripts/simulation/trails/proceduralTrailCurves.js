// scripts/simulation/trails/proceduralTrailCurves.js
// Purpose: Generate candidate Bezier control points and retry wall-safe, Region-safe curves cooperatively.

import {
  finishIterator
} from "../../util/finishIterator.js";

import {
  sampleCubicBezier,
  buildEcologicalTrail
} from "./proceduralTrailGeometry.js";

import {
  areTrailControlPointsValidForWalls,
  areTrailSamplesValidForWalls
} from "./proceduralTrailWalls.js";

import {
  areTrailSamplesValidForRegion,
  sampleAllowedTrailRegionPoint,
  sampleDistinctAllowedTrailRegionPoint,
  shouldUseRegionBoundTrailEndpoints
} from "./proceduralTrailRegionSampling.js";

import {
  createProceduralTrailEndpointPoint,
  resolveTrailEndpointPlacementForPoint
} from "./proceduralTrailEndpoints.js";

import {
  clampPointToBounds,
  randomUnit,
  randomBetween,
  resolveIntegerAtLeast,
  interpolate,
  clamp
} from "./proceduralTrailValues.js";

import {
  DEFAULT_MAXIMUM_TRAIL_ATTEMPTS,
  MINIMUM_TRAIL_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Create one smooth procedural trail crossing the supplied bounds.
 *
 * Horizontal and vertical routes are selected randomly. Cubic Bézier control
 * points receive bounded perpendicular variation so routes appear organic
 * without producing extreme loops or leaving the supplied rectangle.
 *
 * @param {object} options - Trail generation options.
 * @returns {object|null} Generated trail.
 */
function createProceduralTrail({
  id,
  bounds,
  marginPx,
  curveVariationPx,
  sampleCount,
  randomSource,
  wallSegments = [],
  regionConstraint = null,
  offSceneEndpointContext = null,
  trailEcologyOptions = null
}) {
  const reverse =
    randomUnit(
      randomSource
    ) < 0.5;

  const innerLeft =
    bounds.left +
    marginPx;

  const innerRight =
    bounds.right -
    marginPx;

  const innerTop =
    bounds.top +
    marginPx;

  const innerBottom =
    bounds.bottom -
    marginPx;

  let start;
  let controlOne;
  let controlTwo;
  let end;

  const regionControlPoints =
    createRegionBoundProceduralTrailControlPoints({
      bounds,
      curveVariationPx,
      randomSource,
      regionConstraint
    });

  if (regionControlPoints) {
    start =
      regionControlPoints.start;

    controlOne =
      regionControlPoints.controlOne;

    controlTwo =
      regionControlPoints.controlTwo;

    end =
      regionControlPoints.end;
  } else if (
    shouldUseRegionBoundTrailEndpoints(
      regionConstraint
    )
  ) {
    return null;
  } else if (
    randomUnit(
      randomSource
    ) < 0.5
  ) {
    const startY =
      randomBetween(
        innerTop,
        innerBottom,
        randomSource
      );

    const endY =
      randomBetween(
        innerTop,
        innerBottom,
        randomSource
      );

    start =
      createProceduralTrailEndpointPoint({
        bounds,
        axis:
          "horizontal",
        side:
          "start",
        crossAxisValue:
          startY,
        fallbackX:
          innerLeft,
        fallbackY:
          startY,
        offSceneEndpointContext
      });

    end =
      createProceduralTrailEndpointPoint({
        bounds,
        axis:
          "horizontal",
        side:
          "end",
        crossAxisValue:
          endY,
        fallbackX:
          innerRight,
        fallbackY:
          endY,
        offSceneEndpointContext
      });

    controlOne = {
      x:
        interpolate(
          innerLeft,
          innerRight,
          1 / 3
        ),

      y:
        clamp(
          interpolate(
            startY,
            endY,
            1 / 3
          ) +
          randomBetween(
            -curveVariationPx,
            curveVariationPx,
            randomSource
          ),
          innerTop,
          innerBottom
        )
    };

    controlTwo = {
      x:
        interpolate(
          innerLeft,
          innerRight,
          2 / 3
        ),

      y:
        clamp(
          interpolate(
            startY,
            endY,
            2 / 3
          ) +
          randomBetween(
            -curveVariationPx,
            curveVariationPx,
            randomSource
          ),
          innerTop,
          innerBottom
        )
    };
  } else {
    const startX =
      randomBetween(
        innerLeft,
        innerRight,
        randomSource
      );

    const endX =
      randomBetween(
        innerLeft,
        innerRight,
        randomSource
      );

    start =
      createProceduralTrailEndpointPoint({
        bounds,
        axis:
          "vertical",
        side:
          "start",
        crossAxisValue:
          startX,
        fallbackX:
          startX,
        fallbackY:
          innerTop,
        offSceneEndpointContext
      });

    end =
      createProceduralTrailEndpointPoint({
        bounds,
        axis:
          "vertical",
        side:
          "end",
        crossAxisValue:
          endX,
        fallbackX:
          endX,
        fallbackY:
          innerBottom,
        offSceneEndpointContext
      });

    controlOne = {
      x:
        clamp(
          interpolate(
            startX,
            endX,
            1 / 3
          ) +
          randomBetween(
            -curveVariationPx,
            curveVariationPx,
            randomSource
          ),
          innerLeft,
          innerRight
        ),

      y:
        interpolate(
          innerTop,
          innerBottom,
          1 / 3
        )
    };

    controlTwo = {
      x:
        clamp(
          interpolate(
            startX,
            endX,
            2 / 3
          ) +
          randomBetween(
            -curveVariationPx,
            curveVariationPx,
            randomSource
          ),
          innerLeft,
          innerRight
        ),

      y:
        interpolate(
          innerTop,
          innerBottom,
          2 / 3
        )
    };
  }

  if (reverse) {
    [
      start,
      end
    ] = [
      end,
      start
    ];

    [
      controlOne,
      controlTwo
    ] = [
      controlTwo,
      controlOne
    ];
  }

  if (
    !areTrailControlPointsValidForWalls(
      [
        start,
        controlOne,
        controlTwo,
        end
      ],
      wallSegments
    )
  ) {
    return null;
  }

  const points =
    sampleCubicBezier({
      start,
      controlOne,
      controlTwo,
      end,
      sampleCount
    });

  if (
    !areTrailSamplesValidForWalls(
      points,
      wallSegments
    )
  ) {
    return null;
  }

  if (
    !areTrailSamplesValidForRegion(
      points,
      regionConstraint
    )
  ) {
    return null;
  }

  return buildEcologicalTrail({
    id,
    points,
    trailEcologyOptions,
    sourceEndpointPlacement:
      resolveTrailEndpointPlacementForPoint(
        start,
        bounds
      ),
    sinkEndpointPlacement:
      resolveTrailEndpointPlacementForPoint(
        end,
        bounds
      )
  });
}

/**
 * Create control points for a trail fully seeded from allowed Region habitat.
 *
 * @param {object} options - Region-aware control-point options.
 * @returns {object|null} Control points or null when sampling failed.
 */
function createRegionBoundProceduralTrailControlPoints({
  bounds,
  curveVariationPx,
  randomSource,
  regionConstraint
}) {
  if (
    !shouldUseRegionBoundTrailEndpoints(
      regionConstraint
    )
  ) {
    return null;
  }

  const start =
    sampleAllowedTrailRegionPoint({
      bounds,
      randomSource,
      regionConstraint
    });

  if (!start) {
    return null;
  }

  const end =
    sampleDistinctAllowedTrailRegionPoint({
      bounds,
      randomSource,
      regionConstraint,
      start
    });

  if (!end) {
    return null;
  }

  const deltaX =
    end.x -
    start.x;

  const deltaY =
    end.y -
    start.y;

  const distance =
    Math.hypot(
      deltaX,
      deltaY
    );

  if (
    !Number.isFinite(
      distance
    ) ||
    distance <
      MINIMUM_TRAIL_LENGTH_PX
  ) {
    return null;
  }

  const normalX =
    -deltaY /
    distance;

  const normalY =
    deltaX /
    distance;

  const firstVariation =
    randomBetween(
      -curveVariationPx,
      curveVariationPx,
      randomSource
    );

  const secondVariation =
    randomBetween(
      -curveVariationPx,
      curveVariationPx,
      randomSource
    );

  return {
    start,

    controlOne:
      clampPointToBounds(
        {
          x:
            interpolate(
              start.x,
              end.x,
              1 / 3
            ) +
            normalX *
              firstVariation,

          y:
            interpolate(
              start.y,
              end.y,
              1 / 3
            ) +
            normalY *
              firstVariation
        },
        bounds
      ),

    controlTwo:
      clampPointToBounds(
        {
          x:
            interpolate(
              start.x,
              end.x,
              2 / 3
            ) +
            normalX *
              secondVariation,

          y:
            interpolate(
              start.y,
              end.y,
              2 / 3
            ) +
            normalY *
              secondVariation
        },
        bounds
      ),

    end
  };
}

/**
 * Retry procedural trail generation until a valid wall-safe candidate exists.
 *
 * A trail is discarded when every attempt crosses a blocking wall or produces
 * invalid samples. Consumers already treat a low or empty trail list as a
 * reason to keep using ordinary wandering behaviour.
 *
 * @param {object} options - Trail generation options.
 * @returns {object|null} Generated trail or null.
 */
export function createValidProceduralTrail(options) {
  return finishIterator(createValidProceduralTrailSteps(options));
}

export function* createValidProceduralTrailSteps(
  options
) {
  const maximumTrailAttempts =
    resolveIntegerAtLeast(
      options.maximumTrailAttempts,
      1,
      DEFAULT_MAXIMUM_TRAIL_ATTEMPTS
    );

  for (
    let attempt = 0;
    attempt < maximumTrailAttempts;
    attempt += 1
  ) {
    const trail =
      createProceduralTrail(
        options
      );

    if (
      trail &&
      trail.totalLengthPx >=
        MINIMUM_TRAIL_LENGTH_PX
    ) {
      return trail;
    }
    yield;
  }

  return null;
}
