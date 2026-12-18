// Purpose: Initialize and update bat hunting, sleeping, perching and gliding state.

import {
  isUsableBat,
  normaliseSceneRectangleOrNull,
  normaliseNonNegativeNumber,
  normaliseFiniteNumber,
  createBatMovementResult,
  resolveNonNegativeNumber,
  resolvePositiveNumber,
  randomRangeFromTuple
} from "./batBehaviourValues.js";

import {
  resolveBatWallSegments,
  resolveBatBlockingWallSegments
} from "./batWallSegments.js";

import {
  resolveBatSpawnGlideTarget,
  resolveBatGlideTarget,
  resolveBatDestinationGlideTarget,
  refreshBatGlideTarget,
  resolveBatOpportunisticPreyGlideTarget,
  updateBatGlideTarget,
  advanceBatRouteTarget,
  resolveBatRouteLookaheadPx,
  moveBatTowardTarget,
  recoverBlockedBatRouteTarget,
  resolveNextBatRouteTarget,
  continueBatRouteMovement,
  applyBatGlideTargetSpeed
} from "./batFlightMovement.js";

import {
  chooseWallPerchTarget,
  resolveBatSleepRoostTarget,
  createBatPerchTargetFromWallCollision
} from "./batPerchSelection.js";

import {
  createNoPerchOffscreenExitTarget,
  isSyntheticSceneBoundaryPerchTarget,
  applyBatSceneVisibility,
  isNoPerchOffscreenExitTarget
} from "./batSceneTargets.js";

import {
  resolveMovementProfiler,
  beginMovementProfilerDetail,
  completeMovementProfilerDetail
} from "../../../simulation/movement/movementProfiler.js";

import {
  restoreConsumedBatPrey,
  isBatFedFromFeeding,
  isBatPreyTargetKind,
  findMutableCritterById,
  hasBatCaughtPrey,
  consumeBatPrey,
  shouldUseAdjacentPreyHungerOverride,
  findBatPrey
} from "./batPredation.js";

import {
  BAT_MOVEMENT_STATES,
  BAT_ROUTE_LOOKAHEAD_STEPS,
  BAT_WALL_COLLISION_EPSILON
} from "./batBehaviourConstants.js";

import {
  isWallAttachmentCurrent
} from "../../../spatial/wallAttachments.js";

import {
  shouldBatSleepRoost
} from "./batSleepState.js";

import {
  findNearestTokenApproachThreat
} from "./batTokenThreats.js";

import {
  isBatWallTargetInRoostRegion
} from "./batRoostRegions.js";

import {
  createBatWallRouteDestination,
  isBatRouteTarget
} from "./batRouteTargets.js";

import {
  ensureBatGlideAnimationState,
  updateBatWingAnimation,
  setBatAnimationFrameSet,
  BAT_ANIMATION_FRAME_SETS
} from "./batAnimation.js";

import {
  resolveSafeNavigationWaypoint
} from "../../../spatial/navigationSteering.js";

import {
  initialiseBatGlideMotionState,
  clearBatGlideDartState
} from "./batGlideMotion.js";

import {
  isBatDirectPathClear
} from "./batRouteNavigation.js";

/**
 * Initialise or reset one bat's wall-perch movement state.
 *
 * @param {object} critter - Mutable bat runtime state.
 * @param {object} preset - Active preset.
 * @param {object} [context={}] - Optional placement context.
 * @returns {object} The same critter.
 */
