// scripts/rendering/renderer/sprite/spriteTransform.js

/**
 * Purpose
 *
 * This renderer helper owns tiny PIXI display-object transform writes that
 * need to tolerate multiple Foundry/PIXI object shapes. It exists so sprite
 * application and animation rendering do not each carry their own position
 * and scale compatibility code.
 */

import {
  resolveFiniteNumber
} from "../support/rendererNumberUtils.js";

/**
 * Set a sprite's world-space position.
 *
 * @param {object} sprite - PIXI sprite.
 * @param {number} x - World-space horizontal coordinate.
 * @param {number} y - World-space vertical coordinate.
 */
export function setSpritePosition(
  sprite,
  x,
  y
) {
  const validX =
    resolveFiniteNumber(
      x,
      0
    );

  const validY =
    resolveFiniteNumber(
      y,
      0
    );

  if (
    typeof sprite?.position?.set ===
      "function"
  ) {
    sprite.position.set(
      validX,
      validY
    );

    return;
  }

  sprite.x =
    validX;

  sprite.y =
    validY;
}

/**
 * Apply uniform scale to one sprite.
 *
 * @param {object} sprite - PIXI sprite.
 * @param {number} scale - Uniform scale multiplier.
 */
export function setSpriteScale(
  sprite,
  scale
) {
  const validScale =
    resolveFiniteNumber(
      scale,
      1
    );

  if (
    Number(
      sprite?.scale?.x
    ) ===
      validScale &&
    Number(
      sprite?.scale?.y
    ) ===
      validScale
  ) {
    return;
  }

  if (
    typeof sprite?.scale?.set ===
      "function"
  ) {
    sprite.scale.set(
      validScale
    );

    return;
  }

  if (sprite?.scale) {
    if (
      Number(
        sprite.scale.x
      ) !==
        validScale
    ) {
      sprite.scale.x =
        validScale;
    }

    if (
      Number(
        sprite.scale.y
      ) !==
        validScale
    ) {
      sprite.scale.y =
        validScale;
    }
  }
}

