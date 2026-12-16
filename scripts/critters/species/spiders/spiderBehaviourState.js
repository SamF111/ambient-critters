// Purpose: Initialize spider state and apply waiting, departure, flee and movement tuning transitions.

import {
  isUsableSpider,
  resolveSpiderWebBehaviourUpdatePhase
} from "./spiderBehaviourContext.js";

import {
  SPIDER_MOVEMENT_STATES,
  FULL_ROTATION
} from "./spiderBehaviourConstants.js";

import {
  randomRange,
  randomRangeFromTuple,
  createSpiderWebPreferenceSnapshot,
  resolveNonNegativeNumber,
  resolveFiniteNumber,
  clamp,
  resolvePositiveNumber,
  normaliseRotationPositive,
  normaliseRotation
} from "./spiderBehaviourValues.js";

import {
  clearSpiderWebPreferenceRuntimeState,
  clearSpiderWebTargetRuntimeState
} from "../../../integrations/dynamicWebs/SpiderWebPreferenceService.js";

/**
 * Create or reset one spider's wall-stalking behaviour state.
 *
 * @param {object} critter - Mutable spider runtime state.
 * @param {object} preset - Active spider preset.
 * @returns {object} The same critter.
 */
export function initialiseSpiderBehaviourState(
  critter,
  preset
) {
  if (
    !isUsableSpider(
      critter
    )
  ) {
    return critter;
  }

  critter.spiderMovementState =
    SPIDER_MOVEMENT_STATES.WANDERING;

  critter.spiderMovementStateRemainingMs =
    0;

  critter.spiderPreyTargetId =
    null;

  critter.spiderHuntDecisionAt = 0;

  critter.spiderWaitKind =
    null;

  critter.spiderScuttlePhaseRadians =
    randomRange(
      critter.random,
      0,
      FULL_ROTATION
    );

  critter.spiderScuttleFrequencyHz =
    randomRangeFromTuple(
      critter.random,
      preset.flutterFrequencyHzRange
    );

  critter.spiderScuttleRotationRadians =
    randomRangeFromTuple(
      critter.random,
      preset.flutterRotationRadiansRange
    );

  critter.spiderScuttleAppliedRotationRadians =
    0;

  critter.lastSpiderPredation =
    null;

  critter.lastSpiderWallPreference =
    null;

  critter.lastSpiderWebPreference =
    null;

  critter.lastSpiderWebReaction =
    null;

  critter.spiderWebPreferenceCooldownUntil =
    0;

  critter.spiderCornerPreferenceCooldownUntil =
    0;

  critter.spiderWallPreferenceCooldownUntil =
    0;

  critter.spiderWebBehaviourUpdatePhase =
    resolveSpiderWebBehaviourUpdatePhase(
      critter
    );

  critter.spiderWebBehaviourNextUpdateAt =
    0;

  clearSpiderWebPreferenceRuntimeState(
    critter
  );

  critter.animationPaused =
    false;

  return critter;
}

/**
 * Place one newly created spider into the stationary web-wait state.
 *
 * @param {object} options - Initial web placement values.
 * @returns {boolean} True when the waiting state was applied.
 */
export function initialiseSpiderWebWaitingState({
  critter,
  preset,
  webFeature,
  currentTime =
    Date.now()
} = {}) {
  if (
    !isUsableSpider(
      critter
    ) ||
    !preset ||
    typeof preset !==
      "object" ||
    !webFeature?.webId
  ) {
    return false;
  }

  enterSpiderWaitingState({
    critter,
    preset,
    kind:
      "web",
    currentTime,
    webFeature
  });

  clearSpiderWebTargetRuntimeState(
    critter
  );

  critter.lastSpiderWebPreference =
    createSpiderWebPreferenceSnapshot({
      webId:
        webFeature.webId,
      perchId:
        webFeature.perchId,
      x:
        webFeature.x,
      y:
        webFeature.y,
      wallX:
        webFeature.wallX,
      wallY:
        webFeature.wallY,
      webX:
        webFeature.webX,
      webY:
        webFeature.webY,
      webDistanceToWallPx:
        webFeature.webDistanceToWallPx,
      distance:
        0
    });

  return true;
}

