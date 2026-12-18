// Purpose: Coordinate prey, webs, wall preferences, movement and phase reporting.

import {
  isUsableSpider,
  resolveSpiderSpeciesProfiler,
  resolveCurrentTime,
  beginSpiderSpeciesPhase,
  shouldUpdateSpiderWebBehaviour,
  endSpiderSpeciesPhase,
  resolveMovementWallSegments,
  createSpiderMovementContext
} from "./spiderBehaviourContext.js";

import {
  normalisePositiveDeltaMS,
  resolveNonNegativeNumber
} from "./spiderBehaviourValues.js";

import {
  ensureSpiderBehaviourState,
  enterSpiderWebDestructionFleeState,
  advanceSpiderMovementState,
  applySpiderMovementTuning,
  applySpiderScuttleRotation
} from "./spiderBehaviourState.js";

import {
  SPIDER_MOVEMENT_STATES
} from "./spiderBehaviourConstants.js";

import {
  resolveSpiderWaitingWebDestruction
} from "../../../integrations/dynamicWebs/SpiderWebPreferenceService.js";

import {
  restoreConsumedSpiderPrey,
  shouldSpiderStartHunt,
  isSpiderSatiated,
  resolveCapturedSpiderPreyTarget,
  resolveCapturedSpiderPreyEatRadiusPx,
  resolveSpiderPreyTarget,
  consumeSpiderPrey,
  resolveCapturedSpiderPreyHuntRadiusPx,
  resolveSpiderPreyEatRadiusPx
} from "./spiderPreyHunting.js";

import {
  resolvePredationPreyTypeIds,
  hasPredatorCaughtPrey
} from "../../predation/predationBehaviour.js";

import {
  getCritterWebCaptureService
} from "../../../integrations/dynamicWebs/CritterWebCaptureService.js";

import {
  steerSpiderTowardPoint
} from "./spiderWallFeatures.js";

import {
  refreshSpiderWebPreferenceTarget,
  applyStoredSpiderWebPreference
} from "./spiderWebTargeting.js";

import {
  applySpiderWallPreference,
  applySpiderPostMovementWallWait
} from "./spiderWallPreference.js";

import {
  MOVEMENT_LOCAL_NAVIGATION_MODES
} from "../../../simulation/movement/movementConfiguration.js";

import {
  updateCritterMovement
} from "../../../simulation/movement/genericMovement.js";

/**
 * Update one spider.
 *
 * Spiders stalk visible ants first. When not hungry or no ant is nearby, they
 * bias toward walls and especially shared wall endpoints, where they pause.
 *
 * @param {object} critter - Mutable spider runtime state.
 * @param {object} context - Generic CritterType update context.
 * @returns {Readonly<object>|null} Movement result.
 */
