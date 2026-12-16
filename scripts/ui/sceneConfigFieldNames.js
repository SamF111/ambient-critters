// scripts/ui/sceneConfigFieldNames.js

/**
 * Purpose
 *
 * This module owns the direct Scene flag field names submitted by Foundry's
 * normal Scene Configuration form handling. Keeping these constants separate
 * lets template-context and DOM-activation modules share them without coupling
 * those modules back to the large Scene Configuration application entry point.
 */

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_PATH
} from "../config/sceneCritterConfiguration.js";

/**
 * Direct Scene flag field names submitted by Foundry's normal Scene
 * Configuration form handling.
 */
export const SCENE_CONFIG_FIELD_NAMES =
  Object.freeze({
    naturalFoodSourceMode:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE}`,

    ignoreTimeSensitivity:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY}`,

    populations:
      `${SCENE_CRITTER_FLAG_PATH}.${SCENE_CRITTER_FLAG_KEYS.POPULATIONS}`
  });


