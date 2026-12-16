// scripts/rendering/renderer/critter/depthApplication.js

/**
 * Purpose
 *
 * This renderer helper owns the narrow handoff from mutable critter state to
 * render-layer policy. It exists so sprite creation and animation rendering
 * can both apply depth through RenderLayerService without each importing or
 * normalising that service separately.
 */

import {
  resolveRenderLayerService
} from "../layers/RenderLayerService.js";

import {
  normaliseRendererZIndex
} from "../support/rendererValidation.js";

const spriteDepthApplicationStateByReference =
  new WeakMap();

/** Resolve the depth inputs shared by the sprites in a single render pass. */
export function createCritterSpriteDepthContext(renderContext) {
  const contextRenderPolicy = renderContext?.renderPolicy ?? renderContext?.population?.renderPolicy ?? null;

  return {
    renderLayerService: resolveRenderLayerService(renderContext),
    contextRenderPolicy,
    contextRenderLayerMode: renderContext?.renderLayerMode ?? contextRenderPolicy?.layerMode ?? null,
    contextRenderDepthBand: renderContext?.renderDepthBand ?? contextRenderPolicy?.depthBand ?? null,
    contextBaseZIndex: normaliseOptionalDepthNumber(
      renderContext?.baseZIndex ?? contextRenderPolicy?.baseZIndex ?? contextRenderPolicy?.zIndex
    ),
    contextDepthOffset: normaliseOptionalDepthNumber(
      renderContext?.renderDepthOffset ?? contextRenderPolicy?.depthOffset
    )
  };
}

/**
 * Apply renderer-owned depth policy to one sprite.
 *
 * @param {object} sprite - PIXI display object.
 * @param {object} critter - Mutable local critter state.
 * @param {object|null} renderContext - Service owner or direct service.
 * @param {object} [depthContext] - Inputs resolved from the same owner for this render pass.
 */
export function applyCritterSpriteDepth(
  sprite,
  critter,
  renderContext,
  depthContext = createCritterSpriteDepthContext(renderContext)
) {
  const renderLayerService = depthContext.renderLayerService ?? resolveRenderLayerService(critter);

  const serviceRevision =
    resolveOptionalDepthRevision(
      renderLayerService?.revision ??
      renderLayerService?.renderRevision ??
      renderLayerService?.policyRevision
    );

  const parent =
    sprite?.parent ??
    null;

  const requestedZIndex =
    normaliseRendererZIndex(
      critter?.zIndex ??
      critter?.renderDepth ??
      sprite?.zIndex ??
      0
    );

  const renderLayerMode =
    critter?.renderLayerMode ??
    null;

  const renderDepthBand =
    critter?.renderDepthBand ??
    null;

  const renderDepthOffset =
    normaliseOptionalDepthNumber(
      critter?.renderDepthOffset ??
      critter?.depthOffset
    );

  const levelId =
    critter?.levelId ??
    critter?.populationLevel?.levelId ??
    null;

  const elevation =
    normaliseOptionalDepthNumber(
      critter?.elevationBand?.bottom
    );

  const {
    contextRenderPolicy, contextRenderLayerMode, contextRenderDepthBand,
    contextBaseZIndex, contextDepthOffset
  } = depthContext;

  const previousState =
    spriteDepthApplicationStateByReference.get(
      sprite
    ) ??
    null;

  if (
    previousState &&
    previousState.renderLayerService ===
      renderLayerService &&
    previousState.serviceRevision ===
      serviceRevision &&
    previousState.parent ===
      parent &&
    previousState.requestedZIndex ===
      requestedZIndex &&
    previousState.renderLayerMode ===
      renderLayerMode &&
    previousState.renderDepthBand ===
      renderDepthBand &&
    previousState.renderDepthOffset ===
      renderDepthOffset &&
    previousState.levelId ===
      levelId &&
    previousState.elevation ===
      elevation &&
    previousState.contextRenderPolicy ===
      contextRenderPolicy &&
    previousState.contextRenderLayerMode ===
      contextRenderLayerMode &&
    previousState.contextRenderDepthBand ===
      contextRenderDepthBand &&
    previousState.contextBaseZIndex ===
      contextBaseZIndex &&
    previousState.contextDepthOffset ===
      contextDepthOffset &&
    sprite.zIndex ===
      previousState.appliedZIndex
  ) {
    return false;
  }

  const previousZIndex =
    sprite.zIndex;

  if (
    typeof renderLayerService?.applySpriteDepth ===
      "function"
  ) {
    renderLayerService.applySpriteDepth(
      sprite,
      critter
    );
  } else {
    sprite.zIndex =
      requestedZIndex;
  }

  const parentChanged =
    previousState?.parent !==
      sprite.parent;

  if (
    parentChanged ||
    previousZIndex !==
      sprite.zIndex
  ) {
    markSpriteParentForSorting(
      sprite
    );
  }

  spriteDepthApplicationStateByReference.set(
    sprite,
    Object.freeze({
      renderLayerService:
        renderLayerService ??
        null,
      serviceRevision,
      parent:
        sprite.parent ??
        null,
      requestedZIndex,
      renderLayerMode,
      renderDepthBand,
      renderDepthOffset,
      levelId,
      elevation,
      contextRenderPolicy,
      contextRenderLayerMode,
      contextRenderDepthBand,
      contextBaseZIndex,
      contextDepthOffset,
      appliedZIndex:
        sprite.zIndex
    })
  );

  return true;
}

/** @returns {number|null} Finite optional depth number. */
function normaliseOptionalDepthNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/** @returns {number|string|null} Optional service revision. */
function resolveOptionalDepthRevision(
  value
) {
  if (
    typeof value ===
      "string" &&
    value.trim().length >
      0
  ) {
    return value.trim();
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * Mark a sprite parent as sortable after z-index updates.
 *
 * @param {object|null} sprite - PIXI display object.
 */
function markSpriteParentForSorting(
  sprite
) {
  const parent =
    sprite?.parent ??
    null;

  if (!parent) {
    return;
  }

  if (
    "sortableChildren" in
    parent
  ) {
    parent.sortableChildren =
      true;
  }

  if (
    "sortDirty" in
    parent
  ) {
    parent.sortDirty =
      true;
  }
}
