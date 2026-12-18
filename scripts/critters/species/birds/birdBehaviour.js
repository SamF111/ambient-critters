// scripts/critters/species/birds/birdBehaviour.js

import {isBirdGroundBlockedByRegionTerrain, createWalkingBirdMovementContext, isWalkingBirdMovementPointAllowed} from "./birdGroundTerrain.js";

import {collectCurrentTokenPositions} from "../../../simulation/perception/currentTokenPositions.js";
import {selectNearbyTokenTargets} from "../../../simulation/perception/tokenNearbyQueries.js";

import {
  CRITTER_RENDER_DEPTH_BANDS
} from "../../../module/moduleConstants.js";

import {
  markCritterFed
} from "../../../critterState/critterMotivation.js";

import {
  collectPredationRuntimeCritters,
  consumePredationPrey,
  findMutablePredationCritterById,
  findPredationPrey,
  hasPredatorCaughtPrey,
  isPredationPreyCandidate,
  restoreConsumedPredationPrey
} from "../../predation/predationBehaviour.js";

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

import {
  createStandardMovementContext
} from "../../../simulation/movement/MovementResolver.js";

import {
  steerCritterTowardRotation
} from "../../../simulation/movement/movementSteering.js";

import {
  shouldBeginTimedEvent
} from "../../../simulation/behaviour/timedEvent.js";

import {
  findNearestTokenMovementDisturbance
} from "../../../simulation/perception/tokenMovementDisturbance.js";


const FULL_ROTATION =
  Math.PI * 2;





const BIRD_CONSUMED_UNTIL_FIELD_NAMES =
  Object.freeze([
    "birdConsumedUntil",
    "predationConsumedUntil",
    "batConsumedUntil"
  ]);

const DEFAULT_GROUND_IDLE_CHANCE_PER_SECOND =
  0.16;

const DEFAULT_GROUND_IDLE_DURATION_RANGE_MS =
  Object.freeze([
    1600,
    5200
  ]);

const DEFAULT_GROUND_GATHER_CHANCE_PER_SECOND =
  0.035;

const DEFAULT_GROUND_GATHER_SEARCH_RADIUS_PX =
  420;

const DEFAULT_GROUND_GATHER_ARRIVAL_RADIUS_PX =
  28;

const DEFAULT_GROUND_GATHER_SPEED_MULTIPLIER =
  0.9;

const DEFAULT_GROUND_GATHER_OFFSET_RANGE_PX =
  Object.freeze([
    28,
    82
  ]);

const DEFAULT_GROUND_GATHER_IDLE_DURATION_RANGE_MS =
  Object.freeze([
    2400,
    7600
  ]);

const BIRD_GROUND_GATHER_TARGET_SELECTION_ATTEMPTS =
  6;

export const BIRD_ANIMATION_FRAME_SETS =
  Object.freeze({
    FLYING:
      "flying",

    WALKING:
      "walking"
  });

export const BIRD_MOVEMENT_STATES =
  Object.freeze({
    FLYING:
      "flying",

    WALKING:
      "walking",

    FLEEING:
      "fleeing"
  });

/**
 * Create or reset small-bird behaviour state.
 *
 * @param {object} critter - Mutable bird runtime state.
 * @param {object} preset - Active preset.
 * @returns {object} The same critter.
 */
export function initialiseBirdBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableBird(
      critter
    )
  ) {
    return critter;
  }

  critter.birdMovementState =
    BIRD_MOVEMENT_STATES.FLYING;

  critter.birdMovementStateRemainingMs =
    randomRangeFromTuple(
      critter.random,
      preset.flightDurationRangeMs
    );

  resetBirdOrbit({
    critter,
    preset,
    centerX:
      critter.x,
    centerY:
      critter.y
  });

  critter.birdGroundPreyTargetId =
    null;

  critter.birdGroundIdle =
    false;

  critter.birdGroundIdleRemainingMs =
    0;

  clearBirdGroundGatherTarget(
    critter
  );

  critter.birdFlyingPreyTargetId =
    null;

  critter.birdFleeRotation =
    null;

  critter.birdPeelAwayRotation =
    null;

  critter.birdPeelAwayRemainingMs =
    0;

  critter.birdLastConsumedPreyId =
    null;

  critter.birdLastConsumedPreyTypeId =
    null;

  setBirdFlyingVisualState(
    critter,
    preset
  );

  return critter;
}

