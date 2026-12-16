// scripts/critters/species/cockroaches/cockroachHarbourageEnvironment.js
// Purpose: Weak harbourage return, comfort ranges, and suppression after token threats.

import {
  clamp,
  getBooleanConfigurationValue,
  getNonNegativeConfigurationNumber,
  getPositiveConfigurationNumber,
  getRandomFunction,
  normaliseNonNegativeNumber,
  normaliseNumericRange,
  normalisePositiveNumber,
  resolveCockroachHarbourage,
  resolveRecentThreatAgeMs
} from "./cockroachUtilities.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

/**
 * Create a weak harbourage return influence.
 *
 * Harbourage is not a trail. It is only a local home-bias for calm cockroaches
 * that are far from the wall/crack/drain they spawned from.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Harbourage influence snapshot.
 */
export function createCockroachHarbourageInfluence(
  critter,
  updateContext
) {
  const enabled =
    getBooleanConfigurationValue(
      updateContext.preset,
      "harbourageAttractionEnabled",
      COCKROACH_CONFIG.harbourageAttractionEnabled ??
        true
    );

  const comfortRadiusPx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "harbourageComfortRadiusPx",
      COCKROACH_CONFIG.harbourageComfortRadiusPx ??
        240
    );

  const returnRadiusPx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "harbourageReturnRadiusPx",
      COCKROACH_CONFIG.harbourageReturnRadiusPx ??
        650
    );

  const harbourage =
    resolveCockroachHarbourage(
      critter
    );

  if (
    enabled !==
      true
  ) {
    return createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "disabled"
    );
  }

  if (!harbourage) {
    return createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "missing-harbourage"
    );
  }

  const distancePx =
    Math.hypot(
      harbourage.x -
        critter.x,
      harbourage.y -
        critter.y
    );

  if (
    distancePx <=
      comfortRadiusPx
  ) {
    critter.cockroachHarbourageReturnRemainingMs =
      0;

    return createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "inside-comfort-radius",
      {
        harbourage,
        distancePx,
        comfortRadiusPx,
        returnRadiusPx
      }
    );
  }

  if (
    isHarbourageReturnSuppressedByRecentThreat(
      critter,
      updateContext
    )
  ) {
    critter.cockroachHarbourageReturnRemainingMs =
      0;

    return createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "suppressed-by-recent-threat",
      {
        harbourage,
        distancePx,
        comfortRadiusPx,
        returnRadiusPx,
        recentThreatAgeMs:
          resolveRecentThreatAgeMs(
            critter,
            updateContext
          )
      }
    );
  }

  if (
    distancePx <
      returnRadiusPx
  ) {
    critter.cockroachHarbourageReturnRemainingMs =
      0;

    return createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "inside-return-radius",
      {
        harbourage,
        distancePx,
        comfortRadiusPx,
        returnRadiusPx
      }
    );
  }

  const rememberedRemainingMs =
    normaliseNonNegativeNumber(
      critter.cockroachHarbourageReturnRemainingMs,
      0
    );

  const chancePerSecond =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "harbourageReturnChancePerSecond",
      COCKROACH_CONFIG.harbourageReturnChancePerSecond ??
        0.08
    );

  const distanceScore =
    clamp(
      (
        distancePx -
        returnRadiusPx
      ) /
        Math.max(
          returnRadiusPx,
          1
        ),
      0,
      1.5,
      0
    );

  const random =
    getRandomFunction(
      critter.random
    );

  const probability =
    chancePerSecond <=
      0
      ? 0
      : 1 -
        Math.exp(
          -chancePerSecond *
            Math.max(
              distanceScore,
              0.15
            ) *
            (
              updateContext.deltaMS /
              1000
            )
        );

  const shouldStartReturn =
    rememberedRemainingMs >
      0 ||
    random() <
      probability;

  if (
    shouldStartReturn !==
      true
  ) {
    return createEmptyHarbourageInfluence(
      critter,
      updateContext,
      "calm-no-return-roll",
      {
        harbourage,
        distancePx,
        comfortRadiusPx,
        returnRadiusPx,
        distanceScore,
        probability
      }
    );
  }

  const direction =
    Math.atan2(
      harbourage.y -
        critter.y,
      harbourage.x -
        critter.x
    );

  return Object.freeze({
    kind:
      "harbourage",

    enabled:
      true,

    active:
      true,

    forceMovement:
      true,

    reason:
      rememberedRemainingMs >
        0
        ? "return-memory"
        : "return-roll",

    hasHarbourage:
      true,

    harbourageX:
      harbourage.x,

    harbourageY:
      harbourage.y,

    harbourageWallId:
      harbourage.wallId,

    distancePx,

    comfortRadiusPx,

    returnRadiusPx,

    distanceScore,

    probability,

    recentThreatAgeMs:
      resolveRecentThreatAgeMs(
        critter,
        updateContext
      ),

    direction,

    speedMultiplier:
      1,

    turnStrength:
      getNonNegativeConfigurationNumber(
        updateContext.preset,
        "harbourageReturnTurnStrength",
        COCKROACH_CONFIG.harbourageReturnTurnStrength ??
          0.35
      ),

    burstRangeMs:
      getHarbourageReturnBurstRangeMs(
        updateContext.preset
      ),

    burstRemainingMs:
      rememberedRemainingMs
  });
}

