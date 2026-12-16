// Purpose: Normalize and draw transient token movement diagnostics.

import {
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_STYLES,
  DEBUG_OVERLAY_LABEL_OFFSETS
} from "./debugOverlayConstants.js";

import {
  drawLine,
  drawCircle,
  drawCircleOutline,
  addWorldTextLabel
} from "./debugOverlayDrawingPrimitives.js";

import {
  normalisePointSnapshot,
  resolveNonNegativeFiniteNumber,
  resolveNullableFiniteNumber,
  normaliseOptionalString,
  formatDebugNumber,
  formatDurationMs,
  resolveNonNegativeInteger
} from "./debugOverlayValueUtils.js";

import {
  normaliseElevationBandForDebug,
  createLevelShortLabel
} from "./debugOverlayLevelValues.js";

/**
 * Draw recent token movement diagnostics.
 *
 * Token movement context is generic per-frame environmental data. This overlay
 * draws it as inert local GM-only debug information: movement path, previous
 * and current centres, token radius, speed, distance, smooth/snap
 * classification, and remaining impulse lifetime. It never reads Token
 * documents directly and never blocks token interaction.
 *
 * @param {object} state - Mutable debug state.
 * @param {object|null} tokenMovementContext - Token movement context snapshot.
 */
export function drawTokenMovementSegments(
  state,
  tokenMovementContext
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.TOKEN_MOVEMENT];

  if (!graphics) {
    return;
  }

  const segments =
    Array.isArray(
      tokenMovementContext?.segments
    )
      ? tokenMovementContext.segments
      : [];

  for (
    const segment of
    segments
  ) {
    const movementSegment =
      normaliseTokenMovementSegmentSnapshot(
        segment,
        tokenMovementContext
      );

    if (!movementSegment) {
      continue;
    }

    drawLine(
      graphics,
      movementSegment.previousCenterX,
      movementSegment.previousCenterY,
      movementSegment.centerX,
      movementSegment.centerY,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_LINE
    );

    drawCircle(
      graphics,
      movementSegment.previousCenterX,
      movementSegment.previousCenterY,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_START.radius,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_START.colour,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_START.alpha
    );

    drawCircle(
      graphics,
      movementSegment.centerX,
      movementSegment.centerY,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_END.radius,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_END.colour,
      DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_END.alpha
    );

    if (
      movementSegment.radiusPx >
        0
    ) {
      drawCircleOutline(
        graphics,
        movementSegment.centerX,
        movementSegment.centerY,
        movementSegment.radiusPx,
        DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_RADIUS.colour,
        DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_RADIUS.alpha,
        DEBUG_OVERLAY_STYLES.TOKEN_MOVEMENT_RADIUS.width
      );
    }

    addWorldTextLabel(
      state,
      createTokenMovementLabel(
        movementSegment
      ),
      movementSegment.centerX,
      movementSegment.centerY +
        DEBUG_OVERLAY_LABEL_OFFSETS.TOKEN_MOVEMENT,
      {
        background:
          true,
        anchor:
          "centre"
      }
    );
  }
}

/**
 * Normalise one token movement segment for debug drawing.
 *
 * @param {object|null} segment - Candidate movement segment.
 * @param {object|null} context - Parent movement context.
 * @returns {object|null} Normalised movement segment or null.
 */
