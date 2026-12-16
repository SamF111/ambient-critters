// Purpose: Coordinate the local GM-only debug overlay lifecycle and drawing.

import {
  getOrCreateDebugOverlayState,
  configureDebugOverlayContainer,
  createDebugOverlayLayers,
  clearDebugOverlayLayers
} from "./debugOverlayViewState.js";

import {
  reconcileDebugOverlayContainer,
  resolveDebugOverlayContainersForDestroy,
  destroyDebugOverlayContainer
} from "./debugOverlayContainers.js";

import {
  requirePixi,
  attachDebugOverlayContainer,
  raiseDebugOverlayContainer,
  markDisplayObjectForRender,
  isCurrentUserGM,
  isCanvasReady,
  resolveDebugOverlayParent,
  resolvePixiNamespace
} from "./debugOverlayCanvas.js";

import {
  resolveDebugOverlayRevision,
  createDebugOverlaySnapshot
} from "./debugOverlaySnapshot.js";

import {
  drawTrails,
  drawTrailInfluences
} from "./debugOverlayTrailRenderer.js";

import {
  drawResourceNodes
} from "./debugOverlayEcologyRenderer.js";

import {
  drawTokenMovementSegments
} from "./debugOverlayTokenMovementRenderer.js";

import {
  drawDebugOverlayLegend
} from "./debugOverlayLegendRenderer.js";

import {
  resolveSegmentNormal,
  normaliseSegmentSnapshot
} from "./debugOverlayValueUtils.js";

import {
  addWorldTextLabel,
  drawLine,
  drawDashedLine
} from "./debugOverlayDrawingPrimitives.js";

import {
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_STYLES,
  DEBUG_OVERLAY_LABEL_OFFSETS
} from "./debugOverlayConstants.js";

import {
  createDebugOverlaySummaryLabel
} from "./debugOverlaySummaryLabel.js";

/**
 * Create the local GM-only debug overlay for the active canvas.
 *
 * The overlay is intentionally local to this browser/client. It does not write
 * Scene flags, Wall flags, settings, sockets, Drawings, Tiles, Regions, or any
 * Foundry document. All drawing is performed through transient PIXI display
 * objects attached to the world-space canvas parent.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Created PIXI container or null when unavailable.
 */
export function createDebugOverlay(
  runtime
) {
  const state =
    getOrCreateDebugOverlayState(
      runtime
    );

  state.enabled =
    true;

  if (
    !isDebugOverlayRenderable()
  ) {
    return null;
  }

  if (
    state.container &&
    !state.container.destroyed
  ) {
    reconcileDebugOverlayContainer(
      state
    );

    refreshDebugOverlay(
      runtime,
      {
        force:
          true
      }
    );

    return state.container;
  }

  const existingContainer =
    reconcileDebugOverlayContainer(
      state
    );

  if (existingContainer) {
    refreshDebugOverlay(
      runtime,
      {
        force:
          true
      }
    );

    return existingContainer;
  }

  const pixi =
    requirePixi();

  const container =
    new pixi.Container();

  configureDebugOverlayContainer(
    container
  );

  createDebugOverlayLayers(
    container,
    state
  );

  attachDebugOverlayContainer(
    container
  );

  state.container =
    container;

  state.lastDrawnRevision =
    null;

  refreshDebugOverlay(
    runtime,
    {
      force:
        true
    }
  );

  return container;
}

/**
 * Destroy the local debug overlay and every PIXI object it owns.
 *
 * The default behaviour also disables the local debug state. Lifecycle callers
 * that only need to tear down canvas objects may pass preserveEnabled so the
 * next canvasReady refresh can recreate the overlay without requiring the GM to
 * press the toolbar button again.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} [options={}] - Destruction options.
 * @param {boolean} [options.preserveEnabled=false] - Preserve enabled flag.
 * @returns {boolean} True when an overlay container was destroyed.
 */
export function destroyDebugOverlay(
  runtime,
  options = {}
) {
  const state =
    getOrCreateDebugOverlayState(
      runtime
    );

  const preserveEnabled =
    options?.preserveEnabled ===
      true;

  const container =
    state.container;

  const liveContainers =
    resolveDebugOverlayContainersForDestroy(
      container
    );

  state.container =
    null;

  state.layers =
    Object.create(
      null
    );

  state.lastDrawnRevision =
    null;

  if (
    !preserveEnabled
  ) {
    state.enabled =
      false;
  }

  let destroyed =
    false;

  for (
    const liveContainer of
    liveContainers
  ) {
    destroyed =
      destroyDebugOverlayContainer(
        liveContainer
      ) ||
      destroyed;
  }

  return destroyed;
}

