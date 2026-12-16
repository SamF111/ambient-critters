// scripts/debug/debugOverlayDrawingPrimitives.js

import {
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_STYLES
} from "./debugOverlayConstants.js";

import {
  requirePixi
} from "./debugOverlayCanvas.js";

import {
  normaliseSegmentSnapshot,
  resolveSegmentNormal
} from "./debugOverlayValueUtils.js";
/**
 * Draw one wall segment using a configured line style.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} segment - Wall segment.
 * @param {object} style - Line style.
 */
export function drawSegment(
  graphics,
  segment,
  style
) {
  const wallSegment =
    normaliseSegmentSnapshot(
      segment
    );

  if (!wallSegment) {
    return;
  }

  drawLine(
    graphics,
    wallSegment.x1,
    wallSegment.y1,
    wallSegment.x2,
    wallSegment.y2,
    style
  );
}

/**
 * Draw one polyline.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {readonly object[]} points - Point list.
 * @param {object} style - Line style.
 */
export function drawPolyline(
  graphics,
  points,
  style
) {
  if (
    points.length <
      2 ||
    !graphics
  ) {
    return;
  }

  const usesLegacyLineStyle =
    applyLineStyle(
      graphics,
      style
    );

  if (
    typeof graphics.moveTo !==
      "function" ||
    typeof graphics.lineTo !==
      "function"
  ) {
    return;
  }

  graphics.moveTo(
    points[0].x,
    points[0].y
  );

  for (
    let pointIndex = 1;
    pointIndex < points.length;
    pointIndex += 1
  ) {
    graphics.lineTo(
      points[pointIndex].x,
      points[pointIndex].y
    );
  }

  if (
    usesLegacyLineStyle !==
      true
  ) {
    applyStrokeStyle(
      graphics,
      style
    );
  }
}

/**
 * Draw a straight line segment.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {number} startX - Start x.
 * @param {number} startY - Start y.
 * @param {number} endX - End x.
 * @param {number} endY - End y.
 * @param {object} style - Line style.
 */
export function drawLine(
  graphics,
  startX,
  startY,
  endX,
  endY,
  style
) {
  if (
    !graphics ||
    typeof graphics.moveTo !==
      "function" ||
    typeof graphics.lineTo !==
      "function"
  ) {
    return;
  }

  const usesLegacyLineStyle =
    applyLineStyle(
      graphics,
      style
    );

  graphics.moveTo(
    startX,
    startY
  );

  graphics.lineTo(
    endX,
    endY
  );

  if (
    usesLegacyLineStyle !==
      true
  ) {
    applyStrokeStyle(
      graphics,
      style
    );
  }
}

/**
 * Draw a dashed line segment.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {number} startX - Start x.
 * @param {number} startY - Start y.
 * @param {number} endX - End x.
 * @param {number} endY - End y.
 * @param {object} style - Dashed-line style.
 */
export function drawDashedLine(
  graphics,
  startX,
  startY,
  endX,
  endY,
  style
) {
  const deltaX =
    endX -
    startX;

  const deltaY =
    endY -
    startY;

  const length =
    Math.hypot(
      deltaX,
      deltaY
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      0
  ) {
    return;
  }

  const dashLength =
    Math.max(
      1,
      Number(
        style.dashLength
      ) || 1
    );

  const gapLength =
    Math.max(
      0,
      Number(
        style.gapLength
      ) || 0
    );

  const stepLength =
    dashLength +
    gapLength;

  const unitX =
    deltaX /
    length;

  const unitY =
    deltaY /
    length;

  for (
    let distance = 0;
    distance < length;
    distance += stepLength
  ) {
    const dashStart =
      distance;

    const dashEnd =
      Math.min(
        distance +
          dashLength,
        length
      );

    drawLine(
      graphics,
      startX +
        unitX *
          dashStart,
      startY +
        unitY *
          dashStart,
      startX +
        unitX *
          dashEnd,
      startY +
        unitY *
          dashEnd,
      style
    );
  }
}

/**
 * Draw one filled circle.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {number} x - Centre x.
 * @param {number} y - Centre y.
 * @param {number} radius - Circle radius.
 * @param {number} colour - Fill colour.
 * @param {number} alpha - Fill alpha.
 */
export function drawCircle(
  graphics,
  x,
  y,
  radius,
  colour,
  alpha
) {
  if (
    !graphics ||
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      radius
    ) ||
    radius <=
      0
  ) {
    return;
  }

  if (
    typeof graphics.beginFill ===
      "function" &&
    typeof graphics.drawCircle ===
      "function" &&
    typeof graphics.endFill ===
      "function"
  ) {
    graphics.beginFill(
      colour,
      alpha
    );

    graphics.drawCircle(
      x,
      y,
      radius
    );

    graphics.endFill();

    return;
  }

  if (
    typeof graphics.circle ===
      "function" &&
    typeof graphics.fill ===
      "function"
  ) {
    graphics.circle(
      x,
      y,
      radius
    );

    graphics.fill(
      createPixiFillStyle(
        colour,
        alpha
      )
    );
  }
}

