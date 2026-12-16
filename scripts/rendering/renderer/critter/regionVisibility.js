// scripts/rendering/renderer/critter/regionVisibility.js

/**
 * Purpose
 *
 * This helper applies render-only Region visibility metadata to critters. It
 * does not affect movement, lifecycle, squashing state, or Region restriction
 * containment.
 */

import {
  applyCritterRegionOcclusionMask,
  createRegionOcclusionMaskPassContext,
  finaliseRegionOcclusionMaskPassContext
} from "./regionOcclusionMask.js";

/**
 * Create per-render-pass Region visibility state.
 *
 * @param {object|null} renderContext - Runtime, population, or environment.
 * @returns {object} Mutable pass context.
 */
export function createRegionVisibilityRenderContext(
  renderContext
) {
  return {
    ambientCrittersRegionVisibilityRenderContext:
      true,
    renderContext,
    environmentByPopulationId:
      new Map(),
    regionOcclusionMaskPassContext:
      createRegionOcclusionMaskPassContext({
        containers:
          resolveRenderContextContainers(
            renderContext
          )
      })
  };
}

/**
 * Complete a Region visibility render pass.
 *
 * @param {object|null} visibilityContext - Pass context.
 */
export function finaliseRegionVisibilityRenderContext(
  visibilityContext
) {
  if (
    !isRegionVisibilityRenderContext(
      visibilityContext
    )
  ) {
    return;
  }

  finaliseRegionOcclusionMaskPassContext(
    visibilityContext.regionOcclusionMaskPassContext
  );
}

/**
 * Resolve and store Region-role visibility for one critter.
 *
 * @param {object|null} critter - Mutable critter state.
 * @param {object|null} renderContext - Runtime, population, or environment.
 * @returns {boolean} True when the sprite may be visible by Region roles.
 */
export function applyCritterRegionVisibility(
  critter,
  renderContext
) {
  const visibilityContext =
    isRegionVisibilityRenderContext(
      renderContext
    )
      ? renderContext
      : null;

  const environment =
    resolveRenderEnvironment(
      visibilityContext ??
        renderContext,
      critter
    );

  const occluded =
    Boolean(
      environment &&
      typeof environment.isPointOccludedByRegionRole ===
        "function" &&
      environment.isPointOccludedByRegionRole(
        critter
      )
    );

  const maskResult =
    applyCritterRegionOcclusionMask({
      critter,
      environment,
      passContext:
        visibilityContext
          ?.regionOcclusionMaskPassContext ??
        null
    });

  if (
    critter &&
    typeof critter ===
      "object"
  ) {
    critter.occludedByRegion =
      occluded ||
      maskResult.occluded ===
        true;

    critter.visibleByRegion =
      true;
  }

  return true;
}

function isRegionVisibilityRenderContext(
  value
) {
  return Boolean(
    value &&
      value.ambientCrittersRegionVisibilityRenderContext ===
        true &&
      value.environmentByPopulationId instanceof
        Map
  );
}

/**
 * Resolve a PopulationEnvironment-like object from renderer call sites.
 *
 * @param {object|null} value - Runtime, population, services, or environment.
 * @param {object|null} critter - Critter whose owning population should be used.
 * @returns {object|null} Environment-like object or null.
 */
function resolveRenderEnvironment(
  value,
  critter = null
) {
  if (
    isRegionVisibilityRenderContext(
      value
    )
  ) {
    return resolveCachedRenderEnvironment(
      value,
      critter
    );
  }

  return resolveUncachedRenderEnvironment(
    value,
    critter
  );
}

