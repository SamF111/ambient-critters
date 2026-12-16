// scripts/rendering/renderer/layers/critterContainerLifecycle.js

import {
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  MODULE_ID,
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  resolveCanvasParentForCritterLayer
} from "../../../foundry/foundryCompatibility.js";

import {
  normaliseRendererRenderLayerMode,
  validateRuntime
} from "../support/rendererValidation.js";

/**
 * Create and attach a module-owned critter container for a render layer.
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @param {object} [options={}] - Container options.
 * @param {string} [options.layerMode] - Render-layer mode.
 * @param {object|null} [options.renderPolicy=null] - Resolved render policy.
 * @returns {object} Module-owned PIXI.Container for the requested layer.
 */
export function createCritterContainer(
  runtime,
  options = {}
) {
  validateRuntime(
    runtime
  );

  const layerMode =
    normaliseRendererRenderLayerMode(
      options?.layerMode ??
      options?.renderPolicy?.layerMode ??
      options?.renderPolicy?.renderLayerMode ??
      runtime.renderPolicy?.layerMode ??
      runtime.renderPolicy?.renderLayerMode ??
      DEFAULT_CRITTER_RENDER_LAYER_MODE
    );

  const containers =
    ensureRuntimeRenderContainerStore(
      runtime
    );

  const containerKey =
    resolveContainerKey(
      layerMode,
      options
    );

  const existing =
    containers[containerKey];

  if (
    existing &&
    existing.destroyed !==
      true
  ) {
    attachContainerForLayerMode(
      existing,
      layerMode,
      {
        containerKey,
        populationId:
          resolveContainerPopulationId(
            options
          )
      }
    );

    runtime.renderLayerMode =
      layerMode;

    return existing;
  }

  const pixi =
    requirePixi();

  const container =
    new pixi.Container();

  configureCritterLayerContainer({
    container,
    layerMode,
    containerKey,
    populationId:
      resolveContainerPopulationId(
        options
      )
  });

  try {
    attachContainerForLayerMode(
      container,
      layerMode,
      {
        containerKey,
        populationId:
          resolveContainerPopulationId(
            options
          )
      }
    );
  } catch (error) {
    container.parent?.removeChild?.(container);
    container.destroy?.({children: false, texture: false, baseTexture: false, textureSource: false});
    throw error;
  }

  containers[containerKey] =
    container;

  runtime.renderLayerMode =
    layerMode;

  return container;
}

/**
 * Return a cached module-owned container without creating one.
 *
 * @param {object} runtime - Runtime owner.
 * @param {string} layerMode - Render-layer mode.
 * @returns {object|null} Cached live container or null.
 */
export function getCritterContainerForLayerMode(
  runtime,
  layerMode
) {
  const normalisedLayerMode =
    normaliseRendererRenderLayerMode(
      layerMode
    );

  const containers =
    runtime?.renderLayerContainers;

  const directContainer =
    containers?.[
      normalisedLayerMode
    ] ??
    null;

  if (
    directContainer &&
    directContainer.destroyed !==
      true
  ) {
    return directContainer;
  }

  if (
    !containers ||
    typeof containers !==
      "object"
  ) {
    return null;
  }

  for (
    const container of
    Object.values(
      containers
    )
  ) {
    if (
      container &&
      container.destroyed !==
        true &&
      container.ambientCrittersLayerMode ===
        normalisedLayerMode
    ) {
      return container;
    }
  }

  return null;
}

/**
 * Disable pointer interaction for one PIXI display object.
 *
 * Foundry v13 and v14 use different PIXI generations. Properties are assigned
 * only when available.
 *
 * @param {object} displayObject - PIXI display object.
 */
