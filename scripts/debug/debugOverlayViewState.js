// scripts/debug/debugOverlayViewState.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  DEBUG_OVERLAY_CONTAINER_NAME,
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_RUNTIME_KEY,
  DEBUG_OVERLAY_SORT_LAYER
} from "./debugOverlayConstants.js";

import {
  requirePixi
} from "./debugOverlayCanvas.js";
/**
 * Resolve or create the runtime's local debug overlay state.
 *
 * The state stored here is local display/debug state. It is not part of the
 * simulation model and must never be broadcast or persisted.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Mutable local debug state.
 */
export function getOrCreateDebugOverlayState(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A runtime object is required for the debug overlay.`
    );
  }

  if (
    !runtime[DEBUG_OVERLAY_RUNTIME_KEY] ||
    typeof runtime[DEBUG_OVERLAY_RUNTIME_KEY] !==
      "object"
  ) {
    runtime[DEBUG_OVERLAY_RUNTIME_KEY] = {
      enabled:
        false,

      container:
        null,

      layers:
        Object.create(
          null
        ),

      lastDrawnRevision:
        null
    };
  }

  const state =
    runtime[DEBUG_OVERLAY_RUNTIME_KEY];

  if (
    !state.layers ||
    typeof state.layers !==
      "object"
  ) {
    state.layers =
      Object.create(
        null
      );
  }

  return state;
}

/**
 * Configure the overlay container so it is visible but completely inert.
 *
 * @param {object} container - PIXI.Container owned by the debug overlay.
 */
export function configureDebugOverlayContainer(
  container
) {
  container.name =
    DEBUG_OVERLAY_CONTAINER_NAME;

  container.label =
    DEBUG_OVERLAY_CONTAINER_NAME;

  container.eventMode =
    "none";

  container.interactive =
    false;

  container.interactiveChildren =
    false;

  container.sortableChildren =
    true;

  container.zIndex =
    DEBUG_OVERLAY_SORT_LAYER;

  container.sort =
    DEBUG_OVERLAY_SORT_LAYER;

  container.elevation =
    DEBUG_OVERLAY_SORT_LAYER;

  container.renderable =
    true;

  container.visible =
    true;
}

/**
 * Create the fixed child layers used by the debug overlay.
 *
 * @param {object} container - Overlay container.
 * @param {object} state - Mutable debug state.
 */
export function createDebugOverlayLayers(
  container,
  state
) {
  const pixi =
    requirePixi();

  state.layers =
    Object.create(
      null
    );

  for (
    const layerName of
    Object.values(
      DEBUG_OVERLAY_LAYER_NAMES
    )
  ) {
    const layer =
      layerName ===
        DEBUG_OVERLAY_LAYER_NAMES.LABELS
        ? new pixi.Container()
        : new pixi.Graphics();

    layer.name =
      `${DEBUG_OVERLAY_CONTAINER_NAME}-${layerName}`;

    layer.label =
      `${DEBUG_OVERLAY_CONTAINER_NAME}-${layerName}`;

    layer.eventMode =
      "none";

    layer.interactive =
      false;

    layer.interactiveChildren =
      false;

    layer.zIndex =
      resolveDebugLayerZIndex(
        layerName
      );

    state.layers[layerName] =
      layer;

    container.addChild(
      layer
    );
  }
}

/**
 * Resolve the draw order for one debug overlay layer.
 *
 * Keeping layer ordering explicit makes the overlay easier to extend later
 * without accidentally hiding labels behind geometry or future resource nodes.
 *
 * @param {string} layerName - Debug overlay layer name.
 * @returns {number} Layer z-index.
 */
function resolveDebugLayerZIndex(
  layerName
) {
  switch (
    layerName
  ) {
    case DEBUG_OVERLAY_LAYER_NAMES.IGNORED_WALLS:
      return 10;

    case DEBUG_OVERLAY_LAYER_NAMES.TRAILS:
      return 20;

    case DEBUG_OVERLAY_LAYER_NAMES.TRAIL_INFLUENCES:
      return 25;

    case DEBUG_OVERLAY_LAYER_NAMES.BLOCKING_WALLS:
      return 30;

    case DEBUG_OVERLAY_LAYER_NAMES.WALL_FOLLOW_WALLS:
      return 40;

    case DEBUG_OVERLAY_LAYER_NAMES.RESOURCE_NODES:
      return 60;

    case DEBUG_OVERLAY_LAYER_NAMES.TOKEN_MOVEMENT:
      return 70;

    case DEBUG_OVERLAY_LAYER_NAMES.LABELS:
      return 100;

    default:
      return 0;
  }
}

/**
 * Remove all drawn geometry and text from every overlay layer.
 *
 * @param {object} state - Mutable debug state.
 */
export function clearDebugOverlayLayers(
  state
) {
  for (
    const layer of
    Object.values(
      state.layers ??
      {}
    )
  ) {
    if (!layer) {
      continue;
    }

    if (
      typeof layer.clear ===
        "function"
    ) {
      layer.clear();

      continue;
    }

    if (
      Array.isArray(
        layer.children
      )
    ) {
      while (
        layer.children.length >
        0
      ) {
        const child =
          layer.removeChildAt(
            0
          );

        child?.destroy?.({
          children:
            true
        });
      }
    }
  }
}