export function initialiseBatBehaviourState(
  critter,
  preset,
  context = {}
) {
  if (
    !isUsableBat(
      critter
    )
  ) {
    return critter;
  }

  const sceneRect =
    normaliseSceneRectangleOrNull(
      context.sceneRect
    );

  const wallSegments =
    resolveBatWallSegments(
      context,
      sceneRect
    );

  if (
    critter.spawnRegionSpawn ===
      true
  ) {
    critter.batPerchTarget =
      null;

    enterBatGlidingState(
      critter,
      preset,
      resolveBatSpawnGlideTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments
      })
    );

    critter.lastBatMovementResult =
      null;

    return critter;
  }

  const perchTarget =
    chooseWallPerchTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments
    });

  if (perchTarget) {
    applyBatPerch(
      critter,
      preset,
      perchTarget
    );
  } else {
    enterBatGlidingState(
      critter,
      preset,
      createNoPerchOffscreenExitTarget({
        critter,
        preset,
        sceneRect
      })
    );
  }

  critter.lastBatMovementResult =
    null;

  return critter;
}

/**
 * Update one bat's perch/glide/hunt behaviour.
 *
 * Bats rest on wall geometry, then glide to another wall. When configured,
 * they may choose a point beyond the Scene rectangle before returning to a
 * wall. Nearby configured prey are preferred as hunt targets and are hidden for
 * a short local cooldown when caught.
 *
 * @param {object} critter - Mutable bat runtime state.
 * @param {object} [context={}] - CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateBatBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableBat(
      critter
    )
  ) {
    return null;
  }

  const preset =
    context.preset ??
    critter.preset;

  if (
    !preset ||
    typeof preset !==
      "object"
  ) {
    return null;
  }

  const deltaMS =
    normaliseNonNegativeNumber(
      context.deltaMS ??
        context.frame?.deltaMS,
      0
    );

  if (
    deltaMS <=
      0
  ) {
    return null;
  }

  const sceneRect =
    normaliseSceneRectangleOrNull(
      context.sceneRect ??
        context.frame?.sceneRect
    );

  if (!sceneRect) {
    return null;
  }

  const currentTime =
    normaliseFiniteNumber(
      context.currentTime ??
        context.frame?.currentTime,
      Date.now()
    );

  const profiler=resolveMovementProfiler(context);
  let detail=beginMovementProfilerDetail(profiler);
  restoreConsumedBatPrey(
    context,
    currentTime
  );
  completeMovementProfilerDetail(profiler,"preyRestore",detail);
  detail=beginMovementProfilerDetail(profiler);

  const wallSegments =
    resolveBatWallSegments(
      context,
      sceneRect
    );

  ensureBatBehaviourState(
    critter,
    preset,
    {
      ...context,
      sceneRect,
      wallSegments
    }
  );
  completeMovementProfilerDetail(profiler,"wallAndStatePreparation",detail);
  detail=beginMovementProfilerDetail(profiler);

  if (
    critter.batMovementState ===
      BAT_MOVEMENT_STATES.PERCHED
  ) {
    const perchedResult =
      updatePerchedBat(
        critter,
        preset,
        {
          context,
          sceneRect,
          wallSegments,
          deltaMS,
          currentTime
        }
      );

    completeMovementProfilerDetail(profiler,"perchedBehaviour",detail);
    critter.lastBatMovementResult =
      perchedResult;

    return perchedResult;
  }

  const glidingResult =
    updateGlidingBat(
      critter,
      preset,
      {
        context,
        sceneRect,
        wallSegments,
        deltaMS,
        currentTime
      }
    );

  completeMovementProfilerDetail(profiler,"glidingBehaviour",detail);
  critter.lastBatMovementResult =
    glidingResult;

  return glidingResult;
}

function ensureBatBehaviourState(
  critter,
  preset,
  context
) {
  if (
    Object.values(
      BAT_MOVEMENT_STATES
    ).includes(
      critter.batMovementState
    )
  ) {
    return;
  }

  initialiseBatBehaviourState(
    critter,
    preset,
    context
  );
}

function updatePerchedBat(
  critter,
  preset,
  {
    context,
    sceneRect,
    wallSegments,
    deltaMS,
    currentTime
  }
) {
  critter.currentSpeed =
    0;

  critter.currentTurnRate =
    0;

  const perch = critter.batPerchTarget;
  if (perch?.kind === "wall" && !isWallAttachmentCurrent({
    wallId: perch.wallId, x: perch.wallX, y: perch.wallY
  }, wallSegments)) {
    enterBatGlidingState(critter, preset, resolveBatGlideTarget({
      critter, preset, context, sceneRect, wallSegments, currentTime
    }));
    return updateGlidingBat(critter, preset, {context, sceneRect, wallSegments, deltaMS, currentTime});
  }

  if (
    isSyntheticSceneBoundaryPerchTarget(
      critter.batPerchTarget
    )
  ) {
    enterBatGlidingState(
      critter,
      preset,
      createNoPerchOffscreenExitTarget({
        critter,
        preset,
        sceneRect
      })
    );

    return updateGlidingBat(
      critter,
      preset,
      {
        context,
        sceneRect,
        wallSegments,
        deltaMS,
        currentTime
      }
    );
  }

  if (
    shouldBatSleepRoost({
      context,
      preset
    })
  ) {
    return updateSleepingPerchedBat(
      critter,
      preset,
      {
        context,
        sceneRect,
        wallSegments,
        deltaMS,
        currentTime
      }
    );
  }

  const tokenApproachThreat =
    findNearestTokenApproachThreat(
      critter,
      context,
      preset
    );

  if (tokenApproachThreat) {
    critter.lastBatTokenApproachThreat =
      Object.freeze(
        tokenApproachThreat
      );

    critter.batMovementStateRemainingMs =
      0;

    enterBatGlidingState(
      critter,
      preset,
      resolveBatGlideTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime,
        skipPrey:
          true
      })
    );

    return updateGlidingBat(
      critter,
      preset,
      {
        context,
        sceneRect,
        wallSegments,
        deltaMS,
        currentTime
      }
    );
  }

  critter.lastBatTokenApproachThreat =
    null;

  if (
    isBatFedFromFeeding(
      critter,
      currentTime
    )
  ) {
    return createBatMovementResult({
      moved:
        false,
      state:
        critter.batMovementState,
      target:
        critter.batGlideTarget,
      waitingForTokenApproach:
        true,
      satiated:
        true
    });
  }

  const adjacentPreyResult =
    consumeAdjacentBatPreyIfAvailable({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      currentTime
    });

  if (adjacentPreyResult) {
    return adjacentPreyResult;
  }

  critter.batMovementStateRemainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.batMovementStateRemainingMs,
        0
      ) -
        deltaMS
    );

  if (
    critter.batMovementStateRemainingMs >
      0
  ) {
    return createBatMovementResult({
      moved:
        false,
      state:
        critter.batMovementState,
      target:
        critter.batGlideTarget
    });
  }

  enterBatGlidingState(
    critter,
    preset,
    resolveBatGlideTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      currentTime
    })
  );

  return updateGlidingBat(
    critter,
    preset,
    {
      context,
      sceneRect,
      wallSegments,
      deltaMS,
      currentTime
    }
  );
}

function updateSleepingPerchedBat(
  critter,
  preset,
  {
    context,
    sceneRect,
    wallSegments,
    deltaMS,
    currentTime
  }
) {
  critter.lastBatTokenApproachThreat =
    null;

  if (
    isBatWallTargetInRoostRegion({
      target:
        critter.batPerchTarget,
      context,
      preset
    })
  ) {
    refreshSleepingBatPerchTimer(
      critter
    );

    return createBatMovementResult({
      moved:
        false,
      state:
        critter.batMovementState,
      target:
        critter.batPerchTarget,
      sleeping:
        true,
      roosting:
        true
    });
  }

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
    enterBatGlidingState(
      critter,
      preset,
      resolveBatDestinationGlideTarget({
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
        roostTarget
    );

    return updateGlidingBat(
      critter,
      preset,
      {
        context,
        sceneRect,
        wallSegments,
        deltaMS,
        currentTime
      }
    );
  }

  refreshSleepingBatPerchTimer(
    critter
  );

  return createBatMovementResult({
    moved:
      false,
    state:
      critter.batMovementState,
    target:
      critter.batPerchTarget,
    sleeping:
      true,
    roosting:
      false
  });
}

function refreshSleepingBatPerchTimer(
  critter
) {
  critter.batMovementStateRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.batMovementStateRemainingMs,
        0
      ),
      1000
    );
}

function updateGlidingBat(
  critter,
  preset,
  {
    context,
    sceneRect,
    wallSegments,
    deltaMS,
    currentTime
  }
) {
  ensureBatGlideAnimationState(
    critter,
    preset
  );

  const sleepRoosting =
    shouldBatSleepRoost({
      context,
      preset
    });

  if (!sleepRoosting) {
    const adjacentPreyResult =
      consumeAdjacentBatPreyIfAvailable({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime
      });

    if (adjacentPreyResult) {
      return adjacentPreyResult;
    }
  }

  let target =
    refreshBatGlideTarget(
      critter,
      preset,
      context,
      currentTime,
      sceneRect,
      wallSegments
    );

  if (
    sleepRoosting &&
    !isBatWallTargetInRoostRegion({
      target,
      context,
      preset
    })
  ) {
    const sleepRoostWallTarget =
      resolveBatSleepRoostTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        allowFallback:
        target?.kind !==
            "wall"
      });

    const sleepRoostTarget =
      sleepRoostWallTarget
        ? resolveBatDestinationGlideTarget({
            critter,
            preset,
            context,
            sceneRect,
            wallSegments,
            destination:
              createBatWallRouteDestination(
                sleepRoostWallTarget,
                "roost"
              )
          }) ??
          sleepRoostWallTarget
        : null;

    target =
      sleepRoostTarget ??
      target;

    if (sleepRoostTarget) {
      enterBatGlidingState(
        critter,
        preset,
        target
      );
    }
  }

  if (!sleepRoosting) {
    const opportunisticPreyTarget =
      resolveBatOpportunisticPreyGlideTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime,
        target
      });

    if (opportunisticPreyTarget) {
      target =
        opportunisticPreyTarget;

      updateBatGlideTarget(
        critter,
        preset,
        target
      );
    }
  }

  if (!target) {
    target =
      resolveBatGlideTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime,
        forceRoost:
          sleepRoosting
      });

    enterBatGlidingState(
      critter,
      preset,
      target
    );
  }

  if (!target) {
    const batOffscreen =
      applyBatSceneVisibility({
        critter,
        sceneRect
      });

    return createBatMovementResult({
      moved:
        false,
      state:
        critter.batMovementState,
      target:
        null,
      batOffscreen
    });
  }


  target =
    advanceBatRouteTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      currentTime,
      deltaMS,
      target
    }) ??
    target;

  if (target.navigationPending) {
    // Shared navigation can advance along the safe prefix of the old route,
    // while preserving the pending destination and checking live walls.
    const progress=resolveSafeNavigationWaypoint({start:critter,waypoints:target.waypoints,
      waypointIndex:target.waypointIndex ?? 0,arrivalDistancePx:resolveBatRouteLookaheadPx(preset,critter,deltaMS),
      maximumAdvances:BAT_ROUTE_LOOKAHEAD_STEPS,wallSegments:resolveBatBlockingWallSegments(context,wallSegments)});
    if(progress)critter.batGlideTarget=target=Object.freeze({...target,...progress});
    const canContinue=progress && Math.hypot(target.x-critter.x,target.y-critter.y)>BAT_WALL_COLLISION_EPSILON;
    const movementResult=canContinue ? moveBatTowardTarget({critter,preset,target,context,
      wallSegments,sceneRect,deltaMS}) : {moved:false};
    updateBatWingAnimation({critter,preset,movementResult,deltaMS});
    return createBatMovementResult({...movementResult,state:critter.batMovementState,target,
      batOffscreen:applyBatSceneVisibility({critter,sceneRect})});
  }

  let movementResult =
    moveBatTowardTarget({
      critter,
      preset,
      target,
      context,
      wallSegments,
      sceneRect,
      deltaMS
    });

  if (
    movementResult.blockedByWall ===
      true
  ) {
    const reroutedTarget =
      isBatRouteTarget(
        target
      )
        ? recoverBlockedBatRouteTarget({
            critter,
            preset,
            context,
            sceneRect,
            wallSegments,
            currentTime,
            target
          })
        : null;

    if (reroutedTarget) {
      critter.batGlideHeadingRadians =
        null;

      updateBatGlideTarget(
        critter,
        preset,
        reroutedTarget
      );
    } else {
      const blockedPerchTarget =
        createBatPerchTargetFromWallCollision({
          movementResult,
          preset,
          context
        });

      if (blockedPerchTarget) {
        applyBatPerch(
          critter,
          preset,
          blockedPerchTarget
        );
      } else {
        enterBatGlidingState(
          critter,
          preset,
          resolveBatGlideTarget({
            critter,
            preset,
            context,
            sceneRect,
            wallSegments,
            currentTime,
            skipPrey:
              true,
            forceWall:
              true,
            forceRoost:
              sleepRoosting
          })
        );
      }
    }
  } else if (
    isBatRouteTarget(
      target
    ) &&
    movementResult.distanceToTarget <=
      resolveNonNegativeNumber(
        preset.glideArrivalRadiusPx,
        18
      )
  ) {
    const nextRouteTarget =
      resolveNextBatRouteTarget({
        critter,
        preset,
        context,
        sceneRect,
        wallSegments,
        currentTime,
        target
      });

    updateBatGlideTarget(
      critter,
      preset,
      nextRouteTarget ??
        resolveBatGlideTarget({
          critter,
          preset,
          context,
          sceneRect,
          wallSegments,
          currentTime,
          skipPrey:
            true,
          forceWall:
            true,
            forceRoost:
              sleepRoosting
        })
    );

    movementResult =
      continueBatRouteMovement({
        critter,
        preset,
        context,
        wallSegments,
        sceneRect,
        deltaMS,
        previousTarget:
          target,
        movementResult,
        nextTarget:
          critter.batGlideTarget
      });
  } else if (
    !sleepRoosting &&
    isBatPreyTargetKind(
      target.kind,
      preset
    )
  ) {
    const prey =
      findMutableCritterById(
        context,
        target.critterId
      );

    if (
      prey &&
      hasBatCaughtPrey({
        predator: critter,
        prey,
        movementResult,
        eatRadiusPx:
          resolveNonNegativeNumber(
            preset.preyEatRadiusPx,
            28
          )
      })
    ) {
      consumeBatPrey({
        bat:
          critter,
        prey,
        preset,
        currentTime
      });

      enterBatGlidingState(
        critter,
        preset,
        resolveBatGlideTarget({
          critter,
          preset,
          context,
          sceneRect,
          wallSegments,
          currentTime,
          skipPrey:
            true,
          forceWall:
            true,
          forceRoost:
            sleepRoosting
        })
      );
    }
  } else if (
    movementResult.distanceToTarget <=
      resolveNonNegativeNumber(
        preset.glideArrivalRadiusPx,
        18
      )
  ) {
    if (
      target.kind ===
        "wall"
    ) {
      applyBatPerch(
        critter,
        preset,
        target
      );
    } else if (
      isNoPerchOffscreenExitTarget(
        target
      )
    ) {
      critter.batGlideTarget =
        target;

      critter.batNoPerchOffscreenResting =
        true;

      critter.currentSpeed =
        0;
    } else {
      enterBatGlidingState(
        critter,
        preset,
        resolveBatGlideTarget({
          critter,
          preset,
          context,
          sceneRect,
          wallSegments,
          currentTime,
          forceWall:
            true,
          forceRoost:
            sleepRoosting
        })
      );
    }
  }

  if (
    critter.batMovementState ===
      BAT_MOVEMENT_STATES.GLIDING
  ) {
    updateBatWingAnimation({
      critter,
      preset,
      movementResult,
      deltaMS
    });
  }

  const batOffscreen =
    applyBatSceneVisibility({
      critter,
      sceneRect
    });

  return createBatMovementResult({
    ...movementResult,
    state:
      critter.batMovementState,
    target:
      critter.batMovementState ===
        BAT_MOVEMENT_STATES.PERCHED
        ? critter.batPerchTarget
        : critter.batGlideTarget,
    batOffscreen
  });
}

function enterBatGlidingState(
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

  initialiseBatGlideMotionState(
    critter,
    preset
  );

  setBatAnimationFrameSet(
    critter,
    preset,
    BAT_ANIMATION_FRAME_SETS.GLIDE,
    {
      startFrame:
        0
    }
  );

  return critter;
}

function applyBatPerch(
  critter,
  preset,
  target
) {
  critter.batMovementState =
    BAT_MOVEMENT_STATES.PERCHED;

  critter.batMovementStateRemainingMs =
    randomRangeFromTuple(
      critter.random,
      preset.perchDurationRangeMs,
      [1800, 6500]
    );

  critter.batPerchTarget =
    target;

  critter.batGlideTarget =
    null;

  critter.batNoPerchOffscreenResting =
    false;

  critter.x =
    target.x;

  critter.y =
    target.y;

  critter.rotation =
    Number.isFinite(
      target.perchRotation
    )
      ? target.perchRotation
      : critter.rotation;

  critter.currentSpeed =
    0;

  critter.currentTurnRate =
    0;

  clearBatGlideDartState(
    critter
  );

  critter.batGlideHeadingRadians =
    null;

  setBatAnimationFrameSet(
    critter,
    preset,
    BAT_ANIMATION_FRAME_SETS.PERCH,
    {
      startFrame:
        0
    }
  );

  return critter;
}

function consumeAdjacentBatPreyIfAvailable({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  currentTime
}) {
  if (
    !shouldUseAdjacentPreyHungerOverride({
      critter,
      preset,
      currentTime
    })
  ) {
    return null;
  }

  const eatRadiusPx =
    resolveNonNegativeNumber(
      preset.preyEatRadiusPx,
      28
    );

  if (
    eatRadiusPx <=
      0
  ) {
    return null;
  }

  const prey =
    findBatPrey({
      critter,
      preset,
      context,
      currentTime,
      searchRadiusPx:
        eatRadiusPx
    });

  if (!prey) {
    return null;
  }

  const distanceToPrey =
    Math.hypot(
      Number(
        prey.x
      ) -
        critter.x,
      Number(
        prey.y
      ) -
        critter.y
    );

  if (
    !Number.isFinite(
      distanceToPrey
    ) ||
    distanceToPrey >
      eatRadiusPx ||
    !isBatDirectPathClear({
      context,
      wallSegments,
      startX:
        critter.x,
      startY:
        critter.y,
      endX:
        prey.x,
      endY:
        prey.y
    })
  ) {
    return null;
  }

  consumeBatPrey({
    bat:
      critter,
    prey,
    preset,
    currentTime
  });

  enterBatGlidingState(
    critter,
    preset,
    resolveBatGlideTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      currentTime,
      skipPrey:
        true,
      forceWall:
        true
    })
  );

  return createBatMovementResult({
    moved:
      false,
    state:
      critter.batMovementState,
    target:
      critter.batGlideTarget,
    consumedPreyId:
      prey.id,
    consumedPreyTypeId:
      prey.typeId,
    adjacentPreyOverride:
      true,
    satiated:
      true
  });
}

export {
  BAT_MOVEMENT_STATES
} from "./batBehaviourConstants.js";
