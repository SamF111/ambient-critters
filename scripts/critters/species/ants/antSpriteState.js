// scripts/critters/species/ants/antSpriteState.js
// Purpose: Configure and update ant sprites while retaining shared texture ownership.

import {
  MODULE_ID,
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  resolveFiniteNumber
} from "./antTypeValues.js";

/**
 * Ant artwork currently faces 90 degrees away from the movement coordinate
 * system.
 *
 * The preset may override this value through spriteRotationOffset, but this
 * fallback preserves the existing ant rendering behaviour.
 */
const DEFAULT_ANT_SPRITE_ROTATION_OFFSET =
  Math.PI / 2;

/**
 * Apply one ant runtime state to its existing PIXI sprite.
 *
 * This is used during both initial construction and respawn resetting.
 *
 * @param {object} critter - Mutable ant runtime state.
 */
export function applyAntSpriteState(critter) {
  const sprite =
    critter.sprite;

  if (
    !sprite ||
    sprite.destroyed ===
      true
  ) {
    throw new Error(
      `${MODULE_TITLE} | A valid ant sprite is required.`
    );
  }

  const frames =
    resolveFramesFromCritter(
      critter
    );

  const frameTexture =
    frames[
      critter.animationFrame
    ];

  if (!frameTexture) {
    throw new Error(
      `${MODULE_TITLE} | Ant "${critter.id}" has no texture for frame ${critter.animationFrame}.`
    );
  }

  sprite.texture =
    frameTexture;

  setSpriteAnchor(
    sprite,
    0.5,
    0.5
  );

  setSpritePosition(
    sprite,
    critter.x,
    critter.y
  );

  setSpriteScale(
    sprite,
    critter.scale
  );

  const rotationOffset =
    resolveFiniteNumber(
      critter.preset
        ?.spriteRotationOffset,

      DEFAULT_ANT_SPRITE_ROTATION_OFFSET
    );

  sprite.rotation =
    critter.rotation +
    rotationOffset;

  sprite.alpha =
    critter.alpha;

  sprite.visible =
    true;
}

/**
 * Resolve the loaded frame array retained in local runtime state.
 *
 * The textures are shared references from the asset cache. They must never be
 * serialised through the socket or destroyed with an individual ant sprite.
 *
 * @param {object} critter - Mutable ant runtime state.
 * @returns {object[]} Loaded frame textures.
 */
function resolveFramesFromCritter(critter) {
  const frames =
    critter.frames;

  if (
    !Array.isArray(
      frames
    ) ||
    frames.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ant "${String(critter.id)}" has no loaded frame array.`
    );
  }

  return frames;
}

/**
 * Configure an ant sprite as a non-interactive world-space display object.
 *
 * @param {object} sprite - PIXI.Sprite.
 */
export function configureAntSprite(sprite) {
  configureNonInteractiveDisplayObject(
    sprite
  );

  sprite.name =
    `${MODULE_ID}.ant`;

  if ("label" in sprite) {
    sprite.label =
      `${MODULE_ID}.ant`;
  }

  if ("roundPixels" in sprite) {
    sprite.roundPixels =
      false;
  }

  if ("cullable" in sprite) {
    sprite.cullable =
      true;
  }
}

/**
 * Disable pointer interaction for a PIXI display object.
 *
 * Foundry v13 and v14 use different PIXI generations. Properties are assigned
 * only when available.
 *
 * @param {object} displayObject - PIXI display object.
 */
function configureNonInteractiveDisplayObject(
  displayObject
) {
  if ("eventMode" in displayObject) {
    displayObject.eventMode =
      "none";
  }

  if ("interactive" in displayObject) {
    displayObject.interactive =
      false;
  }

  if (
    "interactiveChildren" in
    displayObject
  ) {
    displayObject.interactiveChildren =
      false;
  }

  if ("cursor" in displayObject) {
    displayObject.cursor =
      null;
  }
}

/**
 * Set a sprite's anchor without assuming one PIXI implementation.
 *
 * @param {object} sprite - PIXI.Sprite.
 * @param {number} x - Horizontal anchor.
 * @param {number} y - Vertical anchor.
 */
function setSpriteAnchor(
  sprite,
  x,
  y
) {
  if (
    typeof sprite?.anchor?.set ===
      "function"
  ) {
    sprite.anchor.set(
      x,
      y
    );

    return;
  }

  if (sprite?.anchor) {
    sprite.anchor.x =
      x;

    sprite.anchor.y =
      y;
  }
}

/**
 * Set a sprite's world-space position.
 *
 * @param {object} sprite - PIXI.Sprite.
 * @param {number} x - World-space horizontal coordinate.
 * @param {number} y - World-space vertical coordinate.
 */
function setSpritePosition(
  sprite,
  x,
  y
) {
  if (
    typeof sprite?.position?.set ===
      "function"
  ) {
    sprite.position.set(
      x,
      y
    );

    return;
  }

  sprite.x =
    x;

  sprite.y =
    y;
}

/**
 * Apply uniform scale to a sprite.
 *
 * @param {object} sprite - PIXI.Sprite.
 * @param {number} scale - Uniform scale multiplier.
 */
function setSpriteScale(
  sprite,
  scale
) {
  if (
    typeof sprite?.scale?.set ===
      "function"
  ) {
    sprite.scale.set(
      scale
    );

    return;
  }

  if (sprite?.scale) {
    sprite.scale.x =
      scale;

    sprite.scale.y =
      scale;
  }
}

/**
 * Validate and return one loaded frame array.
 *
 * @param {unknown} frames - Candidate frame textures.
 * @param {object} preset - Active ant preset.
 * @returns {object[]} Valid frame array.
 */
export function validateFrames(
  frames,
  preset
) {
  if (
    !Array.isArray(
      frames
    ) ||
    frames.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ant preset "${preset.id}" requires loaded frame textures.`
    );
  }

  if (
    frames.length <
    preset.frameCount
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ant preset "${preset.id}" requires ${preset.frameCount} frames but only ${frames.length} were loaded.`
    );
  }

  for (
    let index = 0;
    index < preset.frameCount;
    index += 1
  ) {
    if (!frames[index]) {
      throw new Error(
        `${MODULE_TITLE} | Ant preset "${preset.id}" is missing frame ${index}.`
      );
    }
  }

  return frames;
}

/**
 * Return the global PIXI namespace.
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
      `${MODULE_TITLE} | PIXI.Sprite is unavailable.`
    );
  }

  return pixi;
}
