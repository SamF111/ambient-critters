// scripts/critters/species/cockroaches/cockroachDarknessEnvironment.js
// Purpose: Darkness-seeking decisions using shared light perception and bounded sampling cadence.

import {
  calculateLightExposure
} from "../../../simulation/perception/lightPerception.js";

import {
  getBooleanConfigurationValue,
  getNonNegativeConfigurationNumber,
  getPositiveConfigurationNumber,
  getRandomFunction,
  normaliseNonNegativeNumber,
  normaliseNumericRange,
  normaliseRotation,
  resolveRecentThreatAgeMs
} from "./cockroachUtilities.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

import {
  isHarbourageReturnSuppressedByRecentThreat
} from "./cockroachHarbourageEnvironment.js";

import {
  resolveCockroachLightActivationSignature,
  hasCockroachDarknessLightSignatureChanged,
  rememberCockroachDarknessLightSignature,
  isCockroachDarknessTrapAccepted,
  clearCockroachDarknessTrapState,
  resolveCockroachDarknessCurrentTimeMs,
  normaliseScheduledDarknessCheckTime
} from "./cockroachDarknessState.js";

/**
 * Create a weak darkness-seeking influence from nearby light sources.
 *
 * This does not read Foundry lighting directly during movement. It uses plain
 * light-source snapshots already present on the behaviour context and treats
 * visible nearby lights as a reason for calm cockroaches to drift away.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Darkness-seeking influence snapshot.
 */
