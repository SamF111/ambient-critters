// scripts/debug/debugOverlayTrailRenderer.js

import {
  TRAIL_ENDPOINT_KINDS,
  TRAIL_INFLUENCE_KINDS
} from "../simulation/trails/trailEcology.js";

import {
  DEBUG_OVERLAY_LABEL_OFFSETS,
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_STYLES
} from "./debugOverlayConstants.js";

import {
  addWorldTextLabel,
  drawCircle,
  drawCircleOutline,
  drawPolyline
} from "./debugOverlayDrawingPrimitives.js";

import {
  formatDebugNumber,
  formatDurationMs,
  normaliseOptionalString,
  normalisePointSnapshot,
  normaliseTrailEndpointSnapshot,
  resolveNonNegativeFiniteNumber,
  resolveNullableFiniteNumber,
  resolvePositiveFiniteNumber,
  resolveTrailPoints
} from "./debugOverlayValueUtils.js";
/**
 * Draw generated procedural trails.
 *
 * @param {object} state - Mutable debug state.
 * @param {readonly object[]} trails - Procedural trail snapshots.
 */
export function drawTrails(
  state,
  trails
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.TRAILS];

  if (
    !graphics ||
    !Array.isArray(
      trails
    )
  ) {
    return;
  }

  for (
    const trail of
    trails
  ) {
    const points =
      resolveTrailPoints(
        trail
      );

    if (
      points.length <
        2
    ) {
      continue;
    }

    drawPolyline(
      graphics,
      points,
      DEBUG_OVERLAY_STYLES.TRAIL_LINE
    );

    drawTrailEndpoint(
      state,
      graphics,
      trail,
      trail?.sourceEndpoint,
      points[0],
      TRAIL_ENDPOINT_KINDS.SOURCE
    );

    drawTrailEndpoint(
      state,
      graphics,
      trail,
      trail?.sinkEndpoint,
      points[
        points.length -
          1
      ],
      TRAIL_ENDPOINT_KINDS.SINK
    );

    drawTrailInfoLabel(
      state,
      trail,
      points
    );
  }
}

/**
 * Draw generic trail influence diagnostics.
 *
 * Positive and negative influences are shown as point markers with an optional
 * radius ring. Negative influences created by squashing therefore become
 * visible immediately in the GM debug overlay, while the existing trail labels
 * continue to show reduced trail strength.
 *
 * @param {object} state - Mutable debug state.
 * @param {readonly object[]} trailInfluences - Trail influence snapshots.
 */
export function drawTrailInfluences(
  state,
  trailInfluences
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.TRAIL_INFLUENCES];

  if (
    !graphics ||
    !Array.isArray(
      trailInfluences
    )
  ) {
    return;
  }

  for (
    const influence of
    trailInfluences
  ) {
    const influenceSnapshot =
      normaliseTrailInfluenceSnapshot(
        influence
      );

    if (!influenceSnapshot) {
      continue;
    }

    drawTrailInfluence(
      state,
      graphics,
      influenceSnapshot
    );
  }
}

/**
 * Draw one trail influence marker and label.
 *
 * @param {object} state - Mutable debug state.
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} influence - Normalised influence snapshot.
 */
function drawTrailInfluence(
  state,
  graphics,
  influence
) {
  const style =
    resolveTrailInfluenceStyle(
      influence
    );

  drawCircleOutline(
    graphics,
    influence.x,
    influence.y,
    influence.radiusPx,
    style.colour,
    DEBUG_OVERLAY_STYLES.TRAIL_INFLUENCE_RADIUS.alpha,
    DEBUG_OVERLAY_STYLES.TRAIL_INFLUENCE_RADIUS.width
  );

  drawCircle(
    graphics,
    influence.x,
    influence.y,
    style.radius,
    style.colour,
    style.alpha
  );

  addWorldTextLabel(
    state,
    createTrailInfluenceLabel(
      influence
    ),
    influence.x,
    influence.y +
      DEBUG_OVERLAY_LABEL_OFFSETS.TRAIL_INFLUENCE,
    {
      background:
        true,
      anchor:
        "centre"
    }
  );
}

/**
 * Normalise one trail influence for debug drawing.
 *
 * @param {object|null} influence - Candidate influence.
 * @returns {object|null} Influence snapshot or null.
 */
