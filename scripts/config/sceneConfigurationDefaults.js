// scripts/config/sceneConfigurationDefaults.js

import {deepFreeze} from "./sceneConfigurationValues.js";

import sceneConfigurationDefaultsData from "../../data/scene-configuration-defaults.json" with {
  type:
    "json"
};

const SCENE_CONFIGURATION_DEFAULTS_CONTEXT =
  "Ambient Critters Scene Configuration defaults";

export const SCENE_CONFIGURATION_DEFAULTS =
  validateSceneConfigurationDefaults(
    sceneConfigurationDefaultsData
  );

export const DEFAULT_SCENE_CRITTER_PRESET_ID =
  SCENE_CONFIGURATION_DEFAULTS.presetId;

export const DEFAULT_SCENE_CRITTER_INTENSITY =
  SCENE_CONFIGURATION_DEFAULTS.intensity;

export const SCENE_CRITTER_SCALE_DEFAULTS =
  SCENE_CONFIGURATION_DEFAULTS.scale;

export const DEFAULT_SCENE_CRITTER_SCALE =
  SCENE_CRITTER_SCALE_DEFAULTS.default;

export const MINIMUM_SCENE_CRITTER_SCALE =
  SCENE_CRITTER_SCALE_DEFAULTS.minimum;

export const MAXIMUM_SCENE_CRITTER_SCALE =
  SCENE_CRITTER_SCALE_DEFAULTS.maximum;

export const SCENE_CRITTER_SCALE_STEP =
  SCENE_CRITTER_SCALE_DEFAULTS.step;

export const SCENE_CRITTER_SCHOOLING_INTENSITY_DEFAULTS =
  SCENE_CONFIGURATION_DEFAULTS.schoolingIntensity;

export const DEFAULT_SCENE_CRITTER_SCHOOLING_INTENSITY =
  SCENE_CRITTER_SCHOOLING_INTENSITY_DEFAULTS.default;

export const MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY =
  SCENE_CRITTER_SCHOOLING_INTENSITY_DEFAULTS.minimum;

export const MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY =
  SCENE_CRITTER_SCHOOLING_INTENSITY_DEFAULTS.maximum;

export const SCENE_CRITTER_SCHOOLING_INTENSITY_STEP =
  SCENE_CRITTER_SCHOOLING_INTENSITY_DEFAULTS.step;

export const SCENE_CRITTER_FISH_OPACITY_DEFAULTS =
  SCENE_CONFIGURATION_DEFAULTS.fishOpacity;

export const NEUTRAL_SCENE_CRITTER_FISH_OPACITY =
  SCENE_CRITTER_FISH_OPACITY_DEFAULTS.neutral;

export const DEFAULT_SCENE_CRITTER_FISH_OPACITY =
  SCENE_CRITTER_FISH_OPACITY_DEFAULTS.default;

export const MINIMUM_SCENE_CRITTER_FISH_OPACITY =
  SCENE_CRITTER_FISH_OPACITY_DEFAULTS.minimum;

export const MAXIMUM_SCENE_CRITTER_FISH_OPACITY =
  SCENE_CRITTER_FISH_OPACITY_DEFAULTS.maximum;

export const SCENE_CRITTER_FISH_OPACITY_STEP =
  SCENE_CRITTER_FISH_OPACITY_DEFAULTS.step;

export const SCENE_CRITTER_FISH_DARKNESS_DEFAULTS =
  SCENE_CONFIGURATION_DEFAULTS.fishDarkness;

export const NEUTRAL_SCENE_CRITTER_FISH_DARKNESS =
  SCENE_CRITTER_FISH_DARKNESS_DEFAULTS.neutral;

export const DEFAULT_SCENE_CRITTER_FISH_DARKNESS =
  SCENE_CRITTER_FISH_DARKNESS_DEFAULTS.default;

export const MINIMUM_SCENE_CRITTER_FISH_DARKNESS =
  SCENE_CRITTER_FISH_DARKNESS_DEFAULTS.minimum;

export const MAXIMUM_SCENE_CRITTER_FISH_DARKNESS =
  SCENE_CRITTER_FISH_DARKNESS_DEFAULTS.maximum;

export const SCENE_CRITTER_FISH_DARKNESS_STEP =
  SCENE_CRITTER_FISH_DARKNESS_DEFAULTS.step;

export const DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR =
  SCENE_CONFIGURATION_DEFAULTS.fishTintColor;

export const SCENE_CRITTER_FISH_TINT_STRENGTH_DEFAULTS =
  SCENE_CONFIGURATION_DEFAULTS.fishTintStrength;

export const NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH =
  SCENE_CRITTER_FISH_TINT_STRENGTH_DEFAULTS.neutral;

export const DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH =
  SCENE_CRITTER_FISH_TINT_STRENGTH_DEFAULTS.default;

export const MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH =
  SCENE_CRITTER_FISH_TINT_STRENGTH_DEFAULTS.minimum;

export const MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH =
  SCENE_CRITTER_FISH_TINT_STRENGTH_DEFAULTS.maximum;

