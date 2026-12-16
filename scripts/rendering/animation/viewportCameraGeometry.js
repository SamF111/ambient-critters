// Purpose: Resolve camera transforms, Scene-clipped bounds, projected extents and membership hysteresis.

import {
  VIEWPORT_RETENTION_MARGIN_SCREEN_PX,
  VIEWPORT_ADMISSION_MARGIN_SCREEN_PX,
  VIEWPORT_MAJOR_ZOOM_RATIO,
  VIEWPORT_CAMERA_ROTATION_RESET_RADIANS,
  VIEWPORT_CAMERA_RESET_SCREEN_DISTANCE_MULTIPLIER
} from "./viewportStateConstants.js";

import {
  viewportMembershipStateByRuntime
} from "./viewportStateCaches.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

/** @returns {number} Approximate displayed critter extent in screen pixels. */
export function resolveCritterProjectedExtentPx(
  critter,
  stageTransform
) {
  const sprite =
    critter?.sprite;

  const textureWidth =
    Number(
      sprite?.texture?.orig?.width ??
      sprite?.texture?.width
    );

  const textureHeight =
    Number(
      sprite?.texture?.orig?.height ??
      sprite?.texture?.height
    );

  const scaleX =
    Math.abs(
      Number(
        sprite?.scale?.x
      ) ||
      1
    );

  const scaleY =
    Math.abs(
      Number(
        sprite?.scale?.y
      ) ||
      1
    );

  const worldWidth =
    Number.isFinite(
      textureWidth
    )
      ? textureWidth *
        scaleX
      : Math.abs(
          Number(
            sprite?.width
          ) ||
          0
        );

  const worldHeight =
    Number.isFinite(
      textureHeight
    )
      ? textureHeight *
        scaleY
      : Math.abs(
          Number(
            sprite?.height
          ) ||
          0
        );

  const stageScaleX =
    Math.hypot(
      Number(
        stageTransform?.a
      ) ||
      0,
      Number(
        stageTransform?.b
      ) ||
      0
    );

  const stageScaleY =
    Math.hypot(
      Number(
        stageTransform?.c
      ) ||
      0,
      Number(
        stageTransform?.d
      ) ||
      0
    );

  return Math.max(
    worldWidth *
      stageScaleX,
    worldHeight *
      stageScaleY,
    0
  );
}

/**
 * Resolve the current screen viewport as a world-space rectangle clipped to
 * the playable Scene rectangle. The camera can expose Foundry's grey padding
 * outside the Scene, but critter sprites must never render there.
 *
 * When the camera transform cannot be resolved, a valid Scene rectangle still
 * provides a safe render boundary. Simulation remains independent of this
 * render-only viewport state.
 *
 * @param {object|null} [sceneRect=null] - Foundry Scene rectangle.
 * @param {object} [options={}] - Bounds options.
 * @param {boolean} [options.retention=false]
 *   Use the larger exit margin for previously active critters.
 * @param {number|null} [options.marginScreenPx=null]
 *   Optional explicit non-negative screen-space margin.
 * @returns {object|null} Extended world-space viewport clipped to the Scene.
 */
