// Purpose: Coordinate permanent container masks and per-critter fallback occlusion.

import {
  readRegionOcclusionTimingNow,
  incrementContainerDiagnosticCounter,
  recordContainerMaskPreparation,
  isContainerRegionOcclusionMaskPrepared
} from "./regionOcclusionMaskDiagnostics.js";

import {
  resolveRegionOcclusionMaskData
} from "./regionOcclusionMaskShapes.js";

import {
  clearContainerRegionOcclusionMask,
  resolveSpriteContainer,
  clearCritterRegionOcclusionMask,
  clearUnsafeSpriteParentRegionOcclusionMask,
  clearSpriteRegionOcclusionMask
} from "./regionOcclusionMaskState.js";

import {
  applyContainerSceneAndRegionMask
} from "./regionOcclusionMaskContainer.js";

import {
  UNMASKED_REGION_OCCLUSION_RESULT
} from "./regionOcclusionMaskConstants.js";

import {
  markRegionOcclusionContainerSeen,
  markRegionOcclusionContainerOccluding,
  isRegionOcclusionMaskPassContext,
  markRegionOcclusionContainerActive
} from "./regionOcclusionMaskPass.js";

import {
  resolveSpriteWorldBounds,
  doesSpriteIntersectOcclusionBounds
} from "./regionOcclusionMaskGeometry.js";

/**
 * Prepare the permanent combined Scene-boundary and Region-occlusion mask for
 * one population container.
 *
 * The geometry is population/environment state, not critter state. Preparing it
 * here allows PIXI to clip every child sprite without repeating Region point
 * queries, sprite-bound calculations, shape scans, or Graphics redraws in the
 * per-critter render loop. The mask is rebuilt only when its Scene/Region
 * signature changes or lifecycle code clears the container.
 *
 * @param {object} options - Mask inputs.
 * @param {object|null} options.container - Population render container.
 * @param {object|null} options.environment - Population environment.
 * @returns {boolean} True when a permanent container mask is active.
 */
export function prepareContainerRegionOcclusionMask({
  container,
  environment
} = {}) {
  if (
    !container ||
    typeof container !==
      "object" ||
    container.destroyed ===
      true
  ) {
    return false;
  }

  const startedAt =
    readRegionOcclusionTimingNow();

  incrementContainerDiagnosticCounter(
    container,
    "ambientCrittersRegionOcclusionMaskPrepareCount"
  );

  const maskData =
    resolveRegionOcclusionMaskData(
      environment,
      null
    );

  if (!maskData.sceneBounds) {
    clearContainerRegionOcclusionMask(
      container
    );

    recordContainerMaskPreparation({
      container,
      startedAt,
      success:
        false,
      maskData
    });

    return false;
  }

  const prepared =
    applyContainerSceneAndRegionMask({
      container,
      sceneBounds:
        maskData.sceneBounds,
      drawShapes:
        maskData.drawShapes,
      allShapesAreRectangles:
        maskData.allShapesAreRectangles,
      shapeSignature:
        maskData.shapeSignature
    });

  if (!prepared) {
    clearContainerRegionOcclusionMask(
      container
    );

    recordContainerMaskPreparation({
      container,
      startedAt,
      success:
        false,
      maskData
    });

    return false;
  }

  container.ambientCrittersRegionOcclusionMaskStatic =
    true;

  container.ambientCrittersRegionOcclusionMaskIncludesRegions =
    maskData.drawShapes.length >
      0;

  container.ambientCrittersRegionOcclusionMaskShapeCount =
    maskData.shapes.length;

  container.ambientCrittersRegionOcclusionMaskDrawShapeCount =
    maskData.drawShapes.length;

  recordContainerMaskPreparation({
    container,
    startedAt,
    success:
      true,
    maskData
  });

  return true;
}

/**
 * Apply partial Occluded Region clipping to one critter sprite.
 *
 * PIXI masks describe visible pixels, so Occluded Regions require an inverse
 * mask: fill the sprite bounds, then cut holes for overlapping Region shapes.
 * If the current PIXI Graphics implementation cannot cut holes, this helper
 * deliberately leaves the sprite unmasked rather than falling back to binary
 * whole-sprite hiding.
 *
 * @param {object} options - Mask inputs.
 * @param {object|null} options.critter - Mutable critter state.
 * @param {object|null} options.environment - Population environment.
 * @param {object|null} [options.passContext=null] - Per-render-pass cache.
 * @returns {Readonly<object>} Mask result.
 */
