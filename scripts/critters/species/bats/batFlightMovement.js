// Purpose: Select and refresh flight targets, follow routes and resolve continuous movement.

import {
  BAT_MOVEMENT_STATES,
  BAT_WALL_COLLISION_EPSILON,
  BAT_ROUTE_LOOKAHEAD_STEPS,
  BAT_ROUTE_LOOKAHEAD_PX,
  BAT_WALL_COLLISION_BACKOFF_PX
} from "./batBehaviourConstants.js";

import {
  resolvePositiveNumber,
  shouldBeginChance,
  normaliseNonNegativeInteger,
  resolveNonNegativeNumber,
  normaliseRotation,
  rotateTowards,
  clamp
} from "./batBehaviourValues.js";

import {
  ensureBatGlideMotionState,
  updateBatGlideMotionProfile,
  updateBatGlideMovementHeading
} from "./batGlideMotion.js";

import {
  isBatPreyTargetKind,
  shouldBatHuntPrey,
  findBatReachablePreyTarget,
  findMutableCritterById,
  isBatPreyCandidate,
  resolveBatPreyTypeIds,
  createBatPreyRouteDestination
} from "./batPredation.js";

import {
  resolveBatSleepRoostTarget,
  chooseWallPerchTarget
} from "./batPerchSelection.js";

import {
  createBatWallRouteDestination,
  isBatRouteTarget,
  createBatTargetFromRouteDestination,
  createBatRouteDestinationId,
  createBatRouteTarget
} from "./batRouteTargets.js";

import {
  createOffscreenGlideTarget,
  createNoPerchOffscreenExitTarget,
  isBatOffscreenTarget
} from "./batSceneTargets.js";

import {
  isWallAttachmentCurrent
} from "../../../spatial/wallAttachments.js";

import {
  cancelBatNavigationRoute,
  isBatDirectPathClear,
  findBatNavigationRoute,
  isBatRouteWaypointUsable
} from "./batRouteNavigation.js";

import {
  resolveBatBlockingWallSegments
} from "./batWallSegments.js";

import {
  resolveNavigationHeading
} from "../../../spatial/navigationSteering.js";

import {
  resolveBatWallBlockedMovement
} from "./batMovementGeometry.js";

export function updateBatGlideTarget(
  critter,
  preset,
  target
) {
  critter.batMovementState =
    BAT_MOVEMENT_STATES.GLIDING;

  critter.batMovementStateRemainingMs =
    0;

  critter.batGlideTarget =
    target ??
    null;

  critter.batNoPerchOffscreenResting =
    false;

  applyBatGlideTargetSpeed(
    critter,
    preset,
    target
  );

  critter.currentTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        3.6
      )
    );

  ensureBatGlideMotionState(
    critter,
    preset
  );

  return critter;
}

export function applyBatGlideTargetSpeed(
  critter,
  preset,
  target
) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      resolvePositiveNumber(
        preset.baseSpeedPxPerSecond,
        210
      )
    );

  critter.currentSpeed =
    baseSpeed *
    (
      isBatPreyTargetKind(
        target?.kind,
        preset
      )
        ? resolvePositiveNumber(
            preset.preyHuntSpeedMultiplier,
            1.25
          )
        : 1
    );
}

export function resolveBatGlideTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime,
  skipPrey = false,
  forceWall = false,
  forceRoost = false
}) {
  if (forceRoost === true) {
    const roostTarget =
      resolveBatSleepRoostTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments
      });

    if (roostTarget) {
      return resolveBatDestinationGlideTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        destination:
          createBatWallRouteDestination(
            roostTarget,
            "roost"
          )
      }) ??
        roostTarget;
    }
  }

  if (
    forceRoost !==
      true &&
    skipPrey !==
      true &&
    forceWall !==
      true &&
    shouldBatHuntPrey({
      critter,
      preset,
      currentTime
    })
  ) {
    const preyTarget=findBatReachablePreyTarget({critter,preset,context,currentTime,
      resolveTarget:prey=>resolveBatPreyGlideTarget({critter,preset,context,sceneRect,wallSegments,prey})});
    if (preyTarget) return preyTarget;
  }

  if (
    forceRoost !==
      true &&
    forceWall !==
      true &&
    preset.allowOffscreenGlide ===
      true &&
    shouldBeginChance(
      critter.random,
      preset.offscreenGlideChance
    )
  ) {
    return createOffscreenGlideTarget({
      critter,
      preset,
      sceneRect
    });
  }

  const wallTarget =
    chooseWallPerchTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      previousWallId:
        critter.batPerchTarget?.wallId,
      requireRoostRegion:
        forceRoost ===
          true
    });

  if (wallTarget) {
    return resolveBatDestinationGlideTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      destination:
        createBatWallRouteDestination(
          wallTarget,
          wallTarget.roostRegion ===
            true
            ? "roost"
            : "wall"
        )
    }) ??
      wallTarget;
  }

  return createNoPerchOffscreenExitTarget({
    critter,
    preset,
    sceneRect
  });
}

export function resolveBatSpawnGlideTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments
}) {
  const roostTarget =
    resolveBatSleepRoostTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      allowFallback:
        false
    });

  if (roostTarget) {
    return resolveBatDestinationGlideTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      destination:
        createBatWallRouteDestination(
          roostTarget,
          "roost"
        )
    }) ??
      roostTarget;
  }

  return resolveBatGlideTarget({
    critter,
    preset,
    context,
    sceneRect,
    wallSegments,
    skipPrey:
      true,
    forceWall:
      true
  });
}

export function resolveBatOpportunisticPreyGlideTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime,
  target
}) {
  if (
    isBatPreyGlideTarget(
      target,
      preset
    ) ||
    !shouldBatHuntPrey({
      critter,
      preset,
      currentTime
    })
  ) {
    return null;
  }

  return findBatReachablePreyTarget({critter,preset,context,currentTime,
    resolveTarget:prey=>resolveBatPreyGlideTarget({critter,preset,context,sceneRect,wallSegments,prey})});
}

function isBatPreyGlideTarget(
  target,
  preset
) {
  return Boolean(
    isBatPreyTargetKind(
      target?.kind,
      preset
    ) ||
    (
      isBatRouteTarget(
        target
      ) &&
      (
        target.destination?.kind ===
          "prey" ||
        isBatPreyTargetKind(
          target.preyKind,
          preset
        ) ||
        isBatPreyTargetKind(
          target.destination?.targetKind,
          preset
        )
      )
    )
  );
}

export function refreshBatGlideTarget(
  critter,
  preset,
  context,
  currentTime,
  sceneRect = null,
  wallSegments = null
) {
  const target =
    critter.batGlideTarget;

  if (
    !target ||
    typeof target !==
      "object"
  ) {
    return null;
  }

  const wallTarget = target.kind === "wall" ? target : target.destination?.target;
  if (wallTarget?.kind === "wall" && !isWallAttachmentCurrent({
    wallId: wallTarget.wallId, x: wallTarget.wallX, y: wallTarget.wallY
  }, wallSegments ?? [])) {cancelBatNavigationRoute(context,critter);return null;}

  if (target.navigationPending) {
    const destination=resolveBatRouteDestination({critter,target,context,preset,currentTime});
    if (!destination) {cancelBatNavigationRoute(context,critter);return null;}
    const refreshed=resolveBatDestinationGlideTarget({critter,preset,context,sceneRect,wallSegments,destination});
    if (refreshed) updateBatGlideTarget(critter,preset,refreshed);
    return refreshed;
  }

  if (
    isBatRouteTarget(
      target
    )
  ) {
    const refreshedTarget =
      refreshBatRouteTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime,
        target
      });

    if (refreshedTarget) {
      critter.batGlideTarget =
        refreshedTarget;

      applyBatGlideTargetSpeed(
        critter,
        preset,
        refreshedTarget
      );
    }

    return refreshedTarget;
  }

  if (
    !isBatPreyTargetKind(
      target.kind,
      preset
    )
  ) {
    return target;
  }

  const prey =
    findMutableCritterById(
      context,
      target.critterId
    );

  if (
    !isBatPreyCandidate(
      prey,
      currentTime,
      resolveBatPreyTypeIds(
        preset
      ),
      critter
    )
  ) {
    return null;
  }

  const refreshedTarget =
    resolveBatPreyGlideTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      prey
    });

  if (!refreshedTarget) {
    return null;
  }

  critter.batGlideTarget =
    refreshedTarget;

  applyBatGlideTargetSpeed(
    critter,
    preset,
    refreshedTarget
  );

  return refreshedTarget;
}

function resolveBatPreyGlideTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  prey
}) {
  return resolveBatDestinationGlideTarget({
    critter,
    preset,
    context,
    sceneRect,
    wallSegments,
    destination:
      createBatPreyRouteDestination(
        prey
      )
  });
}

export function resolveBatDestinationGlideTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  destination,
  bypassCache = false
}) {
  const directTarget =
    createBatTargetFromRouteDestination(
      destination
    );

  if (!directTarget) {
    return null;
  }

  const directPathClear =
    isBatDirectPathClear({
      context,
      wallSegments,
      startX:
        critter.x,
      startY:
        critter.y,
      endX:
        directTarget.x,
      endY:
        directTarget.y
    });

  if (
    directPathClear
  ) {
    cancelBatNavigationRoute(context,critter);
    return directTarget;
  }

  const route =
    findBatNavigationRoute({
      bypassCache,
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      destination
    });

  if (route?.status==='pending') {
    const previous=critter.batGlideTarget;
    const sameDestination=previous?.destination &&
      createBatRouteDestinationId(previous.destination)===createBatRouteDestinationId(destination);
    const usable=sameDestination && previous.waypoints?.length &&
      isBatRouteWaypointUsable({context,wallSegments,startX:critter.x,startY:critter.y,waypoint:previous});
    return Object.freeze({...(usable ? previous : {}),kind:'route',navigationPending:true,
      destination,destinationKind:destination.kind,
      x:usable ? previous.x : critter.x,y:usable ? previous.y : critter.y,
      waypoints:usable ? previous.waypoints : Object.freeze([]),
      finalX:directTarget.x,finalY:directTarget.y,
      preyCritterId:destination.critterId,critterId:destination.critterId});
  }

  if (
    !route ||
    route.waypoints.length ===
      0
  ) {
    return null;
  }

  return createBatRouteTarget({
    route,
    destination
  });
}

function resolveBatRouteDestination({
  critter,
  target,
  context,
  preset,
  currentTime
}) {
  if (
    target?.destination?.kind ===
      "prey"
  ) {
    const prey =
      findMutableCritterById(
        context,
        target.destination?.critterId ??
          target.preyCritterId ??
          target.critterId
      );

    if (
      !isBatPreyCandidate(
        prey,
        currentTime,
        resolveBatPreyTypeIds(
          preset
        ),
        critter
      )
    ) {
      return null;
    }

    return createBatPreyRouteDestination(
      prey
    );
  }

  if (
    target?.destination?.kind ===
      "wall"
  ) {
    return createBatWallRouteDestination(
      target.destination.target,
      target.destination.purpose ??
        target.routePurpose ??
        "wall"
    );
  }

  return null;
}

function refreshBatRouteTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime,
  target
}) {
  const destination =
    resolveBatRouteDestination({
      critter,
      target,
      context,
      preset,
      currentTime
    });

  if (!destination) {
    return null;
  }

  const directTarget =
    createBatTargetFromRouteDestination(
      destination
    );

  if (!directTarget) {
    return null;
  }

  if (
    isBatDirectPathClear({
      context,
      wallSegments,
      startX:
        critter.x,
      startY:
        critter.y,
      endX:
        directTarget.x,
      endY:
        directTarget.y
    })
  ) {
    return directTarget;
  }

  const goalMoved = Math.hypot(directTarget.x-(target.routeGoalX ?? target.finalX),
    directTarget.y-(target.routeGoalY ?? target.finalY)) > 64;
  if (goalMoved) return resolveBatDestinationGlideTarget({critter,preset,context,sceneRect,
    wallSegments,destination,bypassCache:true});

  if (
    isBatRouteWaypointUsable({
      context,
      wallSegments,
      startX:
        critter.x,
      startY:
        critter.y,
      waypoint:
        {
          x:
            target.x,
          y:
            target.y
        }
    })
  ) {
    return Object.freeze({
      ...target,
      destination,
      destinationKind:
        destination.kind,
      finalX:
        directTarget.x,
      finalY:
        directTarget.y
    });
  }

  return resolveBatDestinationGlideTarget({
    critter,
    preset,
    context,
    sceneRect,
    wallSegments,
    destination
  });
}

