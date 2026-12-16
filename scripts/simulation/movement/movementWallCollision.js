// scripts/simulation/movement/movementWallCollision.js
// Purpose: resolve exact wall contacts and slides using conservative nearby-wall candidates.
import {selectWallCollisionCandidates, WALL_COLLISION_INDEX_MINIMUM_SEGMENTS} from "./wallCollisionCandidates.js";
import {
  recordMovementProfilerCounter
} from "./movementProfiler.js";

const FULL_ROTATION =
  Math.PI * 2;

const WALL_COLLISION_BACKOFF_PX =
  0.5;

const WALL_COLLISION_EPSILON =
  0.000001;

/**
 * Resolve wall blocking for one proposed movement segment.
 *
 * @param {object} options - Movement and wall data.
 * @returns {Readonly<object>} Corrected movement values.
 */
export function resolveWallBlockedMovement({
  startX,
  startY,
  proposedX,
  proposedY,
  rotation,
  wallSegments,
  profiler = null
}) {
  recordMovementProfilerCounter(
    profiler,
    "finalWallCollisionCalls"
  );

  const firstCollision =
    findWallStartContainment({
      startX,
      startY,
      proposedX,
      proposedY,
      wallSegments,
      profiler,
      scanCounterName:
        "finalWallStartContainmentScans",
      segmentCounterName:
        "finalWallStartContainmentSegmentsTested"
    }) ??
    findFirstWallCollision({
      startX,
      startY,
      proposedX,
      proposedY,
      wallSegments,
      profiler,
      scanCounterName:
        "finalWallIntersectionScans",
      segmentCounterName:
        "finalWallIntersectionSegmentsTested"
    });

  if (!firstCollision) {
    recordMovementProfilerCounter(
      profiler,
      "finalWallNoCollisionFastPaths"
    );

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

      secondaryWallId:
        null,

      secondaryWallSegment:
        null,

      secondaryCollisionX:
        null,

      secondaryCollisionY:
        null,

      collisionX:
        null,

      collisionY:
        null,

      approachRotation:
        null,

      incomingRotation:
        null,

      tangentRotation:
        null,

      surfaceTangentRotation:
        null,

      tangentX:
        null,

      tangentY:
        null,

      wallTangentX:
        null,

      wallTangentY:
        null,

      normalX:
        null,

      normalY:
        null,

      contactX:
        null,

      contactY:
        null,

      wallFollowingAllowed:
        false,

      attemptedStartX:
        startX,

      attemptedStartY:
        startY,

      attemptedEndX:
        proposedX,

      attemptedEndY:
        proposedY,

      finalX:
        proposedX,

      finalY:
        proposedY
    });
  }

  recordMovementProfilerCounter(
    profiler,
    "finalWallCollisions"
  );

  const movementDeltaX =
    proposedX -
    startX;

  const movementDeltaY =
    proposedY -
    startY;

  const tangentRotation =
    selectClosestWallTangentRotation(
      firstCollision.segment,
      rotation
    );

  const collisionSurface =
    resolveCollisionSurfaceVectors({
      startX,
      startY,

      collisionX:
        firstCollision.x,

      collisionY:
        firstCollision.y,

      movementDeltaX,
      movementDeltaY,
      tangentRotation
    });

  const collisionRotation =
    resolveBlockedMovementRotation({
      tangentRotation
    });

  const safeX =
    firstCollision.x +
    collisionSurface.normalX *
      WALL_COLLISION_BACKOFF_PX;

  const safeY =
    firstCollision.y +
    collisionSurface.normalY *
      WALL_COLLISION_BACKOFF_PX;

  const slideMovement =
    resolveWallTangentSlideMovement({
      firstCollision,
      startX,
      startY,
      safeX,
      safeY,
      movementDeltaX,
      movementDeltaY,
      tangentX:
        collisionSurface.tangentX,
      tangentY:
        collisionSurface.tangentY,
      rotation:
        collisionRotation,
      wallSegments,
      profiler
    });

  const exposedTangentRotation = slideMovement.rotation;

  return Object.freeze({
    blocked:
      true,

    blockedByWall:
      true,

    x:
      slideMovement.x,

    y:
      slideMovement.y,

    rotation:
      slideMovement.rotation,

    wallId:
      firstCollision.segment.wallId,

    wallSegment:
      createExposedWallSegment(
        firstCollision.segment
      ),

    secondaryWallId:
      slideMovement.secondaryCollision?.segment?.wallId ??
      null,

    secondaryWallSegment:
      createExposedWallSegment(
        slideMovement.secondaryCollision?.segment
      ),

    secondaryCollisionX:
      slideMovement.secondaryCollision?.x ??
      null,

    secondaryCollisionY:
      slideMovement.secondaryCollision?.y ??
      null,

    collisionX:
      firstCollision.x,

    collisionY:
      firstCollision.y,

    approachRotation:
      normaliseRotation(
        rotation
      ),

    incomingRotation:
      normaliseRotation(
        rotation
      ),

    tangentRotation:
      exposedTangentRotation,

    surfaceTangentRotation:
      tangentRotation,

    tangentX:
      Math.cos(exposedTangentRotation),

    tangentY:
      Math.sin(exposedTangentRotation),

    wallTangentX:
      Math.cos(exposedTangentRotation),

    wallTangentY:
      Math.sin(exposedTangentRotation),

    normalX:
      collisionSurface.normalX,

    normalY:
      collisionSurface.normalY,

    contactX:
      firstCollision.x,

    contactY:
      firstCollision.y,

    wallFollowingAllowed:
      firstCollision.segment.wallFollowingAllowed ===
        true,

    attemptedStartX:
      startX,

    attemptedStartY:
      startY,

    attemptedEndX:
      proposedX,

    attemptedEndY:
      proposedY,

    finalX:
      slideMovement.x,

    finalY:
      slideMovement.y
  });
}

