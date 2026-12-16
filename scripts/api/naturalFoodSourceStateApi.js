// scripts/api/naturalFoodSourceStateApi.js

import {
  deepFreezeClone,
  validateRuntime
} from "./publicData.js";

import {
  resolveRuntimeEcologyService
} from "./ecologyServiceAccess.js";

/**
 * Return public natural food-source diagnostics.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Diagnostic snapshot.
 */
export function getPublicNaturalFoodSourceState(
  runtime
) {
  validateRuntime(
    runtime
  );

  const service =
    resolveRuntimeEcologyService(
      runtime
    );

  if (
    service &&
    typeof service.createNaturalFoodSourceDiagnosticSnapshot ===
      "function"
  ) {
    return deepFreezeClone(
      service.createNaturalFoodSourceDiagnosticSnapshot()
    );
  }

  return deepFreezeClone({
    enabled:
      false,
    revision:
      0,
    mode:
      "off",
    maximumActiveNodes:
      0,
    densitySourceCount:
      0,
    activeNodeCount:
      0,
    spawnArea:
      null,
    foodHealthRange:
      Object.freeze([]),
    depletionRadiusPx:
      null,
    depletionPerAntPerSecond:
      null,
    activeFood:
      null,
    lastUpdateAt:
      null,
    lastDepletionAt:
      null,
    lastSpawnAt:
      null,
    nextSpawnAt:
      null,
    nextSpawnInMs:
      null,
    spawnedCount:
      0
  });
}
