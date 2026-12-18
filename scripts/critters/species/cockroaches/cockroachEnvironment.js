// scripts/critters/species/cockroaches/cockroachEnvironment.js
// Purpose: Choose environmental influence priority and coordinate the post-warmup settling pause.

import {
  getBooleanConfigurationValue,
  normaliseCurrentTime
} from "./cockroachUtilities.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

import {
  createCockroachCrowdingInfluence,
  createEmptyCrowdingInfluence
} from "./cockroachCrowdingEnvironment.js";

import {
  createCockroachHarbourageInfluence,
  createEmptyHarbourageInfluence
} from "./cockroachHarbourageEnvironment.js";

import {
  resolveCockroachLightActivationSignature,
  rememberCockroachDarknessLightSignature,
  clearCockroachDarknessTrapState
} from "./cockroachDarknessState.js";

import {
  createCockroachDarknessInfluence,
  createEmptyDarknessInfluence,
  getDarknessCheckIntervalMs
} from "./cockroachDarknessEnvironment.js";

/**
 * Resolve the current local non-token environmental influence.
 *
 * Token threat avoidance is handled separately and always wins. This function
 * decides whether calm cockroaches should disperse, avoid light, or weakly drift
 * back towards their harbourage. Crowding takes priority over darkness seeking,
 * which takes priority over harbourage return.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Environmental influence snapshot.
 */
export function createCockroachEnvironmentalInfluence(
  critter,
  updateContext
) {
  if (
    isCockroachPostWarmupSettling(
      critter,
      updateContext
    )
  ) {
    return createCockroachPostWarmupSettlingInfluence(
      critter,
      updateContext
    );
  }

  const crowding =
    createCockroachCrowdingInfluence(
      critter,
      updateContext
    );

  const darkness =
    crowding.active ===
      true
      ? createEmptyDarknessInfluence(
          critter,
          updateContext,
          "suppressed-by-crowding"
        )
      : createCockroachDarknessInfluence(
          critter,
          updateContext
        );

  const harbourage =
    crowding.active ===
      true
      ? createEmptyHarbourageInfluence(
          critter,
          updateContext,
          "suppressed-by-crowding"
        )
      : darkness.active ===
        true
        ? createEmptyHarbourageInfluence(
            critter,
            updateContext,
            "suppressed-by-darkness"
          )
      : createCockroachHarbourageInfluence(
          critter,
          updateContext
        );

  const activeInfluence =
    crowding.active ===
      true
      ? crowding
      : darkness.active ===
        true
        ? darkness
      : harbourage.active ===
        true
        ? harbourage
        : null;

  return Object.freeze({
    active:
      Boolean(
        activeInfluence
      ),

    kind:
      activeInfluence?.kind ??
      "none",

    direction:
      activeInfluence?.direction ??
      null,

    speedMultiplier:
      activeInfluence?.speedMultiplier ??
      1,

    turnStrength:
      activeInfluence?.turnStrength ??
      0,

    burstRangeMs:
      activeInfluence?.burstRangeMs ??
      null,

    forceMovement:
      Boolean(
        activeInfluence?.forceMovement
      ),

    reason:
      activeInfluence?.reason ??
      "none",

    crowding,

    darkness,

    harbourage
  });
}

function isCockroachPostWarmupSettling(
  critter,
  updateContext
) {
  if (
    updateContext?.warmup ===
      true ||
    updateContext?.frame?.warmup ===
      true
  ) {
    return false;
  }

  const settledUntilMs =
    Number(
      critter?.cockroachWarmupSettledUntilMs
    );

  if (
    !Number.isFinite(
      settledUntilMs
    )
  ) {
    return false;
  }

  const currentTimeMs =
    normaliseCurrentTime(
      updateContext?.currentTime
    );

  if (
    currentTimeMs >=
      settledUntilMs
  ) {
    critter.cockroachWarmupSettledUntilMs =
      null;

    return false;
  }

  return true;
}

function createCockroachPostWarmupSettlingInfluence(
  critter,
  updateContext
) {
  const currentTimeMs =
    normaliseCurrentTime(
      updateContext?.currentTime
    );

  const settledUntilMs =
    Number(
      critter.cockroachWarmupSettledUntilMs
    );

  const checkIntervalMs =
    getDarknessCheckIntervalMs(
      updateContext.preset
    );

  const nextCheckAtMs =
    Math.max(
      currentTimeMs +
        checkIntervalMs,
      settledUntilMs
    );

  rememberCockroachDarknessLightSignature(
    critter,
    resolveCockroachLightActivationSignature(
      updateContext,
      critter
    )
  );

  clearCockroachDarknessTrapState(
    critter
  );

  critter.cockroachCrowdingBurstRemainingMs =
    0;

  critter.cockroachDarknessSeekRemainingMs =
    0;

  critter.cockroachHarbourageReturnRemainingMs =
    0;

  critter.cockroachDarknessNextCheckAtMs =
    nextCheckAtMs;

  const crowding =
    createEmptyCrowdingInfluence({
      enabled:
        getBooleanConfigurationValue(
          updateContext.preset,
          "crowdingEnabled",
          COCKROACH_CONFIG.crowdingEnabled ??
            true
        ),
      reason:
        "post-warmup-settle"
    });

  const darkness =
    createEmptyDarknessInfluence(
      critter,
      updateContext,
      "post-warmup-settle",
      {
        checkIntervalMs,
        nextCheckAtMs
      }
    );

  const harbourage =
    createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "post-warmup-settle"
    );

  return Object.freeze({
    active:
      false,

    kind:
      "none",

    direction:
      null,

    speedMultiplier:
      1,

    turnStrength:
      0,

    burstRangeMs:
      null,

    forceMovement:
      false,

    reason:
      "post-warmup-settle",

    crowding,

    darkness,

    harbourage
  });
}

export {
  createCockroachCrowdingInfluence,
  createEmptyCrowdingInfluence,
  findNearbyCockroaches,
  isNearbyCockroachCandidate,
  calculateAverageCockroachPosition,
  getCrowdingBurstRangeMs,
  getCrowdingBurstMaximumMs
} from "./cockroachCrowdingEnvironment.js";

export {
  createCockroachHarbourageInfluence,
  isHarbourageReturnSuppressedByRecentThreat,
  createEmptyHarbourageInfluence,
  getHarbourageReturnBurstRangeMs
} from "./cockroachHarbourageEnvironment.js";

export {
  isCockroachDarknessTrapAccepted,
  clearCockroachDarknessTrapState
} from "./cockroachDarknessState.js";

export {
  createCockroachDarknessInfluence,
  createEmptyDarknessInfluence,
  calculateCockroachLightExposure,
  getDarknessCheckIntervalMs,
  getDarknessTrapAcceptanceDelayMs,
  getDarknessTrapAcceptanceDurationMs,
  getDarknessSeekBurstRangeMs,
  getDarknessSeekBurstMaximumMs
} from "./cockroachDarknessEnvironment.js";

export {
  applyCockroachEnvironmentalInfluence,
  applyCockroachEnvironmentalMovementBias,
  resolveCockroachEnvironmentalSpeedMultiplier,
  resolveCockroachCalmMovementMode,
  resolveCockroachEnvironmentalDirection,
  resolveCockroachEnvironmentalTurnStrength,
  isCockroachCrowdingMovementActive,
  isCockroachHarbourageReturnActive,
  isCockroachDarknessSeekingActive
} from "./cockroachEnvironmentalMovement.js";