export function createCockroachDarknessInfluence(
  critter,
  updateContext
) {
  const enabled =
    getBooleanConfigurationValue(
      updateContext.preset,
      "darknessSeekingEnabled",
      COCKROACH_CONFIG.darknessSeekingEnabled ??
        true
    );

  const radiusPx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "darknessSeekingRadiusPx",
      COCKROACH_CONFIG.darknessSeekingRadiusPx ??
        520
    );

  const comfortRadiusPx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "darknessComfortRadiusPx",
      COCKROACH_CONFIG.darknessComfortRadiusPx ??
        110
    );

  const checkIntervalMs =
    getDarknessCheckIntervalMs(
      updateContext.preset
    );

  const rememberedRemainingMs =
    normaliseNonNegativeNumber(
      critter.cockroachDarknessSeekRemainingMs,
      0
    );

  if (
    enabled !==
      true
  ) {
    return createEmptyDarknessInfluence(
      critter,
      updateContext,
      "disabled",
      {
        radiusPx,
        comfortRadiusPx
      }
    );
  }

  if (
    isCockroachDarknessWarmupSuppressed(
      updateContext
    )
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      0;

    clearCockroachDarknessTrapState(
      critter
    );

    return createEmptyDarknessInfluence(
      critter,
      updateContext,
      "disabled-during-warmup",
      {
        radiusPx,
        comfortRadiusPx,
        checkIntervalMs
      }
    );
  }

  if (
    isHarbourageReturnSuppressedByRecentThreat(
      critter,
      updateContext
    )
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      0;

    return createEmptyDarknessInfluence(
      critter,
      updateContext,
      "suppressed-by-recent-threat",
      {
        radiusPx,
        comfortRadiusPx,
        recentThreatAgeMs:
          resolveRecentThreatAgeMs(
            critter,
            updateContext
          )
      }
    );
  }

  const lightSignature =
    resolveCockroachLightActivationSignature(
      updateContext,
      critter
    );

  const lightSignatureChanged =
    hasCockroachDarknessLightSignatureChanged(
      critter,
      lightSignature
    );

  if (
    lightSignatureChanged
  ) {
    clearCockroachDarknessTrapState(
      critter
    );

    critter.cockroachDarknessNextCheckAtMs =
      null;
  }

  if (
    lightSignatureChanged !==
      true &&
    isCockroachDarknessTrapAccepted(
      critter,
      updateContext
    )
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      0;

    return createEmptyDarknessInfluence(
      critter,
      updateContext,
      "accepted-light-trap",
      {
        radiusPx,
        comfortRadiusPx,
        checkIntervalMs,
        nextCheckAtMs:
          critter.cockroachDarknessNextCheckAtMs,
        trappedBlockedMs:
          critter.cockroachDarknessBlockedMs,
        acceptedUntilMs:
          critter.cockroachDarknessAcceptedUntilMs,
        acceptedLightId:
          critter.cockroachDarknessAcceptedLightId
      }
    );
  }

  if (
    lightSignatureChanged !==
      true &&
    isCockroachDarknessCheckDue({
      critter,
      updateContext,
      checkIntervalMs
    }) !==
      true
  ) {
    return createCockroachDarknessCheckWaitingInfluence({
      critter,
      updateContext,
      radiusPx,
      comfortRadiusPx,
      checkIntervalMs,
      rememberedRemainingMs
    });
  }

  scheduleCockroachNextDarknessCheck({
    critter,
    updateContext,
    checkIntervalMs
  });

  rememberCockroachDarknessLightSignature(
    critter,
    lightSignature
  );

  const lightExposure =
    calculateCockroachLightExposure({
      critter,
      updateContext,
      radiusPx,
      comfortRadiusPx
    });

  if (
    !lightExposure.active
  ) {
    critter.cockroachDarknessSeekRemainingMs =
      0;

    clearCockroachDarknessTrapState(
      critter
    );

    return createEmptyDarknessInfluence(
      critter,
      updateContext,
      lightExposure.lightCount >
        0 &&
      lightExposure.visibleLightCount <=
        0 &&
      lightExposure.blockedLightCount >
        0
        ? "blocked-by-walls"
        : lightExposure.lightCount >
        0
        ? "outside-light-radius"
        : "no-visible-light",
      {
        radiusPx,
        comfortRadiusPx,
        lightCount:
          lightExposure.lightCount,
        visibleLightCount:
          lightExposure.visibleLightCount,
        blockedLightCount:
          lightExposure.blockedLightCount,
        nearestLightId:
          lightExposure.nearestLightId,
        nearestLightDistancePx:
          lightExposure.nearestLightDistancePx,
        checkIntervalMs,
        nextCheckAtMs:
          critter.cockroachDarknessNextCheckAtMs
      }
    );
  }

  const direction =
    Math.atan2(
      critter.y -
        lightExposure.weightedY,
      critter.x -
        lightExposure.weightedX
    );

  const score =
    lightExposure.score;

  const chancePerSecond =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "darknessSeekChancePerSecond",
      COCKROACH_CONFIG.darknessSeekChancePerSecond ??
        0.18
    );

  const probability =
    chancePerSecond <=
      0
      ? 0
      : 1 -
        Math.exp(
          -chancePerSecond *
            Math.max(
              score,
              0.15
            ) *
            (
              checkIntervalMs /
              1000
            )
        );

  const shouldForceSeekingFromLightChange =
    lightSignatureChanged ===
      true;

  const shouldStartSeeking =
    shouldForceSeekingFromLightChange ||
    rememberedRemainingMs >
      0 ||
    score >=
      0.95 ||
    getRandomFunction(
      critter.random
    )() <
      probability;

  if (
    shouldStartSeeking !==
      true
  ) {
    return createEmptyDarknessInfluence(
      critter,
      updateContext,
      "exposed-no-seek-roll",
      {
        radiusPx,
        comfortRadiusPx,
        lightCount:
          lightExposure.lightCount,
        visibleLightCount:
          lightExposure.visibleLightCount,
        blockedLightCount:
          lightExposure.blockedLightCount,
        nearestLightId:
          lightExposure.nearestLightId,
        nearestLightDistancePx:
          lightExposure.nearestLightDistancePx,
        score,
        probability,
        checkIntervalMs,
        nextCheckAtMs:
          critter.cockroachDarknessNextCheckAtMs
      }
    );
  }

  return Object.freeze({
    kind:
      "darkness",

    enabled:
      true,

    active:
      true,

    forceMovement:
      true,

    reason:
      shouldForceSeekingFromLightChange
        ? "new-light-exposure"
        : rememberedRemainingMs >
        0
        ? "darkness-memory"
        : "nearby-light",

    lightCount:
      lightExposure.lightCount,

    visibleLightCount:
      lightExposure.visibleLightCount,

    blockedLightCount:
      lightExposure.blockedLightCount,

    nearestLightId:
      lightExposure.nearestLightId,

    nearestLightDistancePx:
      lightExposure.nearestLightDistancePx,

    weightedLightX:
      lightExposure.weightedX,

    weightedLightY:
      lightExposure.weightedY,

    radiusPx,

    comfortRadiusPx,

    score,

    probability,

    checkIntervalMs,

    nextCheckAtMs:
      critter.cockroachDarknessNextCheckAtMs,

    trappedBlockedMs:
      normaliseNonNegativeNumber(
        critter.cockroachDarknessBlockedMs,
        0
      ),

    acceptedUntilMs:
      normaliseScheduledDarknessCheckTime(
        critter.cockroachDarknessAcceptedUntilMs
      ),

    acceptedLightId:
      critter.cockroachDarknessAcceptedLightId ??
      null,

    recentThreatAgeMs:
      resolveRecentThreatAgeMs(
        critter,
        updateContext
      ),

    direction,

    speedMultiplier:
      getPositiveConfigurationNumber(
        updateContext.preset,
        "darknessWalkMultiplier",
        COCKROACH_CONFIG.darknessWalkMultiplier ??
          1.15
      ),

    turnStrength:
      getNonNegativeConfigurationNumber(
        updateContext.preset,
        "darknessTurnAwayStrength",
        COCKROACH_CONFIG.darknessTurnAwayStrength ??
          0.45
      ),

    burstRangeMs:
      getDarknessSeekBurstRangeMs(
        updateContext.preset
      ),

    burstRemainingMs:
      rememberedRemainingMs
  });
}