/**
 * Draw a circle outline.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {number} x - Centre x.
 * @param {number} y - Centre y.
 * @param {number} radius - Circle radius.
 * @param {number} colour - Stroke colour.
 * @param {number} alpha - Stroke alpha.
 * @param {number} width - Stroke width.
 */
export function drawCircleOutline(
  graphics,
  x,
  y,
  radius,
  colour,
  alpha,
  width
) {
  if (
    !graphics ||
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      radius
    ) ||
    radius <=
      0
  ) {
    return;
  }

  if (
    typeof graphics.lineStyle ===
      "function" &&
    typeof graphics.drawCircle ===
      "function"
  ) {
    graphics.lineStyle(
      Number(
        width
      ) || 1,
      Number(
        colour
      ) || 0xffffff,
      Number.isFinite(
        alpha
      )
        ? alpha
        : 1
    );

    graphics.drawCircle(
      x,
      y,
      radius
    );

    return;
  }

  if (
    typeof graphics.circle ===
      "function" &&
    typeof graphics.stroke ===
      "function"
  ) {
    graphics.circle(
      x,
      y,
      radius
    );

    graphics.stroke(
      createPixiStrokeStyle({
        colour,
        alpha,
        width
      })
    );
  }
}

/**
 * Draw a short normal tick from the middle of a wall segment.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} segment - Normalised wall segment.
 * @param {object} style - Normal tick style.
 */
export function drawSegmentNormalTick(
  graphics,
  segment,
  style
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

  const length =
    Number(
      style.length
    );

  if (
    !normal ||
    !Number.isFinite(
      length
    ) ||
    length <=
      0
  ) {
    return;
  }

  drawLine(
    graphics,
    midpointX,
    midpointY,
    midpointX +
      normal.x *
        length,
    midpointY +
      normal.y *
        length,
    style
  );
}

/**
 * Apply a line style using the PIXI v7/v8-compatible Graphics API.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} style - Line style.
 */
function applyLineStyle(
  graphics,
  style
) {
  if (
    graphics &&
    typeof graphics.lineStyle ===
      "function"
  ) {
    graphics.lineStyle(
      Number(
        style.width
      ) || 1,
      Number(
        style.colour
      ) || 0xffffff,
      Number.isFinite(
        style.alpha
      )
        ? style.alpha
        : 1
    );

    return true;
  }

  return false;
}

/**
 * Apply a PixiJS v8 stroke style after a path has been described.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} style - Line style.
 */
function applyStrokeStyle(
  graphics,
  style
) {
  if (
    !graphics ||
    typeof graphics.stroke !==
      "function"
  ) {
    return;
  }

  graphics.stroke(
    createPixiStrokeStyle({
      colour:
        style?.colour,
      alpha:
        style?.alpha,
      width:
        style?.width
    })
  );
}

/**
 * Create a PixiJS v8-compatible stroke style.
 *
 * @param {object} options - Stroke options.
 * @returns {object} Stroke style.
 */
function createPixiStrokeStyle({
  colour,
  alpha,
  width
}) {
  return {
    color:
      Number(
        colour
      ) || 0xffffff,

    alpha:
      Number.isFinite(
        Number(
          alpha
        )
      )
        ? Number(
            alpha
          )
        : 1,

    width:
      Number(
        width
      ) || 1
  };
}

/**
 * Create a PixiJS v8-compatible fill style.
 *
 * @param {number} colour - Fill colour.
 * @param {number} alpha - Fill alpha.
 * @returns {object} Fill style.
 */
function createPixiFillStyle(
  colour,
  alpha
) {
  return {
    color:
      Number(
        colour
      ) || 0xffffff,

    alpha:
      Number.isFinite(
        Number(
          alpha
        )
      )
        ? Number(
            alpha
          )
        : 1
  };
}

/**
 * Add a world-space text label to the labels layer.
 *
 * @param {object} state - Mutable debug state.
 * @param {string} text - Label text.
 * @param {number} x - World x.
 * @param {number} y - World y.
 * @param {object} [options={}] - Label options.
 */
export function addWorldTextLabel(
  state,
  text,
  x,
  y,
  options = {}
) {
  const layer =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.LABELS];

  if (
    !layer ||
    typeof text !==
      "string" ||
    text.length ===
      0 ||
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return;
  }

  const pixi =
    requirePixi();

  const label =
    createPixiText(
      text,
      DEBUG_OVERLAY_STYLES.LABEL_TEXT
    );

  label.eventMode =
    "none";

  label.interactive =
    false;

  const labelBounds =
    resolveLabelBounds({
      label,
      x,
      y,
      anchor:
        options?.anchor
    });

  label.x =
    labelBounds.x;

  label.y =
    labelBounds.y;

  if (
    options?.background ===
      true
  ) {
    const background =
      new pixi.Graphics();

    const padding =
      DEBUG_OVERLAY_STYLES.LABEL_BACKGROUND.padding;

    drawFilledRoundedRectangle(
      background,
      labelBounds.x -
        padding,
      labelBounds.y -
        padding,
      labelBounds.width +
        padding *
          2,
      labelBounds.height +
        padding *
          2,
      6,
      DEBUG_OVERLAY_STYLES.LABEL_BACKGROUND.colour,
      DEBUG_OVERLAY_STYLES.LABEL_BACKGROUND.alpha
    );

    layer.addChild(
      background
    );
  }

  layer.addChild(
    label
  );
}

