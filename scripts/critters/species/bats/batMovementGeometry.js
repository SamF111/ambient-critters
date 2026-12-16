// scripts/critters/species/bats/batMovementGeometry.js

const BAT_WALL_COLLISION_BACKOFF_PX =
  2;

const BAT_WALL_COLLISION_EPSILON =
  0.000001;

/**
 * Apply bat-specific wall blocking to one proposed glide movement.
 *
 * This module owns local geometry only. Policy decisions about which walls are
 * blocking stay with batWallSegments.js and the behaviour caller.
 *
 * @param {object} options - Movement segment and wall data.
 * @returns {Readonly<object>} Corrected movement result.
 */
export function resolveBatWallBlockedMovement({
  startX,
  startY,
  proposedX,
  proposedY,
  rotation,
  wallSegments,
  backoffPx
}) {
  const firstCollision =
    findFirstBatWallCollision({
      startX,
      startY,
      proposedX,
      proposedY,
      wallSegments
    });

  if (!firstCollision) {
    return Object.freeze({
      blocked:
        false,
      blockedByWall:
        false,
      x:
        proposedX,
      y:
        proposedY,
      rotation,
      wallId:
        null,
      wallSegment:
        null,
      collisionX:
        null,
      collisionY:
        null,
      normalX:
        null,
      normalY:
        null,
      tangentX:
        null,
      tangentY:
        null
    });
  }

  const surfaceNormal =
    resolveBatCollisionSurfaceNormal({
      startX,
      startY,
      collisionX:
        firstCollision.x,
      collisionY:
        firstCollision.y,
      segment:
        firstCollision.segment
    });

  const safeBackoffPx =
    resolveNonNegativeNumber(
      backoffPx,
      BAT_WALL_COLLISION_BACKOFF_PX
    );

  return Object.freeze({
    blocked:
      true,
    blockedByWall:
      true,
    x:
      firstCollision.x +
      surfaceNormal.x *
        safeBackoffPx,
    y:
      firstCollision.y +
      surfaceNormal.y *
        safeBackoffPx,
    rotation,
    wallId:
      firstCollision.segment.wallId,
    wallSegment:
      firstCollision.segment,
    collisionX:
      firstCollision.x,
    collisionY:
      firstCollision.y,
    normalX:
      surfaceNormal.x,
    normalY:
      surfaceNormal.y,
    tangentX:
      firstCollision.segment.tangentX,
    tangentY:
      firstCollision.segment.tangentY
  });
}

function findFirstBatWallCollision({
  startX,
  startY,
  proposedX,
  proposedY,
  wallSegments
}) {
  if (
    Math.abs(
      proposedX -
        startX
    ) <=
      BAT_WALL_COLLISION_EPSILON &&
    Math.abs(
      proposedY -
        startY
    ) <=
      BAT_WALL_COLLISION_EPSILON
  ) {
    return null;
  }

  let nearestCollision =
    null;

  for (
    const segment of Array.isArray(
      wallSegments
    )
      ? wallSegments
      : []
  ) {
    const collision =
      findBatMovementWallIntersection({
        startX,
        startY,
        proposedX,
        proposedY,
        segment
      });

    if (!collision) {
      continue;
    }

    if (
      !nearestCollision ||
      collision.t <
        nearestCollision.t
    ) {
      nearestCollision =
        collision;
    }
  }

  return nearestCollision;
}

function findBatMovementWallIntersection({
  startX,
  startY,
  proposedX,
  proposedY,
  segment
}) {
  const movementX =
    proposedX -
    startX;

  const movementY =
    proposedY -
    startY;

  const wallX =
    segment.x2 -
    segment.x1;

  const wallY =
    segment.y2 -
    segment.y1;

  const denominator =
    crossProduct(
      movementX,
      movementY,
      wallX,
      wallY
    );

  if (
    Math.abs(
      denominator
    ) <=
    BAT_WALL_COLLISION_EPSILON
  ) {
    return null;
  }

  const originDeltaX =
    segment.x1 -
    startX;

  const originDeltaY =
    segment.y1 -
    startY;

  const movementT =
    crossProduct(
      originDeltaX,
      originDeltaY,
      wallX,
      wallY
    ) /
    denominator;

  const wallT =
    crossProduct(
      originDeltaX,
      originDeltaY,
      movementX,
      movementY
    ) /
    denominator;

  if (
    movementT <=
      BAT_WALL_COLLISION_EPSILON ||
    movementT >
      1 +
        BAT_WALL_COLLISION_EPSILON ||
    wallT <
      -BAT_WALL_COLLISION_EPSILON ||
    wallT >
      1 +
        BAT_WALL_COLLISION_EPSILON
  ) {
    return null;
  }

  const clampedMovementT =
    clamp(
      movementT,
      0,
      1
    );

  return {
    t:
      clampedMovementT,
    wallT:
      clamp(
        wallT,
        0,
        1
      ),
    x:
      startX +
      movementX *
        clampedMovementT,
    y:
      startY +
      movementY *
        clampedMovementT,
    segment
  };
}

function crossProduct(
  ax,
  ay,
  bx,
  by
) {
  return (
    ax *
    by
  ) -
  (
    ay *
    bx
  );
}

function resolveBatCollisionSurfaceNormal({
  startX,
  startY,
  collisionX,
  collisionY,
  segment
}) {
  const wallNormalX =
    segment.normalX;

  const wallNormalY =
    segment.normalY;

  const startSide =
    (
      startX -
      collisionX
    ) *
      wallNormalX +
    (
      startY -
      collisionY
    ) *
      wallNormalY;

  const side =
    startSide >=
      0
      ? 1
      : -1;

  return Object.freeze({
    x:
      wallNormalX *
      side,
    y:
      wallNormalY *
      side
  });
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