/**
 * Refresh the local debug overlay from runtime-owned diagnostic state.
 *
 * Redrawing is skipped when the overlay is disabled, when this user is not a
 * GM, when the canvas cannot host PIXI debug graphics, or when the runtime
 * debug revision has not changed. Passing force bypasses the revision check.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} [options={}] - Refresh options.
 * @param {boolean} [options.force=false] - Force redraw.
 * @returns {boolean} True when the overlay was redrawn.
 */
export function refreshDebugOverlay(
  runtime,
  options = {}
) {
  const state =
    getOrCreateDebugOverlayState(
      runtime
    );

  if (
    state.enabled !==
      true
  ) {
    return false;
  }

  if (
    !isDebugOverlayRenderable()
  ) {
    return false;
  }

  if (
    !state.container ||
    state.container.destroyed
  ) {
    const existingContainer =
      reconcileDebugOverlayContainer(
        state
      );

    if (existingContainer) {
      return refreshDebugOverlay(
        runtime,
        {
          force:
            true
        }
      );
    }

    createDebugOverlay(
      runtime
    );

    return true;
  }

  const revision =
    resolveDebugOverlayRevision(
      runtime
    );

  if (
    options?.force !==
      true &&
    state.lastDrawnRevision ===
      revision
  ) {
    return false;
  }

  clearDebugOverlayLayers(
    state
  );

  const snapshot =
    createDebugOverlaySnapshot(
      runtime
    );

  drawIgnoredWalls(
    state,
    snapshot.ignoredWallSegments
  );

  drawBlockingWalls(
    state,
    snapshot.blockingWallSegments
  );

  drawWallFollowWalls(
    state,
    snapshot.wallFollowWallSegments
  );

  drawTrails(
    state,
    snapshot.trails
  );

  drawTrailInfluences(
    state,
    snapshot.trailInfluences
  );

  drawResourceNodes(
    state,
    snapshot.resourceNodes
  );

  drawTokenMovementSegments(
    state,
    snapshot.tokenMovementContext
  );

  drawSummaryLabel(
    state,
    snapshot
  );

  drawDebugOverlayLegend(
    state,
    snapshot
  );

  state.lastDrawnRevision =
    revision;

  raiseDebugOverlayContainer(
    state.container
  );

  markDisplayObjectForRender(
    state.container
  );

  return true;
}

/**
 * Determine whether the current client can draw the debug overlay.
 *
 * This function is deliberately strict: only an active GM on a ready canvas with
 * a usable PIXI namespace and world-space parent may render the overlay.
 *
 * @returns {boolean} True when the overlay can be rendered.
 */
export function isDebugOverlayRenderable() {
  return (
    isCurrentUserGM() &&
    isCanvasReady() &&
    Boolean(
      resolveDebugOverlayParent()
    ) &&
    Boolean(
      resolvePixiNamespace()
    )
  );
}

/**
 * Add a label near the midpoint of one normalised wall segment.
 *
 * The label is offset along the wall normal so text does not sit directly on
 * top of the diagnostic line.
 *
 * The offset helper is also deliberately generic so future ecology debug
 * labels can use the same placement rule for resource walls, nests, food
 * trails, hazard boundaries, and other critter-type diagnostics.
 *
 * @param {object} state - Mutable debug state.
 * @param {object} segment - Normalised wall segment.
 * @param {string} label - Label text.
 * @param {number} normalOffsetPx - Offset along wall normal in pixels.
 */
function addOffsetSegmentTextLabel(
  state,
  segment,
  label,
  normalOffsetPx
) {
  const midpointX =
    (
      segment.x1 +
      segment.x2
    ) /
      2;

  const midpointY =
    (
      segment.y1 +
      segment.y2
    ) /
      2;

  const normal =
    resolveSegmentNormal(
      segment
    );

  const offset =
    Number.isFinite(
      Number(
        normalOffsetPx
      )
    )
      ? Number(
          normalOffsetPx
        )
      : 0;

  addWorldTextLabel(
    state,
    label,
    midpointX +
      (
        normal?.x ??
        0
      ) *
        offset,
    midpointY +
      (
        normal?.y ??
        0
      ) *
        offset,
    {
      background:
        true,
      anchor:
        "centre"
    }
  );
}

