// Purpose: Reconcile, adopt, repair and destroy transient overlay containers and layers.

import {
  resolveDebugOverlayParent,
  detachDebugOverlayContainer,
  attachDebugOverlayContainer,
  raiseDebugOverlayContainer
} from "./debugOverlayCanvas.js";

import {
  configureDebugOverlayContainer,
  createDebugOverlayLayers
} from "./debugOverlayViewState.js";

import {
  DEBUG_OVERLAY_CONTAINER_NAME,
  DEBUG_OVERLAY_LAYER_NAMES
} from "./debugOverlayConstants.js";

/**
 * Reconcile runtime state with any existing canvas overlay container.
 *
 * @param {object} state - Mutable debug overlay state.
 * @returns {object|null} Reusable live container or null.
 */
export function reconcileDebugOverlayContainer(
  state
) {
  const parent =
    resolveDebugOverlayParent();

  if (!parent) {
    return null;
  }

  const attachedContainers =
    findAttachedDebugOverlayContainers(
      parent
    );

  const preferredContainer =
    resolvePreferredDebugOverlayContainer({
      state,
      parent,
      attachedContainers
    });

  destroyDuplicateDebugOverlayContainers({
    attachedContainers,
    preferredContainer
  });

  if (!preferredContainer) {
    state.container =
      null;

    state.layers =
      Object.create(
        null
      );

    state.lastDrawnRevision =
      null;

    return null;
  }

  configureDebugOverlayContainer(
    preferredContainer
  );

  if (
    preferredContainer.parent !==
      parent
  ) {
    detachDebugOverlayContainer(
      preferredContainer
    );

    attachDebugOverlayContainer(
      preferredContainer
    );
  }

  state.container =
    preferredContainer;

  ensureDebugOverlayLayerState({
    container:
      preferredContainer,
    state
  });

  raiseDebugOverlayContainer(
    preferredContainer
  );

  return preferredContainer;
}

/**
 * Pick the live overlay container to keep.
 *
 * @param {object} options - Container resolution options.
 * @returns {object|null} Preferred container or null.
 */
function resolvePreferredDebugOverlayContainer({
  state,
  parent,
  attachedContainers
}) {
  if (
    isUsableDebugOverlayContainer(
      state?.container
    )
  ) {
    return state.container;
  }

  const attachedLiveContainers =
    attachedContainers.filter(
      isUsableDebugOverlayContainer
    );

  if (
    attachedLiveContainers.length >
      0
  ) {
    return attachedLiveContainers[
      attachedLiveContainers.length -
        1
    ];
  }

  if (
    parent &&
    state?.container
  ) {
    state.container =
      null;
  }

  return null;
}

/**
 * Destroy every attached overlay except the preferred live container.
 *
 * @param {object} options - Cleanup options.
 */
function destroyDuplicateDebugOverlayContainers({
  attachedContainers,
  preferredContainer
}) {
  for (
    const container of
    attachedContainers
  ) {
    if (
      container ===
        preferredContainer
    ) {
      continue;
    }

    destroyDebugOverlayContainer(
      container
    );
  }
}

/**
 * Resolve all live overlay containers that should be destroyed.
 *
 * @param {object|null} primaryContainer - Runtime-owned container.
 * @returns {object[]} Containers to destroy.
 */
export function resolveDebugOverlayContainersForDestroy(
  primaryContainer
) {
  const containers = [];
  const seen =
    new Set();

  for (
    const container of
    [
      primaryContainer,
      ...findAttachedDebugOverlayContainers(
        resolveDebugOverlayParent()
      )
    ]
  ) {
    if (
      !isUsableDebugOverlayContainer(
        container
      ) ||
      seen.has(
        container
      )
    ) {
      continue;
    }

    seen.add(
      container
    );

    containers.push(
      container
    );
  }

  return containers;
}

/**
 * Find overlay containers attached to one canvas parent.
 *
 * @param {object|null} parent - Canvas parent.
 * @returns {object[]} Attached overlay containers.
 */
function findAttachedDebugOverlayContainers(
  parent
) {
  if (
    !parent ||
    !Array.isArray(
      parent.children
    )
  ) {
    return [];
  }

  return parent.children.filter(
    isDebugOverlayContainer
  );
}

/**
 * Determine whether one display object is a debug overlay container.
 *
 * @param {object|null} container - Candidate display object.
 * @returns {boolean} True when it has the overlay identity.
 */
function isDebugOverlayContainer(
  container
) {
  return Boolean(
    container &&
    typeof container ===
      "object" &&
    (
      container.name ===
        DEBUG_OVERLAY_CONTAINER_NAME ||
      container.label ===
        DEBUG_OVERLAY_CONTAINER_NAME
    )
  );
}