export function ensureSpiderBehaviourState(
  critter,
  preset
) {
  if (
    Object.values(
      SPIDER_MOVEMENT_STATES
    ).includes(
      critter.spiderMovementState
    ) &&
    Number.isFinite(
      critter.spiderScuttlePhaseRadians
    ) &&
    Number.isFinite(
      critter.spiderScuttleFrequencyHz
    ) &&
    Number.isFinite(
      critter.spiderScuttleRotationRadians
    )
  ) {
    return;
  }

  initialiseSpiderBehaviourState(
    critter,
    preset
  );
}

export function advanceSpiderMovementState({
  critter,
  preset,
  deltaMS,
  currentTime
}) {
  if (
    ![
      SPIDER_MOVEMENT_STATES.WAITING,
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB
    ].includes(
      critter.spiderMovementState
    )
  ) {
    return;
  }

  critter.spiderMovementStateRemainingMs =
    Math.max(
      0,
      resolveNonNegativeNumber(
        critter.spiderMovementStateRemainingMs,
        0
      ) -
        deltaMS
    );

  if (
    critter.spiderMovementStateRemainingMs >
      0
  ) {
    return;
  }

  const completedState =
    critter.spiderMovementState;

  const completedWaitKind =
    critter.spiderWaitKind;

  if (
    completedState ===
      SPIDER_MOVEMENT_STATES.WAITING &&
    completedWaitKind ===
      "web" &&
    shouldContinueSpiderWebLoiter({
      critter,
      preset
    })
  ) {
    critter.spiderMovementStateRemainingMs =
      randomRangeFromTuple(
        critter.random,
        preset.webWaitDurationRangeMs
      );

    critter.spiderWebPreferenceCooldownUntil =
      resolveFiniteNumber(
        currentTime,
        Date.now()
      ) +
      critter.spiderMovementStateRemainingMs +
      resolveNonNegativeNumber(
        preset.webDepartureCooldownMs,
        0
      );

    critter.animationPaused =
      true;

    return;
  }

  critter.spiderMovementState =
    SPIDER_MOVEMENT_STATES.WANDERING;

  critter.spiderWaitKind =
    null;

  critter.animationPaused =
    false;

  if (
    completedState ===
      SPIDER_MOVEMENT_STATES.WAITING
  ) {
    if (
      completedWaitKind ===
        "web"
    ) {
      critter.spiderWebPreferenceCooldownUntil =
        resolveFiniteNumber(
          currentTime,
          Date.now()
        ) +
        resolveNonNegativeNumber(
          preset.webDepartureCooldownMs,
          0
        );
    }

    if (
      completedWaitKind ===
        "corner"
    ) {
      critter.spiderCornerPreferenceCooldownUntil =
        resolveFiniteNumber(
          currentTime,
          Date.now()
        ) +
        resolveNonNegativeNumber(
          preset.cornerDepartureCooldownMs,
          0
        );
    }

    if (completedWaitKind === "wall") {
      // Preserve a brief departure along the existing outward wait heading.
      critter.spiderWallPreferenceCooldownUntil =
        resolveFiniteNumber(currentTime, Date.now()) +
        resolveNonNegativeNumber(preset.wallDepartureCooldownMs, 0);
    }

    clearSpiderWaitingWebState(
      critter
    );
  }

  if (
    completedState ===
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB
  ) {
    clearSpiderWebFleeSourceState(
      critter
    );
  }
}

function shouldContinueSpiderWebLoiter({
  critter,
  preset
}) {
  const chance =
    clamp(
      resolveNonNegativeNumber(
        preset?.webLoiterContinuationChance,
        0
      ),
      0,
      1
    );

  if (
    chance <=
      0 ||
    typeof critter?.random !==
      "function"
  ) {
    return false;
  }

  return critter.random() <
    chance;
}

