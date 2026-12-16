// scripts/simulation/ecology/ecologyNodes.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_ECOLOGY_NODE_KINDS,
  CRITTER_ECOLOGY_NODE_POLARITIES,
  DEFAULT_CRITTER_ECOLOGY_NODE_RADIUS_PX,
  DEFAULT_CRITTER_ECOLOGY_NODE_STRENGTH,
  DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND,
  DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX,
  DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH,
  DEFAULT_CRITTER_LEVEL_ELEVATION_BAND
} from "../../module/moduleConstants.js";

/**
 * Purpose
 *
 * This module defines the generic invisible ecology node contract used by
 * Stage 5. Nodes are plain serialisable world-space influences such as food,
 * refuse, light, darkness, shelter, water, hazards, and disturbances. They do
 * not read Foundry documents, mutate Scene data, move critters, draw debug
 * graphics, or own species behaviour.
 */

const ALL_TARGETS =
  Object.freeze([]);

// Only module-created nodes have immutable query fields and target lists.
const ownedEcologyNodes = new WeakSet();

/** Whether a node's query fields are immutable outputs of this normaliser. */
export function isOwnedEcologyNode(node) {
  return ownedEcologyNodes.has(node);
}

/**
 * Create one normalised ecology node.
 *
 * @param {object} options - Node values.
 * @returns {Readonly<object>|null} Ecology node or null when unusable.
 */
export function createEcologyNode(
  options = {}
) {
  if (
    !options ||
    typeof options !==
      "object" ||
    Array.isArray(
      options
    )
  ) {
    return null;
  }

  const point =
    normalisePoint(
      options
    );

  if (!point) {
    return null;
  }

  const kind =
    normaliseEcologyNodeKind(
      options.kind ??
      options.type
    );

  const createdAt =
    normaliseTimestamp(
      options.createdAt,
      Date.now()
    );

  const radiusPx =
    normalisePositiveNumber(
      options.radiusPx ??
      options.radius ??
      options.influenceRadiusPx,
      DEFAULT_CRITTER_ECOLOGY_NODE_RADIUS_PX
    );

  const strength =
    normaliseFiniteNumber(
      options.strength ??
      options.magnitude ??
      options.weight,
      DEFAULT_CRITTER_ECOLOGY_NODE_STRENGTH
    );

  const polarity =
    normaliseEcologyNodePolarity(
      options.polarity,
      resolveDefaultPolarityForKind(
        kind
      )
    );

  const foodState =
    normaliseFoodSourceState({
      ...options,
      strength,
      kind
    });

  const level =
    normaliseEcologyNodeLevel(
      options
    );

  const node = Object.freeze({
    id:
      normaliseOptionalIdentifier(
        options.id
      ) ??
      createStableEcologyNodeId({
        kind,
        point,
        createdAt
      }),

    kind,

    x:
      point.x,

    y:
      point.y,

    radiusPx,

    strength,

    baseStrength:
      foodState.baseStrength,

    foodHealth:
      foodState.foodHealth,

    foodMaxHealth:
      foodState.foodMaxHealth,

    depletionRadiusPx:
      foodState.depletionRadiusPx,

    depletionPerAntPerSecond:
      foodState.depletionPerAntPerSecond,

    depletedAt:
      foodState.depletedAt,

    polarity,

    enabled:
      options.enabled !==
        false,

    populationIds:
      normaliseIdentifierArray(
        options.populationIds ??
        options.populations ??
        options.populationId
      ),

    typeIds:
      normaliseIdentifierArray(
        options.typeIds ??
        options.critterTypeIds ??
        options.typeId ??
        options.critterTypeId
      ),

    presetIds:
      normaliseIdentifierArray(
        options.presetIds ??
        options.presets ??
        options.presetId
      ),

    levelProvider:
      level.levelProvider,

    levelId:
      level.levelId,

    levelLabel:
      level.levelLabel,

    elevationBand:
      level.elevationBand,

    createdAt,

    updatedAt:
      normaliseNullableTimestamp(
        options.updatedAt
      ),

    expiresAt:
      normaliseNullableTimestamp(
        options.expiresAt
      ),

    source:
      normaliseOptionalIdentifier(
        options.source ??
        options.sourceId
      ),

    label:
      normaliseOptionalString(
        options.label ??
        options.name
      ),

    metadata:
      normalisePlainMetadata(
        options.metadata
      )
  });
  ownedEcologyNodes.add(node);
  return node;
}