/**
 * Update one small bird.
 *
 * Birds spend most of their time flying around an orbit centre. They sometimes
 * land to walk/forage, only hunt ants while walking, hunt moths while flying,
 * and immediately take off when disturbed by moving tokens.
 *
 * @param {object} critter - Mutable bird runtime state.
 * @param {object} context - Generic CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateBirdBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableBird(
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
    normalisePositiveDeltaMS(
      context.deltaMS ??
        context.frame?.deltaMS
    );

  if (
    deltaMS <=
      0
  ) {
    return null;
  }

  const sceneRect =
    context.sceneRect ??
    context.frame?.sceneRect;

  if (!sceneRect) {
    return null;
  }

  const currentTime =
    resolveCurrentTime(
      context
    );

  ensureBirdBehaviourState(
    critter,
    preset
  );

  ensureBirdGroundIdleState(
    critter
  );

  if (
    shouldForceBirdFlightFromGroundTerrain({
      critter,
      context
    })
  ) {
    enterBirdFlyingState({
      critter,
      preset
    });
  }

  restoreConsumedBirdPrey({
    context,
    currentTime
  });

  const threat =
    findNearestTokenDisturbance(
      critter,
      context,
      preset
    );

  if (threat) {
    enterBirdFleeingState({
      critter,
      preset,
      threat
    });
  }

  advanceBirdMovementState({
    critter,
    preset,
    context,
    deltaMS,
    sceneRect
  });

  const movementResult =
    updateBirdMovementByState({
      critter,
      preset,
      context,
      sceneRect,
      deltaMS,
      currentTime
    });

  return Object.freeze({
    ...movementResult,
    birdMovementState:
      critter.birdMovementState,
    birdOnGround:
      critter.birdOnGround ===
      true,
    birdOffscreen:
      critter.birdOffscreen ===
      true
  });
}

function ensureBirdBehaviourState(
  critter,
  preset
) {
  if (
    Object.values(
      BIRD_MOVEMENT_STATES
    ).includes(
      critter.birdMovementState
    ) &&
    Number.isFinite(
      critter.birdOrbitCenterX
    ) &&
    Number.isFinite(
      critter.birdOrbitCenterY
    ) &&
    Number.isFinite(
      critter.birdOrbitRadiusPx
    )
  ) {
    return;
  }

  initialiseBirdBehaviourState(
    critter,
    preset
  );
}

function ensureBirdGroundIdleState(
  critter
) {
  if (
    typeof critter.birdGroundIdle !==
      "boolean"
  ) {
    critter.birdGroundIdle =
      false;
  }

  if (
    !Number.isFinite(
      Number(
        critter.birdGroundIdleRemainingMs
      )
    ) ||
    Number(
      critter.birdGroundIdleRemainingMs
    ) <
      0
  ) {
    critter.birdGroundIdleRemainingMs =
      0;
  }
}

function updateBirdMovementByState({
  critter,
  preset,
  context,
  sceneRect,
  deltaMS,
  currentTime
}) {
  if (
    critter.birdMovementState ===
    BIRD_MOVEMENT_STATES.WALKING
  ) {
    return updateWalkingBird({
      critter,
      preset,
      context,
      sceneRect,
      deltaMS,
      currentTime
    });
  }

  return updateFlyingBird({
    critter,
    preset,
    context,
    sceneRect,
    deltaMS,
    currentTime
  });
}

function updateWalkingBird({
  critter,
  preset,
  context,
  sceneRect,
  deltaMS,
  currentTime
}) {
  if (
    isBirdGroundBlockedByRegionTerrain({
      critter,
      context
    })
  ) {
    enterBirdFlyingState({
      critter,
      preset
    });

    return updateFlyingBird({
      critter,
      preset,
      context,
      sceneRect,
      deltaMS,
      currentTime
    });
  }

  setBirdWalkingVisualState(
    critter,
    preset
  );

  applyBirdMovementTuning({
    critter,
    preset,
    speedMultiplier:
      preset.groundSpeedMultiplier
  });

  const prey =
    isBirdSatiated(
      critter,
      currentTime
    )
      ? null
      : resolveBirdPreyTarget({
          critter,
          preset,
          context,
          currentTime,
          targetId:
            critter.birdGroundPreyTargetId,
          preyTypeIds:
            resolveStringArray(
              preset.groundPreyTypeIds,
              [
                "ant"
              ]
            ),
          searchRadiusPx:
            preset.groundPreyHuntRadiusPx
        });

  critter.birdGroundPreyTargetId =
    prey?.id ??
    null;

  if (prey) {
    clearBirdGroundGatherTarget(
      critter
    );

    endBirdGroundIdle(
      critter
    );

    steerBirdTowardPoint({
      critter,
      targetX:
        prey.x,
      targetY:
        prey.y,
      deltaMS,
      turnRateMultiplier:
        1.15
    });

    critter.currentSpeed =
      resolvePositiveNumber(
        critter.baseSpeed,
        preset.baseSpeedPxPerSecond
      ) *
      resolvePositiveNumber(
        preset.groundSpeedMultiplier,
        0.4
      ) *
      resolvePositiveNumber(
        preset.groundPreyHuntSpeedMultiplier,
        1
      );
  } else {
    const gatherState =
      updateBirdGroundGathering({
        critter,
        preset,
        context,
        deltaMS
      });

    if (
      gatherState ===
      "idle"
    ) {
      const birdOffscreen =
        applyBirdSceneVisibility({
          critter,
          sceneRect
        });

      return Object.freeze({
        moved:
          false,
        paused:
          true,
        birdGroundGathering:
          false,
        birdGroundIdle:
          true,
        birdOffscreen
      });
    }

    if (
      gatherState !==
      "moving"
    ) {
      if (
        updateBirdGroundIdle({
          critter,
          preset,
          deltaMS
        })
      ) {
        const birdOffscreen =
          applyBirdSceneVisibility({
            critter,
            sceneRect
          });

        return Object.freeze({
          moved:
            false,
          paused:
            true,
          birdGroundGathering:
            false,
          birdGroundIdle:
            true,
          birdOffscreen
        });
      }

      steerBirdAroundOrbit({
        critter,
        preset,
        deltaMS
      });
    }
  }

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      createWalkingBirdMovementContext({
        context,
        sceneRect,
        deltaMS
      })
    );

  const birdOffscreen =
    applyBirdSceneVisibility({
      critter,
      sceneRect
    });

  if (
    prey &&
    hasPredatorCaughtPrey({
      predator: critter,
      prey,
      movementResult,
      eatRadiusPx:
        preset.groundPreyEatRadiusPx
    })
  ) {
    consumeBirdPrey({
      critter,
      prey,
      preset,
      currentTime,
      consumedDurationMs:
        preset.groundPreyConsumedHiddenDurationMs
    });
  }

  return Object.freeze({
    ...movementResult,
    birdGroundGathering:
      normaliseBirdGroundGatherTarget(
        critter
      ) !==
      null,
    birdOffscreen
  });
}

function updateBirdGroundIdle({
  critter,
  preset,
  deltaMS
}) {
  const remainingMs =
    resolveNonNegativeNumber(
      critter.birdGroundIdleRemainingMs,
      0
    );

  if (
    remainingMs >
      0
  ) {
    critter.birdGroundIdleRemainingMs =
      Math.max(
        0,
        remainingMs -
          deltaMS
      );

    applyBirdGroundIdleState(
      critter
    );

    return true;
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      preset.groundIdleChancePerSecond ??
        DEFAULT_GROUND_IDLE_CHANCE_PER_SECOND,
      deltaMS
    )
  ) {
    beginBirdGroundIdle({
      critter,
      durationRange:
        Array.isArray(
          preset.groundIdleDurationRangeMs
        )
          ? preset.groundIdleDurationRangeMs
          : DEFAULT_GROUND_IDLE_DURATION_RANGE_MS
    });

    return true;
  }

  endBirdGroundIdle(
    critter
  );

  return false;
}

function updateBirdGroundGathering({
  critter,
  preset,
  context,
  deltaMS
}) {
  const target =
    resolveBirdGroundGatherTarget({
      critter,
      preset,
      context,
      deltaMS
    });

  if (!target) {
    return "none";
  }

  const arrivalRadius =
    resolvePositiveNumber(
      preset.groundGatherArrivalRadiusPx,
      DEFAULT_GROUND_GATHER_ARRIVAL_RADIUS_PX
    );

  if (
    distanceBetween(
      critter,
      target
    ) <=
      arrivalRadius
  ) {
    clearBirdGroundGatherTarget(
      critter
    );

    beginBirdGroundIdle({
      critter,
      durationRange:
        Array.isArray(
          preset.groundGatherIdleDurationRangeMs
        )
          ? preset.groundGatherIdleDurationRangeMs
          : DEFAULT_GROUND_GATHER_IDLE_DURATION_RANGE_MS
    });

    return "idle";
  }

  endBirdGroundIdle(
    critter
  );

  steerBirdTowardPoint({
    critter,
    targetX:
      target.x,
    targetY:
      target.y,
    deltaMS,
    turnRateMultiplier:
      1.1
  });

  critter.currentSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      preset.baseSpeedPxPerSecond
    ) *
    resolvePositiveNumber(
      preset.groundSpeedMultiplier,
      0.4
    ) *
    resolvePositiveNumber(
      preset.groundGatherSpeedMultiplier,
      DEFAULT_GROUND_GATHER_SPEED_MULTIPLIER
    );

  return "moving";
}

function resolveBirdGroundGatherTarget({
  critter,
  preset,
  context,
  deltaMS
}) {
  const existingTarget =
    normaliseBirdGroundGatherTarget(
      critter
    );

  if (
    existingTarget &&
    isBirdGroundGatherTargetStillUseful({
      critter,
      context,
      preset,
      target:
        existingTarget
    })
  ) {
    return existingTarget;
  }

  clearBirdGroundGatherTarget(
    critter
  );

  if (
    !shouldBeginTimedEvent(
      critter.random,
      preset.groundGatherChancePerSecond ??
        DEFAULT_GROUND_GATHER_CHANCE_PER_SECOND,
      deltaMS
    )
  ) {
    return null;
  }

  const anchor =
    chooseBirdGroundGatherAnchor({
      critter,
      preset,
      context
    });

  if (!anchor) {
    return null;
  }

  const target =
    createBirdGroundGatherTarget({
      critter,
      preset,
      context,
      anchor
    });

  if (!target) {
    return null;
  }

  critter.birdGroundGatherTargetId =
    anchor.id ?? null;

  critter.birdGroundGatherTargetX =
    target.x;

  critter.birdGroundGatherTargetY =
    target.y;

  return target;
}

function normaliseBirdGroundGatherTarget(
  critter
) {
  if (
    critter.birdGroundGatherTargetX ===
      null ||
    critter.birdGroundGatherTargetX ===
      undefined ||
    critter.birdGroundGatherTargetY ===
      null ||
    critter.birdGroundGatherTargetY ===
      undefined
  ) {
    return null;
  }

  const x =
    resolveFiniteNumberOrNull(
      critter.birdGroundGatherTargetX
    );

  const y =
    resolveFiniteNumberOrNull(
      critter.birdGroundGatherTargetY
    );

  if (
    x ===
      null ||
    y ===
      null
  ) {
    return null;
  }

  return Object.freeze({
    id:
      typeof critter.birdGroundGatherTargetId ===
        "string"
        ? critter.birdGroundGatherTargetId
        : null,
    x,
    y
  });
}

function isBirdGroundGatherTargetStillUseful({
  critter,
  context,
  preset,
  target
}) {
  if (
    !isWalkingBirdMovementPointAllowed({
      context,
      x:
        target.x,
      y:
        target.y
    })
  ) {
    return false;
  }

  const searchRadius =
    resolvePositiveNumber(
      preset.groundGatherSearchRadiusPx,
      DEFAULT_GROUND_GATHER_SEARCH_RADIUS_PX
    );

  if (
    distanceBetween(
      critter,
      target
    ) >
      searchRadius *
        1.5
  ) {
    return false;
  }

  if (!target.id) {
    return true;
  }

  const anchor =
    findMutablePredationCritterById(
      context,
      target.id
    );

  return isBirdGroundGatherAnchorCandidate({
    critter,
    candidate:
      anchor,
    maxDistancePx:
      searchRadius
  });
}

function chooseBirdGroundGatherAnchor({
  critter,
  preset,
  context
}) {
  const searchRadius =
    resolvePositiveNumber(
      preset.groundGatherSearchRadiusPx,
      DEFAULT_GROUND_GATHER_SEARCH_RADIUS_PX
    );

  let bestAnchor =
    null;

  let bestDistance =
    Infinity;

  for (
    const candidate of
    collectPredationRuntimeCritters(
      context
    )
  ) {
    if (
      !isBirdGroundGatherAnchorCandidate({
        critter,
        candidate,
        maxDistancePx:
          searchRadius
      })
    ) {
      continue;
    }

    const distance =
      distanceBetween(
        critter,
        candidate
      );

    if (
      distance <
      bestDistance
    ) {
      bestAnchor =
        candidate;

      bestDistance =
        distance;
    }
  }

  return bestAnchor;
}

function isBirdGroundGatherAnchorCandidate({
  critter,
  candidate,
  maxDistancePx
}) {
  if (
    !candidate ||
    candidate ===
      critter ||
    candidate.id ===
      critter.id ||
    candidate.typeId !==
      critter.typeId ||
    candidate.hidden ===
      true ||
    candidate.visible ===
      false ||
    candidate.renderable ===
      false ||
    candidate.birdOffscreen ===
      true ||
    candidate.birdOnGround !==
      true ||
    candidate.birdMovementState !==
      BIRD_MOVEMENT_STATES.WALKING ||
    (
      candidate.birdGroundIdle !==
        true &&
      candidate.animationPaused !==
        true
    ) ||
    !Number.isFinite(
      Number(
        candidate.x
      )
    ) ||
    !Number.isFinite(
      Number(
        candidate.y
      )
    )
  ) {
    return false;
  }

  return distanceBetween(
    critter,
    candidate
  ) <=
    maxDistancePx;
}

function createBirdGroundGatherTarget({
  critter,
  preset,
  context,
  anchor
}) {
  const offsetRange =
    Array.isArray(
      preset.groundGatherOffsetRangePx
    )
      ? preset.groundGatherOffsetRangePx
      : DEFAULT_GROUND_GATHER_OFFSET_RANGE_PX;

  for (
    let attempt = 0;
    attempt <
      BIRD_GROUND_GATHER_TARGET_SELECTION_ATTEMPTS;
    attempt += 1
  ) {
    const distance =
      randomRangeFromTuple(
        critter.random,
        offsetRange
      );

    const rotation =
      randomRange(
        critter.random,
        -Math.PI,
        Math.PI
      );

    const x =
      anchor.x +
      Math.cos(
        rotation
      ) *
        distance;

    const y =
      anchor.y +
      Math.sin(
        rotation
      ) *
        distance;

    if (
      isWalkingBirdMovementPointAllowed({
        context,
        x,
        y
      })
    ) {
      return Object.freeze({
        x,
        y
      });
    }
  }

  return isWalkingBirdMovementPointAllowed({
    context,
    x:
      anchor.x,
    y:
      anchor.y
  })
    ? Object.freeze({
        x:
          anchor.x,
        y:
          anchor.y
      })
    : null;
}

function beginBirdGroundIdle({
  critter,
  durationRange
}) {
  critter.birdGroundIdleRemainingMs =
    randomRangeFromTuple(
      critter.random,
      durationRange
    );

  applyBirdGroundIdleState(
    critter
  );
}

function applyBirdGroundIdleState(
  critter
) {
  critter.birdGroundIdle =
    true;

  critter.animationPaused =
    true;

  critter.currentSpeed =
    0;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;
}

function endBirdGroundIdle(
  critter
) {
  critter.birdGroundIdle =
    false;

  critter.birdGroundIdleRemainingMs =
    0;

  critter.animationPaused =
    false;
}

function clearBirdGroundGatherTarget(
  critter
) {
  critter.birdGroundGatherTargetId =
    null;

  critter.birdGroundGatherTargetX =
    null;

  critter.birdGroundGatherTargetY =
    null;
}

function updateFlyingBird({
  critter,
  preset,
  context,
  sceneRect,
  deltaMS,
  currentTime
}) {
  setBirdFlyingVisualState(
    critter,
    preset
  );

  applyBirdMovementTuning({
    critter,
    preset,
    speedMultiplier:
      critter.birdMovementState ===
        BIRD_MOVEMENT_STATES.FLEEING
        ? preset.fleeSpeedMultiplier
        : preset.flightSpeedMultiplier
  });

  if (
    critter.birdMovementState ===
    BIRD_MOVEMENT_STATES.FLEEING
  ) {
    steerBirdTowardRotation({
      critter,
      targetRotation:
        critter.birdFleeRotation,
      deltaMS,
      turnRateMultiplier:
        preset.fleeTurnRateMultiplier
    });
  } else if (
    resolveNonNegativeNumber(
      critter.birdPeelAwayRemainingMs,
      0
    ) >
      0
  ) {
    critter.birdPeelAwayRemainingMs =
      Math.max(
        0,
        critter.birdPeelAwayRemainingMs -
          deltaMS
      );

    steerBirdTowardRotation({
      critter,
      targetRotation:
        critter.birdPeelAwayRotation,
      deltaMS,
      turnRateMultiplier:
        1.8
    });
  } else {
    steerFlyingBirdTowardPreyOrOrbit({
      critter,
      preset,
      context,
      deltaMS,
      currentTime
    });
  }

  const airspaceSceneRect =
    resolveBirdAirspaceSceneRectangle(
      sceneRect,
      preset
    );

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      createStandardMovementContext({
        context,
        sceneRect:
          airspaceSceneRect,
        deltaMS
      })
    );

  const birdOffscreen =
    applyBirdSceneVisibility({
      critter,
      sceneRect
    });

  consumeCaughtFlyingPrey({
    critter,
    preset,
    context,
    movementResult,
    currentTime
  });

  return Object.freeze({
    ...movementResult,
    birdOffscreen
  });
}

function steerFlyingBirdTowardPreyOrOrbit({
  critter,
  preset,
  context,
  deltaMS,
  currentTime
}) {
  const prey =
    isBirdSatiated(
      critter,
      currentTime
    )
      ? null
      : resolveBirdPreyTarget({
          critter,
          preset,
          context,
          currentTime,
          targetId:
            critter.birdFlyingPreyTargetId,
          preyTypeIds:
            resolveStringArray(
              preset.flyingPreyTypeIds,
              [
                "moth"
              ]
            ),
          searchRadiusPx:
            preset.flyingPreyHuntRadiusPx
        });

  critter.birdFlyingPreyTargetId =
    prey?.id ??
    null;

  if (prey) {
    steerBirdTowardFlyingPrey({
      critter,
      preset,
      prey,
      deltaMS
    });

    critter.currentSpeed =
      resolvePositiveNumber(
        critter.baseSpeed,
        preset.baseSpeedPxPerSecond
      ) *
      resolvePositiveNumber(
        preset.flightSpeedMultiplier,
        1
      ) *
      resolvePositiveNumber(
        preset.flyingPreyHuntSpeedMultiplier,
        1.2
      );

    return;
  }

  steerBirdAroundOrbit({
    critter,
    preset,
    deltaMS
  });
}

function consumeCaughtFlyingPrey({
  critter,
  preset,
  context,
  movementResult,
  currentTime
}) {
  const prey =
    findMutablePredationCritterById(
      context,
      critter.birdFlyingPreyTargetId
    );

  if (
    !prey ||
    !hasPredatorCaughtPrey({
      predator: critter,
      prey,
      movementResult,
      eatRadiusPx:
        preset.flyingPreyEatRadiusPx
    })
  ) {
    return;
  }

  consumeBirdPrey({
    critter,
    prey,
    preset,
    currentTime,
    consumedDurationMs:
      preset.flyingPreyConsumedHiddenDurationMs
  });

  const awayRotation =
    Math.atan2(
      critter.y -
        prey.y,
      critter.x -
        prey.x
    );

  critter.birdPeelAwayRotation =
    normaliseRotation(
      awayRotation +
      randomRange(
        critter.random,
        -0.7,
        0.7
      )
    );

  critter.birdPeelAwayRemainingMs =
    resolveNonNegativeNumber(
      preset.flyingPreyPeelAwayDurationMs,
      800
    );

  resetBirdOrbit({
    critter,
    preset,
    centerX:
      critter.x +
      Math.cos(
        critter.birdPeelAwayRotation
      ) *
        resolvePositiveNumber(
          critter.birdOrbitRadiusPx,
          120
        ),
    centerY:
      critter.y +
      Math.sin(
        critter.birdPeelAwayRotation
      ) *
        resolvePositiveNumber(
          critter.birdOrbitRadiusPx,
          120
        )
  });
}

function consumeBirdPrey({
  critter,
  prey,
  preset,
  currentTime,
  consumedDurationMs
}) {
  consumePredationPrey({
    predator:
      critter,
    prey,
    currentTime,
    consumedDurationMs,
    consumedByIdField:
      "birdConsumedById",
    consumedByTypeField:
      "birdConsumedByTypeId",
    consumedUntilField:
      "birdConsumedUntil"
  });

  markCritterFed(
    critter,
    {
      configuration:
        preset.motivation,
      currentTime,
      satiatedDurationMs:
        preset.fedSatiatedDurationMs
    }
  );

  critter.birdGroundPreyTargetId =
    null;

  critter.birdFlyingPreyTargetId =
    null;

  critter.birdLastConsumedPreyId =
    prey.id ??
    null;

  critter.birdLastConsumedPreyTypeId =
    prey.typeId ??
    null;
}

function restoreConsumedBirdPrey({
  context,
  currentTime
}) {
  restoreConsumedPredationPrey({
    context,
    currentTime,
    consumedByIdField:
      "birdConsumedById",
    consumedByTypeField:
      "birdConsumedByTypeId",
    consumedUntilField:
      "birdConsumedUntil"
  });
}

function resolveBirdPreyTarget({
  critter,
  preset,
  context,
  currentTime,
  targetId,
  preyTypeIds,
  searchRadiusPx
}) {
  const existingTarget =
    findMutablePredationCritterById(
      context,
      targetId
    );

  if (
    isPredationPreyCandidate({
      predator: critter,
      candidate:
        existingTarget,
      currentTime,
      preyTypeIds,
      consumedUntilFieldNames:
        BIRD_CONSUMED_UNTIL_FIELD_NAMES
    }) &&
    distanceBetween(
      critter,
      existingTarget
    ) <=
      resolveNonNegativeNumber(
        searchRadiusPx,
        0
      )
  ) {
    return existingTarget;
  }

  return findPredationPrey({
    predator:
      critter,
    preset,
    context,
    currentTime,
    searchRadiusPx,
    preyTypeIds,
    consumedUntilFieldNames:
      BIRD_CONSUMED_UNTIL_FIELD_NAMES
  });
}

function advanceBirdMovementState({
  critter,
  preset,
  context,
  deltaMS,
  sceneRect = null
}) {
  critter.birdMovementStateRemainingMs =
    Math.max(
      0,
      resolveNonNegativeNumber(
        critter.birdMovementStateRemainingMs,
        0
      ) -
        deltaMS
    );

  if (
    critter.birdMovementState ===
    BIRD_MOVEMENT_STATES.FLEEING
  ) {
    if (
      critter.birdMovementStateRemainingMs >
        0
    ) {
      return;
    }

    enterBirdFlyingState({
      critter,
      preset
    });

    return;
  }

  if (
    critter.birdMovementState ===
    BIRD_MOVEMENT_STATES.WALKING
  ) {
    if (
      critter.birdMovementStateRemainingMs <=
        0 ||
      shouldBeginTimedEvent(
        critter.random,
        preset.takeoffChancePerSecond,
        deltaMS
      )
    ) {
      enterBirdFlyingState({
        critter,
        preset
      });
    }

    return;
  }

  if (
    critter.birdMovementStateRemainingMs <=
      0 ||
    shouldBeginTimedEvent(
      critter.random,
      preset.landingChancePerSecond,
      deltaMS
    )
  ) {
    if (
      isPointOutsideSceneRectangle(
        critter,
        sceneRect
      ) ||
      isBirdLandingBlockedByRegionTerrain({
        critter,
        context
      }) ||
      isBirdLandingBlockedByToken({
        critter,
        context,
        preset
      })
    ) {
      critter.birdMovementStateRemainingMs =
        Math.max(
          critter.birdMovementStateRemainingMs,
          deltaMS
        );

      return;
    }

    enterBirdWalkingState({
      critter,
      preset
    });
  }
}

function enterBirdWalkingState({
  critter,
  preset
}) {
  critter.birdMovementState =
    BIRD_MOVEMENT_STATES.WALKING;

  critter.birdMovementStateRemainingMs =
    randomRangeFromTuple(
      critter.random,
      preset.groundDurationRangeMs
    );

  critter.birdFleeRotation =
    null;

  critter.birdPeelAwayRemainingMs =
    0;

  critter.birdGroundIdle =
    false;

  critter.birdGroundIdleRemainingMs =
    0;

  clearBirdGroundGatherTarget(
    critter
  );

  resetBirdOrbit({
    critter,
    preset,
    centerX:
      critter.x,
    centerY:
      critter.y
  });

  setBirdWalkingVisualState(
    critter,
    preset
  );
}

function enterBirdFlyingState({
  critter,
  preset
}) {
  critter.birdMovementState =
    BIRD_MOVEMENT_STATES.FLYING;

  critter.birdMovementStateRemainingMs =
    randomRangeFromTuple(
      critter.random,
      preset.flightDurationRangeMs
    );

  critter.birdFleeRotation =
    null;

  critter.birdGroundPreyTargetId =
    null;

  clearBirdGroundGatherTarget(
    critter
  );

  resetBirdOrbit({
    critter,
    preset,
    centerX:
      critter.x,
    centerY:
      critter.y
  });

  setBirdFlyingVisualState(
    critter,
    preset
  );
}

function enterBirdFleeingState({
  critter,
  preset,
  threat
}) {
  critter.birdMovementState =
    BIRD_MOVEMENT_STATES.FLEEING;

  critter.birdMovementStateRemainingMs =
    resolvePositiveNumber(
      preset.fleeDurationMs,
      1600
    );

  const awayX =
    critter.x -
    threat.x;

  const awayY =
    critter.y -
    threat.y;

  const awayLength =
    Math.hypot(
      awayX,
      awayY
    );

  critter.birdFleeRotation =
    normaliseRotation(
      (
        awayLength >
          0
          ? Math.atan2(
              awayY,
              awayX
            )
          : critter.rotation
      ) +
      randomRange(
        critter.random,
        -0.35,
        0.35
      )
    );

  critter.birdGroundPreyTargetId =
    null;

  critter.birdFlyingPreyTargetId =
    null;

  clearBirdGroundGatherTarget(
    critter
  );

  setBirdFlyingVisualState(
    critter,
    preset
  );
}

function isBirdLandingBlockedByRegionTerrain({
  critter,
  context
}) {
  return isBirdGroundBlockedByRegionTerrain({
    critter,
    context
  });
}








function shouldForceBirdFlightFromGroundTerrain({
  critter,
  context
}) {
  if (
    critter?.birdOnGround !==
      true &&
    critter?.birdMovementState !==
      BIRD_MOVEMENT_STATES.WALKING &&
    critter?.activeFrameSetId !==
      BIRD_ANIMATION_FRAME_SETS.WALKING
  ) {
    return false;
  }

  return isBirdGroundBlockedByRegionTerrain({
    critter,
    context
  });
}





function applyBirdMovementTuning({
  critter,
  preset,
  speedMultiplier
}) {
  const baseSpeed =
    resolvePositiveNumber(
      critter.baseSpeed,
      preset.baseSpeedPxPerSecond
    );

  const baseTurnRate =
    resolvePositiveNumber(
      critter.baseTurnRate,
      preset.turnRateRadiansPerSecond
    );

  critter.currentSpeed =
    baseSpeed *
    resolvePositiveNumber(
      speedMultiplier,
      1
    );

  critter.currentTurnRate =
    baseTurnRate;
}

function steerBirdAroundOrbit({
  critter,
  preset,
  deltaMS
}) {
  const offsetX =
    critter.x -
    critter.birdOrbitCenterX;

  const offsetY =
    critter.y -
    critter.birdOrbitCenterY;

  const distance =
    Math.hypot(
      offsetX,
      offsetY
    );

  const radialRotation =
    distance >
      0.000001
      ? Math.atan2(
          offsetY,
          offsetX
        )
      : critter.rotation;

  const orbitDirection =
    resolveFiniteNumber(
      critter.birdOrbitDirection,
      1
    ) >=
      0
      ? 1
      : -1;

  const tangentRotation =
    radialRotation +
    orbitDirection *
      Math.PI /
      2;

  const desiredRadius =
    resolvePositiveNumber(
      critter.birdOrbitRadiusPx,
      120
    );

  const radialErrorRatio =
    clamp(
      (
        distance -
        desiredRadius
      ) /
        Math.max(
          desiredRadius,
          1
        ),
      -1,
      1
    );

  const correction =
    radialErrorRatio *
    resolvePositiveNumber(
      preset.orbitRadialCorrectionStrength,
      1.2
    ) *
    0.55;

  const targetRotation =
    normaliseRotation(
      tangentRotation -
      correction
    );

  steerBirdTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    turnRateMultiplier:
      resolvePositiveNumber(
        critter.birdOrbitAngularSpeedRadiansPerSecond,
        0.5
      )
  });
}

function steerBirdTowardFlyingPrey({
  critter,
  preset,
  prey,
  deltaMS
}) {
  const distance =
    distanceBetween(
      critter,
      prey
    );

  const directRotation =
    Math.atan2(
      prey.y -
        critter.y,
      prey.x -
        critter.x
    );

  const avoidanceRadius =
    resolveNonNegativeNumber(
      preset.flyingPreyAvoidanceRadiusPx,
      0
    );

  const targetRotation =
    avoidanceRadius >
      0 &&
    distance <
      avoidanceRadius &&
    distance >
      resolveNonNegativeNumber(
        preset.flyingPreyEatRadiusPx,
        0
      )
      ? directRotation +
        (
          resolveFiniteNumber(
            critter.birdOrbitDirection,
            1
          ) >=
            0
            ? 0.85
            : -0.85
        )
      : directRotation;

  steerBirdTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    turnRateMultiplier:
      1.45
  });
}

function steerBirdTowardPoint({
  critter,
  targetX,
  targetY,
  deltaMS,
  turnRateMultiplier = 1
}) {
  steerBirdTowardRotation({
    critter,
    targetRotation:
      Math.atan2(
        targetY -
          critter.y,
        targetX -
          critter.x
      ),
    deltaMS,
    turnRateMultiplier
  });
}

function steerBirdTowardRotation({
  critter,
  targetRotation,
  deltaMS,
  turnRateMultiplier = 1
}) {
  steerCritterTowardRotation({
    critter,
    targetRotation,
    deltaMS,
    turnRate:
      resolveNonNegativeNumber(
        critter.currentTurnRate,
        critter.turnRate ??
          critter.baseTurnRate ??
          0
      ),
    turnRateMultiplier:
      resolvePositiveNumber(
        turnRateMultiplier,
        1
      ),
    snapWhenTurnRateZero:
      true
  });
}

function setBirdFlyingVisualState(
  critter,
  preset
) {
  critter.birdOnGround =
    false;

  critter.birdGroundIdle =
    false;

  critter.birdGroundIdleRemainingMs =
    0;

  critter.animationPaused =
    false;

  critter.renderDepthBand =
    CRITTER_RENDER_DEPTH_BANDS.FLYING;

  critter.zIndex =
    resolveFiniteNumber(
      preset?.rendering?.zIndex,
      25
    );

  setBirdAnimationFrameSet(
    critter,
    preset,
    BIRD_ANIMATION_FRAME_SETS.FLYING
  );
}

function setBirdWalkingVisualState(
  critter,
  preset
) {
  critter.birdOnGround =
    true;

  critter.animationPaused =
    false;

  critter.renderDepthBand =
    CRITTER_RENDER_DEPTH_BANDS.FLOOR_CRAWLER;

  critter.zIndex =
    4;

  setBirdAnimationFrameSet(
    critter,
    preset,
    BIRD_ANIMATION_FRAME_SETS.WALKING
  );
}

function setBirdAnimationFrameSet(
  critter,
  preset,
  frameSetId
) {
  if (
    !preset?.animation?.frameSets ||
    !Object.prototype.hasOwnProperty.call(
      preset.animation.frameSets,
      frameSetId
    )
  ) {
    return false;
  }

  if (
    critter.activeFrameSetId ===
    frameSetId
  ) {
    return false;
  }

  critter.previousFrameSetId =
    critter.activeFrameSetId ??
    null;

  critter.activeFrameSetId =
    frameSetId;

  critter.resolvedFrameSetId =
    null;

  critter.frames =
    null;

  critter.animationElapsedMs =
    0;

  critter.animationFrame =
    0;

  critter.displayedFrameIndex =
    0;

  critter.animationFinished =
    false;

  critter.animationLoopCount =
    0;

  return true;
}

function resetBirdOrbit({
  critter,
  preset,
  centerX,
  centerY
}) {
  critter.birdOrbitCenterX =
    centerX;

  critter.birdOrbitCenterY =
    centerY;

  critter.birdOrbitRadiusPx =
    randomRangeFromTuple(
      critter.random,
      preset.orbitRadiusRangePx
    );

  critter.birdOrbitDirection =
    critter.random() < 0.5
      ? -1
      : 1;

  critter.birdOrbitAngularSpeedRadiansPerSecond =
    randomRangeFromTuple(
      critter.random,
      preset.orbitAngularSpeedRangeRadiansPerSecond
    );
}

function findNearestTokenDisturbance(
  critter,
  context,
  preset
) {
  return findNearestTokenMovementDisturbance({
    point:
      critter,
    context,
    radiusPx:
      resolvePositiveNumber(
        preset.tokenApproachRadiusPx ??
          preset.fleeRadiusPx,
        260
      ),
    minimumMovementPx:
      resolveNonNegativeNumber(
        preset.tokenApproachMinimumMovementPx ??
          preset.fleeMinimumTokenMovementPx,
        0
      ),
    minimumSpeedPxPerSecond:
      resolveNonNegativeNumber(
        preset.tokenApproachMinimumSpeedPxPerSecond ??
          preset.fleeMinimumTokenSpeedPxPerSecond,
        0
      )
  });
}

function isBirdLandingBlockedByToken({
  critter,
  context,
  preset
}) {
  const tokenEntries =
    collectCurrentTokenPositions(
      context
    );

  if (
    tokenEntries.length ===
      0
  ) {
    return false;
  }

  const landingAvoidanceRadius =
    resolvePositiveNumber(
      preset.landingAvoidanceRadiusPx ??
        preset.tokenApproachRadiusPx ??
        preset.fleeRadiusPx,
      260
    );

  for (const tokenEntry of selectNearbyTokenTargets(tokenEntries, Number(critter.x), Number(critter.y), landingAvoidanceRadius)) {
    const effectiveRadius =
      landingAvoidanceRadius +
      resolveNonNegativeNumber(
        tokenEntry.radiusPx,
        0
      );

    if (
      Math.hypot(
        critter.x -
          tokenEntry.x,
        critter.y -
          tokenEntry.y
      ) <=
        effectiveRadius
    ) {
      return true;
    }
  }

  return false;
}







function resolveBirdAirspaceSceneRectangle(
  sceneRect,
  preset
) {
  const rectangle =
    normaliseSceneRectangleOrNull(
      sceneRect
    );

  if (!rectangle) {
    return sceneRect;
  }

  const margin =
    resolveNonNegativeNumber(
      preset.offscreenHardLimitPx,
      360
    );

  return Object.freeze({
    left:
      rectangle.left -
      margin,
    top:
      rectangle.top -
      margin,
    right:
      rectangle.right +
      margin,
    bottom:
      rectangle.bottom +
      margin,
    width:
      rectangle.width +
      margin *
        2,
    height:
      rectangle.height +
      margin *
        2
  });
}

function applyBirdSceneVisibility({
  critter,
  sceneRect
}) {
  const offscreen =
    isPointOutsideSceneRectangle(
      critter,
      sceneRect
    );

  if (offscreen) {
    if (
      critter.birdOffscreen !==
        true
    ) {
      critter.birdOffscreenPreviousVisible =
        critter.visible;

      critter.birdOffscreenPreviousRenderable =
        critter.renderable;
    }

    critter.birdOffscreen =
      true;

    critter.visible =
      false;

    critter.renderable =
      false;

    if (
      critter.sprite &&
      typeof critter.sprite ===
        "object"
    ) {
      critter.sprite.visible =
        false;
    }

    return true;
  }

  if (
    critter.birdOffscreen ===
      true &&
    critter.hidden !==
      true
  ) {
    critter.visible =
      critter.birdOffscreenPreviousVisible !==
      false;

    critter.renderable =
      critter.birdOffscreenPreviousRenderable !==
      false;
  }

  critter.birdOffscreen =
    false;

  critter.birdOffscreenPreviousVisible =
    null;

  critter.birdOffscreenPreviousRenderable =
    null;

  return false;
}

function isPointOutsideSceneRectangle(
  point,
  sceneRect
) {
  const rectangle =
    normaliseSceneRectangleOrNull(
      sceneRect
    );

  if (!rectangle) {
    return false;
  }

  return (
    Number(
      point?.x
    ) <
      rectangle.left ||
    Number(
      point?.x
    ) >
      rectangle.right ||
    Number(
      point?.y
    ) <
      rectangle.top ||
    Number(
      point?.y
    ) >
      rectangle.bottom
  );
}

function normaliseSceneRectangleOrNull(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    return null;
  }

  const left =
    resolveFiniteNumberOrNull(
      sceneRect.left ??
        sceneRect.x
    );

  const top =
    resolveFiniteNumberOrNull(
      sceneRect.top ??
        sceneRect.y
    );

  const right =
    resolveFiniteNumberOrNull(
      sceneRect.right ??
        (
          left !==
            null
            ? left +
              Number(
                sceneRect.width
              )
            : null
        )
    );

  const bottom =
    resolveFiniteNumberOrNull(
      sceneRect.bottom ??
        (
          top !==
            null
            ? top +
              Number(
                sceneRect.height
              )
            : null
        )
    );

  if (
    left ===
      null ||
    top ===
      null ||
    right ===
      null ||
    bottom ===
      null ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

function resolveFiniteNumberOrNull(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

function isBirdSatiated(
  critter,
  currentTime
) {
  const satiatedUntil =
    Number(
      critter?.motivation?.satiatedUntil
    );

  return Number.isFinite(
    satiatedUntil
  ) &&
    currentTime <
      satiatedUntil;
}

function resolveCurrentTime(
  context
) {
  const candidate =
    Number(
      context.currentTime ??
      context.frame?.currentTime
    );

  return Number.isFinite(
    candidate
  )
    ? candidate
    : Date.now();
}

function isUsableBird(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    ) &&
    Number.isFinite(
      critter.rotation
    ) &&
    typeof critter.random ===
      "function"
  );
}

function resolveStringArray(
  value,
  fallback
) {
  const source =
    Array.isArray(
      value
    )
      ? value
      : fallback;

  return source
    .map(
      (entry) =>
        typeof entry ===
          "string"
          ? entry.trim()
          : ""
    )
    .filter(
      (entry, index, array) =>
        entry.length >
          0 &&
        array.indexOf(
          entry
        ) ===
          index
    );
}

function distanceBetween(
  first,
  second
) {
  return Math.hypot(
    Number(
      second?.x
    ) -
      Number(
        first?.x
      ),
    Number(
      second?.y
    ) -
      Number(
        first?.y
      )
  );
}

function randomRangeFromTuple(
  random,
  range
) {
  if (
    !Array.isArray(
      range
    ) ||
    range.length !==
      2
  ) {
    return 0;
  }

  return randomRange(
    random,
    Number(
      range[0]
    ),
    Number(
      range[1]
    )
  );
}

function randomRange(
  random,
  minimum,
  maximum
) {
  const safeMinimum =
    Number.isFinite(
      minimum
    )
      ? minimum
      : 0;

  const safeMaximum =
    Number.isFinite(
      maximum
    )
      ? maximum
      : safeMinimum;

  const unit =
    typeof random ===
      "function"
      ? random()
      : Math.random();

  return safeMinimum +
    (
      safeMaximum -
      safeMinimum
    ) *
    clamp(
      unit,
      0,
      0.999999999
    );
}

function normalisePositiveDeltaMS(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : 0;
}

function resolvePositiveNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return resolvePositiveNumber(
    fallback,
    1
  );
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  const fallbackValue =
    Number(
      fallback
    );

  return Number.isFinite(
    fallbackValue
  ) &&
    fallbackValue >=
      0
    ? fallbackValue
    : 0;
}

function resolveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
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
        rotation +
        Math.PI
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