/**
 * Determine whether harbourage return should be suppressed after a threat.
 *
 * A cockroach that has just skittered away from a token should not immediately
 * decide that it wants to walk back home. This keeps the source wall as a weak
 * harbourage bias rather than a magnetic target.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {boolean} True when harbourage return should be suppressed.
 */
export function isHarbourageReturnSuppressedByRecentThreat(
  critter,
  updateContext
) {
  if (
    normaliseNonNegativeNumber(
      critter.cockroachAvoidanceRemainingMs,
      0
    ) >
      0
  ) {
    return true;
  }

  if (
    normalisePositiveNumber(
      critter.cockroachSkitterSpeedMultiplier,
      1
    ) >
      1.02
  ) {
    return true;
  }

  const recentThreatAgeMs =
    resolveRecentThreatAgeMs(
      critter,
      updateContext
    );

  if (
    recentThreatAgeMs ===
      null
  ) {
    return false;
  }

  const memoryMs =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceMemoryMs",
      COCKROACH_CONFIG.avoidanceMemoryMs
    );

  const suppressionMs =
    Math.max(
      2000,
      memoryMs *
        1.5
    );

  return recentThreatAgeMs <=
    suppressionMs;
}

/**
 * Create an inactive harbourage influence snapshot.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {string} reason - Inactive reason.
 * @param {object} [details={}] - Optional debug values.
 * @returns {Readonly<object>} Empty harbourage influence.
 */
export function createEmptyHarbourageInfluence(
  critter,
  updateContext,
  reason,
  details = {}
) {
  const harbourage =
    details.harbourage ??
    resolveCockroachHarbourage(
      critter
    );

  return Object.freeze({
    kind:
      "harbourage",

    enabled:
      getBooleanConfigurationValue(
        updateContext.preset,
        "harbourageAttractionEnabled",
        COCKROACH_CONFIG.harbourageAttractionEnabled ??
          true
      ),

    active:
      false,

    forceMovement:
      false,

    reason,

    hasHarbourage:
      Boolean(
        harbourage
      ),

    harbourageX:
      harbourage?.x ??
      null,

    harbourageY:
      harbourage?.y ??
      null,

    harbourageWallId:
      harbourage?.wallId ??
      null,

    distancePx:
      details.distancePx ??
      null,

    comfortRadiusPx:
      details.comfortRadiusPx ??
      null,

    returnRadiusPx:
      details.returnRadiusPx ??
      null,

    distanceScore:
      details.distanceScore ??
      0,

    probability:
      details.probability ??
      0,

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
        critter.cockroachHarbourageReturnRemainingMs,
        0
      )
  });
}

/**
 * Resolve harbourage return burst range.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getHarbourageReturnBurstRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.harbourageReturnBurstRangeMs,
    COCKROACH_CONFIG.harbourageReturnBurstRangeMs ??
      [
        700,
        1800
      ],
    "harbourageReturnBurstRangeMs"
  );
}