/**
 * Normalise a collection of ecology nodes.
 *
 * @param {unknown} value - Candidate node collection.
 * @returns {ReadonlyArray<Readonly<object>>} Normalised nodes.
 */
export function normaliseEcologyNodeCollection(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      []
    );
  }

  return Object.freeze(
    value
      .map(
        (node) =>
          createEcologyNode(
            node
          )
      )
      .filter(
        Boolean
      )
  );
}

/**
 * Determine whether a node is currently enabled and unexpired.
 *
 * @param {object|null} node - Ecology node.
 * @param {number|null} [currentTime=null] - Timestamp.
 * @returns {boolean} True when active.
 */
export function isEcologyNodeActive(
  node,
  currentTime = null
) {
  if (
    !node ||
    typeof node !==
      "object" ||
    node.enabled ===
      false
  ) {
    return false;
  }

  const expiresAt =
    normaliseNullableTimestamp(
      node.expiresAt
    );

  if (expiresAt === null) {
    return true;
  }

  const now =
    normaliseTimestamp(
      currentTime,
      Date.now()
    );

  return expiresAt >
    now;
}

/**
 * Determine whether a node matches one critter or population context.
 *
 * @param {object} options - Match values.
 * @returns {boolean} True when the node targets the critter/population.
 */
export function doesEcologyNodeTargetCritter(
  options = {}
) {
  const node =
    options.node;

  if (!node) {
    return false;
  }

  const critter =
    options.critter ??
    null;

  const population =
    options.population ??
    null;

  const preset =
    options.preset ??
    population?.preset ??
    null;

  return doesTargetListAllowIdentifier(
    node.populationIds,
    critter?.populationId ??
      critter?.populationEntryId ??
      population?.populationId ??
      population?.id ??
      population?.configuration?.populationId ??
      population?.configuration?.id
  ) &&
    doesTargetListAllowIdentifier(
      node.typeIds,
      critter?.typeId ??
        critter?.critterType?.typeId ??
        critter?.preset?.typeId ??
        preset?.typeId ??
        population?.typeId ??
        population?.preset?.typeId
    ) &&
    doesTargetListAllowIdentifier(
      node.presetIds,
      critter?.presetId ??
        critter?.preset?.id ??
        preset?.id ??
        population?.presetId ??
        population?.preset?.id
    );
}

/**
 * Determine whether a node is level-compatible with a population/critter band.
 *
 * @param {object} options - Level values.
 * @returns {boolean} True when compatible.
 */
export function doesEcologyNodeMatchLevel(
  options = {}
) {
  const node =
    options.node;

  if (!node) {
    return false;
  }

  const populationLevel =
    normaliseLevelDescriptor(
      options.critterLevel ??
      options.populationLevel ??
      options.level ??
      null
    );

  const nodeProvider =
    normaliseOptionalIdentifier(
      node.levelProvider
    ) ??
    "base";

  const populationProvider =
    normaliseOptionalIdentifier(
      populationLevel.levelProvider ??
      populationLevel.provider
    ) ??
    "base";

  if (
    nodeProvider !==
      populationProvider &&
    nodeProvider !==
      "base" &&
    populationProvider !==
      "base"
  ) {
    return false;
  }

  if (
    nodeProvider ===
      populationProvider &&
    nodeProvider !==
      "base" &&
    normaliseOptionalIdentifier(
      node.levelId
    ) &&
    normaliseOptionalIdentifier(
      populationLevel.levelId
    ) &&
    node.levelId !==
      populationLevel.levelId
  ) {
    return false;
  }

  return doElevationBandsOverlap(
    node.elevationBand,
    populationLevel.elevationBand
  );
}

/**
 * Score one node at one world-space point.
 *
 * @param {object} options - Score values.
 * @returns {Readonly<object>|null} Influence score or null outside radius.
 */
