// Purpose: Configure PIXI sprites and apply cockroach visual state.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  validateFrames,
  normaliseFrameIndex
} from "./cockroachTypeValues.js";

import {
  resolveSpriteRotationOffset
} from "./cockroachTypeConfiguration.js";

/**
 * Apply one cockroach runtime state to its existing PIXI sprite.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
export function applyCockroachSpriteState(
  critter
) {
  const sprite =
    critter.sprite;

  if (
    !sprite ||
    sprite.destroyed ===
      true
  ) {
    throw new Error(
      `${MODULE_TITLE} | A valid cockroach sprite is required.`
    );
  }

  const frames =
    validateFrames(
      critter.frames,
      critter.preset
    );

  const frameIndex =
    normaliseFrameIndex(
      critter.animationFrame,
      critter.preset.frameCount
    );

  sprite.texture =
    frames[
      frameIndex
    ];

  sprite.position.set(
    critter.x,
    critter.y
  );

  sprite.rotation =
    critter.rotation +
    resolveSpriteRotationOffset(
      critter.preset
    );

  sprite.alpha =
    critter.alpha;

  sprite.scale.set(
    critter.scale
  );

  critter.currentFrame =
    frameIndex;

  critter.displayedFrameIndex =
    frameIndex;
}

/**
 * Configure the PIXI sprite used for one cockroach.
 *
 * The sprite is non-interactive and render-only. Ambient Critters should never
 * intercept token clicks, targeting, measurement, or Scene interactions.
 *
 * @param {object} sprite - PIXI Sprite.
 */
export function configureCockroachSprite(
  sprite
) {
  if (
    sprite.anchor &&
    typeof sprite.anchor.set ===
      "function"
  ) {
    sprite.anchor.set(
      0.5
    );
  }

  sprite.interactive =
    false;

  sprite.interactiveChildren =
    false;

  sprite.eventMode =
    "none";
}

/**
 * Resolve the PIXI namespace exposed by Foundry.
 *
 * @returns {object} PIXI namespace.
 */
export function requirePixi() {
  const pixi =
    globalThis.PIXI;

  if (
    !pixi ||
    typeof pixi.Sprite !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | PIXI.Sprite is not available.`
    );
  }

  return pixi;
}