export function resolveNextBatRouteTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime,
  target
}) {
  const destination =
    resolveBatRouteDestination({
      critter,
      target,
      context,
      preset,
      currentTime
    });

  if (!destination) {
    return null;
  }

  const directTarget =
    createBatTargetFromRouteDestination(
      destination
    );

  if (!directTarget) {
    return null;
  }

  if (
    isBatDirectPathClear({
      context,
      wallSegments,
      startX:
        critter.x,
      startY:
        critter.y,
      endX:
        directTarget.x,
      endY:
        directTarget.y
    })
  ) {
    return directTarget;
  }

  const waypoints =
    Array.isArray(
      target.waypoints
    )
      ? target.waypoints
      : [];

  const nextWaypointIndex =
    normaliseNonNegativeInteger(
      target.waypointIndex,
      0
    ) +
    1;

  if (
    nextWaypointIndex <
    waypoints.length
  ) {
    const nextWaypoint =
      waypoints[
        nextWaypointIndex
      ];

    // Arrival tolerance must not cut across the inside of a tight corner.
    if (!isBatRouteWaypointUsable({context,wallSegments,startX:critter.x,startY:critter.y,
      waypoint:nextWaypoint})) {
      if (Math.hypot(target.x-critter.x,target.y-critter.y)>BAT_WALL_COLLISION_EPSILON) return target;
      return resolveBatDestinationGlideTarget({critter,preset,context,sceneRect,wallSegments,
        destination,bypassCache:true});
    }
    return createBatRouteTarget({
      route:
        {
          routeId:
            target.routeId,
          waypoints,
        goalX:target.routeGoalX,
        goalY:target.routeGoalY
        },
      destination,
      waypointIndex:
        nextWaypointIndex
    });
  }

  return resolveBatDestinationGlideTarget({
    critter,
    preset,
    context,
    sceneRect,
    wallSegments,
    destination
  });
}

export function advanceBatRouteTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime,
  deltaMS,
  target
}) {
  if (
    !isBatRouteTarget(
      target
    )
  ) {
    return target;
  }

  let advancedTarget =
    target;

  for (
    let stepIndex = 0;
    stepIndex <
      BAT_ROUTE_LOOKAHEAD_STEPS;
    stepIndex += 1
  ) {
    if (
      !isBatRouteTarget(
        advancedTarget
      )
      || advancedTarget.navigationPending
    ) {
      return advancedTarget;
    }

    const distanceToWaypoint =
      Math.hypot(
        advancedTarget.x -
          critter.x,
        advancedTarget.y -
          critter.y
      );

    if (
      distanceToWaypoint >
        resolveBatRouteLookaheadPx(
          preset,
          critter,
          deltaMS
        )
    ) {
      return advancedTarget;
    }

    const nextRouteTarget =
      resolveNextBatRouteTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime,
        target:
          advancedTarget
      });

    if (!nextRouteTarget) {
      return advancedTarget;
    }

    if (
      isBatRouteTarget(
        nextRouteTarget
      ) &&
      !isBatRouteWaypointUsable({
        context,
        wallSegments,
        startX:
          critter.x,
        startY:
          critter.y,
        waypoint:
          {
            x:
              nextRouteTarget.x,
            y:
              nextRouteTarget.y
          }
      })
    ) {
      return advancedTarget;
    }

    updateBatGlideTarget(
      critter,
      preset,
      nextRouteTarget
    );

    advancedTarget =
      nextRouteTarget;
  }

  return advancedTarget;
}

export function resolveBatRouteLookaheadPx(
  preset,
  critter = null,
  deltaMS = 0
) {
  const configuredLookahead =
    Math.max(
      resolveNonNegativeNumber(
        preset.glideArrivalRadiusPx,
        18
      ),
      resolveNonNegativeNumber(
        preset.navigationRouteLookaheadPx,
        BAT_ROUTE_LOOKAHEAD_PX
      )
    );

  const deltaSeconds =
    Math.max(
      0,
      resolveNonNegativeNumber(
        deltaMS,
        0
      ) /
        1000
    );

  const currentSpeed =
    critter
      ? resolvePositiveNumber(
          critter.currentSpeed,
          resolvePositiveNumber(
            critter.baseSpeed,
            resolvePositiveNumber(
              preset.baseSpeedPxPerSecond,
              210
            )
          )
        )
      : 0;

  return Math.max(
    configuredLookahead,
    currentSpeed *
      deltaSeconds
  );
}

