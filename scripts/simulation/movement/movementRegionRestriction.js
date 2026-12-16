// scripts/simulation/movement/movementRegionRestriction.js

import {
  doesRegionRestrictionSegmentRequireDetailedProbing,
  isPointAllowedByRegionExclusion
} from "../../spatial/regionRestrictionIndex.js";

import {
  MOVEMENT_BOUNDARY_MODES,
  normaliseMovementConfiguration,
  resolveCritterTurnRate
} from "./movementConfiguration.js";

import {
  normaliseSceneRectangle,
  normaliseRotation,
  interpolateRotation
} from "./movementBoundary.js";

import {
  recordMovementProfilerCounter
} from "./movementProfiler.js";

import {
  randomRange,
  selectNewSteeringSegment
} from "./movementSteering.js";


const REGION_MOVEMENT_EPSILON =
  0.000001;

const REGION_MOVEMENT_EDGE_SEARCH_STEPS =
  12;

const REGION_RECOVERY_SAMPLE_ATTEMPTS =
  32;

/**
 * Resolve whether the current point is invalid under an active Region
 * restriction and, when possible, recover it by sampling an allowed Region
 * point.
 *
 * @param {object} options - Recovery options.
 * @returns {object|null} Recovery result or null when no recovery is needed.
 */
export function resolveCurrentRegionRecovery({
  critter,
  context,
  rectangle
}) {
  if (
    !isRegionRestrictionActive(
      context,
      critter
    )
  ) {
    return null;
  }

  if (
    !doesMovementRequireDetailedRegionProbing({
      context,
      startX:
        critter.x,
      startY:
        critter.y,
      endX:
        critter.x,
      endY:
        critter.y
    })
  ) {
    return null;
  }

  if (
    isMovementPointAllowedByRegion(
      context,
      critter.x,
      critter.y,
      critter
    )
  ) {
    return null;
  }

  const sampledPoint =
    sampleAllowedMovementRegionPoint({
      context,
      critter,
      rectangle
    });

  if (
    sampledPoint &&
    Number.isFinite(
      sampledPoint.x
    ) &&
    Number.isFinite(
      sampledPoint.y
    )
  ) {
    critter.x =
      sampledPoint.x;

    critter.y =
      sampledPoint.y;

    critter.rotation =
      normaliseRotation(
        critter.rotation +
        Math.PI
      );

    selectNewSteeringSegment(
      critter,
      normaliseMovementConfiguration(
        critter.movementConfiguration ??
        critter.preset ??
        {
          boundaryMode:
            MOVEMENT_BOUNDARY_MODES.CLAMP
        }
      )
    );

    return Object.freeze({
      moved:
        true,

      recovered:
        true
    });
  }

  critter.rotation =
    normaliseRotation(
      critter.rotation +
      Math.PI
    );

  return Object.freeze({
    moved:
      false,

    recovered:
      false
  });
}

/**
 * Apply Region containment to one already wall/bounds-corrected movement
 * candidate.
 *
 * @param {object} options - Region movement options.
 * @returns {Readonly<object>} Movement result after Region containment.
 */
