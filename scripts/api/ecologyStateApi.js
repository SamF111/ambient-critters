// scripts/api/ecologyStateApi.js

import {
  resolvePopulationEnvironmentReference
} from "../runtime/runtimeReferences.js";

import {
  createEcologyNodeCollectionSummary,
  createEcologyNodeDebugSnapshot,
  normaliseEcologyNodeCollection
} from "../simulation/ecology/ecologyNodes.js";

import {
  deepFreezeClone,
  normaliseNonNegativeInteger,
  validateRuntime
} from "./publicData.js";

import {
  getPublicNaturalFoodSourceState
} from "./naturalFoodSourceStateApi.js";

/**
 * Return public generic ecology runtime diagnostics.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Ecology state snapshot.
 */
export function getPublicEcologyState(
  runtime
) {
  validateRuntime(
    runtime
  );

  const nodes =
    getPublicEcologyNodes(
      runtime
    );

  const summary =
    createEcologyNodeCollectionSummary(
      nodes,
      Date.now()
    );

  return deepFreezeClone({
    revision:
      normaliseNonNegativeInteger(
        runtime?.ecology?.revision
      ),

    nodeCount:
      nodes.length,

    activeNodeCount:
      summary.activeNodeCount,

    inactiveNodeCount:
      summary.inactiveNodeCount,

    kindCounts:
      summary.kindCounts,

    polarityCounts:
      summary.polarityCounts,

    updatedAt:
      normaliseNullableTimestampForApi(
        runtime?.ecology?.updatedAt
      ),

    naturalFoodSources:
      getPublicNaturalFoodSourceState(
        runtime
      ),

    nodes
  });
}

/**
 * Return public generic ecology node snapshots.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {ReadonlyArray<object>} Ecology node snapshots.
 */
export function getPublicEcologyNodes(
  runtime
) {
  validateRuntime(
    runtime
  );

  return deepFreezeClone(
    resolveEcologyNodesForPublicApi(
      runtime,
      resolvePopulationEnvironmentReference(
        runtime
      )
    ).map(
      (node) =>
        createEcologyNodeDebugSnapshot(
          node
        )
    ).filter(
      Boolean
    )
  );
}

/**
 * Resolve ecology nodes from runtime and environment shapes.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object|null} environment - Population environment.
 * @returns {object[]} Ecology nodes.
 */
export function resolveEcologyNodesForPublicApi(
  runtime,
  environment = null
) {
  const candidates = [
    runtime?.ecology?.nodes,
    runtime?.ecologyNodes,
    runtime?.resourceNodes,
    runtime?.resources,
    runtime?.debugOverlay?.ecologyNodes,
    runtime?.debug?.ecologyNodes,
    typeof environment?.getEcologyNodes ===
      "function"
      ? environment.getEcologyNodes()
      : null,
    environment?.ecologyNodes
  ];

  for (const candidate of candidates) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return Array.from(
        normaliseEcologyNodeCollection(
          candidate
        )
      );
    }
  }

  return [];
}

/**
 * Normalise nullable timestamps for public diagnostics.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
function normaliseNullableTimestampForApi(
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
