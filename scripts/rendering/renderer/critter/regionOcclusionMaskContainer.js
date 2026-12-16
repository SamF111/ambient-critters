// Purpose: Create, attach and reuse combined container masks by geometry signature.

import {
  REGION_OCCLUSION_MASK_NAME
} from "./regionOcclusionMaskConstants.js";

import {
  doesGraphicsSupportContainerVisibilityMask,
  drawInverseRegionOcclusionMask,
  drawSceneBoundaryMask
} from "./regionOcclusionMaskDrawing.js";

import {
  readRegionOcclusionTimingNow,
  normaliseContainerDiagnosticNumber,
  incrementContainerDiagnosticCounter
} from "./regionOcclusionMaskDiagnostics.js";

function resolveOrCreateContainerRegionOcclusionMask(
  container
) {
  const existing =
    container?.ambientCrittersRegionOcclusionMask ??
    null;

  if (
    existing &&
    typeof existing ===
      "object" &&
    existing.destroyed !==
      true
  ) {
    configureRegionOcclusionMaskGraphics(
      existing,
      container
    );

    return existing;
  }

  const PixiGraphics =
    globalThis.PIXI?.Graphics;

  if (
    typeof PixiGraphics !==
      "function"
  ) {
    return null;
  }

  const graphics =
    new PixiGraphics();

  configureRegionOcclusionMaskGraphics(
    graphics,
    container
  );

  container.ambientCrittersRegionOcclusionMask =
    graphics;

  return graphics;
}

function configureRegionOcclusionMaskGraphics(
  graphics,
  owner = null
) {
  if (
    !graphics ||
    typeof graphics !==
      "object"
  ) {
    return;
  }

  graphics.name =
    REGION_OCCLUSION_MASK_NAME;

  graphics.ambientCrittersRegionOcclusionMaskOwner =
    owner;

  graphics.renderable =
    false;

  graphics.visible =
    true;

  graphics.eventMode =
    "none";

  graphics.interactive =
    false;
}

function attachMaskToContainerParent({
  container,
  graphics
}) {
  const parent =
    container?.parent ??
    null;

  if (
    !parent ||
    typeof parent.addChild !==
      "function"
  ) {
    return;
  }

  if (
    graphics.parent ===
      parent
  ) {
    return;
  }

  if (
    graphics.parent &&
    typeof graphics.parent.removeChild ===
      "function"
  ) {
    graphics.parent.removeChild(
      graphics
    );
  }

  parent.addChild(
    graphics
  );
}

/**
 * Apply the one combined mask owned by a population container.
 *
 * With no drawShapes this is a plain Scene rectangle. With drawShapes it is the
 * existing inverse Region mask constrained to the same Scene rectangle.
 *
 * @param {object} options - Mask values.
 * @returns {boolean} True when a valid container mask is active.
 */
export function applyContainerSceneAndRegionMask({
  container,
  sceneBounds,
  drawShapes,
  allShapesAreRectangles,
  shapeSignature
}) {
  const graphics =
    resolveOrCreateContainerRegionOcclusionMask(
      container
    );

  const shapes =
    Array.isArray(
      drawShapes
    )
      ? drawShapes
      : [];

  const includeOcclusion =
    shapes.length >
    0;

  const signature =
    createContainerMaskSignature({
      sceneBounds,
      shapeSignature:
        includeOcclusion
          ? shapeSignature
          : ""
    });

  const maskAlreadyPrepared =
    container.ambientCrittersRegionOcclusionMaskSignature ===
      signature;

  if (
    !graphics ||
    (
      !maskAlreadyPrepared &&
      !doesGraphicsSupportContainerVisibilityMask({
        graphics,
        shapes,
        allShapesAreRectangles
      })
    )
  ) {
    return false;
  }

  if (!maskAlreadyPrepared) {
    const rebuildStartedAt =
      readRegionOcclusionTimingNow();

    const visiblePrimitiveCount =
      includeOcclusion
        ? drawInverseRegionOcclusionMask({
            graphics,
            visibleBounds:
              sceneBounds,
            shapes,
            allShapesAreRectangles
          })
        : drawSceneBoundaryMask({
            graphics,
            visibleBounds:
              sceneBounds
          });

    container.ambientCrittersRegionOcclusionMaskSignature =
      signature;

    container.ambientCrittersRegionOcclusionMaskVisiblePrimitiveCount =
      normaliseContainerDiagnosticNumber(
        visiblePrimitiveCount
      );

    incrementContainerDiagnosticCounter(
      container,
      "ambientCrittersRegionOcclusionMaskRebuildCount"
    );

    const rebuildMs =
      Math.max(
        0,
        readRegionOcclusionTimingNow() -
          rebuildStartedAt
      );

    container.ambientCrittersRegionOcclusionMaskLastRebuildMs =
      rebuildMs;

    container.ambientCrittersRegionOcclusionMaskRebuildTotalMs =
      normaliseContainerDiagnosticNumber(
        container.ambientCrittersRegionOcclusionMaskRebuildTotalMs
      ) +
      rebuildMs;
  }

  attachMaskToContainerParent({
    container,
    graphics
  });

  container.mask =
    graphics;

  return true;
}

function createContainerMaskSignature({
  sceneBounds,
  shapeSignature = ""
}) {
  return [
    sceneBounds.x,
    sceneBounds.y,
    sceneBounds.width,
    sceneBounds.height,
    shapeSignature ||
      "scene-only"
  ].join(":");
}