export const SCENE_CRITTER_FISH_TINT_STRENGTH_STEP =
  SCENE_CRITTER_FISH_TINT_STRENGTH_DEFAULTS.step;

export const DEFAULT_SCENE_CRITTER_ELEVATION =
  SCENE_CONFIGURATION_DEFAULTS.critterElevation;

export const DEFAULT_SCENE_IGNORE_TIME_SENSITIVITY =
  SCENE_CONFIGURATION_DEFAULTS.ignoreTimeSensitivity;

function validateSceneConfigurationDefaults(
  data
) {
  const root =
    assertPlainObject(
      data,
      SCENE_CONFIGURATION_DEFAULTS_CONTEXT
    );

  return deepFreeze({
    presetId:
      assertNonEmptyString(
        root.presetId,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.presetId`
      ),

    intensity:
      assertNonEmptyString(
        root.intensity,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.intensity`
      ),

    scale:
      validateNumberSettingRange(
        root.scale,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.scale`,
        {
          minimumAllowed:
            Number.EPSILON
        }
      ),

    schoolingIntensity:
      validateNumberSettingRange(
        root.schoolingIntensity,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.schoolingIntensity`
      ),

    fishOpacity:
      validateNumberSettingRange(
        root.fishOpacity,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.fishOpacity`,
        {
          requireNeutral:
            true
        }
      ),

    fishDarkness:
      validateNumberSettingRange(
        root.fishDarkness,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.fishDarkness`,
        {
          requireNeutral:
            true
        }
      ),

    fishTintColor:
      normaliseHexColour(
        root.fishTintColor,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.fishTintColor`
      ),

    fishTintStrength:
      validateNumberSettingRange(
        root.fishTintStrength,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.fishTintStrength`,
        {
          requireNeutral:
            true
        }
      ),

    critterElevation:
      assertFiniteNumber(
        root.critterElevation,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.critterElevation`
      ),

    ignoreTimeSensitivity:
      assertBoolean(
        root.ignoreTimeSensitivity,
        `${SCENE_CONFIGURATION_DEFAULTS_CONTEXT}.ignoreTimeSensitivity`
      )
  });
}

function validateNumberSettingRange(
  value,
  contextLabel,
  {
    minimumAllowed = 0,
    requireNeutral = false
  } = {}
) {
  const range =
    assertPlainObject(
      value,
      contextLabel
    );

  const minimum =
    assertFiniteNumberAtLeast(
      range.minimum,
      `${contextLabel}.minimum`,
      minimumAllowed
    );

  const maximum =
    assertFiniteNumberAtLeast(
      range.maximum,
      `${contextLabel}.maximum`,
      minimum
    );

  const defaultValue =
    assertFiniteNumberInRange(
      range.default,
      `${contextLabel}.default`,
      minimum,
      maximum
    );

  const step =
    assertFiniteNumberAtLeast(
      range.step,
      `${contextLabel}.step`,
      Number.EPSILON
    );

  const result = {
    default:
      defaultValue,
    minimum,
    maximum,
    step
  };

  if (
    requireNeutral ||
    range.neutral !==
      undefined
  ) {
    result.neutral =
      assertFiniteNumberInRange(
        range.neutral,
        `${contextLabel}.neutral`,
        minimum,
        maximum
      );
  }

  return Object.freeze(
    result
  );
}

function assertPlainObject(
  value,
  contextLabel
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    ) ||
    Object.prototype.toString.call(
      value
    ) !==
      "[object Object]"
  ) {
    throw new TypeError(
      `${contextLabel} must be a plain object.`
    );
  }

  return value;
}

function assertBoolean(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${contextLabel} must be a boolean.`
    );
  }

  return value;
}

function assertNonEmptyString(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new TypeError(
      `${contextLabel} must be a non-empty string.`
    );
  }

  return value.trim();
}

function assertFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${contextLabel} must be a finite number.`
    );
  }

  return numericValue;
}

function assertFiniteNumberAtLeast(
  value,
  contextLabel,
  minimum
) {
  const numericValue =
    assertFiniteNumber(
      value,
      contextLabel
    );

  if (
    numericValue <
      minimum
  ) {
    throw new Error(
      `${contextLabel} must be greater than or equal to ${minimum}.`
    );
  }

  return numericValue;
}

function assertFiniteNumberInRange(
  value,
  contextLabel,
  minimum,
  maximum
) {
  const numericValue =
    assertFiniteNumberAtLeast(
      value,
      contextLabel,
      minimum
    );

  if (
    numericValue >
      maximum
  ) {
    throw new Error(
      `${contextLabel} must be less than or equal to ${maximum}.`
    );
  }

  return numericValue;
}

function normaliseHexColour(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${contextLabel} must be a CSS hex colour.`
    );
  }

  const text =
    value
      .trim()
      .toLowerCase();

  const full =
    /^#?([0-9a-f]{6})$/u.exec(
      text
    );

  if (full) {
    return `#${full[1]}`;
  }

  throw new TypeError(
    `${contextLabel} must be a CSS hex colour.`
  );
}
