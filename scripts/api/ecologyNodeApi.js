// scripts/api/ecologyNodeApi.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  createEcologyNodeDebugSnapshot
} from "../simulation/ecology/ecologyNodes.js";

import {
  deepFreezeClone,
  normaliseNonNegativeInteger,
  validateRuntime
} from "./publicData.js";

import {
  requireCurrentUserIsGM
} from "./foundryAccess.js";

import {
  refreshPublicDebugOverlay
} from "./debugOverlayAccess.js";

import {
  getPublicEcologyState
} from "./ecologyStateApi.js";

import {
  normalisePositiveFiniteNumberForApi,
  requireRuntimeEcologyService,
  resolveRuntimeEcologyService
} from "./ecologyServiceAccess.js";

import {
  getPublicNaturalFoodSourceState
} from "./naturalFoodSourceStateApi.js";

/**
 * Add one GM-only local ecology node.
 *
 * This is a diagnostics and authoring helper for Stage 5 testing. It mutates
 * only the local runtime ecology state and never writes Scene flags, Tiles,
 * Drawings, Regions, Walls, or sockets.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} node - Candidate ecology node.
 * @returns {Readonly<object>} Mutation result.
 */
export function addPublicEcologyNode(
  runtime,
  node
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const storedNode =
    service.addNode(
      node
    );

  if (!storedNode) {
    throw new TypeError(
      `${MODULE_TITLE} | Ecology node requires finite x and y coordinates.`
    );
  }

  return createPublicEcologyMutationResult({
    runtime,
    action:
      "add",
    node:
      storedNode
  });
}

/**
 * Add one temporary GM-only local ecology node.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} node - Candidate ecology node.
 * @param {number} durationMs - Lifetime in milliseconds.
 * @returns {Readonly<object>} Mutation result.
 */
export function addPublicTemporaryEcologyNode(
  runtime,
  node,
  durationMs
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const storedNode =
    typeof service.addTemporaryNode ===
      "function"
      ? service.addTemporaryNode(
          node,
          {
            durationMs
          }
        )
      : service.addNode({
          ...(
            node &&
            typeof node ===
              "object" &&
            !Array.isArray(
              node
            )
              ? node
              : {}
          ),

          expiresAt:
            Date.now() +
            normalisePositiveFiniteNumberForApi(
              durationMs,
              60000
            )
        });

  if (!storedNode) {
    throw new TypeError(
      `${MODULE_TITLE} | Temporary ecology node requires finite x and y coordinates.`
    );
  }

  return createPublicEcologyMutationResult({
    runtime,
    action:
      "add-temporary",
    node:
      storedNode
  });
}

/**
 * Replace all GM-only local ecology nodes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {readonly object[]} nodes - Candidate node collection.
 * @returns {Readonly<object>} Mutation result.
 */
export function setPublicEcologyNodes(
  runtime,
  nodes
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  service.setNodes(
    Array.isArray(
      nodes
    )
      ? nodes
      : []
  );

  return createPublicEcologyMutationResult({
    runtime,
    action:
      "set"
  });
}

/**
 * Remove one GM-only local ecology node.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string} nodeId - Ecology node id.
 * @returns {Readonly<object>} Mutation result.
 */
export function removePublicEcologyNode(
  runtime,
  nodeId
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const removed =
    service.removeNode(
      nodeId
    );

  return createPublicEcologyMutationResult({
    runtime,
    action:
      "remove",
    removed
  });
}

/**
 * Clear every GM-only local ecology node.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Mutation result.
 */
export function clearPublicEcologyNodes(
  runtime
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  service.setNodes(
    []
  );

  return createPublicEcologyMutationResult({
    runtime,
    action:
      "clear"
  });
}

/**
 * Prune expired GM-only local ecology nodes.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Mutation result.
 */
export function prunePublicExpiredEcologyNodes(
  runtime
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const pruned =
    typeof service.pruneExpiredNodes ===
      "function"
      ? service.pruneExpiredNodes()
      : 0;

  return createPublicEcologyMutationResult({
    runtime,
    action:
      "prune-expired",
    pruned
  });
}

/**
 * Create one public mutation result and refresh local debug diagnostics.
 *
 * @param {object} options - Result values.
 * @returns {Readonly<object>} Mutation result.
 */
function createPublicEcologyMutationResult(
  options
) {
  const runtime =
    options.runtime;

  const service =
    resolveRuntimeEcologyService(
      runtime
    );

  service?.createDebugSnapshot?.();

  refreshPublicDebugOverlay(
    runtime
  );

  return deepFreezeClone({
    ok:
      true,

    action:
      options.action,

    node:
      options.node
        ? createEcologyNodeDebugSnapshot(
            options.node
          )
        : null,

    removed:
      options.removed ===
        true,

    pruned:
      normaliseNonNegativeInteger(
        options.pruned
      ),

    naturalFoodSources:
      getPublicNaturalFoodSourceState(
        runtime
      ),

    ecology:
      getPublicEcologyState(
        runtime
      )
  });
}