/**
 * Measure unobstructed distance along one heading without mutating movement.
 *
 * @param {object} options - Probe inputs.
 * @returns {Readonly<object>} Wall-path clearance.
 */
export function resolveWallPathClearance({
  startX,
  startY,
  rotation,
  distance,
  wallSegments,
  profiler = null
}) {
  const safeDistance =
    Math.max(
      Number.isFinite(
        Number(
          distance
        )
      )
        ? Number(
            distance
          )
        : 0,
      0
    );

  const proposedX =
    Number(
      startX
    ) +
    Math.cos(
      rotation
    ) *
      safeDistance;

  const proposedY =
    Number(
      startY
    ) +
    Math.sin(
      rotation
    ) *
      safeDistance;

  const segments =
    Array.isArray(
      wallSegments
    )
      ? wallSegments
      : [];

  const collision =
    findWallStartContainment({
      startX,
      startY,
      proposedX,
      proposedY,
      wallSegments:
        segments,
      profiler,
      segmentCounterName:
        "localNavigationWallClearanceSegmentsTested"
    }) ??
    findFirstWallCollision({
      startX,
      startY,
      proposedX,
      proposedY,
      wallSegments:
        segments,
      profiler,
      segmentCounterName:
        "localNavigationWallClearanceSegmentsTested"
    });

  if (!collision) {
    return Object.freeze({
      blocked:
        false,
      distancePx:
        safeDistance,
      wallId:
        null,
      wallSegment:
        null,
      collisionX:
        null,
      collisionY:
        null,
      probeCount:
        segments.length
    });
  }

  return Object.freeze({
    blocked:
      true,
    distancePx:
      Math.max(
        0,
        Math.min(
          safeDistance,
          Math.hypot(
            collision.x -
              Number(
                startX
              ),
            collision.y -
              Number(
                startY
              )
          )
        )
      ),
    wallId:
      collision.segment?.wallId ??
      null,
    wallSegment:
      createExposedWallSegment(
        collision.segment
      ),
    collisionX:
      collision.x,
    collisionY:
      collision.y,
    probeCount:
      segments.length
  });
}