function resolveCachedRenderEnvironment(
  visibilityContext,
  critter
) {
  const critterEnvironment =
    resolveCritterEnvironment(
      critter
    );

  if (critterEnvironment) {
    return critterEnvironment;
  }

  const populationIds =
    resolveCritterPopulationIds(
      critter
    );

  for (const populationId of populationIds) {
    if (
      visibilityContext.environmentByPopulationId.has(
        populationId
      )
    ) {
      return visibilityContext.environmentByPopulationId.get(
        populationId
      );
    }
  }

  const owningPopulationEnvironment =
    resolveOwningPopulationEnvironment(
      visibilityContext.renderContext,
      critter
    );

  if (owningPopulationEnvironment) {
    cachePopulationEnvironments({
      visibilityContext,
      populationIds,
      environment:
        owningPopulationEnvironment
    });

    return owningPopulationEnvironment;
  }

  const fallbackEnvironment =
    resolveFallbackRenderEnvironment(
      visibilityContext.renderContext
    );

  cachePopulationEnvironments({
    visibilityContext,
    populationIds,
    environment:
      fallbackEnvironment
  });

  return fallbackEnvironment;
}

function resolveUncachedRenderEnvironment(
  value,
  critter = null
) {
  const critterEnvironment =
    resolveCritterEnvironment(
      critter
    );

  if (critterEnvironment) {
    return critterEnvironment;
  }

  const owningPopulationEnvironment =
    resolveOwningPopulationEnvironment(
      value,
      critter
    );

  if (owningPopulationEnvironment) {
    return owningPopulationEnvironment;
  }

  return resolveFallbackRenderEnvironment(
    value
  );
}

function resolveFallbackRenderEnvironment(
  value
) {
  if (
    isRegionVisibilityEnvironment(
      value
    )
  ) {
    return value;
  }

  const candidates =
    [
      value?.environment,
      value?.populationEnvironment,
      value?.population?.environment,
      value?.activePopulation?.environment,
      value?.services?.regionRestrictions?.environment,
      value?.population?.services?.regionRestrictions?.environment,
      value?.activePopulation?.services?.regionRestrictions?.environment
    ];

  return candidates.find(
    (
      candidate
    ) =>
      isRegionVisibilityEnvironment(
        candidate
      )
  ) ??
    null;
}

function cachePopulationEnvironments({
  visibilityContext,
  populationIds,
  environment
}) {
  for (const populationId of populationIds) {
    visibilityContext.environmentByPopulationId.set(
      populationId,
      environment
    );
  }
}

function resolveRenderContextContainers(
  renderContext
) {
  const containers =
    [];

  appendRenderContainer(
    containers,
    renderContext?.container
  );

  appendRenderContainerCollection(
    containers,
    renderContext?.renderLayerContainers
  );

  return containers;
}

function appendRenderContainerCollection(
  containers,
  collection
) {
  if (!collection) {
    return;
  }

  if (
    collection instanceof
      Map
  ) {
    for (const container of collection.values()) {
      appendRenderContainer(
        containers,
        container
      );
    }

    return;
  }

  if (
    typeof collection ===
      "object"
  ) {
    for (const container of Object.values(collection)) {
      appendRenderContainer(
        containers,
        container
      );
    }
  }
}

function appendRenderContainer(
  containers,
  container
) {
  if (
    container &&
    typeof container ===
      "object" &&
    !containers.includes(
      container
    )
  ) {
    containers.push(
      container
    );
  }
}

/**
 * Resolve a direct environment reference from the critter state.
 *
 * @param {object|null} critter - Critter state.
 * @returns {object|null} Environment-like object or null.
 */
function resolveCritterEnvironment(
  critter
) {
  const candidates =
    [
      critter?.environment,
      critter?.populationEnvironment,
      critter?.population?.environment,
      critter?.services?.regionRestrictions?.environment,
      critter?.population?.services?.regionRestrictions?.environment
    ];

  return candidates.find(
    (
      candidate
    ) =>
      isRegionVisibilityEnvironment(
        candidate
      )
  ) ??
    null;
}

/**
 * Resolve the environment for the critter's owning runtime population.
 *
 * @param {object|null} value - Runtime, population, services, or environment.
 * @param {object|null} critter - Critter state.
 * @returns {object|null} Environment-like object or null.
 */
