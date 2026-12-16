// scripts/rendering/renderer/critter/spriteApplication.js

/**
 * Purpose
 *
 * This module applies mutable critter runtime state to PIXI sprites during
 * initial attachment and explicit renderer refreshes. It owns sprite position,
 * scale, texture, alpha, visibility, and render-layer handoff, but it does not
 * simulate behaviour, resolve lifecycle authority, or build population
 * services.
 */

import { resolveCritterRenderElevation } from "./elevationState.js";
import { stampInitialCritterVision } from "../../../foundry/visionRefreshState.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  normalisePositiveScale
} from "./scaleValues.js";

import {
  resolveFiniteNumber
} from "../support/rendererNumberUtils.js";

import {
  setSpritePosition,
  setSpriteScale
} from "../sprite/spriteTransform.js";

import {
  resolveCritterRenderAlpha
} from "./alphaState.js";

import {
  assignCritterTexture,
  resolveRenderedFrameIndex
} from "./frameState.js";

import {
  applyCritterSpriteDepth
} from "./depthApplication.js";

import {
  applyCritterRegionVisibility
} from "./regionVisibility.js";

import {
  applyCritterAppearanceEffects
} from "./appearanceEffects.js";

import {
  isCanvasPointVisibleToCurrentUser
} from "../../../foundry/foundryCompatibility.js";

/**
 * Apply final post-warm-up render state and attach sprites.
 *
 * Warm-up updates plain critter runtime fields only. Sprites are kept
 * unattached while the fixed-step settling pass runs, then this helper moves
 * them into the module container and applies the final position, rotation,
 * scale, alpha, and texture before the browser can paint the next frame.
 *
 * @param {object} options - Final render application values.
 * @param {object} options.container - Module-owned PIXI container.
 * @param {object[]} options.critters - Mutable critter runtime states.
 * @param {object[]} options.frames - Loaded populated frame textures.
 * @param {object|null} [options.renderContext=null]
 *   Runtime or service owner used for render-layer policy.
 */
export function applyFinalWarmupRenderStateAndAttach({
  container,
  critters,
  frames,
  renderContext = null
}) {
  if (
    !container ||
    container.destroyed ===
      true ||
    typeof container.addChild !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | A valid critter container is required after warm-up.`
    );
  }

  if (
    !Array.isArray(
      critters
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter array is required after warm-up.`
    );
  }

  for (const critter of critters) {
    if (
      !critter ||
      typeof critter !==
        "object" ||
      !critter.sprite ||
      critter.sprite.destroyed ===
        true
    ) {
      throw new Error(
        `${MODULE_TITLE} | A valid critter sprite is required after warm-up.`
      );
    }

    const critterFrames =
      Array.isArray(
        critter.frames
      )
        ? critter.frames
        : frames;

    if (
      critter.sprite.parent &&
      critter.sprite.parent !==
        container &&
      typeof critter.sprite.parent.removeChild ===
        "function"
    ) {
      critter.sprite.parent.removeChild(
        critter.sprite
      );
    }

    if (
      critter.sprite.parent !==
      container
    ) {
      container.addChild(
        critter.sprite
      );
    }

    applyCritterSpriteState(
      critter,
      critterFrames,
      renderContext
    );
  }
}

/**
 * Apply the current local runtime state to one type-created sprite.
 *
 * The CritterType owns sprite construction. The renderer applies the shared
 * lifecycle contract: position, rotation offset, selected frame, opacity, and
 * initial visibility.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object[]} frames - Loaded populated frame textures.
 * @param {object|null} [renderContext=null]
 *   Runtime, service owner, or render-layer service.
 */
export function applyCritterSpriteState(
  critter,
  frames,
  renderContext = null
) {
  const sprite =
    critter.sprite;

  setSpritePosition(
    sprite,
    critter.x,
    critter.y
  );

  setSpriteScale(
    sprite,
    normalisePositiveScale(
      critter.scale,
      `Critter "${String(critter.id)}" rendered scale`
    )
  );

  const rotationOffset =
    resolveCritterSpriteRotationOffset(
      critter,
      critter.preset
    );

  sprite.rotation =
    resolveFiniteNumber(
      critter.rotation,
      0
    ) +
    rotationOffset;

  const frameIndex =
    resolveRenderedFrameIndex(
      critter,
      critter.preset
    );

  const texture =
    frames[
      frameIndex
    ];

  if (!texture) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${String(critter.id)}" has no texture for frame ${frameIndex}.`
    );
  }

  assignCritterTexture(
    critter,
    texture,
    frameIndex
  );

  const renderAlpha =
    resolveCritterRenderAlpha(
      critter
    );

  sprite.alpha =
    renderAlpha;

  applyCritterAppearanceEffects(
    critter,
    sprite
  );

  critter.visibleByVision =
    resolveCritterInitialVisionVisibility(
      critter,
      renderContext
    );
  stampInitialCritterVision(critter);

  critter.visibleByRegion =
    applyCritterRegionVisibility(
      critter,
      renderContext
    );

  sprite.visible =
    critter.viewportVisible !==
      false &&
    critter.renderLodVisible !==
      false &&
    critter.visibleByLevel !==
      false &&
    critter.visibleByVision !==
      false &&
    critter.visibleByRegion !==
      false &&
    renderAlpha > 0;

  applyCritterSpriteElevation(
    sprite,
    critter
  );

  applyCritterSpriteDepth(
    sprite,
    critter,
    renderContext
  );

  applyCritterTypeSpriteEffects({
    critter,
    sprite,
    renderContext,
    renderAlpha
  });
}