export function getViewportWorldBounds(
  sceneRect = null,
  options = {}
) {
  const sceneBounds =
    normaliseSceneWorldBounds(
      sceneRect
    );

  const canvas =
    globalThis.canvas;

  const renderer =
    canvas?.app?.renderer;

  const stageTransform =
    canvas?.stage?.worldTransform;

  const screenWidth =
    Number(
      renderer?.screen?.width ??
      renderer?.width
    );

  const screenHeight =
    Number(
      renderer?.screen?.height ??
      renderer?.height
    );

  if (
    !Number.isFinite(
      screenWidth
    ) ||
    !Number.isFinite(
      screenHeight
    ) ||
    screenWidth <=
      0 ||
    screenHeight <=
      0 ||
    typeof stageTransform?.applyInverse !==
      "function"
  ) {
    return sceneBounds;
  }

  const margin =
    resolveViewportMarginScreenPx(
      options
    );

  const leftScreenX =
    -margin;

  const rightScreenX =
    screenWidth +
    margin;

  const topScreenY =
    -margin;

  const bottomScreenY =
    screenHeight +
    margin;

  const topLeft =
    transformScreenPointToWorld(
      stageTransform,
      leftScreenX,
      topScreenY
    );

  const topRight =
    transformScreenPointToWorld(
      stageTransform,
      rightScreenX,
      topScreenY
    );

  const bottomRight =
    transformScreenPointToWorld(
      stageTransform,
      rightScreenX,
      bottomScreenY
    );

  const bottomLeft =
    transformScreenPointToWorld(
      stageTransform,
      leftScreenX,
      bottomScreenY
    );

  if (
    !topLeft ||
    !topRight ||
    !bottomRight ||
    !bottomLeft
  ) {
    return null;
  }

  return intersectWorldBounds(
    {
      left:
        Math.min(
          topLeft.x,
          topRight.x,
          bottomRight.x,
          bottomLeft.x
        ),
      right:
        Math.max(
          topLeft.x,
          topRight.x,
          bottomRight.x,
          bottomLeft.x
        ),
      top:
        Math.min(
          topLeft.y,
          topRight.y,
          bottomRight.y,
          bottomLeft.y
        ),
      bottom:
        Math.max(
          topLeft.y,
          topRight.y,
          bottomRight.y,
          bottomLeft.y
        )
    },
    sceneBounds
  );
}

/** Resolve the requested admission or retention screen-space margin. */
function resolveViewportMarginScreenPx(
  options
) {
  const explicitMargin =
    Number(
      options?.marginScreenPx
    );

  if (
    Number.isFinite(
      explicitMargin
    ) &&
    explicitMargin >= 0
  ) {
    return explicitMargin;
  }

  return options?.retention ===
    true
    ? VIEWPORT_RETENTION_MARGIN_SCREEN_PX
    : VIEWPORT_ADMISSION_MARGIN_SCREEN_PX;
}

/**
 * Normalise a Foundry/PIXI Scene rectangle to finite world bounds.
 *
 * @param {object|null} sceneRect - Scene rectangle candidate.
 * @returns {Readonly<object>|null} Finite bounds or null.
 */
function normaliseSceneWorldBounds(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    return null;
  }

  const left =
    Number(
      sceneRect.left ??
      sceneRect.x
    );

  const top =
    Number(
      sceneRect.top ??
      sceneRect.y
    );

  const explicitRight =
    Number(
      sceneRect.right
    );

  const explicitBottom =
    Number(
      sceneRect.bottom
    );

  const width =
    Number(
      sceneRect.width
    );

  const height =
    Number(
      sceneRect.height
    );

  const right =
    Number.isFinite(
      explicitRight
    )
      ? explicitRight
      : left +
        width;

  const bottom =
    Number.isFinite(
      explicitBottom
    )
      ? explicitBottom
      : top +
        height;

  if (
    ![
      left,
      right,
      top,
      bottom
    ].every(
      Number.isFinite
    ) ||
    right <
      left ||
    bottom <
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    right,
    top,
    bottom
  });
}

/**
 * Intersect the extended camera viewport with the playable Scene rectangle.
 * A non-overlapping result deliberately retains inverted bounds so the normal
 * point comparison rejects every critter without introducing a special case.
 *
 * @param {object|null} viewportBounds - Extended camera viewport.
 * @param {object|null} sceneBounds - Playable Scene bounds.
 * @returns {object|null} Clipped bounds.
 */
function intersectWorldBounds(
  viewportBounds,
  sceneBounds
) {
  if (!viewportBounds) {
    return sceneBounds;
  }

  if (!sceneBounds) {
    return viewportBounds;
  }

  return {
    left:
      Math.max(
        viewportBounds.left,
        sceneBounds.left
      ),
    right:
      Math.min(
        viewportBounds.right,
        sceneBounds.right
      ),
    top:
      Math.max(
        viewportBounds.top,
        sceneBounds.top
      ),
    bottom:
      Math.min(
        viewportBounds.bottom,
        sceneBounds.bottom
      )
  };
}