function normaliseTrailInfluenceSnapshot(
  influence
) {
  const point =
    normalisePointSnapshot(
      influence
    );

  if (!point) {
    return null;
  }

  const kind =
    normaliseOptionalString(
      influence?.kind
    ) === TRAIL_INFLUENCE_KINDS.NEGATIVE
      ? TRAIL_INFLUENCE_KINDS.NEGATIVE
      : TRAIL_INFLUENCE_KINDS.POSITIVE;

  return {
    kind,

    x:
      point.x,

    y:
      point.y,

    radiusPx:
      resolvePositiveFiniteNumber(
        influence?.radiusPx,
        0
      ),

    magnitude:
      resolveNonNegativeFiniteNumber(
        influence?.magnitude,
        0
      ),

    source:
      normaliseOptionalString(
        influence?.source
      ),

    reason:
      normaliseOptionalString(
        influence?.metadata?.reason ??
        influence?.reason
      ),

    createdAt:
      resolveNullableFiniteNumber(
        influence?.createdAt
      ),

    expiresAt:
      resolveNullableFiniteNumber(
        influence?.expiresAt
      )
  };
}

/**
 * Resolve the style used for one trail influence.
 *
 * @param {object} influence - Influence snapshot.
 * @returns {object} Influence marker style.
 */
function resolveTrailInfluenceStyle(
  influence
) {
  return influence.kind ===
    TRAIL_INFLUENCE_KINDS.NEGATIVE
    ? DEBUG_OVERLAY_STYLES.TRAIL_NEGATIVE_INFLUENCE
    : DEBUG_OVERLAY_STYLES.TRAIL_POSITIVE_INFLUENCE;
}

/**
 * Create one compact trail influence label.
 *
 * @param {object} influence - Influence snapshot.
 * @returns {string} Influence label.
 */
function createTrailInfluenceLabel(
  influence
) {
  const lines = [
    influence.kind ===
      TRAIL_INFLUENCE_KINDS.NEGATIVE
      ? "Negative Influence"
      : "Positive Influence"
  ];

  lines.push(
    [
      `m=${formatDebugNumber(influence.magnitude, 2)}`,
      influence.radiusPx > 0
        ? `r=${formatDebugNumber(influence.radiusPx, 0)}`
        : null
    ].filter(
      Boolean
    ).join(
      " "
    )
  );

  if (
    influence.reason
  ) {
    lines.push(
      influence.reason
    );
  }

  const remainingMs =
    resolveInfluenceRemainingMs(
      influence
    );

  if (
    remainingMs !==
      null
  ) {
    lines.push(
      `ttl=${formatDurationMs(remainingMs)}`
    );
  }

  return lines.join(
    "\n"
  );
}

/**
 * Resolve one influence's remaining lifetime.
 *
 * @param {object} influence - Influence snapshot.
 * @returns {number|null} Remaining duration in milliseconds or null.
 */
function resolveInfluenceRemainingMs(
  influence
) {
  if (
    influence.expiresAt ===
      null
  ) {
    return null;
  }

  return Math.max(
    0,
    influence.expiresAt -
      Date.now()
  );
}

/**
 * Draw one ecological trail endpoint.
 *
 * Source and sink markers are deliberately different. Off-scene endpoints are
 * drawn larger and labelled explicitly so the GM can confirm that trails are
 * intended to leave or enter the visible Scene rather than abruptly reverse.
 *
 * @param {object} state - Mutable debug state.
 * @param {object} graphics - PIXI.Graphics.
 * @param {object} trail - Trail snapshot.
 * @param {object|null} endpoint - Endpoint snapshot.
 * @param {object} fallbackPoint - Fallback endpoint point.
 * @param {string} fallbackKind - Fallback endpoint kind.
 */
function drawTrailEndpoint(
  state,
  graphics,
  trail,
  endpoint,
  fallbackPoint,
  fallbackKind
) {
  const endpointSnapshot =
    normaliseTrailEndpointSnapshot(
      endpoint,
      fallbackPoint,
      fallbackKind
    );

  if (!endpointSnapshot) {
    return;
  }

  const style =
    resolveTrailEndpointStyle(
      endpointSnapshot
    );

  drawCircle(
    graphics,
    endpointSnapshot.x,
    endpointSnapshot.y,
    style.radius,
    style.colour,
    style.alpha
  );

  addWorldTextLabel(
    state,
    createTrailEndpointLabel(
      endpointSnapshot,
      trail
    ),
    endpointSnapshot.x,
    endpointSnapshot.y +
      resolveTrailEndpointLabelOffset(
        endpointSnapshot
      ),
    {
      background:
        true,
      anchor:
        "centre"
    }
  );
}

/**
 * Draw a compact lifecycle/strength label near the middle of one trail.
 *
 * @param {object} state - Mutable debug state.
 * @param {object} trail - Trail snapshot.
 * @param {readonly object[]} points - Normalised trail points.
 */
function drawTrailInfoLabel(
  state,
  trail,
  points
) {
  const label =
    createTrailInfoLabel(
      trail
    );

  if (!label) {
    return;
  }

  const labelPoint =
    points[
      Math.floor(
        points.length /
          2
      )
    ];

  if (!labelPoint) {
    return;
  }

  addWorldTextLabel(
    state,
    label,
    labelPoint.x,
    labelPoint.y +
      DEBUG_OVERLAY_LABEL_OFFSETS.TRAIL_INFO,
    {
      background:
        true,
      anchor:
        "centre"
    }
  );
}