/**
 * Resolve label position and dimensions for optional anchor placement.
 *
 * @param {object} options - Label placement options.
 * @param {object} options.label - PIXI.Text label.
 * @param {number} options.x - Requested x coordinate.
 * @param {number} options.y - Requested y coordinate.
 * @param {string|null} [options.anchor=null] - Anchor mode.
 * @returns {{x:number,y:number,width:number,height:number}} Label bounds.
 */
function resolveLabelBounds({
  label,
  x,
  y,
  anchor = null
}) {
  const width =
    Math.max(
      1,
      Number(
        label.width
      ) || 1
    );

  const height =
    Math.max(
      1,
      Number(
        label.height
      ) || 1
    );

  if (
    anchor ===
      "centre" ||
    anchor ===
      "center"
  ) {
    return {
      x:
        x -
        width /
          2,

      y:
        y -
        height /
          2,

      width,

      height
    };
  }

  return {
    x,
    y,
    width,
    height
  };
}

/**
 * Draw a filled rounded rectangle using either PixiJS v7 or v8 Graphics APIs.
 *
 * @param {object} graphics - PIXI.Graphics.
 * @param {number} x - X coordinate.
 * @param {number} y - Y coordinate.
 * @param {number} width - Rectangle width.
 * @param {number} height - Rectangle height.
 * @param {number} radius - Corner radius.
 * @param {number} colour - Fill colour.
 * @param {number} alpha - Fill alpha.
 */
export function drawFilledRoundedRectangle(
  graphics,
  x,
  y,
  width,
  height,
  radius,
  colour,
  alpha
) {
  if (
    !graphics ||
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      width
    ) ||
    !Number.isFinite(
      height
    ) ||
    width <=
      0 ||
    height <=
      0
  ) {
    return;
  }

  if (
    typeof graphics.beginFill ===
      "function" &&
    typeof graphics.drawRoundedRect ===
      "function" &&
    typeof graphics.endFill ===
      "function"
  ) {
    graphics.beginFill(
      colour,
      alpha
    );

    graphics.drawRoundedRect(
      x,
      y,
      width,
      height,
      radius
    );

    graphics.endFill();

    return;
  }

  if (
    typeof graphics.roundRect ===
      "function" &&
    typeof graphics.fill ===
      "function"
  ) {
    graphics.roundRect(
      x,
      y,
      width,
      height,
      radius
    );

    graphics.fill(
      createPixiFillStyle(
        colour,
        alpha
      )
    );

    return;
  }

  if (
    typeof graphics.rect ===
      "function" &&
    typeof graphics.fill ===
      "function"
  ) {
    graphics.rect(
      x,
      y,
      width,
      height
    );

    graphics.fill(
      createPixiFillStyle(
        colour,
        alpha
      )
    );
  }
}

/**
 * Create a PIXI.Text object using the active PIXI version shape.
 *
 * Foundry v13 commonly uses a PIXI.Text constructor shaped like:
 *
 *     new PIXI.Text(text, style)
 *
 * Some newer PIXI versions support:
 *
 *     new PIXI.Text({ text, style })
 *
 * The object-form constructor cannot be tried first because older PIXI accepts
 * the object without throwing and renders it as "[object Object]".
 *
 * @param {string} text - Label text.
 * @param {object} style - Text style data.
 * @returns {object} PIXI.Text instance.
 */
export function createPixiText(
  text,
  style
) {
  const pixi =
    requirePixi();

  const textString =
    String(
      text
    );

  const legacyTextStyle =
    {
      fill:
        style.fill,

      fontSize:
        style.fontSize,

      stroke:
        style.stroke,

      strokeThickness:
        style.strokeThickness,

      align:
        style.align ??
        "center",

      fontFamily:
        "Arial"
    };

  try {
    const legacyText =
      new pixi.Text(
        textString,
        legacyTextStyle
      );

    if (
      String(
        legacyText.text
      ) ===
        textString
    ) {
      return legacyText;
    }

    legacyText.destroy?.();
  } catch {
    // Fall through to the PixiJS v8 constructor shape.
  }

  return new pixi.Text({
    text:
      textString,

    style:
      {
        ...legacyTextStyle,

        stroke:
          {
            color:
              style.stroke,

            width:
              style.strokeThickness
          }
      }
  });
}
