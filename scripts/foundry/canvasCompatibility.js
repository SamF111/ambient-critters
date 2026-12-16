// scripts/foundry/canvasCompatibility.js
// Purpose: Adapt canvas readiness, bounds, and vision across supported Foundry versions.

import {logDebug} from '../diagnostics/loggingPolicy.js';

import { detectNativeLevelSupport } from "./foundryVersionCompatibility.js";

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  firstFiniteNumber,
  firstFinitePositiveNumber
} from "./compatibilityNumbers.js";

import {
  resolveCritterParent
} from "./displayCompatibility.js";

import {
  hasControlledTokenPointOfView
} from "./controlledTokenVisionCompatibility.js";

/**
 * Determine whether the current Foundry canvas is ready for Ambient Critters.
 *
 * The renderer requires:
 *
 * - A ready canvas.
 * - An active Scene.
 * - A PIXI application and ticker.
 * - The Primary Canvas Group.
 *
 * The Primary Canvas Group exists in supported Foundry VTT v13 and v14
 * environments and keeps critters in world space so they follow normal canvas
 * pan and zoom.
 *
 * @returns {boolean} True when the canvas can safely host critters.
 */
export function isCanvasUsable() {
  const currentCanvas =
    globalThis.canvas;

  return Boolean(
    currentCanvas?.ready &&
    currentCanvas?.scene &&
    currentCanvas?.app?.ticker &&
    resolveCritterParent()
  );
}

/**
 * Return the active Scene rectangle in world-space pixels.
 *
 * The preferred source is canvas.dimensions.sceneRect. Individual dimension
 * properties are retained as compatibility fallbacks.
 *
 * The returned object contains explicit right and bottom values for movement
 * and boundary calculations.
 *
 * @returns {{x:number,y:number,width:number,height:number,right:number,bottom:number}|null}
 *   Active Scene rectangle, or null when unavailable.
 */
export function getSceneRect() {
  const dimensions =
    globalThis.canvas?.dimensions;

  if (!dimensions) {
    return null;
  }

  const sceneRect =
    dimensions.sceneRect;

  const x =
    firstFiniteNumber(
      sceneRect?.x,
      dimensions.sceneX,
      0
    );

  const y =
    firstFiniteNumber(
      sceneRect?.y,
      dimensions.sceneY,
      0
    );

  const width =
    firstFinitePositiveNumber(
      sceneRect?.width,
      dimensions.sceneWidth,
      dimensions.width
    );

  const height =
    firstFinitePositiveNumber(
      sceneRect?.height,
      dimensions.sceneHeight,
      dimensions.height
    );

  if (
    x === null ||
    y === null ||
    width === null ||
    height === null
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y,
    width,
    height,
    right:
      x + width,
    bottom:
      y + height
  });
}

/**
 * Determine whether the current user is a GM.
 *
 * GM users normally retain unrestricted Scene visibility. When a GM controls
 * one or more Tokens, Ambient Critters instead use those Tokens' current
 * wall-bounded vision sources.
 *
 * @returns {boolean} True when the active user is a GM.
 */
export function isCurrentUserGM() {
  return globalThis.game?.user?.isGM === true;
}


/**
 * Determine whether the current user has unrestricted canvas vision.
 *
 * An uncontrolled GM does not need per-point visibility checks. This helper is
 * intentionally cheap and may be resolved once per render pass so every
 * critter can reuse the same decision.
 *
 * @param {object|null} [currentCanvas=globalThis.canvas] - Active canvas.
 * @returns {boolean} True when all otherwise-renderable critters are visible.
 */
export function isCanvasVisionUnrestrictedForCurrentUser(
  currentCanvas = globalThis.canvas
) {
  return Boolean(
    isCurrentUserGM() &&
    !hasControlledTokenPointOfView(
      currentCanvas
    )
  );
}

/**
 * Test whether one world-space point is visible to the current user.
 *
 * This is a Foundry compatibility boundary. Renderer code supplies a single
 * critter anchor point and receives a plain Boolean. The function deliberately
 * performs whole-critter visibility testing rather than applying a PIXI mask,
 * so sprites are either fully visible or fully hidden. That prevents legs,
 * antennae, or sprite edges from peeking through a wall or darkness boundary.
 *
 * Ordinary players and controlled-token GMs use Foundry's current
 * CanvasVisibility pipeline. This distinguishes current token vision from
 * historical fog exploration and applies vision radius, walls, lighting,
 * vision modes, and version-specific source rules in one compatibility path.
 * Uncontrolled GMs retain unrestricted Scene overview. Missing visibility APIs
 * fail open rather than making every critter disappear.
 *
 * @param {object} [options={}] - Visibility test values.
 * @param {number} options.x - World-space x coordinate.
 * @param {number} options.y - World-space y coordinate.
 * @param {number} [options.elevation=0] - World elevation for native v14 vision.
 * @param {number} [options.tolerance=0] - Visibility tolerance in pixels.
 * @returns {boolean} True when the point should be rendered for this user.
 */
