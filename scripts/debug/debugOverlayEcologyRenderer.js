// Purpose: Resolve ecology nodes and draw their food, influence and targeting diagnostics.

import {
  DEBUG_OVERLAY_LAYER_NAMES,
  DEBUG_OVERLAY_STYLES
} from "./debugOverlayConstants.js";

import {
  drawCircleOutline,
  drawCircle,
  addWorldTextLabel
} from "./debugOverlayDrawingPrimitives.js";

import {
  normalisePointSnapshot,
  normaliseOptionalString,
  resolveNonNegativeFiniteNumber,
  resolveNullableNonNegativeFiniteNumber,
  resolveNullablePositiveFiniteNumber,
  formatDebugNumber,
  firstNonEmptyArray
} from "./debugOverlayValueUtils.js";

import {
  normaliseElevationBandForDebug,
  createLevelShortLabel
} from "./debugOverlayLevelValues.js";

/**
 * Draw generic invisible ecology node diagnostics when runtime data is available.
 *
 * @param {object} state - Mutable debug state.
 * @param {readonly object[]} resourceNodes - Ecology-node snapshots.
 */
export function drawResourceNodes(
  state,
  resourceNodes
) {
  const graphics =
    state.layers?.[DEBUG_OVERLAY_LAYER_NAMES.RESOURCE_NODES];

  if (
    !graphics ||
    !Array.isArray(
      resourceNodes
    )
  ) {
    return;
  }

  for (
    const resourceNode of resourceNodes
  ) {
    const node =
      normaliseEcologyNodeSnapshotForDebug(
        resourceNode
      );

    if (!node) {
      continue;
    }

    const style =
      resolveEcologyNodeDebugStyle(
        node
      );

    if (
      node.radiusPx >
        0
    ) {
      drawCircleOutline(
        graphics,
        node.x,
        node.y,
        node.radiusPx,
        style.colour,
        0.18,
        1
      );
    }

    if (
      node.depletionRadiusPx >
        0
    ) {
      drawCircleOutline(
        graphics,
        node.x,
        node.y,
        node.depletionRadiusPx,
        style.colour,
        0.34,
        2
      );
    }

    drawCircle(
      graphics,
      node.x,
      node.y,
      style.radius,
      style.colour,
      style.alpha
    );

    addWorldTextLabel(
      state,
      createEcologyNodeDebugLabel(
        node
      ),
      node.x,
      node.y -
        20,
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
 * Normalise one ecology node for debug drawing.
 *
 * @param {object|null} node - Candidate ecology node.
 * @returns {object|null} Normalised node or null.
 */
function normaliseEcologyNodeSnapshotForDebug(
  node
) {
  const point =
    normalisePointSnapshot(
      node
    );

  if (!point) {
    return null;
  }

  return {
    id:
      normaliseOptionalString(
        node?.id
      ),

    kind:
      normaliseOptionalString(
        node?.kind ??
        node?.type
      ) ??
      "generic-attractor",

    polarity:
      normaliseOptionalString(
        node?.polarity
      ) ??
      "attract",

    x:
      point.x,

    y:
      point.y,

    radiusPx:
      resolveNonNegativeFiniteNumber(
        node?.radiusPx ??
        node?.radius,
        0
      ),

    strength:
      resolveNonNegativeFiniteNumber(
        Math.abs(
          Number(
            node?.strength ??
            node?.magnitude ??
            0
          )
        ),
        0
      ),

    baseStrength:
      resolveNonNegativeFiniteNumber(
        Math.abs(
          Number(
            node?.baseStrength ??
            node?.initialStrength ??
            node?.attractionStrength ??
            node?.strength ??
            0
          )
        ),
        0
      ),

    foodHealth:
      resolveNullableNonNegativeFiniteNumber(
        node?.foodHealth ??
        node?.currentFoodHealth ??
        node?.health ??
        node?.currentHealth
      ),

    foodMaxHealth:
      resolveNullablePositiveFiniteNumber(
        node?.foodMaxHealth ??
        node?.maxFoodHealth ??
        node?.maxHealth ??
        node?.maximumHealth
      ),

    depletionRadiusPx:
      resolveNonNegativeFiniteNumber(
        node?.depletionRadiusPx ??
        node?.feedingRadiusPx ??
        node?.consumeRadiusPx,
        0
      ),

    depletionPerAntPerSecond:
      resolveNonNegativeFiniteNumber(
        node?.depletionPerAntPerSecond ??
        node?.foodDepletionPerAntPerSecond ??
        node?.depletionRate,
        0
      ),

    enabled:
      node?.enabled !==
        false,

    label:
      normaliseOptionalString(
        node?.label ??
        node?.name
      ),

    levelProvider:
      normaliseOptionalString(
        node?.levelProvider ??
        node?.provider
      ),

    levelId:
      normaliseOptionalString(
        node?.levelId
      ),

    levelLabel:
      normaliseOptionalString(
        node?.levelLabel ??
        node?.levelName
      ),

    elevationBand:
      normaliseElevationBandForDebug(
        node?.elevationBand
      ),

    populationIds:
      Array.isArray(
        node?.populationIds
      )
        ? node.populationIds
        : [],

    typeIds:
      Array.isArray(
        node?.typeIds
      )
        ? node.typeIds
        : [],

    presetIds:
      Array.isArray(
        node?.presetIds
      )
        ? node.presetIds
        : []
  };
}

/**
 * Resolve the debug style for one ecology node.
 *
 * @param {object} node - Normalised node.
 * @returns {object} Style object.
 */
function resolveEcologyNodeDebugStyle(
  node
) {
  if (
    node.polarity ===
      "repel"
  ) {
    return DEBUG_OVERLAY_STYLES.TRAIL_NEGATIVE_INFLUENCE;
  }

  if (
    node.polarity ===
      "neutral"
  ) {
    return DEBUG_OVERLAY_STYLES.RESOURCE_NODE;
  }

  return DEBUG_OVERLAY_STYLES.TRAIL_POSITIVE_INFLUENCE;
}

/**
 * Create a compact debug label for one ecology node.
 *
 * @param {object} node - Normalised node.
 * @returns {string} Label text.
 */
function createEcologyNodeDebugLabel(
  node
) {
  const lines = [
    node.label ??
      node.kind
  ];

  if (
    node.foodHealth !==
      null &&
    node.foodMaxHealth !==
      null
  ) {
    lines.push(
      `food=${formatDebugNumber(node.foodHealth, 0)}/${formatDebugNumber(node.foodMaxHealth, 0)}`
    );

    lines.push(
      `${node.polarity} attraction=${formatDebugNumber(node.strength, 2)}/${formatDebugNumber(node.baseStrength, 2)}`
    );
  } else {
    lines.push(
      `${node.polarity} attraction=${formatDebugNumber(node.strength, 2)}`
    );
  }

  lines.push(
    `radius=${formatDebugNumber(node.radiusPx, 0)}`
  );

  if (
    node.depletionRadiusPx >
      0
  ) {
    lines.push(
      `feed radius=${formatDebugNumber(node.depletionRadiusPx, 0)}`
    );
  }

  const levelLabel =
    createLevelShortLabel(
      node
    );

  if (levelLabel) {
    lines.push(
      `level=${levelLabel}`
    );
  }

  const targetSummary =
    createEcologyNodeTargetSummary(
      node
    );

  if (targetSummary) {
    lines.push(
      targetSummary
    );
  }

  if (node.enabled === false) {
    lines.push(
      "disabled"
    );
  }

  return lines.join(
    "\n"
  );
}

/**
 * Create a compact targeting summary for one ecology node.
 *
 * @param {object} node - Normalised node.
 * @returns {string|null} Summary or null.
 */
function createEcologyNodeTargetSummary(
  node
) {
  const parts = [];

  if (node.populationIds.length > 0) {
    parts.push(
      `pop:${node.populationIds.length}`
    );
  }

  if (node.typeIds.length > 0) {
    parts.push(
      `type:${node.typeIds.length}`
    );
  }

  if (node.presetIds.length > 0) {
    parts.push(
      `preset:${node.presetIds.length}`
    );
  }

  return parts.length >
    0
    ? `targets ${parts.join(" ")}`
    : null;
}

/**
 * Resolve natural food-source diagnostics from the live ecology service.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Natural food-source summary or null.
 */
export function resolveRuntimeNaturalFoodSourceSummary(
  runtime
) {
  const service =
    resolveRuntimeEcologyService(
      runtime
    );

  if (
    service &&
    typeof service.createNaturalFoodSourceDiagnosticSnapshot ===
      "function"
  ) {
    try {
      return service.createNaturalFoodSourceDiagnosticSnapshot();
    } catch {
      // Fall through to runtime state below.
    }
  }

  const state =
    runtime?.ecology?.naturalFoodSources;

  return state &&
    typeof state ===
      "object" &&
    !Array.isArray(
      state
    )
    ? state
    : null;
}

function resolveRuntimeEcologyService(
  runtime
) {
  return typeof runtime?.getEcologyRuntimeService ===
    "function"
    ? runtime.getEcologyRuntimeService()
    : runtime?.ecologyService ??
      null;
}

export function resolveRuntimeResourceNodes(
  runtime
) {
  const serviceNodes =
    resolveRuntimeEcologyServiceNodes(
      runtime
    );

  return firstNonEmptyArray(
    runtime?.ecology?.nodes,
    serviceNodes,
    runtime?.ecology?.debugSnapshot?.nodes,
    runtime?.ecologyNodes,
    runtime?.debugOverlay?.ecologyNodes,
    runtime?.debug?.ecologyNodes,
    runtime?.sceneState?.ecologyNodes,
    runtime?.debugOverlay?.resourceNodes,
    runtime?.debug?.resourceNodes,
    runtime?.resourceNodes,
    runtime?.resources,
    runtime?.sceneState?.resourceNodes
  );
}

/**
 * Resolve live ecology nodes from the composed runtime service when available.
 *
 * Debug overlay snapshots can contain older empty resource-node arrays. The
 * renderer therefore asks the live ecology service first and only falls back to
 * debug/resource snapshots when no live ecology nodes exist. This keeps newly
 * added API test nodes visible immediately without requiring a Scene rebuild.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {readonly object[]|null} Service ecology nodes or null.
 */
function resolveRuntimeEcologyServiceNodes(
  runtime
) {
  const service =
    resolveRuntimeEcologyService(
      runtime
    );

  if (
    service &&
    typeof service.getNodes ===
      "function"
  ) {
    try {
      const nodes =
        service.getNodes({
          includeInactive:
            true
        });

      return Array.isArray(
        nodes
      )
        ? nodes
        : null;
    } catch {
      return null;
    }
  }

  return null;
}
