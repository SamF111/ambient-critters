// scripts/config/sceneCritterFlagReading.js

/**
 * Purpose
 *
 * This module reads raw Ambient Critters Scene flag values from Foundry Scene
 * documents and Scene-like objects. It does not normalise, validate, or repair
 * those values.
 */

import {
  SCENE_CRITTER_FLAG_KEYS,
  SCENE_CRITTER_FLAG_NAMESPACE
} from "./sceneCritterFlagPaths.js";

/**
 * Read raw module-owned flags from one Scene.
 *
 * Scene.getFlag() is preferred when available. A direct flags-object fallback
 * supports tests and Scene-like diagnostic objects.
 *
 * @param {object} scene - Foundry Scene document or Scene-like object.
 * @returns {object} Raw configuration values.
 */
export function readRawSceneCritterConfiguration(
  scene
) {
  if (
    typeof scene.getFlag ===
      "function"
  ) {
    return {
      [SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE]:
        scene.getFlag(
          SCENE_CRITTER_FLAG_NAMESPACE,
          SCENE_CRITTER_FLAG_KEYS.NATURAL_FOOD_SOURCE_MODE
        ),

      [SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY]:
        scene.getFlag(
          SCENE_CRITTER_FLAG_NAMESPACE,
          SCENE_CRITTER_FLAG_KEYS.IGNORE_TIME_SENSITIVITY
        ),

      [SCENE_CRITTER_FLAG_KEYS.POPULATIONS]:
        scene.getFlag(
          SCENE_CRITTER_FLAG_NAMESPACE,
          SCENE_CRITTER_FLAG_KEYS.POPULATIONS
        )
    };
  }

  const flags =
    scene.flags;

  if (
    !flags ||
    typeof flags !==
      "object"
  ) {
    return {};
  }

  const namespaceValues =
    flags[
      SCENE_CRITTER_FLAG_NAMESPACE
    ];

  if (
    !namespaceValues ||
    typeof namespaceValues !==
      "object" ||
    Array.isArray(
      namespaceValues
    )
  ) {
    return {};
  }

  return namespaceValues;
}