export function scoreEcologyNodeAtPoint(
  options = {}
) {
  const node =
    options.node;

  const point =
    normalisePoint(
      options
    );

  if (
    !node ||
    !point
  ) {
    return null;
  }

  const distancePx =
    Math.hypot(
      point.x -
        Number(
          node.x
        ),
      point.y -
        Number(
          node.y
        )
    );

  const radiusPx =
    normalisePositiveNumber(
      node.radiusPx,
      DEFAULT_CRITTER_ECOLOGY_NODE_RADIUS_PX
    );

  if (
    !Number.isFinite(
      distancePx
    ) ||
    distancePx >
      radiusPx
  ) {
    return null;
  }

  const falloff =
    radiusPx <=
      0
      ? 0
      : Math.max(
          0,
          1 -
            distancePx /
              radiusPx
        );

  const magnitude =
    Math.abs(
      normaliseFiniteNumber(
        node.strength,
        DEFAULT_CRITTER_ECOLOGY_NODE_STRENGTH
      )
    ) *
    falloff;

  const signedScore =
    node.polarity ===
      CRITTER_ECOLOGY_NODE_POLARITIES.REPEL
      ? -magnitude
      : node.polarity ===
        CRITTER_ECOLOGY_NODE_POLARITIES.NEUTRAL
        ? 0
        : magnitude;

  return Object.freeze({
    node,
    nodeId:
      node.id ??
      null,
    kind:
      node.kind ??
      CRITTER_ECOLOGY_NODE_KINDS.GENERIC_ATTRACTOR,
    polarity:
      node.polarity ??
      CRITTER_ECOLOGY_NODE_POLARITIES.ATTRACT,
    distancePx,
    radiusPx,
    falloff,
    magnitude,
    signedScore
  });
}

/**
 * Create a compact debug snapshot for one node.
 *
 * @param {object} node - Ecology node.
 * @returns {Readonly<object>|null} Debug snapshot or null.
 */
export function createEcologyNodeDebugSnapshot(
  node
) {
  const normalised =
    createEcologyNode(
      node
    );

  if (!normalised) {
    return null;
  }

  return Object.freeze({
    id:
      normalised.id,
    kind:
      normalised.kind,
    x:
      normalised.x,
    y:
      normalised.y,
    radiusPx:
      normalised.radiusPx,
    strength:
      normalised.strength,
    baseStrength:
      normalised.baseStrength,
    foodHealth:
      normalised.foodHealth,
    foodMaxHealth:
      normalised.foodMaxHealth,
    depletionRadiusPx:
      normalised.depletionRadiusPx,
    depletionPerAntPerSecond:
      normalised.depletionPerAntPerSecond,
    depletedAt:
      normalised.depletedAt,
    polarity:
      normalised.polarity,
    enabled:
      normalised.enabled,
    populationIds:
      normalised.populationIds,
    typeIds:
      normalised.typeIds,
    presetIds:
      normalised.presetIds,
    levelProvider:
      normalised.levelProvider,
    levelId:
      normalised.levelId,
    levelLabel:
      normalised.levelLabel,
    elevationBand:
      normalised.elevationBand,
    expiresAt:
      normalised.expiresAt,
    source:
      normalised.source,
    label:
      normalised.label
  });
}

/**
 * Create a collection debug summary.
 *
 * @param {readonly object[]} nodes - Ecology nodes.
 * @param {number|null} [currentTime=null] - Timestamp.
 * @returns {Readonly<object>} Summary.
 */
export function createEcologyNodeCollectionSummary(
  nodes,
  currentTime = null
) {
  const nodeList =
    normaliseEcologyNodeCollection(
      nodes
    );

  const activeNodes =
    nodeList.filter(
      (node) =>
        isEcologyNodeActive(
          node,
          currentTime
        )
    );

  const kindCounts =
    new Map();

  const polarityCounts =
    new Map();

  for (const node of activeNodes) {
    kindCounts.set(
      node.kind,
      (
        kindCounts.get(
          node.kind
        ) ??
        0
      ) +
      1
    );

    polarityCounts.set(
      node.polarity,
      (
        polarityCounts.get(
          node.polarity
        ) ??
        0
      ) +
      1
    );
  }

  return Object.freeze({
    nodeCount:
      nodeList.length,
    activeNodeCount:
      activeNodes.length,
    inactiveNodeCount:
      Math.max(
        0,
        nodeList.length -
          activeNodes.length
      ),
    kindCounts:
      Object.freeze(
        Object.fromEntries(
          kindCounts.entries()
        )
      ),
    polarityCounts:
      Object.freeze(
        Object.fromEntries(
          polarityCounts.entries()
        )
      )
  });
}

