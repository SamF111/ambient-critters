// scripts/rendering/renderer/critter/deathTexture.js

/**
 * Purpose
 *
 * This renderer helper owns the frozen death-frame texture contract. It exists
 * so animation rendering can ask for one lifecycle-specific sprite update
 * without carrying preset-frame lookup, frame normalisation, and texture
 * assignment details inline.
 */

import {
  assignCritterTexture,
  normaliseFrameIndex
} from "./frameState.js";

import {
  resolveCritterFrames
} from "./presetFrames.js";

/**
 * Ensure one dead critter displays its authoritative death frame.
 *
 * @param {object} options - Death texture values.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @param {object} options.critter - Mutable local critter state.
 * @param {object|null} options.preset - Resolved critter preset.
 */
export function applyFrozenDeathTexture({
  runtime,
  critter,
  preset
}) {
  const deathRecord =
    critter.deathRecord;

  if (!deathRecord) return;

  const frames =
    resolveCritterFrames(
      runtime,
      critter,
      preset,
      null
    );

  if (!frames) return;

  const frameCount =
    Number.isInteger(
      preset?.frameCount
    )
      ? preset.frameCount
      : frames.length;

  const deathFrameIndex =
    normaliseFrameIndex(
      deathRecord.deathFrameIndex,
      frameCount
    );

  const deathTexture =
    frames[
      deathFrameIndex
    ];

  if (!deathTexture) return;

  critter.animationFrame =
    deathFrameIndex;

  assignCritterTexture(
    critter,
    deathTexture,
    deathFrameIndex
  );
}