export function updateSpiderBehaviourState(
  critter,
  context = {}
) {
  if (
    !isUsableSpider(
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

  const speciesProfiler =
    resolveSpiderSpeciesProfiler(
      context
    );

  const currentTime =
    resolveCurrentTime(
      context
    );

  let phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  ensureSpiderBehaviourState(
    critter,
    preset
  );

  const updateWebBehaviour =
    shouldUpdateSpiderWebBehaviour({
      critter,
      preset,
      currentTime
    });

  const destroyedWaitingWeb =
    updateWebBehaviour &&
    critter.spiderMovementState ===
        SPIDER_MOVEMENT_STATES.WAITING &&
      critter.spiderWaitKind ===
        "web"
      ? resolveSpiderWaitingWebDestruction({
          critter,
          currentTime,
          api: getCritterWebCaptureService(context.runtime)?.getSpatialApi()
        })
      : null;

  if (destroyedWaitingWeb) {
    enterSpiderWebDestructionFleeState({
      critter,
      preset,
      destruction:
        destroyedWaitingWeb,
      currentTime
    });
  }

  advanceSpiderMovementState({
    critter,
    preset,
    deltaMS,
    currentTime
  });

  const fleeingDestroyedWeb =
    critter.spiderMovementState ===
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB;

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "stateAdvance",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  restoreConsumedSpiderPrey({
    context,
    currentTime
  });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "preyRestoration",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const preyTypeIds =
    resolvePredationPreyTypeIds(
      preset,
      {
        fallbackTypeIds:
          [
            "ant"
          ]
      }
    );

  const wallSegments =
    resolveMovementWallSegments(
      context
    );

  const webCaptureService =
    getCritterWebCaptureService(
      context.runtime
    );

  const spiderSatiated =
    isSpiderSatiated(
      critter,
      currentTime
    );

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "contextResolution",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const adjacentCapturedPrey =
    fleeingDestroyedWeb
      ? null
      : resolveCapturedSpiderPreyTarget({
          webCaptureService,
          resolveCritter: context.resolveCritterObservation,
          critter,
          maximumDistancePx:
            resolveCapturedSpiderPreyEatRadiusPx(
              preset
            ),
          wallSegments,
          destinationTolerancePx:
            resolveCapturedSpiderPreyEatRadiusPx(
              preset
            )
        });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "capturedPreyEatSearch",
    startedAt:
      phaseStartedAt
  });

  let adjacentPrey =
    adjacentCapturedPrey;

  if (
    adjacentPrey ===
      null &&
    !fleeingDestroyedWeb &&
    !spiderSatiated
  ) {
    phaseStartedAt =
      beginSpiderSpeciesPhase(
        speciesProfiler
      );

    adjacentPrey =
      resolveSpiderPreyTarget({
        critter,
        preset,
        context,
        currentTime,
        preyTypeIds,
        targetId:
          critter.spiderPreyTargetId,
        searchRadiusPx:
          preset.preyEatRadiusPx
      });

    endSpiderSpeciesPhase({
      profiler:
        speciesProfiler,
      phaseName:
        "ordinaryPreyEatSearch",
      startedAt:
        phaseStartedAt
    });
  }

  if (adjacentPrey) {
    phaseStartedAt =
      beginSpiderSpeciesPhase(
        speciesProfiler
      );

    consumeSpiderPrey({
      critter,
      prey:
        adjacentPrey,
      preset,
      currentTime,
      webCaptureService
    });

    endSpiderSpeciesPhase({
      profiler:
        speciesProfiler,
      phaseName:
        "adjacentPreyConsumption",
      startedAt:
        phaseStartedAt
    });
  }

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const activeCapturedPrey =
    fleeingDestroyedWeb
      ? null
      : resolveCapturedSpiderPreyTarget({
          webCaptureService,
          resolveCritter: context.resolveCritterObservation,
          critter,
          maximumDistancePx:
            resolveCapturedSpiderPreyHuntRadiusPx(
              preset
            ),
          wallSegments,
          destinationTolerancePx:
            resolveCapturedSpiderPreyEatRadiusPx(
              preset
            )
        });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "capturedPreyHuntSearch",
    startedAt:
      phaseStartedAt
  });

  let activePrey =
    activeCapturedPrey;

  if (
    activePrey ===
      null &&
    !fleeingDestroyedWeb &&
    !isSpiderSatiated(
      critter,
      currentTime
    )
  ) {
    phaseStartedAt =
      beginSpiderSpeciesPhase(
        speciesProfiler
      );

    activePrey =
      resolveSpiderPreyTarget({
        critter,
        preset,
        context,
        currentTime,
        preyTypeIds,
        targetId:
          critter.spiderPreyTargetId,
        searchRadiusPx:
          preset.preyHuntRadiusPx
      });

    if (!shouldSpiderStartHunt({critter, context, preset, prey: activePrey, currentTime})) {
      activePrey = null;
    }

    endSpiderSpeciesPhase({
      profiler:
        speciesProfiler,
      phaseName:
        "ordinaryPreyHuntSearch",
      startedAt:
        phaseStartedAt
    });
  }

  critter.spiderPreyTargetId =
    activePrey?.id ??
    null;

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  applySpiderMovementTuning({
    critter,
    preset,
    currentTime,
    hasPrey:
      Boolean(
        activePrey
      )
  });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "movementTuning",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  applySpiderScuttleRotation({
    critter,
    deltaMS
  });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "scuttleRotation",
    startedAt:
      phaseStartedAt
  });

  if (activePrey) {
    phaseStartedAt =
      beginSpiderSpeciesPhase(
        speciesProfiler
      );

    steerSpiderTowardPoint({
      critter,
      targetX:
        activePrey.x,
      targetY:
        activePrey.y,
      deltaMS,
      strength:
        1
    });

    endSpiderSpeciesPhase({
      profiler:
        speciesProfiler,
      phaseName:
        "preySteering",
      startedAt:
        phaseStartedAt
    });
  }

  let webPreference =
    null;

  let wallPreference =
    null;

  const webPreferenceCoolingDown =
    preset.preferWebs ===
      true &&
    currentTime <
      resolveNonNegativeNumber(
        critter.spiderWebPreferenceCooldownUntil,
        0
      );

  const cornerPreferenceCoolingDown =
    currentTime <
      resolveNonNegativeNumber(
        critter.spiderCornerPreferenceCooldownUntil,
        0
      );

  if (
    !activePrey &&
    critter.spiderMovementState !==
      SPIDER_MOVEMENT_STATES.WAITING &&
    critter.spiderMovementState !==
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB
  ) {
    if (
      !webPreferenceCoolingDown &&
      updateWebBehaviour
    ) {
      phaseStartedAt =
        beginSpiderSpeciesPhase(
          speciesProfiler
        );

      refreshSpiderWebPreferenceTarget({
        critter,
        preset,
        wallSegments,
        currentTime,
        api: getCritterWebCaptureService(context.runtime)?.getSpatialApi()
      });

      endSpiderSpeciesPhase({
        profiler:
          speciesProfiler,
        phaseName:
          "webPreferenceRefresh",
        startedAt:
          phaseStartedAt
      });
    }

    if (
      !webPreferenceCoolingDown
    ) {
      phaseStartedAt =
        beginSpiderSpeciesPhase(
          speciesProfiler
        );

      webPreference =
        applyStoredSpiderWebPreference({
          critter,
          preset,
          deltaMS,
          currentTime
        });

      endSpiderSpeciesPhase({
        profiler:
          speciesProfiler,
        phaseName:
          "webPreferenceSteering",
        startedAt:
          phaseStartedAt
      });
    }

    if (webPreference) {
      wallPreference =
        webPreference;
    } else if (
      webPreferenceCoolingDown
    ) {
      critter.lastSpiderWebPreference =
        null;

      critter.lastSpiderWallPreference =
        null;
    } else if (
      !cornerPreferenceCoolingDown &&
      currentTime >= resolveNonNegativeNumber(critter.spiderWallPreferenceCooldownUntil, 0)
    ) {
      critter.lastSpiderWebPreference =
        null;

      wallPreference =
        applySpiderWallPreference({
          critter,
          preset,
          wallSegments,
          deltaMS,
          speciesProfiler
        });
    } else {
      critter.lastSpiderWebPreference =
        null;

      critter.lastSpiderWallPreference =
        null;
    }
  } else if (activePrey) {
    critter.lastSpiderWebPreference =
      null;
  }

  if (
    !activePrey &&
    critter.spiderMovementState ===
      SPIDER_MOVEMENT_STATES.WAITING
  ) {
    return createPausedSpiderMovementResult(
      critter
    );
  }

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const movementContext =
    createSpiderMovementContext({
      context,
      sceneRect,
      deltaMS,
      wallSegments,
      localNavigationMode:
        !activePrey &&
        wallPreference
          ? MOVEMENT_LOCAL_NAVIGATION_MODES.INTENTIONAL_WALL_CONTACT
          : MOVEMENT_LOCAL_NAVIGATION_MODES.STANDARD
    });

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "movementContext",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  const movementResult =
    updateCritterMovement(
      critter,
      preset,
      movementContext
    );

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "movementResolution",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  if (
    activePrey &&
    hasPredatorCaughtPrey({
      predator: activePrey.webCaptured === true ? null : critter,
      prey:
        activePrey,
      movementResult,
      eatRadiusPx:
        resolveSpiderPreyEatRadiusPx({
          prey:
            activePrey,
          preset
        })
    })
  ) {
    consumeSpiderPrey({
      critter,
      prey:
        activePrey,
      preset,
      currentTime,
      webCaptureService
    });
  }

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "postMovementPredation",
    startedAt:
      phaseStartedAt
  });

  phaseStartedAt =
    beginSpiderSpeciesPhase(
      speciesProfiler
    );

  if (
    !activePrey &&
    critter.spiderMovementState !==
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB
  ) {
    applySpiderPostMovementWallWait({
      critter,
      preset,
      movementResult,
      wallPreference,
      deltaMS,
      currentTime
    });
  }

  endSpiderSpeciesPhase({
    profiler:
      speciesProfiler,
    phaseName:
      "postMovementWait",
    startedAt:
      phaseStartedAt
  });

  return Object.freeze({
    ...movementResult,
    spiderMovementState:
      critter.spiderMovementState,
    spiderPredation:
      critter.lastSpiderPredation,
    spiderWallPreference:
      critter.lastSpiderWallPreference,
    spiderWebPreference:
      critter.lastSpiderWebPreference,
    spiderWebReaction:
      critter.lastSpiderWebReaction
  });
}

function createPausedSpiderMovementResult(
  critter
) {
  return Object.freeze({
    moved:
      false,
    paused:
      true,
    x:
      critter.x,
    y:
      critter.y,
    rotation:
      critter.rotation,
    finalX:
      critter.x,
    finalY:
      critter.y,
    spiderMovementState:
      critter.spiderMovementState,
    spiderPredation:
      critter.lastSpiderPredation,
    spiderWallPreference:
      critter.lastSpiderWallPreference,
    spiderWebPreference:
      critter.lastSpiderWebPreference,
    spiderWebReaction:
      critter.lastSpiderWebReaction
  });
}