/**
 * Invoke an optional CritterType-owned visual effect after generic sprite state
 * has been applied. Species effects receive the final frame, transform, alpha,
 * visibility, and render context without putting species checks in the renderer.
 *
 * @param {object} options - Visual-effect values.
 */
export function applyCritterTypeSpriteEffects({
  critter,
  sprite,
  renderContext,
  renderAlpha,
  currentTime = null
}) {
  const applier =
    critter?.critterType?.applySpriteEffects;

  if (
    typeof applier !==
      "function"
  ) {
    return;
  }

  try {
    applier.call(
      critter.critterType,
      critter,
      {
        sprite,
        preset:
          critter.preset ??
          null,
        renderContext,
        renderAlpha,
        currentTime
      }
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.critter-type-visual-effect-failed",
      severity:
        "warn",
      message:
        "A critter type visual effect could not be applied; the body sprite remains available.",
      context: {
        critterId:
          critter?.id ??
          null,
        typeId:
          critter?.typeId ??
          critter?.critterType?.typeId ??
          null,
        presetId:
          critter?.preset?.id ??
          null
      },
      nextAction:
        "Inspect the species visual-effect implementation; generic critter rendering will continue without that effect.",
      error
    });
  }
}

/**
 * Resolve initial whole-sprite vision visibility before a critter is attached.
 *
 * This prevents a newly built population from briefly flashing critters that a
 * player cannot see through token vision, darkness, or sight-blocking walls.
 * Missing compatibility APIs fail open in foundryCompatibility.js.
 *
 * @param {object|null} critter - Mutable critter state.
 * @param {object|null} renderContext - Runtime or render owner.
 * @returns {boolean} True when the sprite may initially be visible.
 */
function resolveCritterInitialVisionVisibility(
  critter,
  renderContext
) {
  void renderContext;

  if (
    critter?.visibleByLevel === false ||
    critter?.viewportVisible === false
  ) {
    return true;
  }

  try {
    return isCanvasPointVisibleToCurrentUser({
      x:
        critter?.x,
      y:
        critter?.y,
      elevation: resolveCritterRenderElevation(critter),
      tolerance:
        0
    });
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.initial-vision-visibility-failed",
      severity:
        "warn",
      message:
        "Initial critter vision visibility could not be resolved; keeping critter visible.",
      context: {
        critterId:
          critter?.id ?? null,
        x:
          critter?.x ?? null,
        y:
          critter?.y ?? null
      },
      nextAction:
        "Check the canvas visibility API; initial sprite attachment will keep this critter visible.",
      error
    });

    return true;
  }
}

function resolveCritterSpriteRotationOffset(
  critter,
  preset
) {
  const frameSet =
    resolveCritterActiveFrameSet(
      critter,
      preset
    );

  return (
    resolveFiniteNumber(
      preset?.spriteRotationOffset,
      0
    ) +
    resolveFiniteNumber(
      frameSet?.spriteRotationOffset,
      0
    )
  );
}

function resolveCritterActiveFrameSet(
  critter,
  preset
) {
  const frameSets =
    preset?.animation?.frameSets;

  if (
    !frameSets ||
    typeof frameSets !==
      "object"
  ) {
    return null;
  }

  const frameSetId =
    typeof critter?.activeFrameSetId ===
      "string"
      ? critter.activeFrameSetId
      : (
          typeof preset?.animation?.defaultFrameSetId ===
            "string"
            ? preset.animation.defaultFrameSetId
            : null
        );

  return frameSetId
    ? frameSets[frameSetId] ?? null
    : null;
}

/**
 * Apply critter elevation to the PIXI sprite during initial attachment.
 *
 * @param {object|null} sprite - PIXI display object.
 * @param {object|null} critter - Runtime critter state.
 */
function applyCritterSpriteElevation(
  sprite,
  critter
) {
  if (
    !sprite ||
    typeof sprite !==
      "object"
  ) {
    return;
  }

  sprite.elevation = resolveCritterRenderElevation(critter);
}


