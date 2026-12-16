// scripts/critters/base/critterType/critterTypeMotivationConfiguration.js

import {
  CRITTER_MOTIVATION_PROFILE_IDS,
  CRITTER_MOTIVATION_PROFILES,
  DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS,
  DEFAULT_CRITTER_MOTIVATION_PROFILE_ID,
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  DEFAULT_MOTIVATION_CONFIGURATION
} from "./critterTypeDefaults.js";

import {
  isPlainObject,
  normaliseNonNegativeFiniteNumber,
  normalisePositiveFiniteNumber,
  normaliseRequiredIdentifier
} from "./critterTypeValueUtils.js";

/**
 * Normalise the generic motivation configuration contract on one type or preset.
 *
 * @param {object} options - Normalisation values.
 * @returns {object} The same values object with normalised motivation fields.
 */
export function normaliseMotivationConfigurationContract({
  values,
  contextLabel
}) {
  const motivationConfiguration =
    validateMotivationConfigurationContract({
      values,
      contextLabel
    });

  values.motivation =
    motivationConfiguration;

  return values;
}

/**
 * Validate the generic motivation configuration contract.
 *
 * Motivation is optional and behaviour-neutral by default. When enabled for a
 * future species, hunger, fear, and fatigue remain bounded non-negative values
 * that species behaviour can use when choosing between idling, foraging,
 * hunting, hiding, or resting.
 *
 * @param {object} options - Validation values.
 * @returns {Readonly<object>} Normalised motivation configuration.
 */
export function validateMotivationConfigurationContract({
  values,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const motivation =
    values.motivation ===
      undefined ||
    values.motivation ===
      null
      ? DEFAULT_MOTIVATION_CONFIGURATION
      : values.motivation;

  if (!isPlainObject(motivation)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.motivation must be a plain object.`
    );
  }

  const profileId =
    normaliseMotivationProfileId(
      motivation.profileId ??
      motivation.profile ??
      motivation.mode,
      `${contextLabel}.motivation.profileId`
    );

  const profileDefaults =
    CRITTER_MOTIVATION_PROFILES[
      profileId
    ] ??
    DEFAULT_MOTIVATION_CONFIGURATION;

  const maximumHunger =
    normalisePositiveFiniteNumber(
      motivation.maximumHunger ??
        profileDefaults.maximumHunger ??
        DEFAULT_MOTIVATION_CONFIGURATION.maximumHunger,
      `${contextLabel}.motivation.maximumHunger`
    );

  const maximumFear =
    normalisePositiveFiniteNumber(
      motivation.maximumFear ??
        profileDefaults.maximumFear ??
        DEFAULT_MOTIVATION_CONFIGURATION.maximumFear,
      `${contextLabel}.motivation.maximumFear`
    );

  const maximumFatigue =
    normalisePositiveFiniteNumber(
      motivation.maximumFatigue ??
        profileDefaults.maximumFatigue ??
        DEFAULT_MOTIVATION_CONFIGURATION.maximumFatigue,
      `${contextLabel}.motivation.maximumFatigue`
    );

  const initialHunger =
    normaliseMotivationInitialValue({
      value:
        motivation.initialHunger ??
        profileDefaults.initialHunger ??
        DEFAULT_MOTIVATION_CONFIGURATION.initialHunger,
      maximum:
        maximumHunger,
      contextLabel:
        `${contextLabel}.motivation.initialHunger`
    });

  const initialFear =
    normaliseMotivationInitialValue({
      value:
        motivation.initialFear ??
        profileDefaults.initialFear ??
        DEFAULT_MOTIVATION_CONFIGURATION.initialFear,
      maximum:
        maximumFear,
      contextLabel:
        `${contextLabel}.motivation.initialFear`
    });

  const initialFatigue =
    normaliseMotivationInitialValue({
      value:
        motivation.initialFatigue ??
        profileDefaults.initialFatigue ??
        DEFAULT_MOTIVATION_CONFIGURATION.initialFatigue,
      maximum:
        maximumFatigue,
      contextLabel:
        `${contextLabel}.motivation.initialFatigue`
    });

  return Object.freeze({
    profileId,

    enabled:
      typeof motivation.enabled ===
        "boolean"
        ? motivation.enabled
        : profileDefaults.enabled ===
          true,

    initialHunger,

    initialFear,

    initialFatigue,

    maximumHunger,

    maximumFear,

    maximumFatigue,

    hungerIncreasePerSecond:
      normaliseNonNegativeFiniteNumber(
        motivation.hungerIncreasePerSecond ??
          profileDefaults.hungerIncreasePerSecond ??
          DEFAULT_MOTIVATION_CONFIGURATION.hungerIncreasePerSecond,
        `${contextLabel}.motivation.hungerIncreasePerSecond`
      ),

    fearDecayPerSecond:
      normaliseNonNegativeFiniteNumber(
        motivation.fearDecayPerSecond ??
          profileDefaults.fearDecayPerSecond ??
          DEFAULT_MOTIVATION_CONFIGURATION.fearDecayPerSecond,
        `${contextLabel}.motivation.fearDecayPerSecond`
      ),

    fatigueRecoveryPerSecond:
      normaliseNonNegativeFiniteNumber(
        motivation.fatigueRecoveryPerSecond ??
          profileDefaults.fatigueRecoveryPerSecond ??
          DEFAULT_MOTIVATION_CONFIGURATION.fatigueRecoveryPerSecond,
        `${contextLabel}.motivation.fatigueRecoveryPerSecond`
      ),

    decisionThresholds:
      validateMotivationDecisionThresholds({
        value:
          motivation.decisionThresholds ??
          profileDefaults.decisionThresholds ??
          DEFAULT_MOTIVATION_CONFIGURATION.decisionThresholds ??
          DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS,
        contextLabel:
          `${contextLabel}.motivation.decisionThresholds`
      })
  });
}

/**
 * Validate one generic motivation decision-threshold block.
 *
 * Thresholds are normalised ratios from 0 to 1. They are read by helper
 * functions only; they do not change behaviour unless a species deliberately
 * asks those helpers for a decision.
 *
 * @param {object} options - Threshold validation values.
 * @returns {Readonly<object>} Normalised threshold block.
 */
function validateMotivationDecisionThresholds({
  value,
  contextLabel
}) {
  const thresholds =
    value ===
      undefined ||
    value ===
      null
      ? {}
      : value;

  if (!isPlainObject(thresholds)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const defaults =
    DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS;

  const normalised =
    Object.freeze({
      hungry:
        normaliseMotivationDecisionRatio(
          thresholds.hungry ??
            defaults.hungry,
          `${contextLabel}.hungry`
        ),

      veryHungry:
        normaliseMotivationDecisionRatio(
          thresholds.veryHungry ??
            defaults.veryHungry,
          `${contextLabel}.veryHungry`
        ),

      satiatedHunger:
        normaliseMotivationDecisionRatio(
          thresholds.satiatedHunger ??
            defaults.satiatedHunger,
          `${contextLabel}.satiatedHunger`
        ),

      afraid:
        normaliseMotivationDecisionRatio(
          thresholds.afraid ??
            defaults.afraid,
          `${contextLabel}.afraid`
        ),

      panicked:
        normaliseMotivationDecisionRatio(
          thresholds.panicked ??
            defaults.panicked,
          `${contextLabel}.panicked`
        ),

      fatigued:
        normaliseMotivationDecisionRatio(
          thresholds.fatigued ??
            defaults.fatigued,
          `${contextLabel}.fatigued`
        ),

      exhausted:
        normaliseMotivationDecisionRatio(
          thresholds.exhausted ??
            defaults.exhausted,
          `${contextLabel}.exhausted`
        ),

      forageHunger:
        normaliseMotivationDecisionRatio(
          thresholds.forageHunger ??
            defaults.forageHunger,
          `${contextLabel}.forageHunger`
        ),

      huntHunger:
        normaliseMotivationDecisionRatio(
          thresholds.huntHunger ??
            defaults.huntHunger,
          `${contextLabel}.huntHunger`
        ),

      fleeFear:
        normaliseMotivationDecisionRatio(
          thresholds.fleeFear ??
            defaults.fleeFear,
          `${contextLabel}.fleeFear`
        ),

      restFatigue:
        normaliseMotivationDecisionRatio(
          thresholds.restFatigue ??
            defaults.restFatigue,
          `${contextLabel}.restFatigue`
        )
    });

  if (
    normalised.veryHungry <
      normalised.hungry
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.veryHungry cannot be lower than hungry.`
    );
  }

  if (
    normalised.panicked <
      normalised.afraid
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.panicked cannot be lower than afraid.`
    );
  }

  if (
    normalised.exhausted <
      normalised.fatigued
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.exhausted cannot be lower than fatigued.`
    );
  }

  return normalised;
}

