// scripts/rendering/animation/validation.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  resolvePresetAnimationFrameSetDefinition
} from "../assets/textureAssets.js";

/**
 * Determine whether a critter has the minimum local state required by the
 * animation system.
 *
 * @param {object|null} critter - Candidate critter state.
 * @returns {boolean} True when the critter can be processed.
 */
export function isUsableCritter(
  critter
) {
  return Boolean(
    critter &&
    typeof critter === "object" &&
    critter.sprite &&
    !critter.sprite.destroyed &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    ) &&
    Number.isFinite(
      critter.rotation
    ) &&
    Number.isInteger(
      critter.animationFrame
    )
  );
}

/**
 * Validate the runtime shape required by the animation system.
 *
 * @param {object} runtime - Candidate runtime.
 */
export function validateRuntime(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !== "object" ||
    !Array.isArray(
      runtime.critters
    ) ||
    !Array.isArray(
      runtime.trails
    ) ||
    !(
      runtime.frames instanceof
      Map
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid Ambient Critters runtime is required.`
    );
  }
}

/**
 * Validate active preset values required by the animation system.
 *
 * @param {object} preset - Candidate preset.
 */
export function validatePreset(
  preset
) {
  const defaultFrameSet =
    resolveDefaultAnimationFrameSet(
      preset
    );

  const defaultFrameSetFrameCount =
    Number(
      defaultFrameSet?.frameCount ??
        defaultFrameSet?.frames?.length
    );

  const defaultFrameSetFps =
    Number(
      defaultFrameSet?.fps
    );

  if (
    !preset ||
    typeof preset !== "object" ||
    typeof preset.texture !== "string" ||
    !Number.isFinite(
      defaultFrameSetFps
    ) ||
    defaultFrameSetFps <= 0 ||
    !Number.isInteger(
      defaultFrameSetFrameCount
    ) ||
    defaultFrameSetFrameCount <= 0
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid critter animation preset is required.`
    );
  }
}

function resolveDefaultAnimationFrameSet(
  preset
) {
  try {
    return resolvePresetAnimationFrameSetDefinition(
      preset
    );
  } catch {
    return null;
  }
}

/**
 * Validate the populated frame array used by the active preset.
 *
 * @param {object[]} frames - Candidate frame array.
 * @param {object} preset - Active preset.
 */
export function validateFrames(
  frames,
  preset
) {
  if (
    !Array.isArray(
      frames
    ) ||
    frames.length < preset.frameCount
  ) {
    throw new Error(
      `${MODULE_ID} | The animation system requires at least ${preset.frameCount} valid frame textures.`
    );
  }

  for (
    let index = 0;
    index < preset.frameCount;
    index += 1
  ) {
    if (
      !frames[index]
    ) {
      throw new Error(
        `${MODULE_ID} | Animation frame ${index} is unavailable.`
      );
    }
  }
}