export function continueBatRouteMovement({
  critter,
  preset,
  context,
  wallSegments,
  sceneRect,
  deltaMS,
  previousTarget,
  movementResult,
  nextTarget
}) {
  if (
    !isBatRouteTarget(
      previousTarget
    ) ||
    !nextTarget ||
    nextTarget.navigationPending ||
    movementResult?.blockedByWall ===
      true
  ) {
    return movementResult;
  }

  const remainingDeltaMS =
    resolveBatMovementRemainingDeltaMS({
      movementResult,
      deltaMS
    });

  if (
    remainingDeltaMS <=
      BAT_WALL_COLLISION_EPSILON
  ) {
    return movementResult;
  }

  const continuedMovementResult =
    moveBatTowardTarget({
      critter,
      preset,
      target:
        nextTarget,
      context,
      wallSegments,
      sceneRect,
      deltaMS:
        remainingDeltaMS,
      movementOrigin: {
        x: movementResult.attemptedStartX,
        y: movementResult.attemptedStartY
      }
    });

  return mergeBatMovementResults(
    movementResult,
    continuedMovementResult
  );
}

function resolveBatMovementRemainingDeltaMS({
  movementResult,
  deltaMS
}) {
  const availableStepPx =
    resolveNonNegativeNumber(
      movementResult?.availableMovementStepPx,
      0
    );

  if (
    availableStepPx <=
      BAT_WALL_COLLISION_EPSILON
  ) {
    return 0;
  }

  const usedStepPx =
    resolveNonNegativeNumber(
      movementResult?.movementStepPx,
      0
    );

  const remainingStepPx =
    Math.max(
      0,
      availableStepPx -
        usedStepPx
    );

  if (
    remainingStepPx <=
      BAT_WALL_COLLISION_EPSILON
  ) {
    return 0;
  }

  return (
    resolveNonNegativeNumber(
      deltaMS,
      0
    ) *
    remainingStepPx
  ) /
    availableStepPx;
}

function mergeBatMovementResults(
  firstMovementResult,
  secondMovementResult
) {
  if (!secondMovementResult) {
    return firstMovementResult;
  }

  return Object.freeze({
    ...secondMovementResult,
    moved:
      firstMovementResult?.moved ===
        true ||
      secondMovementResult.moved ===
        true,
    attemptedStartX:
      firstMovementResult?.attemptedStartX ??
      secondMovementResult.attemptedStartX,
    attemptedStartY:
      firstMovementResult?.attemptedStartY ??
      secondMovementResult.attemptedStartY,
    movementStepPx:
      resolveNonNegativeNumber(
        firstMovementResult?.movementStepPx,
        0
      ) +
      resolveNonNegativeNumber(
        secondMovementResult.movementStepPx,
        0
      ),
    availableMovementStepPx:
      resolveNonNegativeNumber(
        firstMovementResult?.availableMovementStepPx,
        0
      ) +
      resolveNonNegativeNumber(
        secondMovementResult.availableMovementStepPx,
        0
      )
  });
}

export function recoverBlockedBatRouteTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime,
  target
}) {
  const destination =
    resolveBatRouteDestination({
      critter,
      target,
      context,
      preset,
      currentTime
    });

  if (!destination) {
    return null;
  }

  return resolveBatDestinationGlideTarget({
    bypassCache:true,
    critter,
    preset,
    context,
    sceneRect,
    wallSegments,
    destination
  });
}

