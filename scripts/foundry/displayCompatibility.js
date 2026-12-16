// scripts/foundry/displayCompatibility.js
// Purpose: Keep PIXI texture and display-object operations behind a versioned compatibility boundary.

import {
  CRITTER_RENDER_LAYER_MODES,
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  finiteNumberOrZero,
  firstFiniteNumber
} from "./compatibilityNumbers.js";

/**
 * Resolve the world-space parent used by Ambient Critters.
 *
 * Critters are attached directly to canvas.primary. Foundry's Primary Canvas
 * Group renders tangible Scene content and sorts token primary objects above
 * ordinary children.
 *
 * No canvas.stage fallback is used. Attaching directly to the stage could
 * place critters above interface elements or outside the intended Primary
 * Canvas Group rendering pipeline.
 *
 * @returns {object|null} Primary Canvas Group, or null when unavailable.
 */
export function resolveCritterParent() {
  const primary =
    globalThis.canvas?.primary;

  if (
    primary &&
    typeof primary.addChild === "function"
  ) {
    return primary;
  }

  return null;
}

/**
 * Resolve the best current canvas parent for a render-layer mode.
 *
 * This is a compatibility lookup only. Renderer services still own container
 * creation, attachment, and sorting policy.
 *
 * @param {string} layerMode - Render-layer mode.
 * @returns {object|null} Canvas parent or null.
 */
export function resolveCanvasParentForCritterLayer(
  layerMode
) {
  const currentCanvas =
    globalThis.canvas;

  switch (layerMode) {
    case CRITTER_RENDER_LAYER_MODES.UNDER_TILES:
      return firstDisplayContainer(
        currentCanvas?.background,
        currentCanvas?.primary
      );

    case CRITTER_RENDER_LAYER_MODES.ABOVE_TILES:
    case CRITTER_RENDER_LAYER_MODES.UNDER_TOKENS:
    case CRITTER_RENDER_LAYER_MODES.ABOVE_TOKENS:
      return firstDisplayContainer(
        currentCanvas?.primary
      );

    case CRITTER_RENDER_LAYER_MODES.EFFECTS:
      return firstDisplayContainer(
        currentCanvas?.effects,
        currentCanvas?.primary
      );

    default:
      return resolveCritterParent();
  }
}

/**
 * Attach a module-owned critter container beneath token primary objects.
 *
 * The container is configured as non-interactive so it cannot intercept token
 * selection, dragging, measurement, panning, or other pointer input.
 *
 * Its sort layer is placed between Foundry's Drawing and Token sort layers.
 * Foundry's own Primary Canvas Group comparator remains responsible for the
 * final rendering order.
 *
 * @param {object} container - Module-owned PIXI.Container.
 * @returns {object} Parent Primary Canvas Group.
 */
export function attachCritterContainer(
  container
) {
  validateDisplayContainer(
    container
  );

  const parent =
    resolveCritterParent();

  if (!parent) {
    throw new Error(
      `${MODULE_TITLE} | The Primary Canvas Group is unavailable.`
    );
  }

  if (
    container.parent ===
      parent
  ) {
    return parent;
  }

  if (
    container.parent &&
    typeof container.parent.removeChild === "function"
  ) {
    container.parent.removeChild(
      container
    );
  }

  configureCritterContainer(
    container,
    parent
  );

  parent.addChild(
    container
  );

  markParentForSorting(
    parent
  );

  return parent;
}

/**
 * Detach a critter container from its current PIXI parent.
 *
 * This does not destroy the container or its children. renderer.js remains
 * responsible for destroying module-owned display objects.
 *
 * @param {object|null} container - Module-owned PIXI.Container.
 */
export function detachCritterContainer(
  container
) {
  if (!container?.parent) {
    return;
  }

  const parent =
    container.parent;

  if (
    typeof parent.removeChild === "function"
  ) {
    parent.removeChild(
      container
    );
  }

  markParentForSorting(
    parent
  );
}

/**
 * Attach a module-owned local debug overlay container to the world-space
 * Primary Canvas Group.
 *
 * The debug overlay is configured as non-interactive so it cannot intercept
 * token selection, dragging, measurement, panning, or other pointer input.
 *
 * It is drawn above ordinary critter sprites and tokens because it is a local
 * GM diagnostic layer. The overlay remains transient PIXI state only; it does
 * not create or mutate Drawings, Tiles, Regions, Walls, Tokens, Scenes, or any
 * other Foundry documents.
 *
 * @param {object} container - Module-owned PIXI.Container.
 * @returns {object} Parent Primary Canvas Group.
 */
export function attachDebugOverlayContainer(
  container
) {
  validateDisplayContainer(
    container
  );

  const parent =
    resolveCritterParent();

  if (!parent) {
    throw new Error(
      `${MODULE_TITLE} | The Primary Canvas Group is unavailable.`
    );
  }

  if (
    container.parent ===
      parent
  ) {
    configureDebugOverlayContainer(
      container,
      parent
    );

    markParentForSorting(
      parent
    );

    return parent;
  }

  if (
    container.parent &&
    typeof container.parent.removeChild === "function"
  ) {
    container.parent.removeChild(
      container
    );
  }

  configureDebugOverlayContainer(
    container,
    parent
  );

  parent.addChild(
    container
  );

  markParentForSorting(
    parent
  );

  return parent;
}