/**
 * Determine whether two vertical bands overlap.
 *
 * @param {object|null} first - First elevation band.
 * @param {object|null} second - Second elevation band.
 * @returns {boolean} True when overlapping.
 */
export function doElevationBandsOverlap(
  first,
  second
) {
  const firstBand =
    normaliseElevationBand(
      first
    );

  const secondBand =
    normaliseElevationBand(
      second
    );

  return firstBand.bottom <=
    secondBand.top &&
    secondBand.bottom <=
      firstBand.top;
}

function normaliseFoodSourceState(
  options
) {
  const kind =
    normaliseEcologyNodeKind(
      options?.kind ??
      options?.type
    );

  const isFoodSource =
    kind ===
      CRITTER_ECOLOGY_NODE_KINDS.FOOD;

  const strength =
    Math.abs(
      normaliseFiniteNumber(
        options?.strength ??
        options?.magnitude ??
        options?.weight,
        DEFAULT_CRITTER_ECOLOGY_NODE_STRENGTH
      )
    );

  const baseStrength =
    normaliseNonNegativeNumber(
      options?.baseStrength ??
      options?.initialStrength ??
      options?.attractionStrength ??
      strength,
      strength
    );

  if (!isFoodSource) {
    return Object.freeze({
      baseStrength,
      foodHealth:
        null,
      foodMaxHealth:
        null,
      depletionRadiusPx:
        null,
      depletionPerAntPerSecond:
        null,
      depletedAt:
        null
    });
  }

  const explicitMaxHealth =
    normaliseNullablePositiveNumber(
      options?.foodMaxHealth ??
      options?.maxFoodHealth ??
      options?.maxHealth ??
      options?.maximumHealth
    );

  const explicitHealth =
    normaliseNullableNonNegativeNumber(
      options?.foodHealth ??
      options?.currentFoodHealth ??
      options?.health ??
      options?.currentHealth
    );

  const foodMaxHealth =
    explicitMaxHealth ??
    (
      explicitHealth ===
        null
        ? null
        : Math.max(
            explicitHealth,
            DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH
          )
    );

  const foodHealth =
    explicitHealth ===
      null ||
    foodMaxHealth ===
      null
      ? null
      : Math.min(
          explicitHealth,
          foodMaxHealth
        );

  const depletionRadiusPx =
    normaliseNullablePositiveNumber(
      options?.depletionRadiusPx ??
      options?.feedingRadiusPx ??
      options?.consumeRadiusPx
    ) ??
    (
      foodHealth ===
        null
        ? null
        : DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX
    );

  const depletionPerAntPerSecond =
    normaliseNullableNonNegativeNumber(
      options?.depletionPerAntPerSecond ??
      options?.foodDepletionPerAntPerSecond ??
      options?.depletionRatePerAntPerSecond ??
      options?.depletionRate
    ) ??
    (
      foodHealth ===
        null
        ? null
        : DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND
    );

  return Object.freeze({
    baseStrength,

    foodHealth,

    foodMaxHealth,

    depletionRadiusPx,

    depletionPerAntPerSecond,

    depletedAt:
      normaliseNullableTimestamp(
        options?.depletedAt
      )
  });
}

function resolveDefaultPolarityForKind(
  kind
) {
  switch (kind) {
    case CRITTER_ECOLOGY_NODE_KINDS.HAZARD:
    case CRITTER_ECOLOGY_NODE_KINDS.DISTURBANCE:
    case CRITTER_ECOLOGY_NODE_KINDS.GENERIC_REPULSOR:
      return CRITTER_ECOLOGY_NODE_POLARITIES.REPEL;

    default:
      return CRITTER_ECOLOGY_NODE_POLARITIES.ATTRACT;
  }
}

function normaliseEcologyNodeKind(
  value
) {
  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  return Object.values(
    CRITTER_ECOLOGY_NODE_KINDS
  ).includes(
    identifier
  )
    ? identifier
    : CRITTER_ECOLOGY_NODE_KINDS.GENERIC_ATTRACTOR;
}

