// scripts/debug/debugOverlayCanvas.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  DEBUG_OVERLAY_SORT_LAYER
} from "./debugOverlayConstants.js";
/**
 * Attach the overlay to the current world-space canvas parent.
 *
 * @param {object} container - Overlay container.
 */
export function attachDebugOverlayContainer(
  container
) {
  const parent =
    resolveDebugOverlayParent();

  if (!parent) {
    throw new Error(
      `${MODULE_ID} | Cannot attach debug overlay because the canvas parent is unavailable.`
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      parent,
      "sortableChildren"
    )
  ) {
    parent.sortableChildren =
      true;
  }

  parent.addChild(
    container
  );

  raiseDebugOverlayContainer(
    container
  );

  markDisplayObjectForRender(
    parent
  );
}

/**
 * Detach the overlay from its current parent.
 *
 * @param {object} container - Overlay container.
 */
export function detachDebugOverlayContainer(
  container
) {
  if (
    container?.parent &&
    typeof container.parent.removeChild ===
      "function"
  ) {
    const parent =
      container.parent;

    parent.removeChild(
      container
    );

    markDisplayObjectForRender(
      parent
    );
  }
}

/**
 * Resolve the world-space canvas parent for the overlay.
 *
 * @returns {object|null} PIXI parent or null.
 */
export function resolveDebugOverlayParent() {
  const candidates = [
    globalThis.canvas?.stage,
    globalThis.canvas?.app?.stage,
    globalThis.canvas?.interface,
    globalThis.canvas?.controls,
    globalThis.canvas?.effects,
    globalThis.canvas?.primary
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate.addChild ===
        "function"
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Keep the debug overlay above Foundry canvas layers.
 *
 * @param {object|null} container - Debug overlay container.
 */
export function raiseDebugOverlayContainer(
  container
) {
  const parent =
    container?.parent ??
    null;

  if (!parent) {
    return;
  }

  container.zIndex =
    DEBUG_OVERLAY_SORT_LAYER;

  container.sort =
    DEBUG_OVERLAY_SORT_LAYER;

  container.elevation =
    DEBUG_OVERLAY_SORT_LAYER;

  if (
    Object.prototype.hasOwnProperty.call(
      parent,
      "sortableChildren"
    )
  ) {
    parent.sortableChildren =
      true;
  }

  if (
    Array.isArray(
      parent.children
    ) &&
    typeof parent.setChildIndex ===
      "function"
  ) {
    try {
      parent.setChildIndex(
        container,
        Math.max(
          0,
          parent.children.length -
            1
        )
      );
    } catch {
      // Sorting by zIndex will still place the overlay above normal canvas layers.
    }
  }
}

/**
 * Mark one PIXI display object or parent for redraw/sorting.
 *
 * @param {object|null} displayObject - PIXI display object.
 */
export function markDisplayObjectForRender(
  displayObject
) {
  if (!displayObject) {
    return;
  }

  if (
    Object.prototype.hasOwnProperty.call(
      displayObject,
      "sortDirty"
    )
  ) {
    displayObject.sortDirty =
      true;
  }

  if (
    typeof displayObject.sortChildren ===
      "function"
  ) {
    displayObject.sortChildren();
  }

  const renderer =
    globalThis.canvas?.app?.renderer;

  if (
    renderer &&
    typeof renderer.render ===
      "function" &&
    globalThis.canvas?.stage
  ) {
    try {
      renderer.render(
        globalThis.canvas.stage
      );
    } catch {
      // Foundry will render on the next frame if an immediate render is unsafe.
    }
  }
}

/**
 * Determine whether the current user is a GM.
 *
 * @returns {boolean} True for GMs.
 */
export function isCurrentUserGM() {
  return globalThis.game?.user?.isGM ===
    true;
}

/**
 * Determine whether the canvas is ready enough for debug drawing.
 *
 * @returns {boolean} True when canvas and Scene are available.
 */
export function isCanvasReady() {
  return Boolean(
    globalThis.canvas?.ready &&
    globalThis.canvas?.scene &&
    globalThis.canvas?.app
  );
}

/**
 * Resolve the global PIXI namespace.
 *
 * @returns {object|null} PIXI namespace or null.
 */
export function resolvePixiNamespace() {
  return globalThis.PIXI ??
    null;
}

/**
 * Resolve the global PIXI namespace or throw a clear error.
 *
 * @returns {object} PIXI namespace.
 */
export function requirePixi() {
  const pixi =
    resolvePixiNamespace();

  if (!pixi) {
    throw new Error(
      `${MODULE_ID} | PIXI is not available for the debug overlay.`
    );
  }

  return pixi;
}