export function resolveRegionRestrictedMovement({
  context,
  critter,
  startX,
  startY,
  attemptedEndX,
  attemptedEndY,
  movement
}) {
  if (
    !isRegionRestrictionActive(
      context,
      critter
    )
  ) {
    return movement;
  }

  if (
    !doesMovementRequireDetailedRegionProbing({
      context,
      startX,
      startY,
      endX:
        movement.x,
      endY:
        movement.y
    }) ||
    isMovementPointAllowedByRegion(
      context,
      movement.x,
      movement.y,
      critter
    )
  ) {
    return Object.freeze({
      ...movement,

      blockedByRegion:
        false,

      regionRestricted:
        true,

      regionRecovered:
        false,

      regionRecoveryFailed:
        false,

      boundaryAvoided:
        movement.boundaryAvoided ===
        true,

      attemptedStartX:
        movement.attemptedStartX ??
        startX,

      attemptedStartY:
        movement.attemptedStartY ??
        startY,

      attemptedEndX:
        movement.attemptedEndX ??
        attemptedEndX,

      attemptedEndY:
        movement.attemptedEndY ??
        attemptedEndY,

      finalX:
        movement.finalX ??
        movement.x,

      finalY:
        movement.finalY ??
        movement.y
    });
  }

  const avoidanceRotation =
    resolveRegionAvoidanceRotation({
      context,
      critter,
      startX,
      startY,
      movement
    });

  applyRegionAvoidanceSteering({
    critter,
    targetRotation:
      avoidanceRotation
  });

  if (
    isWarmupRegionMovementContext(
      context
    )
  ) {
    const rotation =
      interpolateRotation(
        movement.rotation,
        avoidanceRotation,
        0.65
      );

    return Object.freeze({
      blocked:
        true,

      blockedByWall:
        false,

      blockedByRegion:
        true,

      regionRestricted:
        true,

      regionRecovered:
        false,

      regionRecoveryFailed:
        false,

      boundaryAvoided:
        movement.boundaryAvoided ===
        true,

      x:
        startX,

      y:
        startY,

      rotation,

      attemptedStartX:
        startX,

      attemptedStartY:
        startY,

      attemptedEndX,

      attemptedEndY,

      finalX:
        startX,

      finalY:
        startY,

      approachRotation:
        movement.rotation,

      incomingRotation:
        movement.rotation
    });
  }

  const boundaryPoint =
    resolveFurthestAllowedRegionMovementPoint({
      context,
      critter,
      startX,
      startY,
      endX:
        movement.x,
      endY:
        movement.y
    });

  const finalX =
    boundaryPoint?.x ??
    startX;

  const finalY =
    boundaryPoint?.y ??
    startY;

  return Object.freeze({
    blocked:
      true,

    blockedByWall:
      false,

    blockedByRegion:
      true,

    regionRestricted:
      true,

    regionRecovered:
      false,

    regionRecoveryFailed:
      false,

    boundaryAvoided:
      movement.boundaryAvoided ===
      true,

    x:
      finalX,

    y:
      finalY,

    rotation:
      interpolateRotation(
        movement.rotation,
        avoidanceRotation,
        0.65
      ),

    attemptedStartX:
      startX,

    attemptedStartY:
      startY,

    attemptedEndX,

    attemptedEndY,

    finalX:
      finalX,

    finalY:
      finalY,

    approachRotation:
      movement.rotation,

    incomingRotation:
      movement.rotation
  });
}

function doesMovementRequireDetailedRegionProbing({
  context,
  startX,
  startY,
  endX,
  endY
}) {
  recordMovementProfilerCounter(
    context,
    "regionRestrictionBroadPhaseChecks"
  );

  const requiresDetailedProbing =
    doesRegionRestrictionSegmentRequireDetailedProbing(
      resolveMovementRegionRestrictionIndex(
        context
      ),
      startX,
      startY,
      endX,
      endY
    );

  recordMovementProfilerCounter(
    context,
    requiresDetailedProbing
      ? "regionRestrictionDetailedProbePaths"
      : "regionRestrictionBroadPhaseFastPaths"
  );

  return requiresDetailedProbing;
}

function isWarmupRegionMovementContext(
  context
) {
  return context?.warmup ===
    true ||
    context?.frame?.warmup ===
      true;
}