function resolveWallTangentSlideMovement({
  firstCollision,
  startX,
  startY,
  safeX,
  safeY,
  movementDeltaX,
  movementDeltaY,
  tangentX,
  tangentY,
  rotation,
  wallSegments,
  profiler = null
}) {
  const movementLength =
    Math.hypot(
      movementDeltaX,
      movementDeltaY
    );

  if (
    !Number.isFinite(
      movementLength
    ) ||
    movementLength <=
      WALL_COLLISION_EPSILON
  ) {
    return Object.freeze({
      x:
        safeX,
      y:
        safeY,
      rotation,
      secondaryCollision:
        null
    });
  }

  const movementUnitX =
    movementDeltaX /
    movementLength;

  const movementUnitY =
    movementDeltaY /
    movementLength;

  const tangentAlignment =
    Math.max(
      0,
      dotProduct(
        movementUnitX,
        movementUnitY,
        tangentX,
        tangentY
      )
    );

  if (
    tangentAlignment <=
      WALL_COLLISION_EPSILON
  ) {
    // At an existing contact, the closest tangent can lead straight into a
    // second wall. Choosing that tangent repeatedly alternates two headings
    // while the point remains fixed. Prefer the opposite tangent only when
    // its short departure is actually clear; ordinary head-on hits are unchanged.
    const departure = firstCollision.containment === true
      ? resolveCornerDeparture({x:safeX,y:safeY,rotation,distance:movementLength,wallSegments,profiler})
      : null;
    return Object.freeze({
      x:
        safeX,
      y:
        safeY,
      rotation: departure?.rotation ?? rotation,
      secondaryCollision:
        departure?.collision ?? null
    });
  }

  const remainingDistance =
    movementLength *
    Math.max(
      0,
      1 -
        firstCollision.t
    ) *
    tangentAlignment;

  if (
    remainingDistance <=
      WALL_COLLISION_EPSILON
  ) {
    return Object.freeze({
      x:
        safeX,
      y:
        safeY,
      rotation,
      secondaryCollision:
        null
    });
  }

  const slideX =
    safeX +
    tangentX *
      remainingDistance;

  const slideY =
    safeY +
    tangentY *
      remainingDistance;

  const slideCollision =
    findFirstWallCollision({
      startX:
        safeX,
      startY:
        safeY,
      proposedX:
        slideX,
      proposedY:
        slideY,
      wallSegments,
      profiler,
      scanCounterName:
        "finalWallSlideScans",
      segmentCounterName:
        "finalWallSlideSegmentsTested"
    });

  if (slideCollision) {
    const departure=resolveCornerDeparture({x:safeX,y:safeY,rotation,distance:remainingDistance,wallSegments,profiler,forwardCollision:slideCollision});
    return Object.freeze({
      x:
        safeX,
      y:
        safeY,
      rotation: departure?.rotation ?? rotation,
      secondaryCollision:
        slideCollision
    });
  }

  return Object.freeze({
    x:
      slideX,
    y:
      slideY,
    rotation,
    secondaryCollision:
      null
  });
}

function resolveCornerDeparture({x,y,rotation,distance,wallSegments,profiler,forwardCollision=null}) {
  const probeDistance=Math.max(distance,WALL_COLLISION_BACKOFF_PX*2);
  const collisionAt=heading=>{
    const options={startX:x,startY:y,proposedX:x+Math.cos(heading)*probeDistance,
      proposedY:y+Math.sin(heading)*probeDistance,wallSegments,profiler,
      scanCounterName:'finalWallCornerScans',segmentCounterName:'finalWallCornerSegmentsTested'};
    return findWallStartContainment(options) ?? findFirstWallCollision(options);
  };
  const collision=forwardCollision ?? collisionAt(rotation);
  if(!collision)return null;
  const reverseRotation=normaliseRotation(rotation+Math.PI);
  if(collisionAt(reverseRotation))return null;
  return {rotation:reverseRotation,collision};
}

function createExposedWallSegment(
  segment
) {
  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return null;
  }

  return Object.freeze({
    wallId:
      segment.wallId ??
      null,

    x1:
      segment.x1,

    y1:
      segment.y1,

    x2:
      segment.x2,

    y2:
      segment.y2,

    wallFollowingAllowed:
      segment.wallFollowingAllowed ===
        true
  });
}

function resolveBlockedMovementRotation({
  tangentRotation
}) {
  return normaliseRotation(
    tangentRotation
  );
}