/**
 * Resolve renderer dimensions and the current world-to-screen transform.
 *
 * @returns {Readonly<object>|null} LOD canvas facts.
 */
export function resolveRenderLodCanvasContext() {
  const currentCanvas =
    globalThis.canvas;

  const renderer =
    currentCanvas?.app?.renderer;

  const stageTransform =
    currentCanvas?.stage?.worldTransform;

  const screenWidth =
    Number(
      renderer?.screen?.width ??
      renderer?.width
    );

  const screenHeight =
    Number(
      renderer?.screen?.height ??
      renderer?.height
    );

  if (
    !Number.isFinite(
      screenWidth
    ) ||
    !Number.isFinite(
      screenHeight
    ) ||
    screenWidth <=
      0 ||
    screenHeight <=
      0 ||
    !stageTransform
  ) {
    return null;
  }

  return Object.freeze({
    screenWidth,
    screenHeight,
    stageTransform
  });
}

/**
 * Build the entry/exit hysteresis context for one viewport refresh.
 *
 * Only critters that were render-active in the previous pass may use the
 * larger retention bounds. LOD-hidden candidates therefore cannot linger just
 * outside the admission boundary and consume replacement slots.
 *
 * The first refresh and major camera discontinuities deliberately disable
 * retention so stale membership from a previous camera/runtime state cannot be
 * carried into the new view.
 *
 * @param {object} options - Membership values.
 * @returns {Readonly<object>} Viewport membership context.
 */
export function createViewportMembershipContext({
  runtime,
  admissionBounds,
  retentionBounds,
  previousActiveSet
}) {
  const previousState =
    runtime &&
    typeof runtime ===
      "object"
      ? viewportMembershipStateByRuntime.get(
          runtime
        ) ??
        null
      : null;

  const cameraSnapshot =
    resolveViewportCameraSnapshot();

  const retentionInvalidated =
    !previousState ||
    hasMajorViewportCameraChange(
      previousState.cameraSnapshot,
      cameraSnapshot
    );

  return Object.freeze({
    admissionBounds,
    retentionBounds:
      retentionBounds ??
      admissionBounds,
    previousActiveSet:
      previousActiveSet instanceof Set
        ? previousActiveSet
        : new Set(),
    retentionEnabled:
      !retentionInvalidated,
    cameraSnapshot
  });
}

/** @returns {boolean} True when this previously active critter may use exit bounds. */
export function shouldRetainCritterViewportMembership(
  critter,
  context
) {
  return Boolean(
    context?.retentionEnabled ===
      true &&
    context.previousActiveSet.has(
      critter
    )
  );
}

/** Store the latest camera facts after one complete membership pass. */
export function storeViewportMembershipState(
  runtime,
  cameraSnapshot
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  viewportMembershipStateByRuntime.set(
    runtime,
    Object.freeze({
      cameraSnapshot
    })
  );
}

/**
 * Resolve finite camera facts used only to detect discontinuous view changes.
 * Ordinary panning and small zoom changes keep hysteresis active.
 *
 * @returns {Readonly<object>|null} Camera snapshot or null.
 */
