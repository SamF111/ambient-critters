// scripts/rendering/renderer/sprite/spriteDisposal.js

/**
 * Purpose
 *
 * This renderer helper owns low-level PIXI display-object disposal for module
 * sprites. It exists so population disposal can clear renderer state without
 * carrying repeated detach, removeChildren, and texture-preserving destroy
 * details.
 */

import { releaseCritterAppearanceEffects } from "../critter/appearanceEffects.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

/**
 * Destroy one module-owned sprite after detaching it from its parent.
 *
 * @param {object|null} sprite - PIXI display object.
 */
export function detachAndDestroyRenderedSprite(
  sprite
) {
  removeSpriteFromParent(
    sprite
  );

  destroyRenderedSprite(
    sprite
  );
}

/**
 * Destroy every child currently owned by one container.
 *
 * @param {object|null} container - PIXI container.
 */
export function destroyRenderedContainerChildren(
  container
) {
  if (
    !container ||
    container.destroyed ===
      true ||
    typeof container.removeChildren !==
      "function"
  ) {
    return;
  }

  const remainingChildren =
    container.removeChildren();

  for (
    const child of
    remainingChildren
  ) {
    destroyRenderedSprite(
      child
    );
  }
}

/**
 * Remove one sprite from its parent container.
 *
 * @param {object|null} sprite - PIXI display object.
 */
export function removeSpriteFromParent(
  sprite
) {
  if (
    sprite?.parent &&
    typeof sprite.parent.removeChild ===
      "function"
  ) {
    sprite.parent.removeChild(
      sprite
    );
  }
}

/**
 * Destroy one module-owned sprite without destroying shared textures.
 *
 * @param {object|null} sprite - Module-owned PIXI sprite.
 */
export function destroyRenderedSprite(
  sprite
) {
  if (
    !sprite ||
    sprite.destroyed ===
      true ||
    typeof sprite.destroy !==
      "function"
  ) {
    return;
  }

  try {
    releaseCritterAppearanceEffects(sprite);
    sprite.destroy({
      children: false,
      texture: false,
      textureSource: false,
      baseTexture: false
    });
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.sprite-destroy-failed",
      severity:
        "warn",
      message:
        "A critter sprite could not be destroyed cleanly.",
      context: {
        spriteName:
          sprite?.name ?? null,
        spriteId:
          sprite?.id ?? null
      },
      nextAction:
        "Reload the Scene if orphaned critter sprites remain visible after cleanup.",
      error
    });
  }
}
