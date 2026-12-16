// scripts/critters/species/cockroaches/cockroachStateMachine.js

/**
 * Cockroach transient behaviour state initialisation and decay.
 */

import {
  COCKROACH_HARBOURAGE_HIDE_STATES,
  clamp,
  getPositiveConfigurationNumber,
  isValidLoiterMode,
  normaliseNonNegativeNumber,
  normalisePositiveNumber,
  normaliseRotation,
  sampleRange,
  getLoiterPauseRangeMs
} from "./cockroachUtilities.js";

import {
  isValidHarbourageHideState,
  resolveCockroachCurrentAlpha
} from "./cockroachHarbourageBehaviour.js";

import {
  beginCockroachLoiterPause
} from "./cockroachMovement.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

/**
 * Lazily initialise cockroach-specific local behaviour state.
 *
 * CockroachCritterType can initialise these fields explicitly later, but this
 * behaviour module is defensive so older saved or respawned local states still
 * work when the behaviour file is updated first.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function ensureCockroachBehaviourState(
  critter,
  updateContext
) {
  if (
    !Number.isFinite(
      critter.cockroachAvoidanceRemainingMs
    )
  ) {
    critter.cockroachAvoidanceRemainingMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachAvoidanceIntensity
    )
  ) {
    critter.cockroachAvoidanceIntensity =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachAvoidanceDirection
    )
  ) {
    critter.cockroachAvoidanceDirection =
      normaliseRotation(
        critter.rotation
      );
  }

  if (
    !Number.isFinite(
      critter.cockroachSkitterSpeedMultiplier
    ) ||
    critter.cockroachSkitterSpeedMultiplier <
      1
  ) {
    critter.cockroachSkitterSpeedMultiplier =
      1;
  }

  if (
    !Number.isFinite(
      critter.cockroachCrowdingBurstRemainingMs
    )
  ) {
    critter.cockroachCrowdingBurstRemainingMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachCrowdingDirection
    )
  ) {
    critter.cockroachCrowdingDirection =
      normaliseRotation(
        critter.rotation
      );
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageReturnRemainingMs
    )
  ) {
    critter.cockroachHarbourageReturnRemainingMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachDarknessSeekRemainingMs
    )
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      0;
  }

  if (
    critter.cockroachDarknessNextCheckAtMs !==
      null &&
    !Number.isFinite(
      Number(
        critter.cockroachDarknessNextCheckAtMs
      )
    )
  ) {
    critter.cockroachDarknessNextCheckAtMs =
      null;
  }

  if (
    typeof critter.cockroachDarknessLightSignature !==
      "string" &&
    critter.cockroachDarknessLightSignature !==
      null
  ) {
    critter.cockroachDarknessLightSignature =
      null;
  }

  if (
    !Number.isFinite(
      critter.cockroachDarknessBlockedMs
    )
  ) {
    critter.cockroachDarknessBlockedMs =
      0;
  }

  if (
    critter.cockroachDarknessAcceptedUntilMs !==
      null &&
    !Number.isFinite(
      Number(
        critter.cockroachDarknessAcceptedUntilMs
      )
    )
  ) {
    critter.cockroachDarknessAcceptedUntilMs =
      null;
  }

  if (
    typeof critter.cockroachDarknessAcceptedLightId !==
      "string" &&
    critter.cockroachDarknessAcceptedLightId !==
      null
  ) {
    critter.cockroachDarknessAcceptedLightId =
      null;
  }

  if (
    !Number.isFinite(
      critter.cockroachDarknessSeekDirection
    )
  ) {
    critter.cockroachDarknessSeekDirection =
      normaliseRotation(
        critter.rotation
      );
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageReturnDirection
    )
  ) {
    critter.cockroachHarbourageReturnDirection =
      normaliseRotation(
        critter.rotation
      );
  }

  initialiseCockroachPanicWallContactState(
    critter
  );

  if (
    !isValidHarbourageHideState(
      critter.cockroachHarbourageHideState
    )
  ) {
    critter.cockroachHarbourageHideState =
      COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE;
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageHideRemainingMs
    )
  ) {
    critter.cockroachHarbourageHideRemainingMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageHideCooldownMs
    )
  ) {
    critter.cockroachHarbourageHideCooldownMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageHideFadeDurationMs
    )
  ) {
    critter.cockroachHarbourageHideFadeDurationMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageHiddenDurationMs
    )
  ) {
    critter.cockroachHarbourageHiddenDurationMs =
      0;
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageHideStartedAt
    )
  ) {
    critter.cockroachHarbourageHideStartedAt =
      null;
  }

  if (
    !Number.isFinite(
      critter.cockroachHarbourageHideAlphaBeforeFade
    )
  ) {
    critter.cockroachHarbourageHideAlphaBeforeFade =
      resolveCockroachCurrentAlpha(
        critter
      );
  }

  if (
    !isValidLoiterMode(
      critter.cockroachLoiterMode
    )
  ) {
    beginCockroachLoiterPause(
      critter,
      updateContext
    );
  }

  if (
    !Number.isFinite(
      critter.cockroachLoiterRemainingMs
    )
  ) {
    critter.cockroachLoiterRemainingMs =
      sampleRange(
        getLoiterPauseRangeMs(
          updateContext.preset
        ),
        critter.random
      );
  }
}

/**
 * Initialise panic wall-contact fields used by skitter wall following and
 * panic harbourage hiding.
 *
 * The movement module records these fields when a skittering cockroach hits a
 * blocking wall. Harbourage hiding can then distinguish a panic collision with
 * the cockroach's own harbourage wall from an ordinary collision with any other
 * wall. This initialiser keeps older or respawned states safe before their
 * first panic collision has happened.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
function initialiseCockroachPanicWallContactState(
  critter
) {
  if (
    !Number.isFinite(
      Number(
        critter.cockroachLastWallBlockAt
      )
    )
  ) {
    critter.cockroachLastWallBlockAt =
      null;
  }

  if (
    typeof critter.cockroachLastBlockedWallId !==
      "string" &&
    critter.cockroachLastBlockedWallId !==
      null
  ) {
    critter.cockroachLastBlockedWallId =
      null;
  }

  if (
    !Number.isFinite(
      Number(
        critter.cockroachLastBlockedWallX
      )
    )
  ) {
    critter.cockroachLastBlockedWallX =
      null;
  }

  if (
    !Number.isFinite(
      Number(
        critter.cockroachLastBlockedWallY
      )
    )
  ) {
    critter.cockroachLastBlockedWallY =
      null;
  }

  if (
    !Number.isFinite(
      Number(
        critter.cockroachLastBlockedWallTangentX
      )
    )
  ) {
    critter.cockroachLastBlockedWallTangentX =
      null;
  }

  if (
    !Number.isFinite(
      Number(
        critter.cockroachLastBlockedWallTangentY
      )
    )
  ) {
    critter.cockroachLastBlockedWallTangentY =
      null;
  }

  if (
    typeof critter.cockroachLastBlockedWallWasHarbourage !==
      "boolean"
  ) {
    critter.cockroachLastBlockedWallWasHarbourage =
      false;
  }
}

/**
 * Decay avoidance memory and speed back towards ordinary loitering.
 *
 * The speed multiplier uses exponential decay. With the default value of 1.6,
 * a 1.5x skitter remains visible briefly but settles naturally over the panic
 * memory window.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function decayCockroachAvoidanceState(
  critter,
  updateContext
) {
  const deltaMS =
    updateContext.deltaMS;

  critter.cockroachAvoidanceRemainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachAvoidanceRemainingMs,
        0
      ) -
        deltaMS
    );

  const memoryMs =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceMemoryMs",
      COCKROACH_CONFIG.avoidanceMemoryMs
    );

  critter.cockroachAvoidanceIntensity =
    memoryMs >
      0
      ? clamp(
          critter.cockroachAvoidanceRemainingMs /
            memoryMs,
          0,
          1,
          0
        )
      : 0;

  const speedMultiplier =
    normalisePositiveNumber(
      critter.cockroachSkitterSpeedMultiplier,
      1
    );

  if (
    speedMultiplier <=
      1
  ) {
    critter.cockroachSkitterSpeedMultiplier =
      1;

    return;
  }

  const decayPerSecond =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceDecelerationPerSecond",
      COCKROACH_CONFIG.avoidanceDecelerationPerSecond
    );

  const deltaSeconds =
    deltaMS /
    1000;

  critter.cockroachSkitterSpeedMultiplier =
    1 +
    (
      speedMultiplier -
      1
    ) *
      Math.exp(
        -decayPerSecond *
          deltaSeconds
      );

  if (
    critter.cockroachSkitterSpeedMultiplier <
      1.005
  ) {
    critter.cockroachSkitterSpeedMultiplier =
      1;
  }
}

/**
 * Decay short-lived crowding and harbourage movement memory.
 *
 * Crowding can leave a small dispersal burst after the immediate cluster has
 * started to break apart. Harbourage return can also persist for a short burst
 * once a calm distant cockroach decides to drift back towards its source wall.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function decayCockroachEnvironmentalState(
  critter,
  updateContext
) {
  const deltaMS =
    updateContext.deltaMS;

  critter.cockroachCrowdingBurstRemainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachCrowdingBurstRemainingMs,
        0
      ) -
        deltaMS
    );

  critter.cockroachHarbourageReturnRemainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageReturnRemainingMs,
        0
      ) -
        deltaMS
    );

  critter.cockroachDarknessSeekRemainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachDarknessSeekRemainingMs,
        0
      ) -
        deltaMS
    );
}