function normaliseTokenMovementSegmentSnapshot(
  segment,
  context
) {
  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return null;
  }

  const currentPoint =
    normalisePointSnapshot(
      segment.currentCenter
    ) ??
    normalisePointSnapshot(
      {
        x:
          segment.centerX,

        y:
          segment.centerY
      }
    );

  const previousPoint =
    normalisePointSnapshot(
      segment.previousCenter
    ) ??
    normalisePointSnapshot(
      {
        x:
          segment.previousCenterX,

        y:
          segment.previousCenterY
      }
    );

  if (
    !currentPoint ||
    !previousPoint
  ) {
    return null;
  }

  const distancePx =
    resolveNonNegativeFiniteNumber(
      segment.distancePx,
      Math.hypot(
        currentPoint.x -
          previousPoint.x,
        currentPoint.y -
          previousPoint.y
      )
    );

  const currentTime =
    resolveNullableFiniteNumber(
      context?.currentTime
    ) ??
    Date.now();

  const movedAt =
    resolveNullableFiniteNumber(
      segment.movedAt
    );

  const expiresAt =
    resolveNullableFiniteNumber(
      segment.expiresAt
    );

  const ageMs =
    resolveNonNegativeFiniteNumber(
      segment.segmentAgeMs,
      movedAt ===
        null
        ? 0
        : Math.max(
            0,
            currentTime -
              movedAt
          )
    );

  const remainingImpulseMs =
    resolveNonNegativeFiniteNumber(
      segment.remainingImpulseMs,
      expiresAt ===
        null
        ? 0
        : Math.max(
            0,
            expiresAt -
              currentTime
          )
    );

  return {
    tokenId:
      normaliseOptionalString(
        segment.tokenId
      ) ??
      "unknown",

    tokenName:
      normaliseOptionalString(
        segment.tokenName
      ) ??
      normaliseOptionalString(
        segment.name
      ) ??
      normaliseOptionalString(
        segment.tokenId
      ) ??
      "Token",

    centerX:
      currentPoint.x,

    centerY:
      currentPoint.y,

    previousCenterX:
      previousPoint.x,

    previousCenterY:
      previousPoint.y,

    distancePx,

    speedPxPerSecond:
      resolveNonNegativeFiniteNumber(
        segment.speedPxPerSecond,
        0
      ),

    radiusPx:
      resolveNonNegativeFiniteNumber(
        segment.radiusPx,
        0
      ),

    movementKind:
      normaliseOptionalString(
        segment.movementKind ??
        segment.kind ??
        segment.classification
      ) ??
      "movement",

    levelProvider:
      normaliseOptionalString(
        segment.levelProvider ??
        segment.tokenLevelProvider
      ),

    levelId:
      normaliseOptionalString(
        segment.levelId ??
        segment.tokenLevelId
      ),

    levelLabel:
      normaliseOptionalString(
        segment.levelLabel ??
        segment.tokenLevelLabel
      ),

    elevationBand:
      normaliseElevationBandForDebug(
        segment.elevationBand ??
        segment.tokenElevationBand
      ),

    levelCompatibility:
      normaliseOptionalString(
        segment.levelCompatibility
      ),

    canSquashByLevel:
      segment.canSquashByLevel !==
        false,

    hidden:
      segment.hidden ===
        true,

    ageMs,

    remainingImpulseMs
  };
}

/**
 * Create a compact label for one token movement segment.
 *
 * @param {object} segment - Normalised token movement segment.
 * @returns {string} Label text.
 */
function createTokenMovementLabel(
  segment
) {
  const lines = [
    `${segment.tokenName} movement`,
    `${segment.movementKind}${segment.hidden ? " hidden" : ""}`,
    `d=${formatDebugNumber(segment.distancePx, 0)} px  v=${formatDebugNumber(segment.speedPxPerSecond, 0)} px/s`,
    `age=${formatDurationMs(segment.ageMs)}  ttl=${formatDurationMs(segment.remainingImpulseMs)}`
  ];

  const levelLabel =
    createLevelShortLabel(
      segment
    );

  if (
    levelLabel
  ) {
    lines.push(
      `level=${levelLabel}${segment.canSquashByLevel ? "" : " no-squash"}`
    );
  }

  if (
    segment.radiusPx >
      0
  ) {
    lines.push(
      `r=${formatDebugNumber(segment.radiusPx, 0)} px`
    );
  }

  return lines.join(
    "\n"
  );
}

/**
 * Resolve the latest generic token movement context from runtime state.
 *
 * The context is written by animation.js and tokenMovementContext.js. It is
 * already plain data, but this normaliser keeps the debug overlay tolerant of
 * transitional or malformed runtime state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Token movement context summary.
 */
export function resolveRuntimeTokenMovementContext(
  runtime
) {
  const context =
    runtime?.tokenMovementContext;

  const currentTime =
    resolveNullableFiniteNumber(
      context?.currentTime
    ) ??
    Date.now();

  const segments =
    Array.isArray(
      context?.segments
    )
      ? context.segments
      : [];

  const normalisedSegments =
    segments
      .map(
        (segment) =>
          normaliseTokenMovementSegmentSnapshot(
            segment,
            {
              currentTime
            }
          )
      )
      .filter(
        Boolean
      );

  return Object.freeze({
    movedAt:
      resolveNullableFiniteNumber(
        context?.movedAt
      ),

    currentTime,

    segmentCount:
      resolveNonNegativeInteger(
        context?.segmentCount,
        normalisedSegments.length
      ),

    movingTokenIds:
      Array.isArray(
        context?.movingTokenIds
      )
        ? Object.freeze(
            context.movingTokenIds.slice()
          )
        : Object.freeze(
            normalisedSegments.map(
              (segment) =>
                segment.tokenId
            )
          ),

    movingTokenNames:
      Array.isArray(
        context?.movingTokenNames
      )
        ? Object.freeze(
            context.movingTokenNames.slice()
          )
        : Object.freeze(
            normalisedSegments.map(
              (segment) =>
                segment.tokenName
            )
          ),

    segments:
      Object.freeze(
        normalisedSegments
      )
  });
}
