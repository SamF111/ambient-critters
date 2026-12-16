// Purpose: Resolve available Foundry level-awareness choices and their SettingsConfig guidance.

import {
  detectFoundryMajorVersion,
  detectLevelsModuleSupport
} from "../foundry/foundryCompatibility.js";

import {
  LEVEL_AWARENESS_PROVIDER_MODES,
  LEVEL_AWARENESS_PROVIDER_LABELS
} from "./moduleSettingsConstants.js";

/**
 * Determine whether the level-awareness provider setting should appear in the
 * Foundry Game Settings UI.
 *
 * Foundry v14 and later use Ambient Critters' native Scene elevation path.
 * The setting remains registered and readable for compatibility with existing
 * worlds, but it is hidden from v14+ Game Settings and normalised to the
 * native provider at runtime.
 *
 * @returns {boolean} True when the setting should be visible.
 */
export function shouldShowLevelAwarenessProviderSetting() {
  return detectFoundryMajorVersion() <= 13;
}

/**
 * Create the provider choices that should be visible for this Foundry setup.
 *
 * v13 without Levels deliberately exposes only Base Level. The Settings UI hook
 * disables that single-choice control so it appears greyed out rather than
 * implying that another provider can be selected. Foundry v14 and later hide
 * the setting entirely and use native Scene elevation at runtime.
 *
 * @returns {Readonly<object>} Supported provider choices.
 */
export function createAvailableLevelAwarenessProviderChoices() {
  const choices = {
    [LEVEL_AWARENESS_PROVIDER_MODES.BASE]:
      LEVEL_AWARENESS_PROVIDER_LABELS[
        LEVEL_AWARENESS_PROVIDER_MODES.BASE
      ]
  };

  if (detectFoundryMajorVersion() >= 14) {
    return Object.freeze(
      choices
    );
  }

  if (
    detectLevelsModuleSupport()
  ) {
    choices[
      LEVEL_AWARENESS_PROVIDER_MODES.LEVELS_V13
    ] = LEVEL_AWARENESS_PROVIDER_LABELS[
      LEVEL_AWARENESS_PROVIDER_MODES.LEVELS_V13
    ];
  }

  return Object.freeze(
    choices
  );
}

/**
 * Create the setting hint for the detected provider availability.
 *
 * @returns {string} Human-readable setting hint.
 */
export function createLevelAwarenessProviderHint() {
  const foundryMajor =
    detectFoundryMajorVersion();

  if (foundryMajor >= 14) {
    return "Ambient Critters uses native Scene elevation automatically in Foundry v14 and later. This provider setting is hidden in the v14+ Game Settings UI.";
  }

  const hasLevels =
    detectLevelsModuleSupport();

  if (!hasLevels) {
    return "This Foundry v13 world has no supported level provider active, so Ambient Critters use Base Level only. Install and enable theripper93's Levels module to choose level-aware behaviour.";
  }

  return "Choose whether Ambient Critters use Base Level only or theripper93's Levels module. Scene Configuration then lets the GM enter the critter elevation for each Scene.";
}
