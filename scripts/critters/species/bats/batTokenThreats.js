// scripts/critters/species/bats/batTokenThreats.js

import {NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../../spatial/nearbySourceCandidates.js";
import {selectNearbyTokenMovements} from "../../../simulation/perception/tokenNearbyQueries.js";
import {segmentProjectionFraction} from "../../../simulation/perception/tokenMovementGeometry.js";
import {
  normaliseOptionalIdentifier
} from "./batValueUtils.js";

export function findNearestTokenApproachThreat(
  critter,
  context,
  preset
) {
  const tokenMovementContext =
    context.tokenMovementContext ??
    context.frame?.tokenMovementContext;

  const segments =
    Array.isArray(
      tokenMovementContext?.segments
    )
      ? tokenMovementContext.segments
      : [];

  if (
    segments.length ===
      0
  ) {
    return null;
  }

  const approachRadius =
    resolveNonNegativeNumber(
      preset.tokenApproachRadiusPx,
      240
    );

  const minimumMovementPx =
    resolveNonNegativeNumber(
      preset.tokenApproachMinimumMovementPx,
      4
    );

  const minimumSpeed =
    resolveNonNegativeNumber(
      preset.tokenApproachMinimumSpeedPxPerSecond,
      8
    );

  let bestThreat =
    null;

  for (const segment of (segments.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE
      ? selectNearbyTokenMovements(segments, Number(critter.x), Number(critter.y), approachRadius) : segments)) {
    if (
      !segment ||
      typeof segment !==
        "object" ||
      segment.hidden ===
        true
    ) {
      continue;
    }

    const tokenMovementDistance =
      Number(
        segment.distancePx
      );

    const tokenMovementSpeed =
      Number(
        segment.speedPxPerSecond
      );

    if (
      !Number.isFinite(
        tokenMovementDistance
      ) ||
      tokenMovementDistance <
        minimumMovementPx ||
      !Number.isFinite(
        tokenMovementSpeed
      ) ||
      tokenMovementSpeed <
        minimumSpeed
    ) {
      continue;
    }

    const closestPoint =
      closestPointOnSegment({
        x:
          critter.x,
        y:
          critter.y,
        startX:
          segment.previousCenterX,
        startY:
          segment.previousCenterY,
        endX:
          segment.centerX,
        endY:
          segment.centerY
      });

    if (!closestPoint) {
      continue;
    }

    const distance =
      Math.hypot(
        critter.x -
          closestPoint.x,
        critter.y -
          closestPoint.y
      );

    const effectiveRadius =
      approachRadius +
      resolveNonNegativeNumber(
        segment.radiusPx,
        0
      );

    if (
      distance >
        effectiveRadius
    ) {
      continue;
    }

    if (
      bestThreat &&
      distance >=
        bestThreat.distance
    ) {
      continue;
    }

    bestThreat = {
      distance,
      x:
        Number(
          segment.centerX
        ),
      y:
        Number(
          segment.centerY
        ),
      tokenId:
        normaliseOptionalIdentifier(
          segment.tokenId ??
            segment.id
        ),
      tokenName:
        normaliseOptionalIdentifier(
          segment.tokenName ??
            segment.name
        )
    };
  }

  return bestThreat;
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
    clamp(segmentProjectionFraction(x, y, x1, y1, dx, dy, lengthSquared),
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

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >=
      0
    ? number
    : fallback;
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