/**
 * Detach a local debug overlay container from its current PIXI parent.
 *
 * This does not destroy the container or its children. debugOverlay.js remains
 * responsible for destroying module-owned debug display objects.
 *
 * @param {object|null} container - Module-owned PIXI.Container.
 */
export function detachDebugOverlayContainer(
  container
) {
  if (!container?.parent) {
    return;
  }

  const parent =
    container.parent;

  if (
    typeof parent.removeChild === "function"
  ) {
    parent.removeChild(
      container
    );
  }

  markParentForSorting(
    parent
  );
}

/**
 * Create one frame texture from a loaded spritesheet texture.
 *
 * PIXI v7 uses:
 *
 *     new PIXI.Texture(baseTexture, frame)
 *
 * PIXI v8 uses:
 *
 *     new PIXI.Texture({ source, frame })
 *
 * Runtime feature detection is used so the module does not depend on a
 * hard-coded Foundry or PIXI version number.
 *
 * The new texture references the existing source image. It does not copy or
 * take ownership of the shared source texture.
 *
 * @param {object} sourceTexture - Texture returned by Foundry's loader.
 * @param {{x:number,y:number,width:number,height:number}} rectangle
 *   Frame rectangle within the loaded source texture.
 * @returns {object} Module-owned PIXI.Texture for the requested frame.
 */
export function createFrameTexture(
  sourceTexture,
  rectangle
) {
  if (!sourceTexture) {
    throw new TypeError(
      `${MODULE_TITLE} | A source texture is required.`
    );
  }

  validateFrameRectangle(
    rectangle
  );

  const pixi =
    requirePixi();

  const sourceFrameX =
    finiteNumberOrZero(
      sourceTexture.frame?.x
    );

  const sourceFrameY =
    finiteNumberOrZero(
      sourceTexture.frame?.y
    );

  const frame =
    new pixi.Rectangle(
      sourceFrameX +
        rectangle.x,
      sourceFrameY +
        rectangle.y,
      rectangle.width,
      rectangle.height
    );

  const orig = rectangle.orig ? new pixi.Rectangle(
    0, 0, rectangle.orig.width, rectangle.orig.height
  ) : undefined;
  const trim = rectangle.trim ? new pixi.Rectangle(
    rectangle.trim.x, rectangle.trim.y, rectangle.trim.width, rectangle.trim.height
  ) : undefined;

  const pixiMajorVersion =
    getPixiMajorVersion(
      pixi
    );

  if (
    pixiMajorVersion >=
      8 ||
    (
      !sourceTexture.baseTexture &&
      sourceTexture.source
    )
  ) {
    const sourceTextureSource =
      sourceTexture.source;

    if (!sourceTextureSource) {
      throw new Error(
        `${MODULE_TITLE} | The PIXI texture source is unavailable.`
      );
    }

    return new pixi.Texture({
      source:
        sourceTextureSource,
      frame,
      orig,
      trim
    });
  }

  const baseTexture =
    sourceTexture.baseTexture;

  if (!baseTexture) {
    throw new Error(
      `${MODULE_TITLE} | The PIXI base texture is unavailable.`
    );
  }

  return new pixi.Texture(
    baseTexture,
    frame,
    orig,
    trim
  );
}

/**
 * Destroy a module-owned frame texture without destroying its shared source.
 *
 * Frame textures created by createFrameTexture belong to Ambient Critters.
 * The underlying base texture or texture source was loaded through Foundry and
 * must remain available to Foundry's texture cache.
 *
 * @param {object|null} frameTexture - Module-owned PIXI.Texture.
 */
export function destroyFrameTexture(
  frameTexture
) {
  if (
    !frameTexture ||
    frameTexture.destroyed ||
    typeof frameTexture.destroy !== "function"
  ) {
    return;
  }

  try {
    frameTexture.destroy(
      false
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "foundry.frame-texture-destroy-failed",
      severity:
        "warn",
      message:
        "Could not destroy a frame texture cleanly.",
      context: {
        destroyed:
          Boolean(
            frameTexture?.destroyed
          )
      },
      nextAction:
        "Reload the Scene if released frame textures remain allocated.",
      error
    });
  }
}

/**
 * Return the first candidate that can host a PIXI display object.
 *
 * Layer probing is intentionally tolerant because Foundry v13, Foundry v14,
 * and some canvas modules expose slightly different group shapes. Candidates
 * that are missing, non-objects, or do not support addChild() are skipped.
 *
 * @param {...unknown} candidates - Candidate canvas groups or containers.
 * @returns {object|null} First display-container parent, or null.
 */