export function resolveViewportCameraSnapshot() {
  const currentCanvas =
    globalThis.canvas;

  const renderer =
    currentCanvas?.app?.renderer;

  const transform =
    currentCanvas?.stage?.worldTransform;

  const screenWidth =
    Number(
      renderer?.screen?.width ??
      renderer?.width
    );

  const screenHeight =
    Number(
      renderer?.screen?.height ??
      renderer?.height
    );

  const a =
    Number(
      transform?.a
    );

  const b =
    Number(
      transform?.b
    );

  const c =
    Number(
      transform?.c
    );

  const d =
    Number(
      transform?.d
    );

  const tx =
    Number(
      transform?.tx
    );

  const ty =
    Number(
      transform?.ty
    );

  if (
    ![
      screenWidth,
      screenHeight,
      a,
      b,
      c,
      d,
      tx,
      ty
    ].every(
      Number.isFinite
    ) ||
    screenWidth <= 0 ||
    screenHeight <= 0
  ) {
    return null;
  }

  const scaleX =
    Math.hypot(
      a,
      b
    );

  const scaleY =
    Math.hypot(
      c,
      d
    );

  const determinant =
    a *
      d -
    b *
      c;

  if (
    scaleX <= 0 ||
    scaleY <= 0 ||
    !Number.isFinite(
      determinant
    ) ||
    Math.abs(
      determinant
    ) <= Number.EPSILON
  ) {
    return null;
  }

  const screenCenterX =
    screenWidth /
    2;

  const screenCenterY =
    screenHeight /
    2;

  const translatedX =
    screenCenterX -
    tx;

  const translatedY =
    screenCenterY -
    ty;

  const worldCenterX =
    (
      d *
        translatedX -
      c *
        translatedY
    ) /
    determinant;

  const worldCenterY =
    (
      -b *
        translatedX +
      a *
        translatedY
    ) /
    determinant;

  if (
    !Number.isFinite(
      worldCenterX
    ) ||
    !Number.isFinite(
      worldCenterY
    )
  ) {
    return null;
  }

  return Object.freeze({
    screenWidth,
    screenHeight,
    a,
    b,
    c,
    d,
    scaleX,
    scaleY,
    rotation:
      Math.atan2(
        b,
        a
      ),
    worldCenterX,
    worldCenterY
  });
}

/** @returns {boolean} True when retention must be discarded for this camera. */
export function hasMajorViewportCameraChange(
  previous,
  current
) {
  if (!previous || !current) {
    return true;
  }

  if (
    previous.screenWidth !==
      current.screenWidth ||
    previous.screenHeight !==
      current.screenHeight
  ) {
    return true;
  }

  if (
    resolveScaleChangeRatio(
      previous.scaleX,
      current.scaleX
    ) >=
      VIEWPORT_MAJOR_ZOOM_RATIO ||
    resolveScaleChangeRatio(
      previous.scaleY,
      current.scaleY
    ) >=
      VIEWPORT_MAJOR_ZOOM_RATIO
  ) {
    return true;
  }

  const rotationDelta =
    Math.abs(
      normaliseSignedAngle(
        current.rotation -
        previous.rotation
      )
    );

  if (
    rotationDelta >=
      VIEWPORT_CAMERA_ROTATION_RESET_RADIANS
  ) {
    return true;
  }

  const worldDeltaX =
    current.worldCenterX -
    previous.worldCenterX;

  const worldDeltaY =
    current.worldCenterY -
    previous.worldCenterY;

  const screenDeltaX =
    current.a *
      worldDeltaX +
    current.c *
      worldDeltaY;

  const screenDeltaY =
    current.b *
      worldDeltaX +
    current.d *
      worldDeltaY;

  const cameraResetDistance =
    Math.max(
      current.screenWidth,
      current.screenHeight
    ) *
    VIEWPORT_CAMERA_RESET_SCREEN_DISTANCE_MULTIPLIER;

  return Math.hypot(
    screenDeltaX,
    screenDeltaY
  ) >=
    cameraResetDistance;
}

/** @returns {number} Symmetric scale ratio, always at least one. */
function resolveScaleChangeRatio(
  previousScale,
  currentScale
) {
  const safePrevious =
    Math.max(
      Number.EPSILON,
      Math.abs(
        Number(
          previousScale
        ) ||
        0
      )
    );

  const safeCurrent =
    Math.max(
      Number.EPSILON,
      Math.abs(
        Number(
          currentScale
        ) ||
        0
      )
    );

  return Math.max(
    safeCurrent /
      safePrevious,
    safePrevious /
      safeCurrent
  );
}

/** @returns {number} Angle normalised to the shortest signed arc. */
function normaliseSignedAngle(
  angle
) {
  let result =
    Number(
      angle
    ) ||
    0;

  while (result > Math.PI) {
    result -=
      Math.PI *
      2;
  }

  while (result < -Math.PI) {
    result +=
      Math.PI *
      2;
  }

  return result;
}