function resolveOwningPopulationEnvironment(
  value,
  critter
) {
  const population =
    resolveOwningPopulation(
      value,
      critter
    );

  const candidates =
    [
      population?.environment,
      population?.populationEnvironment,
      population?.services?.regionRestrictions?.environment
    ];

  return candidates.find(
    (
      candidate
    ) =>
      isRegionVisibilityEnvironment(
        candidate
      )
  ) ??
    null;
}

/**
 * Resolve the runtime population owning a critter.
 *
 * @param {object|null} value - Runtime or population-like context.
 * @param {object|null} critter - Critter state.
 * @returns {object|null} Population-like object or null.
 */
function resolveOwningPopulation(
  value,
  critter
) {
  const populationIds =
    resolveCritterPopulationIds(
      critter
    );

  if (populationIds.length === 0) {
    return null;
  }

  const collections =
    [
      value?.populations,
      value?.runtime?.populations
    ];

  for (const collection of collections) {
    const population =
      resolvePopulationFromCollection(
        collection,
        populationIds
      );

    if (population) {
      return population;
    }
  }

  const candidates =
    [
      value?.population,
      value?.activePopulation
    ];

  return candidates.find(
    (
      candidate
    ) =>
      isPopulationCandidateForIds(
        candidate,
        populationIds
      )
  ) ??
    null;
}

/**
 * Resolve stable population identifiers from one critter.
 *
 * @param {object|null} critter - Critter state.
 * @returns {string[]} Candidate population identifiers.
 */
function resolveCritterPopulationIds(
  critter
) {
  const values =
    [
      critter?.populationId,
      critter?.populationEntryId,
      critter?.population?.id,
      critter?.population?.populationId,
      critter?.population?.populationEntryId,
      critter?.population?.configuration?.id,
      critter?.population?.configuration?.populationId,
      critter?.preset?.populationId
    ];

  const ids =
    [];

  for (const value of values) {
    if (
      typeof value !==
        "string"
    ) {
      continue;
    }

    const id =
      value.trim();

    if (
      id &&
      !ids.includes(
        id
      )
    ) {
      ids.push(
        id
      );
    }
  }

  return ids;
}

/**
 * Resolve a population from the runtime population map.
 *
 * @param {unknown} collection - Runtime population collection.
 * @param {readonly string[]} populationIds - Candidate population identifiers.
 * @returns {object|null} Population-like object or null.
 */
function resolvePopulationFromCollection(
  collection,
  populationIds
) {
  if (
    !collection ||
    populationIds.length === 0
  ) {
    return null;
  }

  if (
    !(collection instanceof
      Map)
  ) {
    return null;
  }

  for (const populationId of populationIds) {
    const population =
      collection.get(
        populationId
      );

    if (population) {
      return population;
    }
  }

  for (const population of collection.values()) {
    if (
      isPopulationCandidateForIds(
        population,
        populationIds
      )
    ) {
      return population;
    }
  }

  return null;
}

/**
 * Determine whether a population-like object matches any candidate id.
 *
 * @param {object|null} population - Population-like object.
 * @param {readonly string[]} populationIds - Candidate population identifiers.
 * @returns {boolean} True when the population belongs to the critter.
 */
function isPopulationCandidateForIds(
  population,
  populationIds
) {
  if (
    !population ||
    typeof population !==
      "object"
  ) {
    return false;
  }

  const values =
    [
      population.id,
      population.populationId,
      population.populationEntryId,
      population.configuration?.id,
      population.configuration?.populationId,
      population.populationEntry?.id,
      population.populationEntry?.populationId,
      population.preset?.populationId
    ];

  return values.some(
    (
      value
    ) =>
      typeof value ===
        "string" &&
      populationIds.includes(
        value.trim()
      )
  );
}

/**
 * Determine whether one value exposes Region visibility checks.
 *
 * @param {unknown} value - Candidate environment.
 * @returns {boolean} True when usable for Region visibility.
 */
function isRegionVisibilityEnvironment(
  value
) {
  return Boolean(
    value &&
      typeof value.isPointOccludedByRegionRole ===
        "function"
  );
}
