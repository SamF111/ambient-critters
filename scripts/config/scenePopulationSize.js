// scripts/config/scenePopulationSize.js

/**
 * Purpose
 *
 * This module resolves the plain Scene-size context used for density-based
 * critter population scaling. It accepts Foundry Scene documents, canvas
 * fallbacks, and test/API context objects; it does not read Ambient Critters
 * Scene flags or resolve critter presets.
 */

/**
 * Create the generic Scene-size context used for density-based population
 * resolution.
 *
 * The context is deliberately plain and immutable. It contains no Foundry
 * document references and may be passed safely into CritterType code, public
 * diagnostics, or tests.
 *
 * A Scene document is expected in normal use. A plain context object with
 * sceneAreaPx, sceneWidthPx, or sceneHeightPx is also accepted for tests and
 * future API calls.
 *
 * @param {object|null} [sceneOrContext=null] - Scene document or plain context.
 * @returns {Readonly<object>} Scene population context.
 */
export function createSceneCritterPopulationContext(
  sceneOrContext = null
) {
  const sceneSize =
    resolveScenePopulationSize(
      sceneOrContext
    );

  const sceneAreaPx =
    sceneSize.sceneAreaPx;

  return Object.freeze({
    densityBasis:
      "scene-area",

    sceneId:
      normaliseOptionalSceneIdentifier(
        sceneOrContext?.sceneId ??
          sceneOrContext?.id ??
          sceneOrContext?._id
      ),

    sceneWidthPx:
      sceneSize.sceneWidthPx,

    sceneHeightPx:
      sceneSize.sceneHeightPx,

    sceneAreaPx,

    sceneAreaMegapixels:
      sceneAreaPx ===
        null
        ? null
        : sceneAreaPx /
          1000000,

    hasSceneSize:
      sceneAreaPx !==
        null
  });
}

/**
 * Resolve the Scene dimensions used for density-based population scaling.
 *
 * This helper supports Foundry Scene documents, canvas dimension-like objects,
 * and plain test contexts. It accepts a direct sceneAreaPx when width and
 * height are not both available.
 *
 * @param {object|null} sceneOrContext - Scene document or plain context.
 * @returns {{sceneWidthPx:number|null,sceneHeightPx:number|null,sceneAreaPx:number|null}} Population size.
 */
export function resolveScenePopulationSize(
  sceneOrContext
) {
  const width =
    normaliseOptionalPositiveFiniteNumber(
      sceneOrContext?.sceneWidthPx ??
        sceneOrContext?.width ??
        sceneOrContext?.dimensions?.sceneRect?.width ??
        sceneOrContext?.dimensions?.width ??
        sceneOrContext?.dimensions?.sceneWidth ??
        sceneOrContext?.data?.width ??
        sceneOrContext?._source?.width
    );

  const height =
    normaliseOptionalPositiveFiniteNumber(
      sceneOrContext?.sceneHeightPx ??
        sceneOrContext?.height ??
        sceneOrContext?.dimensions?.sceneRect?.height ??
        sceneOrContext?.dimensions?.height ??
        sceneOrContext?.dimensions?.sceneHeight ??
        sceneOrContext?.data?.height ??
        sceneOrContext?._source?.height
    );

  if (
    width !==
      null &&
    height !==
      null
  ) {
    return {
      sceneWidthPx:
        width,

      sceneHeightPx:
        height,

      sceneAreaPx:
        width *
          height
    };
  }

  const area =
    normaliseOptionalPositiveFiniteNumber(
      sceneOrContext?.sceneAreaPx ??
        sceneOrContext?.areaPx ??
        sceneOrContext?.dimensions?.sceneRect?.area ??
        sceneOrContext?.dimensions?.area
    );

  if (
    area !==
      null
  ) {
    return {
      sceneWidthPx:
        width,

      sceneHeightPx:
        height,

      sceneAreaPx:
        area
    };
  }

  const canvasSize =
    resolveActiveCanvasScenePopulationSize(
      sceneOrContext
    );

  if (
    canvasSize
  ) {
    return canvasSize;
  }

  return {
    sceneWidthPx:
      width,

    sceneHeightPx:
      height,

    sceneAreaPx:
      null
  };
}

/**
 * Resolve Scene size from the active canvas when the Scene document does not
 * expose usable dimensions.
 *
 * Foundry may expose the unpadded Scene bounds only through canvas.dimensions
 * after a Scene padding/resolution change. This fallback is limited to the
 * active Scene so tests and off-canvas Scene documents do not accidentally read
 * unrelated canvas state.
 *
 * @param {object|null} sceneOrContext - Scene document or plain context.
 * @returns {{sceneWidthPx:number,sceneHeightPx:number,sceneAreaPx:number}|null} Canvas size.
 */
function resolveActiveCanvasScenePopulationSize(
  sceneOrContext
) {
  const canvas =
    globalThis.canvas;

  if (
    !canvas?.dimensions
  ) {
    return null;
  }

  if (
    sceneOrContext &&
    canvas.scene &&
    sceneOrContext !==
      canvas.scene &&
    normaliseOptionalSceneIdentifier(
      sceneOrContext?.sceneId ??
        sceneOrContext?.id ??
        sceneOrContext?._id
    ) !==
      normaliseOptionalSceneIdentifier(
        canvas.scene?.id ??
          canvas.scene?._id
      )
  ) {
    return null;
  }

  const dimensions =
    canvas.dimensions;

  const width =
    normaliseOptionalPositiveFiniteNumber(
      dimensions.sceneRect?.width ??
        dimensions.sceneWidth ??
        dimensions.width
    );

  const height =
    normaliseOptionalPositiveFiniteNumber(
      dimensions.sceneRect?.height ??
        dimensions.sceneHeight ??
        dimensions.height
    );

  if (
    width ===
      null ||
    height ===
      null
  ) {
    return null;
  }

  return {
    sceneWidthPx:
      width,

    sceneHeightPx:
      height,

    sceneAreaPx:
      width *
        height
  };
}

/**
 * Normalise an optional positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Positive finite number or null.
 */
function normaliseOptionalPositiveFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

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
    : null;
}

/**
 * Normalise an optional Scene identifier.
 *
 * @param {unknown} value - Candidate Scene identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalSceneIdentifier(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier.length >
    0
    ? identifier
    : null;
}