function firstDisplayContainer(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate === "object" &&
      typeof candidate.addChild === "function"
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Configure the module container for Primary Canvas Group rendering.
 *
 * @param {object} container - Module-owned PIXI.Container.
 * @param {object} parent - Foundry Primary Canvas Group.
 */
function configureCritterContainer(
  container,
  parent
) {
  const containerLabel =
    `${MODULE_ID}.critters`;

  container.name =
    containerLabel;

  if (
    "label" in
      container
  ) {
    container.label =
      containerLabel;
  }

  if (
    "eventMode" in
      container
  ) {
    container.eventMode =
      "none";
  }

  if (
    "interactive" in
      container
  ) {
    container.interactive =
      false;
  }

  container.interactiveChildren =
    false;

  container.sortableChildren =
    false;

  container.elevation =
    0;

  const sortLayers =
    parent
      .constructor
      ?.SORT_LAYERS;

  const drawingSortLayer =
    firstFiniteNumber(
      sortLayers?.DRAWINGS,
      600
    );

  const tokenSortLayer =
    firstFiniteNumber(
      sortLayers?.TOKENS,
      700
    );

  if (
    drawingSortLayer !==
      null &&
    tokenSortLayer !==
      null &&
    tokenSortLayer >
      drawingSortLayer
  ) {
    container.sortLayer =
      drawingSortLayer +
      (
        (
          tokenSortLayer -
          drawingSortLayer
        ) /
        2
      );
  } else {
    container.sortLayer =
      650;
  }

  container.sort =
    0;

  container.zIndex =
    0;
}

/**
 * Configure the module-owned local debug overlay container for Primary Canvas
 * Group rendering.
 *
 * The overlay uses the same world-space parent as critters, but sorts above
 * token content so the GM can see trails, walls, and future resource nodes
 * clearly while debugging.
 *
 * @param {object} container - Module-owned PIXI.Container.
 * @param {object} parent - Foundry Primary Canvas Group.
 */
function configureDebugOverlayContainer(
  container,
  parent
) {
  const containerLabel =
    `${MODULE_ID}.debug-overlay`;

  container.name =
    containerLabel;

  if (
    "label" in
      container
  ) {
    container.label =
      containerLabel;
  }

  if (
    "eventMode" in
      container
  ) {
    container.eventMode =
      "none";
  }

  if (
    "interactive" in
      container
  ) {
    container.interactive =
      false;
  }

  container.interactiveChildren =
    false;

  container.sortableChildren =
    false;

  container.elevation =
    0;

  const sortLayers =
    parent
      .constructor
      ?.SORT_LAYERS;

  const tokenSortLayer =
    firstFiniteNumber(
      sortLayers?.TOKENS,
      700
    );

  container.sortLayer =
    tokenSortLayer !==
      null
      ? tokenSortLayer +
        100
      : 800;

  container.sort =
    100000;

  container.zIndex =
    100000;
}

/**
 * Mark a PIXI or Foundry parent for renewed sorting and rendering.
 *
 * @param {object|null} parent - Parent display container.
 */
function markParentForSorting(
  parent
) {
  if (!parent) {
    return;
  }

  if (
    "sortDirty" in
      parent
  ) {
    parent.sortDirty =
      true;
  }

  if (
    "renderDirty" in
      parent
  ) {
    parent.renderDirty =
      true;
  }

  if (
    typeof parent.sortChildren === "function"
  ) {
    parent.sortChildren();
  }
}

/**
 * Validate that a value can be attached as a PIXI display container.
 *
 * @param {object} container - Candidate container.
 */
function validateDisplayContainer(
  container
) {
  if (
    !container ||
    typeof container !== "object" ||
    typeof container.addChild !== "function" ||
    typeof container.destroy !== "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A valid PIXI.Container is required.`
    );
  }
}

/**
 * Validate a spritesheet frame rectangle.
 *
 * @param {object} rectangle - Candidate frame rectangle.
 */
function validateFrameRectangle(
  rectangle
) {
  if (
    !rectangle ||
    typeof rectangle !== "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A frame rectangle is required.`
    );
  }

  const values = [
    rectangle.x,
    rectangle.y,
    rectangle.width,
    rectangle.height
  ];

  if (
    !values.every(
      Number.isFinite
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Frame rectangle values must be finite numbers.`
    );
  }

  if (
    rectangle.x <
      0 ||
    rectangle.y <
      0 ||
    rectangle.width <=
      0 ||
    rectangle.height <=
      0
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Frame rectangle dimensions are invalid.`
    );
  }
}

/**
 * Return the global PIXI namespace or throw a clear development error.
 *
 * @returns {object} Global PIXI namespace.
 */
function requirePixi() {
  const pixi =
    globalThis.PIXI;

  if (
    !pixi?.Texture ||
    !pixi?.Rectangle
  ) {
    throw new Error(
      `${MODULE_TITLE} | The PIXI rendering API is unavailable.`
    );
  }

  return pixi;
}

/**
 * Resolve the active PIXI major version.
 *
 * @param {object} pixi - Global PIXI namespace.
 * @returns {number} Major version, or zero when it cannot be determined.
 */
function getPixiMajorVersion(
  pixi
) {
  const versionText =
    String(
      pixi?.VERSION ??
      ""
    );

  const majorVersion =
    Number.parseInt(
      versionText.split(
        "."
      )[0],
      10
    );

  return Number.isInteger(
    majorVersion
  )
    ? majorVersion
    : 0;
}