export function isCanvasPointVisibleToCurrentUser(
  options = {}
) {
  const x =
    firstFiniteNumber(
      options?.x
    );

  const y =
    firstFiniteNumber(
      options?.y
    );

  if (
    x === null ||
    y === null
  ) {
    return false;
  }

  const currentCanvas =
    globalThis.canvas;

  if (
    !currentCanvas ||
    currentCanvas.ready === false
  ) {
    return true;
  }

  if (
    resolveSceneTokenVisionEnabled(
      currentCanvas.scene
    ) === false
  ) {
    return true;
  }

  if (
    isCanvasVisionUnrestrictedForCurrentUser(
      currentCanvas
    )
  ) {
    return true;
  }

  const visibilitySources =
    resolveCanvasVisibilityTestSources(
      currentCanvas
    );

  if (
    visibilitySources.length ===
      0
  ) {
    return true;
  }

  const point =
    createCanvasVisionTestPoint(
      x,
      y,
      options?.elevation
    );

  const tolerance =
    normaliseVisionTolerancePx(
      options?.tolerance
    );

  for (
    const visibilitySource of
    visibilitySources
  ) {
    const result =
      runCanvasVisibilityTest({
        visibilitySource,
        point,
        tolerance
      });

    if (
      typeof result ===
        "boolean"
    ) {
      return result;
    }
  }

  return true;
}

/**
 * Resolve whether Scene token vision is enabled.
 *
 * A Scene with token vision disabled renders as globally visible for ordinary
 * player clients, so Ambient Critters should not hide themselves merely because
 * the visibility layer has no token-owned sight polygons.
 *
 * @param {object|null} scene - Scene document or Scene-like object.
 * @returns {boolean} False only when token vision is explicitly disabled.
 */
export function resolveSceneTokenVisionEnabled(
  scene
) {
  const candidates =
    [
      scene?.tokenVision,
      scene?._source?.tokenVision,
      scene?.data?.tokenVision
    ];

  for (
    const candidate of
    candidates
  ) {
    if (
      typeof candidate ===
        "boolean"
    ) {
      return candidate;
    }
  }

  return true;
}

/**
 * Resolve candidate Foundry visibility APIs in preference order.
 *
 * @param {object|null} currentCanvas - Foundry canvas object.
 * @returns {object[]} Visibility API owners with testVisibility().
 */
function resolveCanvasVisibilityTestSources(
  currentCanvas
) {
  const visibility =
    currentCanvas?.visibility;

  return (
    visibility &&
    typeof visibility.testVisibility ===
      "function"
  )
    ? [
        visibility
      ]
    : [];
}

/**
 * Run one Foundry visibility API defensively.
 *
 * @param {object} options - Visibility API values.
 * @param {object} options.visibilitySource - API owner.
 * @param {object} options.point - World-space point.
 * @param {number} options.tolerance - Visibility tolerance.
 * @returns {boolean|null} API result, or null when the API was unusable.
 */
function runCanvasVisibilityTest({
  visibilitySource,
  point,
  tolerance
}) {
  try {
    const result =
      visibilitySource.testVisibility(
        point,
        {
          tolerance,
          object:
            null
        }
      );

    if (
      typeof result ===
        "boolean"
    ) {
      return result;
    }

    if (
      result !== null &&
      result !== undefined
    ) {
      return Boolean(
        result
      );
    }
  } catch (error) {
    logDebug(
      `${MODULE_TITLE} | Canvas visibility test failed; keeping Ambient Critter visible.`,
      error
    );
  }

  return null;
}

/**
 * Create a point shape accepted by Foundry visibility APIs.
 *
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @param {number} elevation - Native v14 world elevation.
 * @returns {object} ElevatedPoint on v14, otherwise PIXI.Point or a plain point.
 */
function createCanvasVisionTestPoint(
  x,
  y,
  elevation
) {
  if (detectNativeLevelSupport()) {
    const value = Number(elevation);
    return {x, y, elevation: Number.isFinite(value) ? value : 0};
  }

  const Point =
    globalThis.PIXI?.Point;

  if (
    typeof Point ===
      "function"
  ) {
    return new Point(
      x,
      y
    );
  }

  return {
    x,
    y
  };
}

/**
 * Normalise a visibility-test tolerance.
 *
 * The default is zero so a critter just beyond a sight-blocking wall is hidden
 * as a whole sprite rather than allowed to peek through because of a broad
 * tolerance radius.
 *
 * @param {unknown} value - Candidate tolerance.
 * @returns {number} Non-negative finite tolerance.
 */
function normaliseVisionTolerancePx(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : 0;
}
