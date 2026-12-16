// scripts/simulation/perception/tokenMovementDisturbance.js
// Purpose: Share immutable token-segment preparation while querying each critter position afresh.

import {segmentProjectionFraction} from "./tokenMovementGeometry.js";

import {selectNearbyPreparedTokenMovements} from "./tokenNearbyQueries.js";
import {NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../spatial/nearbySourceCandidates.js";

const preparedSegmentSnapshots = new WeakMap();

/**
 * Find the nearest recent token movement segment that reaches a point's
 * disturbance radius.
 *
 * This helper performs geometry and threshold filtering only. Species remain
 * responsible for deciding what a disturbance means and how to react to it.
 *
 * @param {object} options - Disturbance query.
 * @param {object} options.point - Point-like critter state.
 * @param {object} [options.context={}] - Behaviour or frame context.
 * @param {object|null} [options.tokenMovementContext=null]
 *   Explicit token movement context.
 * @param {number} options.radiusPx - Base disturbance radius.
 * @param {number} [options.minimumMovementPx=0] - Minimum token travel.
 * @param {number} [options.minimumSpeedPxPerSecond=0] - Minimum token speed.
 * @returns {{distance:number,x:number,y:number}|null} Nearest disturbance.
 */
export function findNearestTokenMovementDisturbance({
  point,
  context = {},
  tokenMovementContext = null,
  radiusPx,
  minimumMovementPx = 0,
  minimumSpeedPxPerSecond = 0
}) {
  const pointX =
    Number(
      point?.x
    );

  const pointY =
    Number(
      point?.y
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

  const movementContext =
    tokenMovementContext ??
    context?.tokenMovementContext ??
    context?.frame?.tokenMovementContext ??
    null;

  const segments =
    Array.isArray(
      movementContext?.segments
    )
      ? movementContext.segments
      : [];

  if (
    segments.length ===
      0
  ) {
    return null;
  }

  const baseRadius =
    resolveNonNegativeNumber(
      radiusPx,
      0
    );

  const minimumMovement =
    resolveNonNegativeNumber(
      minimumMovementPx,
      0
    );

  const minimumSpeed =
    resolveNonNegativeNumber(
      minimumSpeedPxPerSecond,
      0
    );

  let bestThreat =
    null;

  let bestDistanceSquared =
    Infinity;

  // A single segment is cheaper to read directly than to prepare and cache.
  const prepared = segments.length > 1;
  const preparedSegments = prepared ? resolvePreparedSegments(segments) : segments;
  const candidates = preparedSegments.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE
    ? selectNearbyPreparedTokenMovements(preparedSegments, pointX, pointY, baseRadius) : preparedSegments;
  for (const segment of candidates) {
    if (!segment || typeof segment !== "object" || segment.hidden === true) {
      continue;
    }
    const tokenMovementDistance = prepared
      ? segment.distancePx : Number(segment.distancePx);
    const tokenMovementSpeed = prepared
      ? segment.speedPxPerSecond : Number(segment.speedPxPerSecond);
    if (
      !Number.isFinite(tokenMovementDistance) ||
      tokenMovementDistance < minimumMovement ||
      !Number.isFinite(tokenMovementSpeed) ||
      tokenMovementSpeed < minimumSpeed
    ) {
      continue;
    }
    const startX = prepared ? segment.startX : Number(segment.previousCenterX);
    const startY = prepared ? segment.startY : Number(segment.previousCenterY);
    const endX = prepared ? segment.endX : Number(segment.centerX);
    const endY = prepared ? segment.endY : Number(segment.centerY);
    if (!prepared && (!Number.isFinite(startX) || !Number.isFinite(startY) ||
      !Number.isFinite(endX) || !Number.isFinite(endY))) {
      continue;
    }
    const segmentX = prepared ? segment.segmentX : endX - startX;
    const segmentY = prepared ? segment.segmentY : endY - startY;
    const segmentLengthSquared = prepared ? segment.segmentLengthSquared
      : segmentX * segmentX + segmentY * segmentY;

    const position = segmentLengthSquared > 0
      ? clamp(segmentProjectionFraction(
          pointX, pointY, startX, startY, segmentX, segmentY, segmentLengthSquared
        ), 0, 1)
      : 1;

    const closestX =
      startX +
      segmentX *
        position;

    const closestY =
      startY +
      segmentY *
        position;

    const offsetX =
      pointX -
      closestX;

    const offsetY =
      pointY -
      closestY;

    const distanceSquared =
      offsetX *
        offsetX +
      offsetY *
        offsetY;

    const effectiveRadius =
      baseRadius + (prepared
        ? segment.radiusPx : resolveNonNegativeNumber(segment.radiusPx, 0));

    if (
      distanceSquared >
        effectiveRadius *
          effectiveRadius ||
      distanceSquared >=
        bestDistanceSquared
    ) {
      continue;
    }

    bestDistanceSquared =
      distanceSquared;

    bestThreat = {
      distance:
        0,
      x:
        endX,
      y:
        endY
    };
  }

  if (!bestThreat) {
    return null;
  }

  bestThreat.distance =
    Math.sqrt(
      bestDistanceSquared
    );

  return bestThreat;
}

/**
 * Cache only frozen arrays of frozen plain scalar segment facts. Mutable or
 * accessor-backed inputs keep the fresh path. Weak keys do not retain expired
 * samples, and different level-filtered arrays never share eligibility.
 */
function resolvePreparedSegments(segments) {
  const cached = preparedSegmentSnapshots.get(segments);
  if (cached) return cached;

  let cacheable = Object.isFrozen(segments);
  const prepared = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (cacheable) {
      const slot = Object.getOwnPropertyDescriptor(segments, index);
      cacheable = Boolean(slot && Object.hasOwn(slot, "value"));
    }
    if (!segment || typeof segment !== "object") continue;
    if (cacheable) {
      cacheable = Object.isFrozen(segment) && [
        "hidden", "distancePx", "speedPxPerSecond", "previousCenterX",
        "previousCenterY", "centerX", "centerY", "radiusPx"
      ].every((key) => {
        const property = Object.getOwnPropertyDescriptor(segment, key);
        // Inherited values or getters can change even on a frozen object.
        return Boolean(property && Object.hasOwn(property, "value") &&
          (property.value === null ||
            (typeof property.value !== "object" &&
              typeof property.value !== "function")));
      });
    }
    if (segment.hidden === true) continue;
    const distancePx = Number(segment.distancePx);
    const speedPxPerSecond = Number(segment.speedPxPerSecond);
    const startX = Number(segment.previousCenterX);
    const startY = Number(segment.previousCenterY);
    const endX = Number(segment.centerX);
    const endY = Number(segment.centerY);
    if (![distancePx, speedPxPerSecond, startX, startY, endX, endY]
      .every(Number.isFinite)) continue;
    const segmentX = endX - startX;
    const segmentY = endY - startY;
    prepared.push({
      distancePx, speedPxPerSecond, startX, startY, endX, endY,
      segmentX, segmentY,
      segmentLengthSquared: segmentX * segmentX + segmentY * segmentY,
      radiusPx: resolveNonNegativeNumber(segment.radiusPx, 0)
    });
  }
  if (cacheable) {
    if (prepared.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE) {
      for (const segment of prepared) Object.freeze(segment);
      Object.freeze(prepared);
    }
    preparedSegmentSnapshots.set(segments, prepared);
  }
  return prepared;
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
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