/**
 * Draw blocking wall segments.
 *
 * @param {object} state - Mutable debug state.
 * @param {readonly object[]} wallSegments - Blocking wall segments.
 */
function drawBlockingWalls(
  state,
  wallSegments
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.BLOCKING_WALLS];

  if (
    !graphics ||
    !Array.isArray(
      wallSegments
    )
  ) {
    return;
  }

  for (
    const segment of
    wallSegments
  ) {
    const wallSegment =
      normaliseSegmentSnapshot(
        segment
      );

    if (!wallSegment) {
      continue;
    }

    drawLine(
      graphics,
      wallSegment.x1,
      wallSegment.y1,
      wallSegment.x2,
      wallSegment.y2,
      DEBUG_OVERLAY_STYLES.BLOCKING_WALL_LINE
    );

    if (
      segment?.wallFollowingAllowed !==
        true
    ) {
      addOffsetSegmentTextLabel(
        state,
        wallSegment,
        "Blocking Wall",
        DEBUG_OVERLAY_LABEL_OFFSETS.BLOCKING_WALL
      );
    }
  }
}

/**
 * Draw wall-follow-capable wall segments.
 *
 * @param {object} state - Mutable debug state.
 * @param {readonly object[]} wallSegments - Wall-follow-capable wall segments.
 */
function drawWallFollowWalls(
  state,
  wallSegments
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.WALL_FOLLOW_WALLS];

  if (
    !graphics ||
    !Array.isArray(
      wallSegments
    )
  ) {
    return;
  }

  for (
    const segment of
    wallSegments
  ) {
    const wallSegment =
      normaliseSegmentSnapshot(
        segment
      );

    if (!wallSegment) {
      continue;
    }

    drawLine(
      graphics,
      wallSegment.x1,
      wallSegment.y1,
      wallSegment.x2,
      wallSegment.y2,
      DEBUG_OVERLAY_STYLES.WALL_FOLLOW_LINE
    );

    addOffsetSegmentTextLabel(
      state,
      wallSegment,
      "Blocking Wall + Follow",
      DEBUG_OVERLAY_LABEL_OFFSETS.WALL_FOLLOW
    );
  }
}

/**
 * Draw ignored or pass-through wall segments with dashed lines.
 *
 * @param {object} state - Mutable debug state.
 * @param {readonly object[]} wallSegments - Ignored/pass-through walls.
 */
function drawIgnoredWalls(
  state,
  wallSegments
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.IGNORED_WALLS];

  if (
    !graphics ||
    !Array.isArray(
      wallSegments
    )
  ) {
    return;
  }

  for (
    const segment of
    wallSegments
  ) {
    const wallSegment =
      normaliseSegmentSnapshot(
        segment
      );

    if (!wallSegment) {
      continue;
    }

    drawDashedLine(
      graphics,
      wallSegment.x1,
      wallSegment.y1,
      wallSegment.x2,
      wallSegment.y2,
      DEBUG_OVERLAY_STYLES.IGNORED_WALL_LINE
    );

    addOffsetSegmentTextLabel(
      state,
      wallSegment,
      "Ignored Wall",
      DEBUG_OVERLAY_LABEL_OFFSETS.IGNORED_WALL
    );
  }
}

/**
 * Draw a compact summary label near the top-left of the active Scene.
 *
 * @param {object} state - Mutable debug state.
 * @param {object} snapshot - Debug draw snapshot.
 */
function drawSummaryLabel(
  state,
  snapshot
) {
  const position =
    resolveSceneLabelPosition();

  addWorldTextLabel(
    state,
    createDebugOverlaySummaryLabel(
      snapshot
    ),
    position.x,
    position.y,
    {
      background:
        true
    }
  );
}

/**
 * Resolve the world-space position used for the summary label.
 *
 * @returns {{x:number,y:number}} Label position.
 */
function resolveSceneLabelPosition() {
  const sceneRect =
    globalThis.canvas?.dimensions?.sceneRect;

  const x =
    Number(
      sceneRect?.x ??
      sceneRect?.left ??
      globalThis.canvas?.dimensions?.sceneX ??
      0
    );

  const y =
    Number(
      sceneRect?.y ??
      sceneRect?.top ??
      globalThis.canvas?.dimensions?.sceneY ??
      0
    );

  return {
    x:
      (
        Number.isFinite(
          x
        )
          ? x
          : 0
      ) +
      24,

    y:
      (
        Number.isFinite(
          y
        )
          ? y
          : 0
      ) +
      24
  };
}