export function applySpiderMovementTuning({
  critter,
  preset,
  currentTime,
  hasPrey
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

  if (
    critter.spiderMovementState ===
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB
  ) {
    critter.currentSpeed =
      baseSpeed *
      resolvePositiveNumber(
        preset.webDestructionFleeSpeedMultiplier,
        1
      );

    critter.currentTurnRate =
      baseTurnRate *
      resolvePositiveNumber(
        preset.webDestructionFleeTurnRateMultiplier,
        1
      );

    critter.paused =
      false;

    critter.pauseRemainingMs =
      0;

    critter.animationPaused =
      false;

    return;
  }

  if (hasPrey) {
    if (
      critter.spiderMovementState ===
        SPIDER_MOVEMENT_STATES.WAITING &&
      critter.spiderWaitKind ===
        "web"
    ) {
      critter.spiderWebPreferenceCooldownUntil =
        resolveFiniteNumber(
          currentTime,
          Date.now()
        ) +
        resolveNonNegativeNumber(
          preset.webDepartureCooldownMs,
          0
        );
    }

    critter.spiderMovementState =
      SPIDER_MOVEMENT_STATES.HUNTING;

    critter.spiderMovementStateRemainingMs =
      0;

    critter.spiderWaitKind =
      null;

    clearSpiderWaitingWebState(
      critter
    );

    clearSpiderWebFleeSourceState(
      critter
    );

    critter.animationPaused =
      false;

    critter.currentSpeed =
      baseSpeed *
      resolvePositiveNumber(
        preset.preyHuntSpeedMultiplier,
        1
      );

    critter.currentTurnRate =
      baseTurnRate *
      1.15;

    return;
  }

  if (
    critter.spiderMovementState ===
      SPIDER_MOVEMENT_STATES.WAITING
  ) {
    critter.currentSpeed =
      0;

    critter.currentTurnRate =
      baseTurnRate;

    critter.steeringRate =
      0;

    critter.steeringRemainingMs =
      0;

    critter.animationPaused =
      true;

    return;
  }

  critter.spiderMovementState =
    SPIDER_MOVEMENT_STATES.WANDERING;

  critter.spiderWaitKind =
    null;

  critter.animationPaused =
    false;

  critter.currentSpeed =
    baseSpeed;

  critter.currentTurnRate =
    baseTurnRate;
}

export function applySpiderScuttleRotation({
  critter,
  deltaMS
}) {
  if (
    [
      SPIDER_MOVEMENT_STATES.WAITING,
      SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB
    ].includes(
      critter.spiderMovementState
    )
  ) {
    return;
  }

  const frequencyHz =
    resolvePositiveNumber(
      critter.spiderScuttleFrequencyHz,
      0.12
    );

  critter.spiderScuttlePhaseRadians =
    normaliseRotationPositive(
      resolveNonNegativeNumber(
        critter.spiderScuttlePhaseRadians,
        0
      ) +
        frequencyHz *
          FULL_ROTATION *
          deltaMS /
          1000
    );

  const scuttleRotation =
    Math.sin(
      critter.spiderScuttlePhaseRadians
    ) *
    resolveNonNegativeNumber(
      critter.spiderScuttleRotationRadians,
      0
    );

  critter.rotation =
    normaliseRotation(
      critter.rotation +
      scuttleRotation -
      resolveFiniteNumber(
        critter.spiderScuttleAppliedRotationRadians,
        0
      )
    );

  critter.spiderScuttleAppliedRotationRadians =
    scuttleRotation;
}

export function enterSpiderWaitingState({
  critter,
  preset,
  kind,
  currentTime =
    Date.now(),
  webFeature =
    null,
  waitFeature =
    webFeature
}) {
  critter.spiderMovementState =
    SPIDER_MOVEMENT_STATES.WAITING;

  const durationRange =
    kind ===
      "web"
      ? preset.webWaitDurationRangeMs
      : kind ===
          "corner"
        ? preset.cornerWaitDurationRangeMs
        : preset.wallWaitDurationRangeMs;

  critter.spiderMovementStateRemainingMs =
    randomRangeFromTuple(
      critter.random,
      durationRange
    );

  critter.spiderWaitKind =
    kind;

  critter.spiderPreyTargetId =
    null;

  critter.currentSpeed =
    0;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;

  critter.animationPaused =
    true;

  orientSpiderAwayFromWaitFeature({
    critter,
    kind,
    feature:
      waitFeature ??
      webFeature
  });

  if (
    kind ===
      "web" &&
    webFeature?.webId
  ) {
    critter.spiderWaitingWebId =
      webFeature.webId;

    critter.spiderWaitingWebPointX =
      resolveFiniteNumber(
        webFeature.webX,
        webFeature.wallX ??
          critter.x
      );

    critter.spiderWaitingWebPointY =
      resolveFiniteNumber(
        webFeature.webY,
        webFeature.wallY ??
          critter.y
      );

    critter.spiderWebPreferenceCooldownUntil =
      resolveFiniteNumber(
        currentTime,
        Date.now()
      ) +
      critter.spiderMovementStateRemainingMs +
      resolveNonNegativeNumber(
        preset.webDepartureCooldownMs,
        0
      );
  } else {
    clearSpiderWaitingWebState(
      critter
    );
  }
}

function orientSpiderAwayFromWaitFeature({
  critter,
  kind,
  feature
}) {
  if (
    !critter ||
    !feature
  ) {
    return;
  }

  const sourceX =
    kind ===
      "corner"
      ? resolveFiniteNumber(
          feature.cornerX,
          feature.x
        )
      : kind ===
          "web"
        ? resolveFiniteNumber(
            feature.wallX,
            feature.webX
          )
        : resolveFiniteNumber(
            feature.x,
            null
          );

  const sourceY =
    kind ===
      "corner"
      ? resolveFiniteNumber(
          feature.cornerY,
          feature.y
        )
      : kind ===
          "web"
        ? resolveFiniteNumber(
            feature.wallY,
            feature.webY
          )
        : resolveFiniteNumber(
            feature.y,
            null
          );

  if (
    !Number.isFinite(
      sourceX
    ) ||
    !Number.isFinite(
      sourceY
    )
  ) {
    return;
  }

  const offsetX =
    Number(
      critter.x
    ) -
    sourceX;

  const offsetY =
    Number(
      critter.y
    ) -
    sourceY;

  if (
    Math.hypot(
      offsetX,
      offsetY
    ) <=
      0.000001
  ) {
    return;
  }

  critter.rotation =
    Math.atan2(
      offsetY,
      offsetX
    );
}

export function enterSpiderWebDestructionFleeState({
  critter,
  preset,
  destruction,
  currentTime
}) {
  const sourceX =
    resolveFiniteNumber(
      destruction?.webX,
      critter.x
    );

  const sourceY =
    resolveFiniteNumber(
      destruction?.webY,
      critter.y
    );

  let offsetX =
    Number(
      critter.x
    ) -
    sourceX;

  let offsetY =
    Number(
      critter.y
    ) -
    sourceY;

  if (
    Math.hypot(
      offsetX,
      offsetY
    ) <=
      0.000001
  ) {
    offsetX =
      -Math.cos(
        critter.rotation
      );

    offsetY =
      -Math.sin(
        critter.rotation
      );
  }

  critter.rotation =
    Math.atan2(
      offsetY,
      offsetX
    );

  critter.spiderMovementState =
    SPIDER_MOVEMENT_STATES.FLEEING_FROM_WEB;

  critter.spiderMovementStateRemainingMs =
    resolvePositiveNumber(
      preset.webDestructionFleeDurationMs,
      1
    );

  critter.spiderWaitKind =
    null;

  critter.spiderPreyTargetId =
    null;

  critter.animationPaused =
    false;

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    critter.spiderMovementStateRemainingMs +
    1;

  critter.spiderWebFleeSourceWebId =
    destruction?.webId ??
    null;

  critter.spiderWebFleeSourcePointX =
    sourceX;

  critter.spiderWebFleeSourcePointY =
    sourceY;

  critter.spiderWebPreferenceCooldownUntil =
    resolveFiniteNumber(
      currentTime,
      Date.now()
    ) +
    critter.spiderMovementStateRemainingMs +
    resolveNonNegativeNumber(
      preset.webDepartureCooldownMs,
      0
    );

  critter.lastSpiderWebReaction =
    Object.freeze({
      kind:
        "destroyed-web-flee",
      webId:
        destruction?.webId ??
        null,
      sourceX,
      sourceY
    });

  clearSpiderWaitingWebState(
    critter
  );

  clearSpiderWebTargetRuntimeState(
    critter
  );
}

function clearSpiderWaitingWebState(
  critter
) {
  critter.spiderWaitingWebId =
    null;

  critter.spiderWaitingWebPointX =
    null;

  critter.spiderWaitingWebPointY =
    null;
}

function clearSpiderWebFleeSourceState(
  critter
) {
  critter.spiderWebFleeSourceWebId =
    null;

  critter.spiderWebFleeSourcePointX =
    null;

  critter.spiderWebFleeSourcePointY =
    null;
}