/**
 * Determine whether a critter is inside the extended viewport.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object|null} viewportBounds - World-space viewport bounds.
 * @returns {boolean} True when the critter is active for rendering.
 */
export function isCritterInsideViewport(
  critter,
  viewportBounds
) {
  if (!viewportBounds) {
    return true;
  }

  return (
    critter.x >=
      viewportBounds.left &&
    critter.x <=
      viewportBounds.right &&
    critter.y >=
      viewportBounds.top &&
    critter.y <=
      viewportBounds.bottom
  );
}

/**
 * Transform one screen-space point into canvas world space.
 *
 * @param {object} stageTransform - PIXI stage world transform.
 * @param {number} x - Screen-space x coordinate.
 * @param {number} y - Screen-space y coordinate.
 * @returns {object|null} World-space point.
 */
function transformScreenPointToWorld(
  stageTransform,
  x,
  y
) {
  const Point =
    globalThis.PIXI?.Point;

  const sourcePoint =
    typeof Point ===
      "function"
      ? new Point(
          x,
          y
        )
      : {
          x,
          y
        };

  const destinationPoint =
    typeof Point ===
      "function"
      ? new Point()
      : {
          x:
            0,
          y:
            0
        };

  try {
    const transformedPoint =
      stageTransform.applyInverse(
        sourcePoint,
        destinationPoint
      ) ??
      destinationPoint;

    if (
      !Number.isFinite(
        transformedPoint.x
      ) ||
      !Number.isFinite(
        transformedPoint.y
      )
    ) {
      return null;
    }

    return {
      x:
        transformedPoint.x,
      y:
        transformedPoint.y
    };
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.viewport-transform-resolution-failed",
      severity:
        "warn",
      message:
        "Could not resolve the canvas viewport transform.",
      context: {
        screenX:
          x,
        screenY:
          y
      },
      nextAction:
        "Check the canvas stage transform; viewport culling will be disabled while bounds cannot be resolved.",
      error
    });

    return null;
  }
}

/**
 * Transform one world point into screen space.
 *
 * PIXI matrix components are used directly where available to avoid allocating
 * one Point object per critter. The ordinary apply() API remains a compatibility
 * fallback.
 *
 * @param {object} stageTransform - PIXI world transform.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @returns {Readonly<{x:number,y:number}>|null} Screen point.
 */
export function transformWorldPointToScreen(
  stageTransform,
  x,
  y
) {
  const worldX =
    Number(
      x
    );

  const worldY =
    Number(
      y
    );

  if (
    !Number.isFinite(
      worldX
    ) ||
    !Number.isFinite(
      worldY
    )
  ) {
    return null;
  }

  const a =
    Number(
      stageTransform?.a
    );

  const b =
    Number(
      stageTransform?.b
    );

  const c =
    Number(
      stageTransform?.c
    );

  const d =
    Number(
      stageTransform?.d
    );

  const tx =
    Number(
      stageTransform?.tx
    );

  const ty =
    Number(
      stageTransform?.ty
    );

  if (
    [
      a,
      b,
      c,
      d,
      tx,
      ty
    ].every(
      Number.isFinite
    )
  ) {
    return Object.freeze({
      x:
        a *
          worldX +
        c *
          worldY +
        tx,
      y:
        b *
          worldX +
        d *
          worldY +
        ty
    });
  }

  if (
    typeof stageTransform?.apply !==
      "function"
  ) {
    return null;
  }

  try {
    const point =
      stageTransform.apply({
        x:
          worldX,
        y:
          worldY
      });

    const screenX =
      Number(
        point?.x
      );

    const screenY =
      Number(
        point?.y
      );

    if (
      Number.isFinite(
        screenX
      ) &&
      Number.isFinite(
        screenY
      )
    ) {
      return Object.freeze({
        x:
          screenX,
        y:
          screenY
      });
    }
  } catch (_error) {
    // The selection falls back to global deterministic priority.
  }

  return null;
}