function resolveFurthestAllowedRegionMovementPoint({
  context,
  critter,
  startX,
  startY,
  endX,
  endY
}) {
  if (
    !isMovementPointAllowedByRegion(
      context,
      startX,
      startY,
      critter
    )
  ) {
    return null;
  }

  if (
    !Number.isFinite(
      endX
    ) ||
    !Number.isFinite(
      endY
    )
  ) {
    return null;
  }

  const deltaX =
    endX -
    startX;

  const deltaY =
    endY -
    startY;

  const distance =
    Math.hypot(
      deltaX,
      deltaY
    );

  if (
    distance <=
    REGION_MOVEMENT_EPSILON
  ) {
    return null;
  }

  let low =
    0;

  let high =
    1;

  let bestPoint =
    null;

  for (
    let index = 0;
    index < REGION_MOVEMENT_EDGE_SEARCH_STEPS;
    index += 1
  ) {
    recordMovementProfilerCounter(
      context,
      "regionRestrictionEdgeRefinements"
    );

    const ratio =
      (
        low +
        high
      ) /
      2;

    const x =
      startX +
      deltaX *
        ratio;

    const y =
      startY +
      deltaY *
        ratio;

    if (
      isMovementPointAllowedByRegion(
        context,
        x,
        y,
        critter
      )
    ) {
      low =
        ratio;

      bestPoint =
        Object.freeze({
          x,
          y,
          ratio
        });
    } else {
      high =
        ratio;
    }
  }

  if (
    !bestPoint ||
    Math.hypot(
      bestPoint.x -
        startX,
      bestPoint.y -
        startY
    ) <=
      REGION_MOVEMENT_EPSILON
  ) {
    return null;
  }

  return bestPoint;
}

function resolveRegionAvoidanceRotation({
  context,
  critter,
  startX,
  startY,
  movement
}) {
  const sampledPoint =
    sampleAllowedMovementRegionPoint({
      context,
      critter,
      rectangle:
        context.sceneRect
    });

  if (
    sampledPoint &&
    Number.isFinite(
      sampledPoint.x
    ) &&
    Number.isFinite(
      sampledPoint.y
    ) &&
    Math.hypot(
      sampledPoint.x -
        startX,
      sampledPoint.y -
        startY
    ) >
      REGION_MOVEMENT_EPSILON
  ) {
    return normaliseRotation(
      Math.atan2(
        sampledPoint.y -
          startY,
        sampledPoint.x -
          startX
      )
    );
  }

  const attemptedRotation =
    Math.hypot(
      movement.x -
        startX,
      movement.y -
        startY
    ) >
      REGION_MOVEMENT_EPSILON
      ? Math.atan2(
          movement.y -
            startY,
          movement.x -
            startX
        )
      : movement.rotation;

  return normaliseRotation(
    attemptedRotation +
      Math.PI +
      randomRange(
        critter.random,
        -Math.PI / 6,
        Math.PI / 6
      )
  );
}

function applyRegionAvoidanceSteering({
  critter,
  targetRotation
}) {
  const difference =
    signedRotationDifference(
      critter.rotation,
      targetRotation
    );

  const direction =
    difference >=
      0
      ? 1
      : -1;

  critter.steeringRate =
    resolveCritterTurnRate(
      critter
    ) *
    direction *
    randomRange(
      critter.random,
      0.65,
      1.2
    );

  critter.steeringRemainingMs =
    randomRange(
      critter.random,
      350,
      900
    );
}


function signedRotationDifference(
  from,
  to
) {
  return normaliseRotation(
    to -
      from
  );
}

function isRegionRestrictionActive(
  context,
  critter = null
) {
  if (
    isCritterFreeFromRequiredRegionRestriction(
      critter,
      context
    ) &&
    hasExcludeRegionRestriction(
      context
    ) !==
      true
  ) {
    return false;
  }

  if (
    context &&
    typeof context ===
      "object" &&
    Object.prototype.hasOwnProperty.call(
      context,
      "regionRestrictionActive"
    )
  ) {
    return context.regionRestrictionActive ===
      true;
  }

  return (
    context?.regionRestrictionDiagnostics?.active ===
      true ||
    context?.environment?.isRegionRestrictionActive?.() ===
      true ||
    context?.environment?.regionRestrictionDiagnostics?.active ===
      true
  );
}

function isCritterFreeFromRequiredRegionRestriction(
  critter,
  context
) {
  if (
    critter?.regionRestrictionFree !==
      true &&
    critter?.spawnRegionFree !==
      true
  ) {
    return false;
  }

  if (
    hasRequiredRegionRestriction(
      context
    ) !==
      true
  ) {
    return false;
  }

  return true;
}