export function moveBatTowardTarget({
  critter,
  preset,
  target,
  context,
  wallSegments,
  sceneRect,
  deltaMS,
  movementOrigin = null
}) {
  const startX =
    critter.x;

  const startY =
    critter.y;

  const dx =
    target.x -
    startX;

  const dy =
    target.y -
    startY;

  const distance =
    Math.hypot(
      dx,
      dy
    );

  if (
    distance <=
      0.000001
  ) {
    return Object.freeze({
      moved:
        false,
      distanceToTarget:
        0,
      x:
        critter.x,
      y:
        critter.y,
      rotation:
        critter.rotation,
      distanceBeforeMove:
        distance,
      movementStepPx:
        0,
      availableMovementStepPx:
        0
    });
  }

  const deltaSeconds =
    deltaMS /
    1000;

  const targetRotation =
    Math.atan2(
      dy,
      dx
    );

  const glideMotion =
    updateBatGlideMotionProfile({
      critter,
      preset,
      deltaMS,
      deltaSeconds,
      distance
    });

  const turnRate =
    resolvePositiveNumber(
      critter.currentTurnRate,
      resolvePositiveNumber(
        preset.turnRateRadiansPerSecond,
        3.6
      )
    );

  let movementRotation =
    updateBatGlideMovementHeading({
      critter,
      preset,
      desiredMovementRotation:
        normaliseRotation(
          targetRotation +
            glideMotion.headingOffset
        ),
      turnRate,
      deltaSeconds
    });

  const speed =
    resolvePositiveNumber(
      critter.currentSpeed,
      resolvePositiveNumber(
        critter.baseSpeed,
        resolvePositiveNumber(
          preset.baseSpeedPxPerSecond,
          210
        )
      )
    );

  const availableStep =
    speed *
    glideMotion.speedMultiplier *
    deltaSeconds;

  let step =
    Math.min(
      distance,
      availableStep
    );

  const blockingWalls=resolveBatBlockingWallSegments(context,wallSegments);
  movementRotation=resolveNavigationHeading({start:critter,target,heading:movementRotation,
    stepPx:step,wallSegments:blockingWalls});
  critter.batGlideHeadingRadians=movementRotation;
  const visualRotation =
    normaliseRotation(
      movementRotation +
        glideMotion.bankOffset
    );

  critter.rotation =
    rotateTowards(
      critter.rotation,
      visualRotation,
      turnRate *
        deltaSeconds
    );

  let proposedX =
    startX;

  let proposedY =
    startY;

  if (
    step >=
      distance
  ) {
    proposedX =
      target.x;

    proposedY =
      target.y;
  } else {
    proposedX +=
      Math.cos(
        movementRotation
      ) *
      step;

    proposedY +=
      Math.sin(
        movementRotation
      ) *
      step;
  }

  if (
    preset.allowOffscreenGlide !==
      true &&
    !isBatOffscreenTarget(
      target
    )
  ) {
    proposedX =
      clamp(
        proposedX,
        sceneRect.left,
        sceneRect.right
      );

    proposedY =
      clamp(
        proposedY,
        sceneRect.top,
        sceneRect.bottom
      );
  }

  // The shared resolver receives one straight sweep per update. Keep the
  // corner as this frame's endpoint if carrying on would make that sweep
  // cross a wall, even when both individual movement legs are clear.
  if (movementOrigin && !isBatDirectPathClear({context,wallSegments,
    startX:movementOrigin.x,startY:movementOrigin.y,endX:proposedX,endY:proposedY})) {
    proposedX=startX;
    proposedY=startY;
    step=0;
  }

  const wallMovement =
    resolveBatWallBlockedMovement({
      startX,
      startY,
      proposedX,
      proposedY,
      rotation:
        movementRotation,
      wallSegments: blockingWalls,
      backoffPx:
        Math.max(
          BAT_WALL_COLLISION_BACKOFF_PX,
          resolveNonNegativeNumber(
            preset.perchWallOffsetPx,
            6
          )
        )
    });

  critter.x =
    wallMovement.x;

  critter.y =
    wallMovement.y;

  return Object.freeze({
    moved:
      step >
      0,
    x:
      critter.x,
    y:
      critter.y,
    rotation:
      critter.rotation,
    attemptedStartX:
      startX,
    attemptedStartY:
      startY,
    attemptedEndX:
      proposedX,
    attemptedEndY:
      proposedY,
    finalX:
      critter.x,
    finalY:
      critter.y,
    targetKind:
      target.kind,
    distanceBeforeMove:
      distance,
    movementStepPx:
      step,
    availableMovementStepPx:
      availableStep,
    distanceToTarget:
      Math.hypot(
        target.x -
          critter.x,
        target.y -
          critter.y
      ),
    glideHeadingOffset:
      glideMotion.headingOffset,
    glideBankOffset:
      glideMotion.bankOffset,
    glideSpeedMultiplier:
      glideMotion.speedMultiplier,
    glideMovementHeading:
      movementRotation,
    darting:
      glideMotion.darting ===
      true,
    blocked:
      wallMovement.blocked,
    blockedByWall:
      wallMovement.blockedByWall,
    wallId:
      wallMovement.wallId,
    wallSegment:
      wallMovement.wallSegment,
    collisionX:
      wallMovement.collisionX,
    collisionY:
      wallMovement.collisionY,
    normalX:
      wallMovement.normalX,
    normalY:
      wallMovement.normalY,
    tangentX:
      wallMovement.tangentX,
    tangentY:
      wallMovement.tangentY
  });
}
