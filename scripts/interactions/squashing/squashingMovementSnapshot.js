// scripts/interactions/squashing/squashingMovementSnapshot.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  createTokenSquashingMetadata
} from "./squashingTokenPolicy.js";

/**
 * Create one token movement snapshot.
 *
 * Token positions are top-left world coordinates and are converted into centre
 * coordinates. The largest old or new dimensions are used if size changes in
 * the same update.
 *
 * @param {object} tokenDocument - TokenDocument before update.
 * @param {object} changed - Differential update data.
 * @param {string} sceneId - Parent Scene ID.
 * @param {string} tokenId - Token ID.
 * @param {string} userId - Initiating user ID.
 * @returns {object|null} Movement snapshot.
 */
export function createTokenMovementSnapshot(
  tokenDocument,
  changed,
  sceneId,
  tokenId,
  userId
) {
  const oldX = Number(tokenDocument?.x);
  const oldY = Number(tokenDocument?.y);
  const newX = getChangedNumericValue(changed, "x", oldX);
  const newY = getChangedNumericValue(changed, "y", oldY);

  if (
    !Number.isFinite(oldX) ||
    !Number.isFinite(oldY) ||
    !Number.isFinite(newX) ||
    !Number.isFinite(newY)
  ) {
    return null;
  }

  const oldSize = getTokenPixelSize(tokenDocument);
  const newSize = getTokenPixelSize(tokenDocument, changed);

  if (!oldSize || !newSize) return null;

  const collisionWidth = Math.max(oldSize.width, newSize.width);
  const collisionHeight = Math.max(oldSize.height, newSize.height);

  const tokenMetadata =
    createTokenSquashingMetadata(
      tokenDocument
    );

  return {
    sceneId,
    tokenId,
    userId,

    tokenName:
      tokenMetadata.tokenName,

    tokenActorType:
      tokenMetadata.actorType,

    tokenDisposition:
      tokenMetadata.disposition,

    tokenHidden:
      tokenMetadata.hidden,

    tokenPlayerOwned:
      tokenMetadata.playerOwned,

    tokenIsNpc:
      tokenMetadata.npcLike,

    tokenLevelProvider:
      tokenMetadata.levelProvider,

    tokenLevelId:
      tokenMetadata.levelId,

    tokenLevelLabel:
      tokenMetadata.levelLabel,

    tokenElevationBand:
      tokenMetadata.elevationBand,

    tokenPointElevation:
      tokenMetadata.pointElevation,

    fromCenterX: oldX + oldSize.width / 2,
    fromCenterY: oldY + oldSize.height / 2,
    toCenterX: newX + newSize.width / 2,
    toCenterY: newY + newSize.height / 2,
    halfWidth: collisionWidth / 2,
    halfHeight: collisionHeight / 2,
    capturedAt: Date.now(),

    /**
     * Local-only guard used by the rendered movement tracker. This Set is never
     * serialised, persisted, or sent over sockets.
     */
    requestedContactKeys:
      new Set()
  };
}

/**
 * Return a TokenDocument's dimensions in world pixels.
 *
 * TokenDocument.getSize() is preferred. A grid-size fallback is retained for
 * defensive compatibility.
 *
 * @param {object} tokenDocument - TokenDocument.
 * @param {object|null} [changed=null] - Optional proposed update data.
 * @returns {object|null} Pixel width and height.
 */
export function getTokenPixelSize(tokenDocument, changed = null) {
  const tokenWidth = getChangedNumericValue(
    changed,
    "width",
    Number(tokenDocument?.width)
  );
  const tokenHeight = getChangedNumericValue(
    changed,
    "height",
    Number(tokenDocument?.height)
  );

  if (typeof tokenDocument?.getSize === "function") {
    try {
      const size = tokenDocument.getSize({
        width: tokenWidth,
        height: tokenHeight
      });
      const pixelWidth = Number(size?.width);
      const pixelHeight = Number(size?.height);

      if (
        Number.isFinite(pixelWidth) &&
        pixelWidth > 0 &&
        Number.isFinite(pixelHeight) &&
        pixelHeight > 0
      ) {
        return {
          width: pixelWidth,
          height: pixelHeight
        };
      }
    } catch (error) {
      reportDiagnostic({
        code:
          "squashing.movement.token-size-resolution-failed",
        severity:
          "warn",
        message:
          "Token pixel dimensions could not be resolved through TokenDocument.getSize().",
        context: {
          tokenId:
            tokenDocument?.id ?? null,
          width:
            tokenWidth,
          height:
            tokenHeight
        },
        nextAction:
          "Check the TokenDocument dimensions; grid-size fallback will be used when possible.",
        error
      });
    }
  }

  const gridSize = Number(
    globalThis.canvas?.grid?.size ??
    globalThis.canvas?.dimensions?.size
  );

  if (
    !Number.isFinite(gridSize) ||
    gridSize <= 0 ||
    !Number.isFinite(tokenWidth) ||
    tokenWidth <= 0 ||
    !Number.isFinite(tokenHeight) ||
    tokenHeight <= 0
  ) {
    return null;
  }

  return {
    width: tokenWidth * gridSize,
    height: tokenHeight * gridSize
  };
}


/**
 * Determine whether a TokenDocument update contains movement.
 *
 * @param {object} changed - Differential update data.
 * @returns {boolean} True when x or y is being updated.
 */
export function hasTokenMovementChange(changed) {
  if (!changed || typeof changed !== "object") return false;

  return (
    Object.prototype.hasOwnProperty.call(changed, "x") ||
    Object.prototype.hasOwnProperty.call(changed, "y")
  );
}

/**
 * Return a changed numeric property or its fallback.
 *
 * @param {object|null} changed - Differential update data.
 * @param {string} propertyName - Property to read.
 * @param {number} fallbackValue - Existing numeric value.
 * @returns {number} Changed or fallback value.
 */
export function getChangedNumericValue(changed, propertyName, fallbackValue) {
  if (
    changed &&
    typeof changed === "object" &&
    Object.prototype.hasOwnProperty.call(changed, propertyName)
  ) {
    const changedValue = Number(changed[propertyName]);
    if (Number.isFinite(changedValue)) return changedValue;
  }

  return fallbackValue;
}