export function configureNonInteractiveDisplayObject(
  displayObject
) {
  if (
    "eventMode" in
    displayObject
  ) {
    displayObject.eventMode =
      "none";
  }

  if (
    "interactive" in
    displayObject
  ) {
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

  if (
    "cursor" in
    displayObject
  ) {
    displayObject.cursor =
      null;
  }
}

/**
 * Ensure the runtime has a plain render-container store.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {object} Mutable container store.
 */
function ensureRuntimeRenderContainerStore(
  runtime
) {
  if (
    !runtime.renderLayerContainers ||
    typeof runtime.renderLayerContainers !==
      "object" ||
    Array.isArray(
      runtime.renderLayerContainers
    )
  ) {
    runtime.renderLayerContainers =
      Object.create(
        null
      );
  }

  delete runtime.container;

  return runtime.renderLayerContainers;
}

/**
 * Resolve the shared ordering metadata for one critter render layer.
 *
 * Species-owned display effects which must live in another Canvas Group can
 * reuse these values so their under/above-token policy remains consistent with
 * the body sprite container.
 *
 * @param {string} layerMode - Candidate render-layer mode.
 * @returns {Readonly<object>} Normalised ordering metadata.
 */
export function resolveCritterLayerContainerSortMetadata(
  layerMode
) {
  const normalisedLayerMode =
    normaliseRendererRenderLayerMode(
      layerMode ??
      DEFAULT_CRITTER_RENDER_LAYER_MODE
    );

  return Object.freeze({
    layerMode:
      normalisedLayerMode,

    elevation:
      resolveContainerElevation(
        normalisedLayerMode
      ),

    sortLayer:
      resolveContainerSortLayer(
        normalisedLayerMode
      ),

    sort:
      resolveContainerSort(
        normalisedLayerMode
      ),

    zIndex:
      resolveContainerZIndex(
        normalisedLayerMode
      )
  });
}

/**
 * Configure one module container for a render layer.
 *
 * @param {object} options - Container values.
 */
function configureCritterLayerContainer({
  container,
  layerMode,
  containerKey = layerMode,
  populationId = null
}) {
  configureNonInteractiveDisplayObject(
    container
  );

  const ordering =
    resolveCritterLayerContainerSortMetadata(
      layerMode
    );

  const containerLabel =
    `${MODULE_ID}.critters.${containerKey}`;

  container.name =
    containerLabel;

  container.ambientCrittersLayerMode =
    ordering.layerMode;

  container.ambientCrittersContainerKey =
    containerKey;

  container.ambientCrittersPopulationId =
    populationId;

  if (
    "label" in
    container
  ) {
    container.label =
      containerLabel;
  }

  container.interactiveChildren =
    false;

  container.sortableChildren =
    true;

  container.elevation =
    ordering.elevation;

  container.sortLayer =
    ordering.sortLayer;

  container.sort =
    ordering.sort;

  container.zIndex =
    ordering.zIndex;
}


/**
 * Resolve the stable render-container key for one population and layer.
 *
 * Foundry/Levels sorting can read elevation from the parent display object.
 * Multi-population scenes may have floor crawlers on different elevations but
 * the same render layer. A single layer-owned container would therefore be
 * re-stamped to the last population elevation and could hide higher-level
 * critters beneath same-level tiles. The key includes the population id when
 * available so each elevation-scoped population owns a correctly stamped
 * container. Population-scoped callers provide a population id so multiple
 * populations on the same render layer do not share display-object state.
 *
 * @param {string} layerMode - Render-layer mode.
 * @param {object} [options={}] - Container creation options.
 * @returns {string} Stable container key.
 */
function resolveContainerKey(
  layerMode,
  options = {}
) {
  const populationId =
    resolveContainerPopulationId(
      options
    );

  return populationId
    ? `${layerMode}:${populationId}`
    : layerMode;
}

/**
 * Resolve an optional population id from container options.
 *
 * @param {object} [options={}] - Container creation options.
 * @returns {string|null} Population identifier or null.
 */
function resolveContainerPopulationId(
  options = {}
) {
  return (
    normaliseOptionalContainerIdentifier(
      options?.populationId
    ) ??
    normaliseOptionalContainerIdentifier(
      options?.populationEntryId
    ) ??
    normaliseOptionalContainerIdentifier(
      options?.population?.id
    ) ??
    normaliseOptionalContainerIdentifier(
      options?.population?.populationId
    ) ??
    normaliseOptionalContainerIdentifier(
      options?.renderPolicy?.populationId
    ) ??
    normaliseOptionalContainerIdentifier(
      options?.renderPolicy?.populationEntryId
    )
  );
}

/**
 * Normalise an optional render-container identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalContainerIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

/**
 * Attach one container to the canvas parent for its render layer.
 *
 * @param {object} container - PIXI container.
 * @param {string} layerMode - Render-layer mode.
 * @returns {object} Parent container.
 */
function attachContainerForLayerMode(
  container,
  layerMode,
  options = {}
) {
  const parent =
    resolveCanvasParentForCritterLayer(
      layerMode
    );

  if (!parent) {
    throw new Error(
      `${MODULE_TITLE} | The canvas parent for Ambient Critters render layer "${layerMode}" is unavailable.`
    );
  }

  configureCritterLayerContainer({
    container,
    layerMode,
    containerKey:
      options?.containerKey ??
      layerMode,
    populationId:
      options?.populationId ??
      null
  });

  if (
    container.parent !==
      parent
  ) {
    if (
      container.parent &&
      typeof container.parent.removeChild ===
        "function"
    ) {
      container.parent.removeChild(
        container
      );
    }

    parent.addChild(
      container
    );
  }

  markParentForSorting(
    parent
  );

  return parent;
}

/** @param {string} layerMode - Layer mode. @returns {number} Elevation. */
function resolveContainerElevation(
  layerMode
) {
  switch (layerMode) {
    case "under-tiles":
      return -100;
    case "above-tiles":
      return -50;
    case "above-tokens":
      return 50;
    case "effects":
      return 100;
    case "under-tokens":
    default:
      return 0;
  }
}

/** @param {string} layerMode - Layer mode. @returns {number} Sort layer. */
function resolveContainerSortLayer(
  layerMode
) {
  switch (layerMode) {
    case "under-tiles":
      return 500;
    case "above-tiles":
      return 625;
    case "above-tokens":
      return 750;
    case "effects":
      return 900;
    case "under-tokens":
    default:
      return 650;
  }
}

/** @param {string} layerMode - Layer mode. @returns {number} Sort value. */
function resolveContainerSort(
  layerMode
) {
  switch (layerMode) {
    case "under-tiles":
      return -1000;
    case "above-tiles":
      return -250;
    case "above-tokens":
      return 250;
    case "effects":
      return 1000;
    case "under-tokens":
    default:
      return 0;
  }
}

/** @param {string} layerMode - Layer mode. @returns {number} z-index. */
function resolveContainerZIndex(
  layerMode
) {
  switch (layerMode) {
    case "under-tiles":
      return -1000;
    case "above-tiles":
      return -100;
    case "above-tokens":
      return 100;
    case "effects":
      return 1000;
    case "under-tokens":
    default:
      return 0;
  }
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

  if (
    "renderDirty" in
    parent
  ) {
    parent.renderDirty =
      true;
  }

  if (
    typeof parent.sortChildren ===
      "function"
  ) {
    parent.sortChildren();
  }
}

/**
 * Return the global PIXI namespace.
 *
 * @returns {object} Global PIXI namespace.
 */
function requirePixi() {
  const pixi =
    globalThis.PIXI;

  if (
    !pixi ||
    typeof pixi.Container !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | PIXI.Container is unavailable.`
    );
  }

  return pixi;
}