function resolveCollisionSurfaceVectors({
  startX,
  startY,
  collisionX,
  collisionY,
  movementDeltaX,
  movementDeltaY,
  tangentRotation
}) {
  const tangent =
    normaliseVectorComponents(
      Math.cos(
        tangentRotation
      ),
      Math.sin(
        tangentRotation
      )
    );

  const normalA =
    normaliseVectorComponents(
      -tangent.y,
      tangent.x
    );

  const normalB =
    normaliseVectorComponents(
      tangent.y,
      -tangent.x
    );

  const startOffsetX =
    startX -
    collisionX;

  const startOffsetY =
    startY -
    collisionY;

  const startSideA =
    dotProduct(
      startOffsetX,
      startOffsetY,
      normalA.x,
      normalA.y
    );

  if (
    Math.abs(
      startSideA
    ) >
    WALL_COLLISION_EPSILON
  ) {
    const normal =
      startSideA >= 0
        ? normalA
        : normalB;

    return Object.freeze({
      tangentX:
        tangent.x,

      tangentY:
        tangent.y,

      normalX:
        normal.x,

      normalY:
        normal.y
    });
  }

  const movementSideA =
    dotProduct(
      movementDeltaX,
      movementDeltaY,
      normalA.x,
      normalA.y
    );

  const normal =
    movementSideA <= 0
      ? normalA
      : normalB;

  return Object.freeze({
    tangentX:
      tangent.x,

    tangentY:
      tangent.y,

    normalX:
      normal.x,

    normalY:
      normal.y
  });
}

function findWallStartContainment({
  startX,
  startY,
  proposedX,
  proposedY,
  wallSegments,
  profiler = null,
  scanCounterName = null,
  segmentCounterName = null
}) {
  if (
    Math.abs(
      proposedX -
      startX
    ) <=
      WALL_COLLISION_EPSILON &&
    Math.abs(
      proposedY -
      startY
    ) <=
      WALL_COLLISION_EPSILON
  ) {
    return null;
  }

  if (scanCounterName) {
    recordMovementProfilerCounter(
      profiler,
      scanCounterName
    );
  }

  let nearestContainment =
    null;

  let segmentsTested =
    0;

  for (
    const segment of
    wallSegments.length < WALL_COLLISION_INDEX_MINIMUM_SEGMENTS ? wallSegments :
      selectWallCollisionCandidates(wallSegments, startX, startY, proposedX, proposedY)
  ) {
    segmentsTested +=
      1;

    const startProjection =
      projectPointOntoWallSegment({
        x:
          startX,
        y:
          startY,
        segment
      });

    if (
      !startProjection ||
      startProjection.distance >
        WALL_COLLISION_BACKOFF_PX +
          WALL_COLLISION_EPSILON
    ) {
      continue;
    }

    if (
      !isStartContainmentMovement({
        startX,
        startY,
        proposedX,
        proposedY,
        startProjection,
        segment
      })
    ) {
      continue;
    }

    if (
      nearestContainment &&
      startProjection.distance >=
        nearestContainment.startDistance
    ) {
      continue;
    }

    nearestContainment =
      {
        t:
          0,

        wallT:
          startProjection.wallT,

        x:
          startProjection.x,

        y:
          startProjection.y,

        segment,

        containment:
          true,

        startDistance:
          startProjection.distance
      };
  }

  if (segmentCounterName) {
    recordMovementProfilerCounter(
      profiler,
      segmentCounterName,
      segmentsTested
    );
  }

  return nearestContainment;
}

function isStartContainmentMovement({
  startX,
  startY,
  proposedX,
  proposedY,
  startProjection,
  segment
}) {
  const wallVector =
    normaliseVectorComponents(
      segment.x2 -
        segment.x1,
      segment.y2 -
        segment.y1
    );

  const normalA =
    {
      x:
        -wallVector.y,

      y:
        wallVector.x
    };

  const startSideA =
    dotProduct(
      startX -
        startProjection.x,
      startY -
        startProjection.y,
      normalA.x,
      normalA.y
    );

  const proposedSideA =
    dotProduct(
      proposedX -
        startProjection.x,
      proposedY -
        startProjection.y,
      normalA.x,
      normalA.y
    );

  const startMagnitude =
    Math.abs(
      startSideA
    );

  const proposedMagnitude =
    Math.abs(
      proposedSideA
    );

  if (
    startMagnitude <=
      WALL_COLLISION_EPSILON
  ) {
    return proposedMagnitude >
      WALL_COLLISION_EPSILON;
  }

  const crossesWallSide =
    proposedMagnitude >
      WALL_COLLISION_EPSILON &&
    Math.sign(
      proposedSideA
    ) !==
      Math.sign(
        startSideA
      );

  if (crossesWallSide) {
    return true;
  }

  const movedTowardWall =
    proposedMagnitude <
    startMagnitude -
      WALL_COLLISION_EPSILON;

  if (!movedTowardWall) {
    return false;
  }

  const proposedProjection =
    projectPointOntoWallSegment({
      x:
        proposedX,
      y:
        proposedY,
      segment
    });

  return Boolean(
    proposedProjection &&
    proposedProjection.distance <=
      WALL_COLLISION_BACKOFF_PX +
        WALL_COLLISION_EPSILON
  );
}

