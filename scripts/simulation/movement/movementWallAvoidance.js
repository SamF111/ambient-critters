// scripts/simulation/movement/movementWallAvoidance.js

/**
 * Resolve an aggregate steering vector away from nearby wall segments.
 *
 * This helper is deliberately pure geometry. Species remain responsible for
 * deciding whether wall avoidance is enabled, how strongly to steer, and which
 * diagnostics to expose.
 *
 * @param {object} options - Wall avoidance inputs.
 * @param {object} options.critter - Mutable critter-like position/heading.
 * @param {readonly object[]} options.wallSegments - Cached wall segments.
 * @param {number} options.radius - Influence radius in pixels.
 * @returns {Readonly<object>|null} Avoidance vector or null.
 */
export function resolveWallAvoidanceVector({
  critter,
  wallSegments,
  radius
}) {
  const avoidanceRadius =
    Number(
      radius
    );

  if (
    !Number.isFinite(
      avoidanceRadius
    ) ||
    avoidanceRadius <=
      0 ||
    !Array.isArray(
      wallSegments
    )
  ) {
    return null;
  }

  let vectorX =
    0;

  let vectorY =
    0;

  let totalWeight =
    0;

  let wallCount =
    0;

  let nearestDistancePx =
    Infinity;

  for (const wallSegment of wallSegments) {
    const contribution =
      resolveWallAvoidanceContribution({
        critter,
        wallSegment,
        radius:
          avoidanceRadius
      });

    if (!contribution) {
      continue;
    }

    vectorX +=
      contribution.x;

    vectorY +=
      contribution.y;

    totalWeight +=
      contribution.weight;

    wallCount +=
      1;

    nearestDistancePx =
      Math.min(
        nearestDistancePx,
        contribution.distance
      );
  }

  const magnitude =
    Math.hypot(
      vectorX,
      vectorY
    );

  if (
    magnitude <=
      0 ||
    totalWeight <=
      0
  ) {
    return null;
  }

  return Object.freeze({
    x:
      vectorX,
    y:
      vectorY,
    influence:
      clamp(
        totalWeight *
          avoidanceRadius,
        0,
        1
      ),
    wallCount,
    nearestDistancePx
  });
}

function resolveWallAvoidanceContribution({
  critter,
  wallSegment,
  radius
}) {
  const endpoints =
    normaliseWallSegmentEndpoints(
      wallSegment
    );

  if (!endpoints) {
    return null;
  }

  const closestPoint =
    closestPointOnSegment({
      x:
        critter?.x,
      y:
        critter?.y,
      startX:
        endpoints.x1,
      startY:
        endpoints.y1,
      endX:
        endpoints.x2,
      endY:
        endpoints.y2
    });

  if (!closestPoint) {
    return null;
  }

  const offsetX =
    Number(
      critter?.x
    ) -
    closestPoint.x;

  const offsetY =
    Number(
      critter?.y
    ) -
    closestPoint.y;

  const distance =
    Math.hypot(
      offsetX,
      offsetY
    );

  if (
    distance >
      radius
  ) {
    return null;
  }

  const direction =
    resolveWallAvoidanceDirection({
      critter,
      endpoints,
      offsetX,
      offsetY,
      distance
    });

  if (!direction) {
    return null;
  }

  const weight =
    1 /
      Math.max(
        distance,
        1
      ) -
    1 /
      radius;

  if (
    weight <=
      0
  ) {
    return null;
  }

  return Object.freeze({
    x:
      direction.x *
      weight,
    y:
      direction.y *
      weight,
    weight,
    distance
  });
}

function resolveWallAvoidanceDirection({
  critter,
  endpoints,
  offsetX,
  offsetY,
  distance
}) {
  if (
    distance >
      0.000001
  ) {
    return Object.freeze({
      x:
        offsetX /
        distance,
      y:
        offsetY /
        distance
    });
  }

  const wallX =
    endpoints.x2 -
    endpoints.x1;

  const wallY =
    endpoints.y2 -
    endpoints.y1;

  const wallLength =
    Math.hypot(
      wallX,
      wallY
    );

  if (
    wallLength <=
      0
  ) {
    return null;
  }

  const normalX =
    -wallY /
    wallLength;

  const normalY =
    wallX /
    wallLength;

  const headingX =
    Math.cos(
      Number(
        critter?.rotation
      )
    );

  const headingY =
    Math.sin(
      Number(
        critter?.rotation
      )
    );

  const sign =
    normalX *
      headingX +
    normalY *
      headingY >=
    0
      ? 1
      : -1;

  return Object.freeze({
    x:
      normalX *
      sign,
    y:
      normalY *
      sign
  });
}

function normaliseWallSegmentEndpoints(
  wallSegment
) {
  if (
    !wallSegment ||
    typeof wallSegment !==
      "object"
  ) {
    return null;
  }

  const x1 =
    firstFiniteNumber(
      wallSegment.x1,
      wallSegment.startX,
      wallSegment.a?.x,
      wallSegment.start?.x,
      wallSegment.from?.x
    );

  const y1 =
    firstFiniteNumber(
      wallSegment.y1,
      wallSegment.startY,
      wallSegment.a?.y,
      wallSegment.start?.y,
      wallSegment.from?.y
    );

  const x2 =
    firstFiniteNumber(
      wallSegment.x2,
      wallSegment.endX,
      wallSegment.b?.x,
      wallSegment.end?.x,
      wallSegment.to?.x
    );

  const y2 =
    firstFiniteNumber(
      wallSegment.y2,
      wallSegment.endY,
      wallSegment.b?.y,
      wallSegment.end?.y,
      wallSegment.to?.y
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    ) ||
    (
      x1 ===
        x2 &&
      y1 ===
        y2
    )
  ) {
    return null;
  }

  return Object.freeze({
    x1,
    y1,
    x2,
    y2
  });
}

function closestPointOnSegment({
  x,
  y,
  startX,
  startY,
  endX,
  endY
}) {
  const pointX =
    Number(
      x
    );

  const pointY =
    Number(
      y
    );

  const segmentStartX =
    Number(
      startX
    );

  const segmentStartY =
    Number(
      startY
    );

  const segmentEndX =
    Number(
      endX
    );

  const segmentEndY =
    Number(
      endY
    );

  if (
    !Number.isFinite(
      pointX
    ) ||
    !Number.isFinite(
      pointY
    ) ||
    !Number.isFinite(
      segmentStartX
    ) ||
    !Number.isFinite(
      segmentStartY
    ) ||
    !Number.isFinite(
      segmentEndX
    ) ||
    !Number.isFinite(
      segmentEndY
    )
  ) {
    return null;
  }

  const deltaX =
    segmentEndX -
    segmentStartX;

  const deltaY =
    segmentEndY -
    segmentStartY;

  const lengthSquared =
    deltaX *
      deltaX +
    deltaY *
      deltaY;

  if (
    lengthSquared <=
      0
  ) {
    return Object.freeze({
      x:
        segmentEndX,
      y:
        segmentEndY
    });
  }

  const t =
    clamp(
      (
        (
          pointX -
          segmentStartX
        ) *
          deltaX +
        (
          pointY -
          segmentStartY
        ) *
          deltaY
      ) /
        lengthSquared,
      0,
      1
    );

  return Object.freeze({
    x:
      segmentStartX +
      deltaX *
        t,
    y:
      segmentStartY +
      deltaY *
        t
  });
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

  return null;
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
