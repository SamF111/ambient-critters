// scripts/rendering/renderer/critter/frameState.js

/**
 * Purpose
 *
 * This renderer helper owns displayed-frame selection for mutable critter
 * state. Frame indices are local to the active animation frame set. A legacy
 * single spritesheet is therefore still just frame set "walk".
 */

import {
  resolveCritterFrameSetDefinition
} from "./presetFrames.js";

/**
 * Resolve the frame that should be shown during initial population creation.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} preset - Active preset.
 * @returns {number} Valid frame index within the active frame set.
 */
export function resolveRenderedFrameIndex(
  critter,
  preset
) {
  const frameCount =
    resolveCritterFrameCount(
      critter,
      preset
    );

  if (critter.deathRecord) {
    return normaliseFrameIndex(
      critter.deathRecord.deathFrameIndex,
      frameCount
    );
  }

  return normaliseFrameIndex(
    critter.displayedFrameIndex,
    frameCount
  );
}

/**
 * Assign one valid texture and record the frame actually displayed.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} texture - PIXI texture.
 * @param {number} frameIndex - Frame index within the active frame set.
 */
export function assignCritterTexture(
  critter,
  texture,
  frameIndex
) {
  const textureChanged =
    critter.sprite.texture !==
      texture;

  if (textureChanged) {
    critter.sprite.texture =
      texture;
  }

  critter.displayedFrameIndex =
    frameIndex;

  critter.animationFrame =
    frameIndex;

  return textureChanged;
}

/**
 * Resolve the initial displayed source frame.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} preset - Active preset.
 * @returns {number} Valid frame index within the active frame set.
 */
export function resolveInitialDisplayedFrameIndex(
  critter,
  preset
) {
  return normaliseFrameIndex(
    critter.displayedFrameIndex,
    resolveCritterFrameCount(
      critter,
      preset
    )
  );
}

/**
 * Resolve the current active frame-set length.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} preset - Active preset.
 * @returns {number} Positive frame count.
 */
export function resolveCritterFrameCount(
  critter,
  preset
) {
  const frameSet =
    resolveCritterFrameSetDefinition(
      critter,
      preset
    );

  const frameCount =
    Number(
      frameSet.frameCount ??
      frameSet.frames?.length
    );

  if (
    Number.isInteger(frameCount) &&
    frameCount > 0
  ) {
    return frameCount;
  }

  return 1;
}

/**
 * Normalise one frame index into the populated source-frame range.
 *
 * @param {unknown} value - Candidate frame index.
 * @param {number} frameCount - Populated frame count.
 * @returns {number} Valid frame index.
 */
export function normaliseFrameIndex(
  value,
  frameCount
) {
  const validFrameCount =
    Number(frameCount);

  if (
    !Number.isInteger(validFrameCount) ||
    validFrameCount <= 0
  ) {
    return 0;
  }

  const numericValue =
    Number(value);

  if (!Number.isInteger(numericValue)) {
    return 0;
  }

  return (
    (numericValue % validFrameCount) +
    validFrameCount
  ) % validFrameCount;
}