function projectPointOntoWallSegment({
  x,
  y,
  segment
}) {
  const wallX =
    segment.x2 -
    segment.x1;

  const wallY =
    segment.y2 -
    segment.y1;

  const wallLengthSquared =
    (
      wallX *
      wallX
    ) +
    (
      wallY *
      wallY
    );

  if (
    wallLengthSquared <=
      WALL_COLLISION_EPSILON
  ) {
    return null;
  }

  const wallT =
    clamp(
      dotProduct(
        x -
          segment.x1,
        y -
          segment.y1,
        wallX,
        wallY
      ) /
        wallLengthSquared,
      0,
      1
    );

  const projectedX =
    segment.x1 +
    wallX *
      wallT;

  const projectedY =
    segment.y1 +
    wallY *
      wallT;

  return {
    x:
      projectedX,

    y:
      projectedY,

    wallT,

    distance:
      Math.hypot(
        x -
          projectedX,
        y -
          projectedY
      )
  };
}

function findFirstWallCollision({
  startX,
  startY,
  proposedX,
  proposedY,
  wallSegments,
  profiler = null,
  scanCounterName = null,
  segmentCounterName = null
}) {
  if (
    Math.abs(
      proposedX -
      startX
    ) <=
      WALL_COLLISION_EPSILON &&
    Math.abs(
      proposedY -
      startY
    ) <=
      WALL_COLLISION_EPSILON
  ) {
    return null;
  }

  if (scanCounterName) {
    recordMovementProfilerCounter(
      profiler,
      scanCounterName
    );
  }

  let nearestCollision =
    null;

  let segmentsTested =
    0;

  for (
    const segment of
    wallSegments.length < WALL_COLLISION_INDEX_MINIMUM_SEGMENTS ? wallSegments :
      selectWallCollisionCandidates(wallSegments, startX, startY, proposedX, proposedY)
  ) {
    segmentsTested +=
      1;

    const collision =
      findMovementWallIntersection({
        startX,
        startY,
        proposedX,
        proposedY,
        segment
      });

    if (
      !collision
    ) {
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

  if (segmentCounterName) {
    recordMovementProfilerCounter(
      profiler,
      segmentCounterName,
      segmentsTested
    );
  }

  return nearestCollision;
}

function findMovementWallIntersection({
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
    WALL_COLLISION_EPSILON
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
      WALL_COLLISION_EPSILON ||
    movementT >
      1 +
      WALL_COLLISION_EPSILON ||
    wallT <
      -WALL_COLLISION_EPSILON ||
    wallT >
      1 +
      WALL_COLLISION_EPSILON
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

function selectClosestWallTangentRotation(
  segment,
  incomingRotation
) {
  const tangentA =
    Math.atan2(
      segment.y2 -
        segment.y1,
      segment.x2 -
        segment.x1
    );

  const tangentB =
    normaliseRotation(
      tangentA +
      Math.PI
    );

  const differenceA =
    Math.abs(
      signedAngleDifference(
        incomingRotation,
        tangentA
      )
    );

  const differenceB =
    Math.abs(
      signedAngleDifference(
        incomingRotation,
        tangentB
      )
    );

  return normaliseRotation(
    differenceA <=
      differenceB
      ? tangentA
      : tangentB
  );
}

function normaliseVectorComponents(
  x,
  y
) {
  const length =
    Math.hypot(
      x,
      y
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      WALL_COLLISION_EPSILON
  ) {
    return {
      x:
        1,

      y:
        0
    };
  }

  return {
    x:
      x /
      length,

    y:
      y /
      length
  };
}

function dotProduct(
  ax,
  ay,
  bx,
  by
) {
  return (
    ax *
    bx
  ) +
  (
    ay *
    by
  );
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

function signedAngleDifference(
  from,
  to
) {
  return normaliseRotation(
    to -
    from
  );
}

function normaliseRotation(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      (
        rotation + Math.PI
      ) %
        FULL_ROTATION +
      FULL_ROTATION
    ) %
      FULL_ROTATION
  ) -
    Math.PI;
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