/**
 * Determine whether one overlay container can be reused or destroyed.
 *
 * @param {object|null} container - Candidate display object.
 * @returns {boolean} True when the container is live.
 */
function isUsableDebugOverlayContainer(
  container
) {
  return isDebugOverlayContainer(
    container
  ) &&
    container.destroyed !==
      true;
}

/**
 * Ensure state.layers matches the kept overlay container.
 *
 * @param {object} options - Layer repair options.
 */
function ensureDebugOverlayLayerState({
  container,
  state
}) {
  if (
    hasCompleteDebugOverlayLayerState({
      container,
      state
    })
  ) {
    return;
  }

  const adoptedLayers =
    adoptDebugOverlayLayers(
      container
    );

  if (
    hasAllDebugOverlayLayers(
      adoptedLayers
    )
  ) {
    state.layers =
      adoptedLayers;

    return;
  }

  destroyDebugOverlayContainerChildren(
    container
  );

  createDebugOverlayLayers(
    container,
    state
  );
}

/**
 * Determine whether the current layer map is complete and attached.
 *
 * @param {object} options - Layer state options.
 * @returns {boolean} True when no repair is needed.
 */
function hasCompleteDebugOverlayLayerState({
  container,
  state
}) {
  if (
    !state?.layers ||
    typeof state.layers !==
      "object"
  ) {
    return false;
  }

  return Object.values(
    DEBUG_OVERLAY_LAYER_NAMES
  ).every(
    (
      layerName
    ) => {
      const layer =
        state.layers[layerName];

      return layer &&
        layer.destroyed !==
          true &&
        layer.parent ===
          container &&
        isDebugOverlayLayer(
          layer,
          layerName
        );
    }
  );
}

/**
 * Adopt existing child layers from a reused overlay container.
 *
 * @param {object} container - Overlay container.
 * @returns {object} Layer map.
 */
function adoptDebugOverlayLayers(
  container
) {
  const layers =
    Object.create(
      null
    );

  if (
    !Array.isArray(
      container?.children
    )
  ) {
    return layers;
  }

  for (
    const child of
    container.children
  ) {
    const layerName =
      resolveDebugOverlayLayerName(
        child
      );

    if (
      !layerName ||
      layers[layerName] ||
      child?.destroyed ===
        true
    ) {
      continue;
    }

    layers[layerName] =
      child;
  }

  return layers;
}

/**
 * Determine whether one layer map has every expected layer.
 *
 * @param {object} layers - Candidate layer map.
 * @returns {boolean} True when complete.
 */
function hasAllDebugOverlayLayers(
  layers
) {
  return Object.values(
    DEBUG_OVERLAY_LAYER_NAMES
  ).every(
    (
      layerName
    ) =>
      Boolean(
        layers?.[layerName]
      )
  );
}

/**
 * Resolve one overlay layer name from a display object.
 *
 * @param {object|null} child - Child display object.
 * @returns {string|null} Layer name or null.
 */
function resolveDebugOverlayLayerName(
  child
) {
  for (
    const layerName of
    Object.values(
      DEBUG_OVERLAY_LAYER_NAMES
    )
  ) {
    if (
      isDebugOverlayLayer(
        child,
        layerName
      )
    ) {
      return layerName;
    }
  }

  return null;
}

/**
 * Determine whether a display object is the expected overlay layer.
 *
 * @param {object|null} child - Candidate layer.
 * @param {string} layerName - Expected layer name.
 * @returns {boolean} True when the layer identity matches.
 */
function isDebugOverlayLayer(
  child,
  layerName
) {
  const expectedName =
    `${DEBUG_OVERLAY_CONTAINER_NAME}-${layerName}`;

  return Boolean(
    child &&
    (
      child.name ===
        expectedName ||
      child.label ===
        expectedName
    )
  );
}

/**
 * Destroy every child layer/object in one overlay container.
 *
 * @param {object} container - Overlay container.
 */
function destroyDebugOverlayContainerChildren(
  container
) {
  if (
    !Array.isArray(
      container?.children
    )
  ) {
    return;
  }

  while (
    container.children.length >
    0
  ) {
    const child =
      typeof container.removeChildAt ===
        "function"
        ? container.removeChildAt(
            0
          )
        : container.children.shift();

    if (child) {
      child.parent =
        null;

      child.destroy?.({
        children:
          true
      });
    }
  }
}

/**
 * Detach and destroy one overlay container.
 *
 * @param {object|null} container - Overlay container.
 * @returns {boolean} True when a live container was destroyed.
 */
export function destroyDebugOverlayContainer(
  container
) {
  if (
    !isUsableDebugOverlayContainer(
      container
    )
  ) {
    return false;
  }

  detachDebugOverlayContainer(
    container
  );

  container.destroy?.({
    children:
      true
  });

  return true;
}
