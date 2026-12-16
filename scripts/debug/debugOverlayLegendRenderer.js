// scripts/debug/debugOverlayLegendRenderer.js

import {
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_STYLES
} from "./debugOverlayConstants.js";

import {
  requirePixi
} from "./debugOverlayCanvas.js";

import {
  createPixiText,
  drawCircle,
  drawFilledRoundedRectangle,
  drawLine
} from "./debugOverlayDrawingPrimitives.js";

const LEGEND_WIDTH =
  248;

const LEGEND_PADDING =
  8;

const LEGEND_ROW_HEIGHT =
  20;

const LEGEND_SWATCH_X =
  16;

const LEGEND_LABEL_X =
  44;

/**
 * Draw a small visual legend for active debug overlay colors.
 *
 * @param {object} state - Mutable debug state.
 * @param {object} snapshot - Debug draw snapshot.
 */
export function drawDebugOverlayLegend(
  state,
  snapshot
) {
  const layer =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.LABELS];

  if (!layer) {
    return;
  }

  const items =
    createDebugOverlayLegendItems(
      snapshot
    );

  if (
    items.length ===
      0
  ) {
    return;
  }

  const pixi =
    requirePixi();
  const container =
    new pixi.Container();

  container.eventMode =
    "none";

  container.interactive =
    false;

  container.interactiveChildren =
    false;

  const position =
    resolveLegendPosition();
  const height =
    LEGEND_PADDING *
      2 +
    LEGEND_ROW_HEIGHT *
      (
        items.length +
        1
      );

  container.x =
    position.x;

  container.y =
    position.y;

  const background =
    new pixi.Graphics();

  drawFilledRoundedRectangle(
    background,
    0,
    0,
    LEGEND_WIDTH,
    height,
    6,
    DEBUG_OVERLAY_STYLES.LABEL_BACKGROUND.colour,
    DEBUG_OVERLAY_STYLES.LABEL_BACKGROUND.alpha
  );

  container.addChild(
    background
  );

  const title =
    createLegendText(
      "Legend",
      12
    );

  title.x =
    LEGEND_PADDING;

  title.y =
    LEGEND_PADDING -
    2;

  container.addChild(
    title
  );

  const graphics =
    new pixi.Graphics();

  container.addChild(
    graphics
  );

  for (
    const [
      index,
      item
    ] of items.entries()
  ) {
    const rowY =
      LEGEND_PADDING +
      LEGEND_ROW_HEIGHT *
        (
          index +
          1
        );

    drawLegendSwatch(
      graphics,
      item,
      LEGEND_SWATCH_X,
      rowY +
        9
    );

    const label =
      createLegendText(
        item.label,
        11
      );

    label.x =
      LEGEND_LABEL_X;

    label.y =
      rowY;

    container.addChild(
      label
    );
  }

  layer.addChild(
    container
  );
}

/**
 * Create legend rows for data currently visible in the overlay.
 *
 * @param {object} snapshot - Debug draw snapshot.
 * @returns {object[]} Legend rows.
 */
function createDebugOverlayLegendItems(
  snapshot
) {
  const items =
    [];

  if (
    snapshot.trails.length >
      0
  ) {
    items.push({
      label:
        "Trail path",
      kind:
        "line",
      style:
        DEBUG_OVERLAY_STYLES.TRAIL_LINE
    });
  }

  if (
    snapshot.trailSummary.sourceEndpointCount >
      0
  ) {
    items.push({
      label:
        "Trail source",
      kind:
        "dot",
      style:
        DEBUG_OVERLAY_STYLES.TRAIL_SOURCE_ENDPOINT
    });
  }

  if (
    snapshot.trailSummary.sinkEndpointCount >
      0
  ) {
    items.push({
      label:
        "Trail sink",
      kind:
        "dot",
      style:
        DEBUG_OVERLAY_STYLES.TRAIL_SINK_ENDPOINT
    });
  }

  if (
    snapshot.blockingWallSegments.length >
      0
  ) {
    items.push({
      label:
        "Blocking wall",
      kind:
        "line",
      style:
        DEBUG_OVERLAY_STYLES.BLOCKING_WALL_LINE
    });
  }

  if (
    snapshot.ignoredWallSegments.length >
      0
  ) {
    items.push({
      label:
        "Ignored wall",
      kind:
        "line",
      style:
        DEBUG_OVERLAY_STYLES.IGNORED_WALL_LINE
    });
  }

  if (
    snapshot.resourceNodes.length >
      0
  ) {
    items.push({
      label:
        "Food/resource",
      kind:
        "dot",
      style:
        DEBUG_OVERLAY_STYLES.RESOURCE_NODE
    });
  }

  if (
    snapshot.tokenMovementContext?.segmentCount >
      0
  ) {
    items.push({
      label:
        "Token movement",
      kind:
        "line",
      style:
        DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_LINE
    });
  }

  return items;
}

/**
 * Draw one local legend swatch.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} item - Legend item.
 * @param {number} x - Local x.
 * @param {number} y - Local y.
 */
function drawLegendSwatch(
  graphics,
  item,
  x,
  y
) {
  if (
    item.kind ===
      "dot"
  ) {
    drawCircle(
      graphics,
      x +
        11,
      y,
      Math.max(
        4,
        Number(
          item.style.radius
        ) || 4
      ),
      item.style.colour,
      item.style.alpha
    );

    return;
  }

  drawLine(
    graphics,
    x,
    y,
    x +
      24,
    y,
    item.style
  );
}

/**
 * Create small PIXI text for the legend.
 *
 * @param {string} text - Text.
 * @param {number} fontSize - Font size.
 * @returns {object} PIXI.Text.
 */
function createLegendText(
  text,
  fontSize
) {
  const label =
    createPixiText(
      text,
      {
        ...DEBUG_OVERLAY_STYLES.LABEL_TEXT,
        fontSize,
        align:
          "left"
      }
    );

  label.eventMode =
    "none";

  label.interactive =
    false;

  return label;
}

/**
 * Resolve a top-right world-space legend position.
 *
 * @returns {{x:number,y:number}} Legend position.
 */
function resolveLegendPosition() {
  const sceneRect =
    globalThis.canvas?.dimensions?.sceneRect;

  const sceneX =
    Number(
      sceneRect?.x ??
      sceneRect?.left ??
      globalThis.canvas?.dimensions?.sceneX ??
      0
    );

  const sceneY =
    Number(
      sceneRect?.y ??
      sceneRect?.top ??
      globalThis.canvas?.dimensions?.sceneY ??
      0
    );

  const sceneWidth =
    Number(
      sceneRect?.width ??
      globalThis.canvas?.dimensions?.sceneWidth ??
      globalThis.canvas?.dimensions?.width ??
      LEGEND_WIDTH +
        48
    );

  return {
    x:
      (
        Number.isFinite(
          sceneX
        )
          ? sceneX
          : 0
      ) +
      Math.max(
        24,
        (
          Number.isFinite(
            sceneWidth
          )
            ? sceneWidth
            : LEGEND_WIDTH +
              48
        ) -
          LEGEND_WIDTH -
          24
      ),

    y:
      (
        Number.isFinite(
          sceneY
        )
          ? sceneY
          : 0
      ) +
      24
  };
}