function createCockroachDarknessCheckWaitingInfluence({
  critter,
  updateContext,
  radiusPx,
  comfortRadiusPx,
  checkIntervalMs,
  rememberedRemainingMs
}) {
  const active =
    rememberedRemainingMs >
    0;

  return Object.freeze({
    kind:
      "darkness",

    enabled:
      true,

    active,

    forceMovement:
      false,

    reason:
      "darkness-check-wait",

    lightCount:
      0,

    visibleLightCount:
      0,

    blockedLightCount:
      0,

    nearestLightId:
      null,

    nearestLightDistancePx:
      null,

    weightedLightX:
      null,

    weightedLightY:
      null,

    radiusPx,

    comfortRadiusPx,

    score:
      0,

    probability:
      0,

    checkIntervalMs,

    nextCheckAtMs:
      normaliseScheduledDarknessCheckTime(
        critter.cockroachDarknessNextCheckAtMs
      ),

    trappedBlockedMs:
      normaliseNonNegativeNumber(
        critter.cockroachDarknessBlockedMs,
        0
      ),

    acceptedUntilMs:
      normaliseScheduledDarknessCheckTime(
        critter.cockroachDarknessAcceptedUntilMs
      ),

    acceptedLightId:
      critter.cockroachDarknessAcceptedLightId ??
      null,

    recentThreatAgeMs:
      resolveRecentThreatAgeMs(
        critter,
        updateContext
      ),

    direction:
      active
        ? normaliseRotation(
            critter.cockroachDarknessSeekDirection
          )
        : null,

    speedMultiplier:
      getPositiveConfigurationNumber(
        updateContext.preset,
        "darknessWalkMultiplier",
        COCKROACH_CONFIG.darknessWalkMultiplier ??
          1.15
      ),

    turnStrength:
      getNonNegativeConfigurationNumber(
        updateContext.preset,
        "darknessTurnAwayStrength",
        COCKROACH_CONFIG.darknessTurnAwayStrength ??
          0.45
      ),

    burstRangeMs:
      null,

    burstRemainingMs:
      rememberedRemainingMs
  });
}

function isCockroachDarknessCheckDue({
  critter,
  updateContext
}) {
  const nextCheckAtMs =
    Number(
      critter.cockroachDarknessNextCheckAtMs
    );

  if (
    !Number.isFinite(
      nextCheckAtMs
    )
  ) {
    return true;
  }

  return resolveCockroachDarknessCurrentTimeMs(
    updateContext
  ) >=
    nextCheckAtMs;
}

function scheduleCockroachNextDarknessCheck({
  critter,
  updateContext,
  checkIntervalMs
}) {
  critter.cockroachDarknessNextCheckAtMs =
    resolveCockroachDarknessCurrentTimeMs(
      updateContext
    ) +
    checkIntervalMs;
}

function isCockroachDarknessWarmupSuppressed(
  updateContext
) {
  if (
    updateContext?.warmup !==
      true &&
    updateContext?.frame?.warmup !==
      true
  ) {
    return false;
  }

  return getBooleanConfigurationValue(
    updateContext.preset,
    "darknessSeekingDuringWarmup",
    COCKROACH_CONFIG.darknessSeekingDuringWarmup ??
      true
  ) !==
    true;
}

/**
 * Create an inactive darkness-seeking influence snapshot.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {string} reason - Inactive reason.
 * @param {object} [details={}] - Optional debug values.
 * @returns {Readonly<object>} Empty darkness influence.
 */