export function applyCritterRegionOcclusionMask({
  critter,
  environment,
  passContext = null
} = {}) {
  const sprite =
    critter?.sprite ??
    null;

  if (
    !sprite ||
    typeof sprite !== "object" ||
    sprite.destroyed === true
  ) {
    return UNMASKED_REGION_OCCLUSION_RESULT;
  }

  const container =
    resolveSpriteContainer(
      sprite
    );

  if (!container) {
    clearCritterRegionOcclusionMask(
      critter
    );

    clearUnsafeSpriteParentRegionOcclusionMask(
      sprite
    );

    return UNMASKED_REGION_OCCLUSION_RESULT;
  }

  /*
   * Normal runtime rendering prepares one permanent mask when the population is
   * attached. Never let a legacy per-critter call replace that combined mask
   * with a Scene-only variant based on the current critter's position.
   */
  if (
    isContainerRegionOcclusionMaskPrepared(
      container
    )
  ) {
    return Object.freeze({
      occluded:
        false,
      masked:
        container.ambientCrittersRegionOcclusionMaskIncludesRegions ===
          true,
      shapeCount:
        Number(
          container.ambientCrittersRegionOcclusionMaskShapeCount
        ) ||
        0,
      sceneClipped:
        true,
      staticContainerMask:
        true
    });
  }

  incrementContainerDiagnosticCounter(
    container,
    "ambientCrittersRegionOcclusionMaskFallbackCallCount"
  );

  markRegionOcclusionContainerSeen(
    passContext,
    container
  );

  const maskData =
    resolveRegionOcclusionMaskData(
      environment,
      passContext
    );

  if (!maskData.sceneBounds) {
    clearCritterRegionOcclusionMask(
      critter
    );

    clearContainerRegionOcclusionMask(
      container
    );

    return UNMASKED_REGION_OCCLUSION_RESULT;
  }

  const spriteBounds =
    resolveSpriteWorldBounds(
      critter,
      sprite
    );

  const spriteIntersectsOcclusion =
    Boolean(
      spriteBounds &&
      maskData.shapes.length >
        0 &&
      doesSpriteIntersectOcclusionBounds(
        spriteBounds,
        maskData
      )
    );

  if (spriteIntersectsOcclusion) {
    markRegionOcclusionContainerOccluding(
      passContext,
      container
    );
  }

  const includeOcclusion =
    isRegionOcclusionMaskPassContext(
      passContext
    )
      ? passContext.occlusionContainers.has(
          container
        )
      : spriteIntersectsOcclusion;

  if (!includeOcclusion) {
    clearCritterRegionOcclusionMask(
      critter
    );

    clearContainerRegionOcclusionMask(
      container
    );

    return UNMASKED_REGION_OCCLUSION_RESULT;
  }

  const maskApplied =
    applyContainerSceneAndRegionMask({
      container,
      sceneBounds:
        maskData.sceneBounds,
      drawShapes:
        maskData.drawShapes,
      allShapesAreRectangles:
        maskData.allShapesAreRectangles,
      shapeSignature:
        maskData.shapeSignature
    });

  if (!maskApplied) {
    clearCritterRegionOcclusionMask(
      critter
    );

    clearContainerRegionOcclusionMask(
      container
    );

    return Object.freeze({
      occluded:
        spriteIntersectsOcclusion,
      masked:
        false
    });
  }

  markRegionOcclusionContainerActive(
    passContext,
    container
  );

  clearSpriteRegionOcclusionMask(
    sprite
  );

  const graphics =
    container.ambientCrittersRegionOcclusionMask ??
    null;

  critter.regionOcclusionMask =
    spriteIntersectsOcclusion
      ? graphics
      : null;

  critter.regionOcclusionMasked =
    spriteIntersectsOcclusion;

  return Object.freeze({
    occluded:
      spriteIntersectsOcclusion,
    masked:
      spriteIntersectsOcclusion,
    shapeCount:
      maskData.shapes.length,
    sceneClipped:
      true
  });
}

export {
  REGION_OCCLUSION_MASK_NAME
} from "./regionOcclusionMaskConstants.js";

export {
  clearCritterRegionOcclusionMask,
  clearContainerRegionOcclusionMask,
  clearOrphanedRegionOcclusionMasksFromParents
} from "./regionOcclusionMaskState.js";

export {
  createRegionOcclusionMaskPassContext,
  finaliseRegionOcclusionMaskPassContext
} from "./regionOcclusionMaskPass.js";

export {
  clearRegionOcclusionShapeCache
} from "./regionOcclusionMaskShapes.js";

export {
  createRuntimeRegionOcclusionMaskDiagnostics,
  isContainerRegionOcclusionMaskPrepared
} from "./regionOcclusionMaskDiagnostics.js";
