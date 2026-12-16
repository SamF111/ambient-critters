// scripts/simulation/trails/proceduralTrailGeometry.js
// Purpose: Sample curves and build cumulative distances with ecological endpoint metadata.

import {
  DEFAULT_TRAIL_ECOLOGY_OPTIONS,
  TRAIL_ENDPOINT_KINDS,
  TRAIL_ENDPOINT_PLACEMENTS,
  createEcologicalTrail,
  createTrailEndpoint
} from "./trailEcology.js";

import {
  MINIMUM_SEGMENT_LENGTH_PX
} from "./proceduralTrailDefaults.js";

/**
 * Sample a cubic Bézier curve into world-space points.
 *
 * @param {object} options - Curve definition.
 * @returns {object[]} Sampled points.
 */
export function sampleCubicBezier({
  start,
  controlOne,
  controlTwo,
  end,
  sampleCount
}) {
  const points = [];

  for (
    let sampleIndex = 0;
    sampleIndex <=
      sampleCount;
    sampleIndex += 1
  ) {
    const progress =
      sampleIndex /
      sampleCount;

    const inverseProgress =
      1 -
      progress;

    const inverseSquared =
      inverseProgress *
      inverseProgress;

    const progressSquared =
      progress *
      progress;

    const x =
      inverseSquared *
        inverseProgress *
        start.x +
      3 *
        inverseSquared *
        progress *
        controlOne.x +
      3 *
        inverseProgress *
        progressSquared *
        controlTwo.x +
      progressSquared *
        progress *
        end.x;

    const y =
      inverseSquared *
        inverseProgress *
        start.y +
      3 *
        inverseSquared *
        progress *
        controlOne.y +
      3 *
        inverseProgress *
        progressSquared *
        controlTwo.y +
      progressSquared *
        progress *
        end.y;

    points.push({
      x,
      y
    });
  }

  return points;
}

/**
 * Build one trail and decorate it with generic ecological metadata.
 *
 * The raw geometric trail remains compatible with existing movement helpers.
 * Ecological metadata is additive and generic: no ant-specific assumptions are
 * made here.
 *
 * @param {object} options - Build options.
 * @param {string} options.id - Stable trail id.
 * @param {object[]} options.points - Sampled trail points.
 * @param {object|null} options.trailEcologyOptions - Ecology options.
 * @param {string} options.sourceEndpointPlacement - Source placement.
 * @param {string} options.sinkEndpointPlacement - Sink placement.
 * @returns {object|null} Completed ecological trail or null.
 */
export function buildEcologicalTrail({
  id,
  points,
  trailEcologyOptions = null,
  sourceEndpointPlacement = TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE,
  sinkEndpointPlacement = TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE
}) {
  const rawTrail =
    buildTrail(
      id,
      points
    );

  if (!rawTrail) {
    return null;
  }

  const firstPoint =
    rawTrail.points[0];

  const lastPoint =
    rawTrail.points[
      rawTrail.points.length -
        1
    ];

  const sourceEndpoint =
    createTrailEndpoint({
      kind:
        TRAIL_ENDPOINT_KINDS.SOURCE,
      x:
        firstPoint.x,
      y:
        firstPoint.y,
      placement:
        sourceEndpointPlacement,
      label:
        sourceEndpointPlacement ===
          TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE
          ? "Off-scene Source"
          : "Trail Source"
    });

  const sinkEndpoint =
    createTrailEndpoint({
      kind:
        TRAIL_ENDPOINT_KINDS.SINK,
      x:
        lastPoint.x,
      y:
        lastPoint.y,
      placement:
        sinkEndpointPlacement,
      label:
        sinkEndpointPlacement ===
          TRAIL_ENDPOINT_PLACEMENTS.OFF_SCENE
          ? "Off-scene Sink"
          : "Trail Sink"
    });

  const ecologicalTrail =
    createEcologicalTrail(
      {
        ...rawTrail,

        sourceEndpoint,

        sinkEndpoint,

        offSceneSource:
          sourceEndpoint?.offScene ===
            true,

        offSceneSink:
          sinkEndpoint?.offScene ===
            true
      },
      {
        options:
          trailEcologyOptions ??
          DEFAULT_TRAIL_ECOLOGY_OPTIONS,
        currentTime:
          Date.now()
      }
    );

  return ecologicalTrail;
}

/**
 * Build cumulative distance information for sampled trail points.
 *
 * Degenerate segments are removed. The resulting point and cumulative-length
 * arrays always have matching lengths.
 *
 * @param {string} id - Stable trail identifier.
 * @param {object[]} points - Sampled world-space points.
 * @returns {object|null} Completed trail definition.
 */
function buildTrail(
  id,
  points
) {
  if (
    typeof id !==
      "string" ||
    !Array.isArray(
      points
    ) ||
    points.length < 2
  ) {
    return null;
  }

  const filteredPoints = [];
  const cumulativeLengthsPx = [];

  let totalLengthPx = 0;

  for (
    const point of
    points
  ) {
    if (
      !point ||
      !Number.isFinite(
        point.x
      ) ||
      !Number.isFinite(
        point.y
      )
    ) {
      continue;
    }

    const previousPoint =
      filteredPoints[
        filteredPoints.length - 1
      ];

    if (previousPoint) {
      const segmentLengthPx =
        Math.hypot(
          point.x -
            previousPoint.x,
          point.y -
            previousPoint.y
        );

      if (
        segmentLengthPx <
        MINIMUM_SEGMENT_LENGTH_PX
      ) {
        continue;
      }

      totalLengthPx +=
        segmentLengthPx;
    }

    filteredPoints.push({
      x:
        point.x,

      y:
        point.y
    });

    cumulativeLengthsPx.push(
      totalLengthPx
    );
  }

  if (
    filteredPoints.length < 2
  ) {
    return null;
  }

  return {
    id,
    points:
      filteredPoints,
    cumulativeLengthsPx,
    totalLengthPx
  };
}
