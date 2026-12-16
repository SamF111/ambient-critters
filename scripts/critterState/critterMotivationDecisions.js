// scripts/critterState/critterMotivationDecisions.js

/**
 * Purpose
 *
 * This module turns raw per-critter motivation values into read-only behaviour
 * questions. It deliberately does not choose or run behaviour. Species code can
 * use these helpers later to decide whether a predator hunts, prey flees, a
 * forager searches, or a tired critter rests, while existing ants and
 * cockroaches remain unchanged unless their behaviour explicitly opts in.
 */

import {
  createCritterMotivationSnapshot,
  normaliseCritterMotivationConfiguration,
  normaliseCritterMotivationDecisionThresholds
} from "./critterMotivation.js";

/**
 * Create a complete read-only decision snapshot for one critter.
 *
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @param {number|null} [options.currentTime=null] - Timestamp for satiation.
 * @param {object|null} [options.configuration=null] - Motivation configuration.
 * @param {object|null} [options.thresholds=null] - Threshold override.
 * @returns {Readonly<object>} Decision snapshot.
 */
export function createCritterMotivationDecisionSnapshot(
  critterOrMotivation,
  options = {}
) {
  const motivation =
    createCritterMotivationSnapshot(
      critterOrMotivation
    );

  const configuration =
    normaliseCritterMotivationConfiguration(
      options?.configuration ??
      critterOrMotivation?.motivationConfiguration
    );

  const thresholds =
    normaliseCritterMotivationDecisionThresholds(
      options?.thresholds ??
      motivation.decisionThresholds ??
      configuration.decisionThresholds
    );

  const currentTime =
    normaliseNullableFiniteNumber(
      options?.currentTime
    ) ??
    Date.now();

  const active =
    motivation.enabled ===
      true;

  const hungerRatio =
    resolveMotivationRatio(
      motivation.hunger,
      motivation.maximumHunger
    );

  const fearRatio =
    resolveMotivationRatio(
      motivation.fear,
      motivation.maximumFear
    );

  const fatigueRatio =
    resolveMotivationRatio(
      motivation.fatigue,
      motivation.maximumFatigue
    );

  const satiatedUntil =
    normaliseNullableFiniteNumber(
      motivation.satiatedUntil
    );

  const satiatedByTimer =
    active &&
    satiatedUntil !==
      null &&
    currentTime <
      satiatedUntil;

  const hungry =
    active &&
    !satiatedByTimer &&
    hungerRatio >=
      thresholds.hungry;

  const veryHungry =
    active &&
    !satiatedByTimer &&
    hungerRatio >=
      thresholds.veryHungry;

  const satiated =
    active &&
    (
      satiatedByTimer ||
      hungerRatio <=
        thresholds.satiatedHunger
    );

  const afraid =
    active &&
    fearRatio >=
      thresholds.afraid;

  const panicked =
    active &&
    fearRatio >=
      thresholds.panicked;

  const fatigued =
    active &&
    fatigueRatio >=
      thresholds.fatigued;

  const exhausted =
    active &&
    fatigueRatio >=
      thresholds.exhausted;

  const shouldFlee =
    active &&
    fearRatio >=
      thresholds.fleeFear;

  const shouldRest =
    active &&
    !panicked &&
    fatigueRatio >=
      thresholds.restFatigue;

  const shouldForage =
    active &&
    !satiatedByTimer &&
    hungerRatio >=
      thresholds.forageHunger &&
    !panicked &&
    !exhausted;

  const shouldHunt =
    active &&
    !satiatedByTimer &&
    hungerRatio >=
      thresholds.huntHunger &&
    !afraid &&
    !exhausted;

  const shouldIgnoreFood =
    !active ||
    satiated ||
    panicked ||
    exhausted;

  const shouldIgnorePrey =
    !active ||
    satiated ||
    afraid ||
    exhausted;

  return Object.freeze({
    profileId:
      motivation.profileId,

    enabled:
      active,

    currentTime,

    thresholds,

    hungerRatio,

    fearRatio,

    fatigueRatio,

    hungerRatioLabel:
      formatRatioLabel(
        hungerRatio
      ),

    fearRatioLabel:
      formatRatioLabel(
        fearRatio
      ),

    fatigueRatioLabel:
      formatRatioLabel(
        fatigueRatio
      ),

    satiatedUntil,

    satiatedByTimer,

    hungry,

    veryHungry,

    satiated,

    afraid,

    panicked,

    fatigued,

    exhausted,

    shouldForage,

    shouldHunt,

    shouldFlee,

    shouldRest,

    shouldIgnoreFood,

    shouldIgnorePrey
  });
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when hunger is at or above the hungry threshold.
 */
export function isCritterHungry(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).hungry;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when hunger is at or above the very-hungry threshold.
 */
export function isCritterVeryHungry(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).veryHungry;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when the critter is temporarily satiated or low hunger.
 */
export function isCritterSatiated(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).satiated;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when fear is at or above the afraid threshold.
 */
export function isCritterAfraid(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).afraid;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when fear is at or above the panic threshold.
 */
export function isCritterPanicked(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).panicked;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when fatigue is at or above the fatigued threshold.
 */
export function isCritterFatigued(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).fatigued;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when fatigue is at or above the exhausted threshold.
 */
export function isCritterExhausted(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).exhausted;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when a forager could seek food.
 */
export function shouldCritterForage(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).shouldForage;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when a predator could hunt.
 */
export function shouldCritterHunt(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).shouldHunt;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when a critter should flee.
 */
export function shouldCritterFlee(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).shouldFlee;
}

/**
 * @param {object|null} critterOrMotivation - Critter or motivation state.
 * @param {object} [options={}] - Decision options.
 * @returns {boolean} True when a critter should rest.
 */
export function shouldCritterRest(
  critterOrMotivation,
  options = {}
) {
  return createCritterMotivationDecisionSnapshot(
    critterOrMotivation,
    options
  ).shouldRest;
}

/**
 * Resolve a value/max ratio safely.
 *
 * @param {unknown} value - Current value.
 * @param {unknown} maximum - Maximum value.
 * @returns {number} Ratio in the range 0-1.
 */
function resolveMotivationRatio(
  value,
  maximum
) {
  const numericValue =
    Number(
      value
    );

  const numericMaximum =
    Number(
      maximum
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    !Number.isFinite(
      numericMaximum
    ) ||
    numericMaximum <=
      0
  ) {
    return 0;
  }

  return clampNumber(
    numericValue /
      numericMaximum,
    0,
    1
  );
}

/**
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
function normaliseNullableFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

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

/**
 * @param {number} value - Ratio value.
 * @returns {string} Debug-friendly percentage label.
 */
function formatRatioLabel(
  value
) {
  return `${Math.round(
    clampNumber(
      value,
      0,
      1
    ) *
      100
  )}%`;
}

/**
 * @param {number} value - Candidate value.
 * @param {number} minimum - Minimum.
 * @param {number} maximum - Maximum.
 * @returns {number} Clamped value.
 */
function clampNumber(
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
