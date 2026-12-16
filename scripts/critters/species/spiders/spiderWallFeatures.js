// Purpose: Resolve nearby wall/corner targets, stand-off points and bounded steering.

import {
  resolveNonNegativeNumber,
  normaliseRotation,
  distanceBetween,
  resolvePositiveNumber,
  resolveFiniteNumber,
  clamp
} from "./spiderBehaviourValues.js";

import {
  selectNearbyWallCorners,
  selectNearbyWallFeatures
} from "../../../spatial/wallFeatures.js";

export function steerSpiderTowardPoint({
  critter,
  targetX,
  targetY,
  deltaMS,
  strength
}) {
  const deltaSeconds =
    deltaMS /
    1000;

  if (
    !Number.isFinite(
      deltaSeconds
    ) ||
    deltaSeconds <=
      0
  ) {
    return;
  }

  const offsetX =
    Number(
      targetX
    ) -
    Number(
      critter.x
    );

  const offsetY =
    Number(
      targetY
    ) -
    Number(
      critter.y
    );

  if (
    Math.hypot(
      offsetX,
      offsetY
    ) <=
    0.000001
  ) {
    return;
  }

  const targetRotation =
    Math.atan2(
      offsetY,
      offsetX
    );

  const turnRate =
    resolveNonNegativeNumber(
      critter.currentTurnRate,
      critter.turnRate ??
        critter.baseTurnRate ??
        0
    );

  const rotationDelta =
    normaliseRotation(
      targetRotation -
      critter.rotation
    );

  const maximumStep =
    turnRate *
    resolveNonNegativeNumber(
      strength,
      1
    ) *
    deltaSeconds;

  let steeringStep =
    0;

  if (
    turnRate >
      0 &&
    maximumStep >
      0
  ) {
    steeringStep =
      Math.abs(
        rotationDelta
      ) <=
        maximumStep
        ? rotationDelta
        : Math.sign(
            rotationDelta
          ) *
          maximumStep;
  }

  critter.steeringRate =
    steeringStep /
    deltaSeconds;

  critter.steeringRemainingMs =
    deltaMS +
    1;
}

export function resolveNearestCornerFeature({
  critter,
  features,
  radius,
  standOffPx
}) {
  const radiusPx =
    resolveNonNegativeNumber(
      radius,
      0
    );

  if (
    radiusPx <=
      0
  ) {
    return null;
  }

  let bestFeature =
    null;

  let bestCornerDistance =
    Infinity;

  for (const corner of selectNearbyWallCorners(features.corners, Number(critter.x), Number(critter.y), radiusPx)) {
    if (
      corner.count <
        2
    ) {
      continue;
    }

    const cornerDistance =
      distanceBetween(
        critter,
        corner
      );

    if (
      cornerDistance >
        radiusPx ||
      cornerDistance >=
        bestCornerDistance
    ) {
      continue;
    }

    const approachPoint =
      resolveCornerApproachPoint({
        critter,
        corner,
        standOffPx
      });

    bestFeature =
      Object.freeze({
        kind:
          "corner",
        x:
          approachPoint.x,
        y:
          approachPoint.y,
        cornerX:
          corner.x,
        cornerY:
          corner.y,
        distance:
          distanceBetween(
            critter,
            approachPoint
          )
      });

    bestCornerDistance =
      cornerDistance;
  }

  return bestFeature;
}

/**
 * Resolve a reachable point on the spider's current side of a wall corner.
 *
 * Steering into the exact shared endpoint causes the generic collision system
 * to alternate between the two perpendicular walls. Keeping the target a
 * configured distance away preserves corner preference without creating a
 * geometrically impossible destination.
 */
function resolveCornerApproachPoint({
  critter,
  corner,
  standOffPx
}) {
  const standOff =
    resolvePositiveNumber(
      standOffPx,
      1
    );

  let offsetX =
    Number(
      critter?.x
    ) -
    Number(
      corner?.x
    );

  let offsetY =
    Number(
      critter?.y
    ) -
    Number(
      corner?.y
    );

  let length =
    Math.hypot(
      offsetX,
      offsetY
    );

  if (
    length <=
      0.000001
  ) {
    offsetX =
      Math.cos(
        resolveFiniteNumber(
          critter?.rotation,
          0
        )
      );

    offsetY =
      Math.sin(
        resolveFiniteNumber(
          critter?.rotation,
          0
        )
      );

    length =
      1;
  }

  return Object.freeze({
    x:
      Number(
        corner.x
      ) +
      offsetX /
        length *
        standOff,
    y:
      Number(
        corner.y
      ) +
      offsetY /
        length *
        standOff
  });
}

export function resolveNearestWallFeature({
  critter,
  features,
  radius
}) {
  const radiusPx =
    resolveNonNegativeNumber(
      radius,
      0
    );

  if (
    radiusPx <=
      0
  ) {
    return null;
  }

  let bestFeature =
    null;

  for (const endpoints of selectNearbyWallFeatures(features.segments, Number(critter.x), Number(critter.y), radiusPx)) {
    const closestPoint =
      closestPointOnSegment({
        x:
          critter.x,
        y:
          critter.y,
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
      continue;
    }

    const distance =
      distanceBetween(
        critter,
        closestPoint
      );

    if (
      distance >
        radiusPx ||
      (
        bestFeature &&
        distance >=
          bestFeature.distance
      )
    ) {
      continue;
    }

    bestFeature =
      Object.freeze({
        kind:
          "wall",
        x:
          closestPoint.x,
        y:
          closestPoint.y,
        distance
      });
  }

  return bestFeature;
}

function closestPointOnSegment({
  x,
  y,
  startX,
  startY,
  endX,
  endY
}) {
  const x1 =
    Number(
      startX
    );

  const y1 =
    Number(
      startY
    );

  const x2 =
    Number(
      endX
    );

  const y2 =
    Number(
      endY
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
    )
  ) {
    return null;
  }

  const dx =
    x2 -
    x1;

  const dy =
    y2 -
    y1;

  const lengthSquared =
    dx *
      dx +
    dy *
      dy;

  if (
    lengthSquared <=
      0
  ) {
    return {
      x:
        x2,
      y:
        y2
    };
  }

  const t =
    clamp(
      (
        (
          x -
          x1
        ) *
          dx +
        (
          y -
          y1
        ) *
          dy
      ) /
        lengthSquared,
      0,
      1
    );

  return {
    x:
      x1 +
      dx *
        t,
    y:
      y1 +
      dy *
        t
  };
}