function hasRequiredRegionRestriction(
  context
) {
  const index =
    resolveMovementRegionRestrictionIndex(
      context
    );

  if (
    Array.isArray(
      index?.confineTags
    )
  ) {
    return index.confineTags.length >
      0;
  }

  return false;
}

function hasExcludeRegionRestriction(
  context
) {
  const index =
    resolveMovementRegionRestrictionIndex(
      context
    );

  if (
    Array.isArray(
      index?.excludeTags
    )
  ) {
    return index.excludeTags.length >
      0;
  }

  return false;
}

function isMovementPointAllowedByRegion(
  context,
  x,
  y,
  critter = null
) {
  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return false;
  }

  recordMovementProfilerCounter(
    context,
    "regionRestrictionPointChecks"
  );

  if (
    isCritterFreeFromRequiredRegionRestriction(
      critter,
      context
    )
  ) {
    return isPointAllowedByRegionExclusion(
      resolveMovementRegionRestrictionIndex(
        context
      ),
      x,
      y
    );
  }

  if (
    typeof context?.isMovementPointAllowed ===
      "function"
  ) {
    return context.isMovementPointAllowed(
      x,
      y
    ) !==
      false;
  }

  if (
    typeof context?.environment?.isMovementPointAllowed ===
      "function"
  ) {
    return context.environment.isMovementPointAllowed(
      x,
      y
    ) !==
      false;
  }

  if (
    typeof context?.environment?.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return context.environment.isPointAllowedByRegionRestriction(
      x,
      y
    ) !==
      false;
  }

  return true;
}

function resolveMovementRegionRestrictionIndex(
  context
) {
  if (
    context &&
    typeof context ===
      "object" &&
    Object.prototype.hasOwnProperty.call(
      context,
      "regionRestrictionIndex"
    )
  ) {
    return context.regionRestrictionIndex ??
      null;
  }

  const environment =
    context?.environment;

  if (
    environment &&
    typeof environment ===
      "object" &&
    Object.prototype.hasOwnProperty.call(
      environment,
      "regionRestrictionIndex"
    )
  ) {
    return environment.regionRestrictionIndex ??
      null;
  }

  return environment?.getRegionRestrictionIndex?.() ??
    null;
}

function sampleAllowedMovementRegionPoint({
  context,
  critter,
  rectangle
}) {
  const random =
    typeof critter?.random ===
      "function"
      ? critter.random
      : Math.random;

  if (
    isCritterFreeFromRequiredRegionRestriction(
      critter,
      context
    ) &&
    hasExcludeRegionRestriction(
      context
    )
  ) {
    return sampleMovementPointAllowedByRegionExclusion({
      context,
      random,
      rectangle
    });
  }

  const options = {
    random:
      random,

    sceneRect:
      rectangle,

    maximumAttempts:
      REGION_RECOVERY_SAMPLE_ATTEMPTS
  };

  if (
    typeof context?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return context.sampleAllowedRegionPoint(
      options
    );
  }

  if (
    typeof context?.environment?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return context.environment.sampleAllowedRegionPoint(
      options
    );
  }

  return null;
}

function sampleMovementPointAllowedByRegionExclusion({
  context,
  random,
  rectangle
}) {
  const bounds =
    normaliseSceneRectangle(
      rectangle
    );

  for (
    let attempt = 0;
    attempt < REGION_RECOVERY_SAMPLE_ATTEMPTS;
    attempt += 1
  ) {
    const point = {
      x:
        bounds.left +
        random() *
          bounds.width,
      y:
        bounds.top +
        random() *
          bounds.height
    };

    if (
      isPointAllowedByRegionExclusion(
        resolveMovementRegionRestrictionIndex(
          context
        ),
        point.x,
        point.y
      )
    ) {
      return point;
    }
  }

  return null;
}
