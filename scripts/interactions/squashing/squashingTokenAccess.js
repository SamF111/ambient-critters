// scripts/interactions/squashing/squashingTokenAccess.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  VISUAL_ARRIVAL_TOLERANCE_PX
} from "./squashingConstants.js";

import {
  isTokenEligibleForLocalSquashing
} from "./squashingTokenPolicy.js";

import {
  normaliseIdentifier
} from "./squashingValueUtils.js";

/**
 * Resolve the current TokenDocument for one movement snapshot.
 *
 * @param {object} options - Token lookup values.
 * @param {string} options.sceneId - Scene ID.
 * @param {string} options.tokenId - Token ID.
 * @param {object|null} [options.tokenPlaceable=null] - Canvas Token.
 * @returns {object|null} Current TokenDocument or null.
 */
export function resolveCurrentTokenDocument({
  sceneId,
  tokenId,
  tokenPlaceable = null
}) {
  const placeableDocument =
    tokenPlaceable?.document;

  if (
    placeableDocument &&
    normaliseIdentifier(
      placeableDocument.id
    ) ===
      tokenId
  ) {
    return placeableDocument;
  }

  const currentScene =
    globalThis.canvas?.scene;

  if (
    normaliseIdentifier(
      currentScene?.id
    ) ===
      sceneId
  ) {
    const currentSceneToken =
      getSceneTokenDocument(
        currentScene,
        tokenId
      );

    if (currentSceneToken) {
      return currentSceneToken;
    }
  }

  const worldScene =
    globalThis.game
      ?.scenes
      ?.get?.(
        sceneId
      );

  return getSceneTokenDocument(
    worldScene,
    tokenId
  );
}
/**
 * Return one embedded TokenDocument from a Scene-like object.
 *
 * @param {object|null} scene - Scene document.
 * @param {string} tokenId - Token ID.
 * @returns {object|null} Embedded TokenDocument or null.
 */
export function getSceneTokenDocument(
  scene,
  tokenId
) {
  if (
    !scene ||
    typeof scene !==
      "object"
  ) {
    return null;
  }

  const collectionToken =
    scene.tokens?.get?.(
      tokenId
    );

  if (collectionToken) {
    return collectionToken;
  }

  if (
    typeof scene.getEmbeddedDocument ===
      "function"
  ) {
    try {
      return scene.getEmbeddedDocument(
        "Token",
        tokenId
      ) ?? null;
    } catch (error) {
      reportDiagnostic({
        code:
          "squashing.token-document.lookup-failed",
        severity:
          "warn",
        message:
          `TokenDocument "${tokenId}" could not be resolved from Scene "${String(scene.id)}".`,
        context: {
          sceneId:
            scene?.id ?? null,
          tokenId
        },
        nextAction:
          "Check whether the Scene token collection is stale or the token was removed during the movement update.",
        error
      });
    }
  }

  return null;
}

/**
 * Return whether one movement snapshot's Token remains eligible.
 *
 * @param {object} movementSnapshot - Captured movement data.
 * @returns {boolean} True when eligible.
 */
export function isMovementTokenEligibleForLocalSquashing(
  movementSnapshot
) {
  const sceneId =
    normaliseIdentifier(
      movementSnapshot?.sceneId
    );

  const tokenId =
    normaliseIdentifier(
      movementSnapshot?.tokenId
    );

  if (
    !sceneId ||
    !tokenId
  ) {
    return false;
  }

  const tokenPlaceable =
    getTokenPlaceable(
      tokenId
    );

  const tokenDocument =
    resolveCurrentTokenDocument({
      sceneId,
      tokenId,
      tokenPlaceable
    });

  return isTokenEligibleForLocalSquashing(
    tokenDocument
  );
}


/**
 * Return the active canvas Token placeable for one TokenDocument ID.
 *
 * @param {string} tokenId - TokenDocument identifier.
 * @returns {object|null} Canvas Token placeable.
 */
export function getTokenPlaceable(tokenId) {
  const tokenLayer = globalThis.canvas?.tokens;

  if (typeof tokenLayer?.get === "function") {
    const token = tokenLayer.get(tokenId);
    if (token) return token;
  }

  const placeables = Array.isArray(tokenLayer?.placeables)
    ? tokenLayer.placeables
    : [];

  return (
    placeables.find(
      (token) =>
        token?.id === tokenId ||
        token?.document?.id === tokenId
    ) ?? null
  );
}

/**
 * Return the Token placeable's current rendered centre.
 *
 * PIXI position is preferred because it advances with the visible animation.
 * Token.center is retained as a compatibility fallback.
 *
 * @param {object|null} tokenPlaceable - Canvas Token placeable.
 * @param {object} movementSnapshot - Captured movement and size data.
 * @returns {object|null} Current rendered centre.
 */
export function getRenderedTokenCenter(tokenPlaceable, movementSnapshot) {
  if (!tokenPlaceable || tokenPlaceable.destroyed) return null;

  const renderedX = Number(
    tokenPlaceable?.position?.x ?? tokenPlaceable?.x
  );
  const renderedY = Number(
    tokenPlaceable?.position?.y ?? tokenPlaceable?.y
  );
  const renderedWidth = Number(tokenPlaceable?.w);
  const renderedHeight = Number(tokenPlaceable?.h);

  const width =
    Number.isFinite(renderedWidth) && renderedWidth > 0
      ? renderedWidth
      : movementSnapshot.halfWidth * 2;
  const height =
    Number.isFinite(renderedHeight) && renderedHeight > 0
      ? renderedHeight
      : movementSnapshot.halfHeight * 2;

  if (
    Number.isFinite(renderedX) &&
    Number.isFinite(renderedY) &&
    Number.isFinite(width) &&
    Number.isFinite(height)
  ) {
    return {
      x: renderedX + width / 2,
      y: renderedY + height / 2
    };
  }

  try {
    const center = tokenPlaceable.center;

    if (
      Number.isFinite(Number(center?.x)) &&
      Number.isFinite(Number(center?.y))
    ) {
      return {
        x: Number(center.x),
        y: Number(center.y)
      };
    }
  } catch (error) {
    reportDiagnostic({
      code:
        "squashing.token-center-read-failed",
      severity:
        "warn",
      message:
        "The rendered Token centre could not be read.",
      context: {
        tokenId:
          movementSnapshot?.tokenId ?? null,
        sceneId:
          movementSnapshot?.sceneId ?? null
      },
      nextAction:
        "Check the rendered Token placeable; visual squashing tracking will skip this movement sample.",
      error
    });
  }

  return null;
}

/**
 * Determine whether the rendered token has reached its requested destination.
 *
 * @param {object} movementSnapshot - Captured movement.
 * @param {object} renderedCenter - Current rendered centre.
 * @returns {boolean} True when visually at the destination.
 */
export function hasRenderedTokenArrived(movementSnapshot, renderedCenter) {
  return (
    Math.hypot(
      renderedCenter.x - movementSnapshot.toCenterX,
      renderedCenter.y - movementSnapshot.toCenterY
    ) <= VISUAL_ARRIVAL_TOLERANCE_PX
  );
}