function normaliseEcologyNodePolarity(
  value,
  fallback
) {
  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  switch (identifier) {
    case "attractor":
    case "attractive":
    case "positive":
    case "pull":
      return CRITTER_ECOLOGY_NODE_POLARITIES.ATTRACT;

    case "repulsor":
    case "repulsive":
    case "negative":
    case "push":
      return CRITTER_ECOLOGY_NODE_POLARITIES.REPEL;

    case "none":
    case "passive":
      return CRITTER_ECOLOGY_NODE_POLARITIES.NEUTRAL;

    default:
      break;
  }

  return Object.values(
    CRITTER_ECOLOGY_NODE_POLARITIES
  ).includes(
    identifier
  )
    ? identifier
    : fallback;
}

function normaliseEcologyNodeLevel(
  options
) {
  const explicitLevel =
    options?.level ??
    options?.populationLevel ??
    null;

  const level =
    normaliseLevelDescriptor(
      explicitLevel ??
      {
        levelProvider:
          options?.levelProvider ??
          options?.provider,

        levelId:
          options?.levelId,

        levelLabel:
          options?.levelLabel ??
          options?.levelName,

        elevationBand:
          options?.elevationBand
      }
    );

  return Object.freeze({
    levelProvider:
      level.levelProvider,
    levelId:
      level.levelId,
    levelLabel:
      level.levelLabel,
    elevationBand:
      level.elevationBand
  });
}

function normaliseLevelDescriptor(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const levelProvider =
    normaliseOptionalIdentifier(
      candidate.levelProvider ??
      candidate.provider
    ) ??
    "base";

  return Object.freeze({
    provider:
      levelProvider,
    levelProvider,
    levelId:
      normaliseOptionalIdentifier(
        candidate.levelId ??
        candidate.id
      ) ??
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      normaliseOptionalString(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name
      ) ??
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      normaliseElevationBand(
        candidate.elevationBand
      )
  });
}

function normaliseElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : DEFAULT_CRITTER_LEVEL_ELEVATION_BAND;

  const bottom =
    normaliseFiniteBoundary(
      candidate.bottom ??
      candidate.min ??
      candidate.minimum,
      DEFAULT_CRITTER_LEVEL_ELEVATION_BAND.bottom
    );

  const top =
    normaliseFiniteBoundary(
      candidate.top ??
      candidate.max ??
      candidate.maximum,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

function normaliseFiniteBoundary(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function doesTargetListAllowIdentifier(
  targetList,
  identifier
) {
  const targets =
    Array.isArray(
      targetList
    )
      ? targetList
      : ALL_TARGETS;

  if (targets.length === 0) {
    return true;
  }

  const normalisedIdentifier =
    normaliseOptionalIdentifier(
      identifier
    );

  return Boolean(
    normalisedIdentifier &&
    targets.includes(
      normalisedIdentifier
    )
  );
}

function createStableEcologyNodeId({
  kind,
  point,
  createdAt
}) {
  return [
    "ecology",
    kind,
    Math.round(
      point.x
    ),
    Math.round(
      point.y
    ),
    Math.round(
      createdAt
    )
  ].join(
    "-"
  );
}

function normaliseIdentifierArray(
  value
) {
  const values =
    Array.isArray(
      value
    )
      ? value
      : value === null ||
        value === undefined ||
        value === ""
        ? []
        : [value];

  const seen =
    new Set();

  const out = [];

  for (const item of values) {
    const identifier =
      normaliseOptionalIdentifier(
        item
      );

    if (
      identifier &&
      !seen.has(
        identifier
      )
    ) {
      seen.add(
        identifier
      );

      out.push(
        identifier
      );
    }
  }

  return Object.freeze(
    out
  );
}

function normalisePoint(
  value
) {
  const source =
    value &&
    typeof value ===
      "object"
      ? value
      : null;

  const x =
    Number(
      source?.x ??
      source?.[0]
    );

  const y =
    Number(
      source?.y ??
      source?.[1]
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y
  });
}

function normalisePlainMetadata(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return Object.freeze({});
  }

  return Object.freeze({
    ...value
  });
}

function normaliseNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

function normaliseNullablePositiveNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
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

function normaliseNullableNonNegativeNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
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
    numericValue >=
      0
    ? numericValue
    : null;
}

function normalisePositiveNumber(
  value,
  fallback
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
    : fallback;
}

function normaliseFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function normaliseTimestamp(
  value,
  fallback
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

function normaliseNullableTimestamp(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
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
    numericValue >=
      0
    ? numericValue
    : null;
}

function normaliseOptionalIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

function normaliseOptionalString(
  value
) {
  return normaliseOptionalIdentifier(
    value
  );
}