/**
 * Resolve the style used for one trail endpoint marker.
 *
 * @param {object} endpoint - Endpoint snapshot.
 * @returns {object} Endpoint marker style.
 */
function resolveTrailEndpointStyle(
  endpoint
) {
  if (
    endpoint.kind ===
      TRAIL_ENDPOINT_KINDS.SINK
  ) {
    return endpoint.offScene
      ? DEBUG_OVERLAY_STYLES.TRAIL_OFF_SCENE_SINK_ENDPOINT
      : DEBUG_OVERLAY_STYLES.TRAIL_SINK_ENDPOINT;
  }

  return endpoint.offScene
    ? DEBUG_OVERLAY_STYLES.TRAIL_OFF_SCENE_SOURCE_ENDPOINT
    : DEBUG_OVERLAY_STYLES.TRAIL_SOURCE_ENDPOINT;
}

/**
 * Resolve label offset for one trail endpoint.
 *
 * @param {object} endpoint - Endpoint snapshot.
 * @returns {number} Y offset in pixels.
 */
function resolveTrailEndpointLabelOffset(
  endpoint
) {
  return endpoint.kind ===
    TRAIL_ENDPOINT_KINDS.SINK
    ? DEBUG_OVERLAY_LABEL_OFFSETS.TRAIL_SINK_ENDPOINT
    : DEBUG_OVERLAY_LABEL_OFFSETS.TRAIL_SOURCE_ENDPOINT;
}

/**
 * Create one trail endpoint label.
 *
 * @param {object} endpoint - Endpoint snapshot.
 * @param {object} trail - Trail snapshot.
 * @returns {string} Endpoint label.
 */
function createTrailEndpointLabel(
  endpoint,
  trail
) {
  const role =
    endpoint.kind ===
      TRAIL_ENDPOINT_KINDS.SINK
      ? "Sink"
      : "Source";

  const placement =
    endpoint.offScene
      ? "Off-scene"
      : "Trail";

  const lines = [
    `${placement} ${role}`
  ];

  const strength =
    Number(
      trail?.strength
    );

  if (
    Number.isFinite(
      strength
    )
  ) {
    lines.push(
      `s=${formatDebugNumber(strength, 2)}`
    );
  }

  return lines.join(
    "\n"
  );
}

/**
 * Create one compact trail lifecycle label.
 *
 * @param {object} trail - Trail snapshot.
 * @returns {string|null} Label or null.
 */
function createTrailInfoLabel(
  trail
) {
  const lines = [];

  const label =
    createShortTrailLabel(
      trail
    );

  if (label) {
    lines.push(
      label
    );
  }

  const lifecycleState =
    normaliseOptionalString(
      trail?.lifecycleState ??
      trail?.state
    );

  const strength =
    Number(
      trail?.strength
    );

  const decayPerSecond =
    Number(
      trail?.decayPerSecond
    );

  if (
    lifecycleState ||
    Number.isFinite(
      strength
    )
  ) {
    lines.push(
      [
        lifecycleState ??
          "trail",
        Number.isFinite(
          strength
        )
          ? `s=${formatDebugNumber(strength, 2)}`
          : null
      ].filter(
        Boolean
      ).join(
        " "
      )
    );
  }

  if (
    Number.isFinite(
      decayPerSecond
    ) &&
    decayPerSecond >
      0
  ) {
    lines.push(
      `decay=${formatDebugNumber(decayPerSecond, 4)}/s`
    );
  }

  const ageMs =
    resolveTrailAgeMs(
      trail
    );

  if (
    ageMs !==
      null
  ) {
    lines.push(
      `age=${formatDurationMs(ageMs)}`
    );
  }

  return lines.length > 0
    ? lines.join(
        "\n"
      )
    : null;
}

/**
 * Create a short stable label for one trail.
 *
 * @param {object} trail - Trail snapshot.
 * @returns {string|null} Label or null.
 */
function createShortTrailLabel(
  trail
) {
  const id =
    normaliseOptionalString(
      trail?.id
    );

  if (!id) {
    return null;
  }

  if (
    id.length <=
      18
  ) {
    return id;
  }

  return `${id.slice(
    0,
    15
  )}...`;
}

/**
 * Resolve trail age from createdAt.
 *
 * @param {object} trail - Trail snapshot.
 * @returns {number|null} Age in milliseconds or null.
 */
function resolveTrailAgeMs(
  trail
) {
  const createdAt =
    Number(
      trail?.createdAt
    );

  if (
    !Number.isFinite(
      createdAt
    ) ||
    createdAt <=
      0
  ) {
    return null;
  }

  return Math.max(
    0,
    Date.now() -
      createdAt
  );
}