/**
 * @param {unknown} value - Candidate ratio.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Valid ratio.
 */
function normaliseMotivationDecisionRatio(
  value,
  contextLabel
) {
  const numericValue =
    normaliseNonNegativeFiniteNumber(
      value,
      contextLabel
    );

  if (
    numericValue >
      1
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be between 0 and 1.`
    );
  }

  return numericValue;
}

/**
 * Normalise a motivation profile identifier.
 *
 * @param {unknown} value - Candidate profile id.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {string} Supported profile id.
 */
function normaliseMotivationProfileId(
  value,
  contextLabel
) {
  const profileId =
    value ===
      undefined ||
    value ===
      null ||
    value ===
      ""
      ? DEFAULT_CRITTER_MOTIVATION_PROFILE_ID
      : normaliseRequiredIdentifier(
          value,
          contextLabel
        );

  if (
    !Object.values(
      CRITTER_MOTIVATION_PROFILE_IDS
    ).includes(
      profileId
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be one of: ${Object.values(CRITTER_MOTIVATION_PROFILE_IDS).join(", ")}.`
    );
  }

  return profileId;
}

/**
 * @param {object} options - Initial-value normalisation values.
 * @returns {number} Valid bounded initial motivation value.
 */
function normaliseMotivationInitialValue({
  value,
  maximum,
  contextLabel
}) {
  const normalisedValue =
    normaliseNonNegativeFiniteNumber(
      value,
      contextLabel
    );

  if (
    normalisedValue >
    maximum
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot exceed ${maximum}.`
    );
  }

  return normalisedValue;
}