export function createEmptyDarknessInfluence(
  critter,
  updateContext,
  reason,
  details = {}
) {
  return Object.freeze({
    kind:
      "darkness",

    enabled:
      getBooleanConfigurationValue(
        updateContext.preset,
        "darknessSeekingEnabled",
        COCKROACH_CONFIG.darknessSeekingEnabled ??
          true
      ),

    active:
      false,

    forceMovement:
      false,

    reason,

    lightCount:
      normaliseNonNegativeNumber(
        details.lightCount,
        0
      ),

    visibleLightCount:
      normaliseNonNegativeNumber(
        details.visibleLightCount,
        0
      ),

    blockedLightCount:
      normaliseNonNegativeNumber(
        details.blockedLightCount,
        0
      ),

    nearestLightId:
      details.nearestLightId ??
      null,

    nearestLightDistancePx:
      Number.isFinite(
        Number(
          details.nearestLightDistancePx
        )
      )
        ? Number(
            details.nearestLightDistancePx
          )
        : null,

    weightedLightX:
      null,

    weightedLightY:
      null,

    radiusPx:
      normaliseNonNegativeNumber(
        details.radiusPx,
        0
      ),

    comfortRadiusPx:
      normaliseNonNegativeNumber(
        details.comfortRadiusPx,
        0
      ),

    score:
      normaliseNonNegativeNumber(
        details.score,
        0
      ),

    probability:
      normaliseNonNegativeNumber(
        details.probability,
        0
      ),

    checkIntervalMs:
      normaliseNonNegativeNumber(
        details.checkIntervalMs,
        0
      ),

    nextCheckAtMs:
      normaliseScheduledDarknessCheckTime(
        details.nextCheckAtMs
      ),

    trappedBlockedMs:
      normaliseNonNegativeNumber(
        details.trappedBlockedMs,
        0
      ),

    acceptedUntilMs:
      normaliseScheduledDarknessCheckTime(
        details.acceptedUntilMs
      ),

    acceptedLightId:
      details.acceptedLightId ??
      null,

    recentThreatAgeMs:
      details.recentThreatAgeMs ??
      null,

    direction:
      null,

    speedMultiplier:
      1,

    turnStrength:
      0,

    burstRangeMs:
      null,

    burstRemainingMs:
      normaliseNonNegativeNumber(
        critter.cockroachDarknessSeekRemainingMs,
        0
      )
  });
}

/**
 * Resolve the nearby light exposure used by darkness seeking.
 *
 * @param {object} options - Exposure options.
 * @returns {Readonly<object>} Light exposure snapshot.
 */
export function calculateCockroachLightExposure(options) {
  return calculateLightExposure(options);
}

/**
 * Resolve darkness light-level sampling interval.
 *
 * Cockroaches should not rescan lighting more than once per second. Higher
 * values are allowed for cheaper/slower reactions, but lower values are
 * clamped to the 1 Hz cap.
 *
 * @param {object} preset - Active preset.
 * @returns {number} Darkness check interval in milliseconds.
 */
export function getDarknessCheckIntervalMs(
  preset
) {
  return Math.max(
    getPositiveConfigurationNumber(
      preset,
      "darknessCheckIntervalMs",
      COCKROACH_CONFIG.darknessCheckIntervalMs ??
        1000
    ),
    1000
  );
}

/**
 * Resolve how long darkness movement must be wall-blocked before acceptance.
 *
 * @param {object} preset - Active preset.
 * @returns {number} Blocked darkness movement duration in milliseconds.
 */
export function getDarknessTrapAcceptanceDelayMs(
  preset
) {
  return getPositiveConfigurationNumber(
    preset,
    "darknessTrapAcceptanceDelayMs",
    COCKROACH_CONFIG.darknessTrapAcceptanceDelayMs ??
      3000
  );
}

/**
 * Resolve how long a cockroach accepts being trapped in the current light.
 *
 * @param {object} preset - Active preset.
 * @returns {number} Acceptance duration in milliseconds.
 */
export function getDarknessTrapAcceptanceDurationMs(
  preset
) {
  return getPositiveConfigurationNumber(
    preset,
    "darknessTrapAcceptanceDurationMs",
    COCKROACH_CONFIG.darknessTrapAcceptanceDurationMs ??
      12000
  );
}

/**
 * Resolve darkness-seeking burst range.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getDarknessSeekBurstRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.darknessSeekBurstRangeMs,
    COCKROACH_CONFIG.darknessSeekBurstRangeMs ??
      [
        700,
        1600
      ],
    "darknessSeekBurstRangeMs"
  );
}

/**
 * Resolve the upper end of the darkness-seeking burst range.
 *
 * @param {object} preset - Active preset.
 * @returns {number} Maximum darkness-seeking burst duration.
 */
export function getDarknessSeekBurstMaximumMs(
  preset
) {
  const range =
    getDarknessSeekBurstRangeMs(
      preset
    );

  return Number(
    range[1]
  );
}
