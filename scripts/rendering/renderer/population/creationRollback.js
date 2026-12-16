// scripts/rendering/renderer/population/creationRollback.js

/**
 * Purpose
 *
 * This renderer helper owns cleanup after a rendered population fails partway
 * through construction. It exists so population creation can treat rollback as
 * one operation instead of manually resetting runtime population, diagnostics,
 * warmup, shared-state, trail, and partial sprite state fields.
 */

import {
  destroyPartiallyCreatedPopulation
} from "./disposal.js";

import {
  clearRenderedPopulationRuntimeBinding,
  setRenderedPopulationRuntimeBinding
} from "./runtimeBinding.js";

import {
  clearRenderedPopulationSharedState
} from "./sharedStateBinding.js";
import {getPopulationTrailEcologyService} from '../../../runtime/trails/populationTrailEcologyBindings.js';

const creations = new WeakMap();
const rendererFields = new Set(['critters', 'activePopulation', 'activePreset', 'sharedPopulationState', 'trails',
  'renderedPopulation', 'requestedPopulation', 'currentPopulationRequested', 'warmupResult', 'warmupResultsByPopulationId',
  'renderPolicy', 'renderLayerMode', 'renderDepthBand', 'renderZIndex', 'levelAwareness', 'regionRestrictions',
  'timeSensitivityState', 'textureRefreshRequested', 'backgroundSimulationBudget']);
const ownedFields = runtime => Object.keys(runtime).filter(key => rendererFields.has(key) || key.startsWith('population'));

/** Awaiting even a published boundary lets an atomic construction callback finish. */
export function getPendingRenderedPopulationCreationBoundary(runtime) {
  const state = creations.get(runtime);
  return state && !state.settled ? state.boundary : null;
}

/** Capture renderer-owned publication before construction, without copying simulation state. */
export function beginRenderedPopulationCreation(runtime, {replaceExisting = true} = {}) {
  const previous = creations.get(runtime);
  if (previous && !previous.settled && previous.published) {
    rollbackStagedRenderedPopulationCreation(previous, previous.resources);
  }
  const fields = new Map(ownedFields(runtime).map(key => [key, runtime[key]]));
  const maps = new Map(Array.from(fields).filter(([, value]) => value instanceof Map)
    .map(([key, value]) => [key, new Map(value)]));
  const service = runtime.getTrailEcologyService?.();
  let releaseBoundary;
  const boundary = new Promise(resolve => {releaseBoundary = resolve;});
  const state = {runtime, replaceExisting, replacementStarted: false, fields, maps,
    boundary, releaseBoundary, settled: false, resources: null,
    sceneId: runtime.sceneId, generationId: runtime.generationId, service, owner: service?.stateOwner,
    services: new Set(service?.populationServices ?? []), containers: new Set(Object.values(runtime.renderLayerContainers ?? {})),
    containerLevels: new Map(Object.values(runtime.renderLayerContainers ?? {}).map(container =>
      [container, {elevation: container.elevation, ambientCrittersElevation: container.ambientCrittersElevation}])),
    debugTrails: runtime.debugOverlay?.trailSnapshot ?? [], published: null};
  creations.set(runtime, state); return state;
}

export function isRenderedPopulationCreationCurrent(state) {
  return !state.settled && creations.get(state.runtime) === state && state.runtime.sceneId === state.sceneId &&
    state.runtime.generationId === state.generationId;
}

/** Remember only this attempt's resources before its first asynchronous yield. */
export function stageRenderedPopulationCreation(state, populationId, resources = null) {
  const {runtime, service} = state;
  state.resources = resources ? {...resources, populationId} : state.resources;
  state.published = {populationId, population: runtime.populations?.get(populationId),
    sharedState: runtime.sharedPopulationState,
    levelRevision: runtime.levelAwareness?.revision,
    services: Array.from(service?.populationServices ?? []).filter(value => !state.services.has(value)),
    containers: Object.values(runtime.renderLayerContainers ?? {}).filter(value => !state.containers.has(value)),
    diagnostics: runtime.populationDiagnosticsById?.get(populationId), warmup: runtime.warmupResultsByPopulationId?.get(populationId)};
  state.releaseBoundary();
}

/** Publish counts without obsolete slots, retaining their resources until commit. */
export function prepareRenderedPopulationCommit(state) {
  const {runtime} = state;
  const replaced = new Set();
  for (const population of state.maps.get('populations')?.values() ?? []) {
    if (runtime.populations?.get(population.id) !== population) for (const critter of population.critters ?? []) replaced.add(critter);
  }
  if (replaced.size) runtime.critters = runtime.critters.filter(critter => !replaced.has(critter));
}

/** Retire replaced bindings only after the new population has completed construction. */
export function commitRenderedPopulationCreation(state) {
  const {runtime} = state;
  try {
    for (const population of state.maps.get('populations')?.values() ?? []) {
      if (runtime.populations?.get(population.id) === population) continue;
      if (runtime.activePopulation === population) {
        const next = runtime.populations?.get(population.id) ?? runtime.populations?.values().next().value ?? null;
        runtime.setActivePopulation?.(next); runtime.activePreset = next?.preset ?? null;
      }
      const replaced = new Set(population.critters ?? []);
      destroyPartiallyCreatedPopulation(null, Array.from(replaced), {preserveContainer: true});
      state.service?.releasePopulationState?.(population.sharedState);
    }
  } finally {
    state.settled = true; state.releaseBoundary();
    if (creations.get(runtime) === state) creations.delete(runtime);
  }
}

/** Roll back this attempt without clearing another population or a newer generation. */
export function rollbackStagedRenderedPopulationCreation(state, {container, critters, populationId}) {
  if (state.settled) return;
  const {runtime, service} = state;
  try {
    // An atomic hook can advance the generation before reaching its checkpoint.
    if (!state.published && creations.get(runtime) === state && runtime.sceneId === state.sceneId) stageRenderedPopulationCreation(state, populationId);
    const ownsPublication = state.published?.sharedState && creations.get(runtime) === state && runtime.sceneId === state.sceneId &&
      runtime.populations === state.fields.get('populations') && runtime.populations?.get(populationId) === state.published.population &&
      runtime.sharedPopulationState === state.published.sharedState;
    const current = isRenderedPopulationCreationCurrent(state) || ownsPublication;
    destroyPartiallyCreatedPopulation(container, critters, {preserveContainer: true});
    if (current && state.replaceExisting && state.replacementStarted) {
      rollbackRenderedPopulationCreation({runtime, container, critters: []});
    } else if (current) {
      for (const key of new Set([...ownedFields(runtime), ...state.fields.keys()])) {
        if (!state.fields.has(key)) {delete runtime[key]; continue;}
        const value = state.fields.get(key);
        if (key === 'levelAwareness' && runtime.levelAwareness?.revision !== state.published.levelRevision) {
          runtime.getLevelAwarenessService?.()?.setPopulationLevel(value?.populationLevel);
          continue;
        }
        if (state.maps.has(key)) {value.clear(); for (const [id, entry] of state.maps.get(key)) value.set(id, entry);}
        runtime[key] = value;
      }
      if (service) service.stateOwner = state.owner;
      for (const [owned, level] of state.containerLevels) Object.assign(owned, level);
      runtime.getDebugOverlayRuntimeService?.()?.setTrailSnapshot(state.debugTrails);
    } else if (state.published) {
      const own = state.published;
      const removedPopulation = own.population && runtime.populations?.get(own.populationId) === own.population;
      if (removedPopulation) runtime.populations.delete(own.populationId);
      if (own.population && runtime.activePopulation === own.population) {
        const next = runtime.populations?.values().next().value ?? null;
        runtime.setActivePopulation?.(next); runtime.activePreset = next?.preset ?? null;
      }
      const removed = new Set(critters);
      const previousCount = runtime.critters?.length ?? 0;
      const retained = (runtime.critters ?? []).filter(critter => !removed.has(critter));
      if (retained.length !== previousCount) runtime.critters = retained;
      for (const [field, value] of [['populationDiagnosticsById', own.diagnostics], ['warmupResultsByPopulationId', own.warmup]]) {
        if (value !== undefined && runtime[field]?.get(own.populationId) === value) runtime[field].delete(own.populationId);
      }
      if (removedPopulation || retained.length !== previousCount) {
        setRenderedPopulationRuntimeBinding(runtime, runtime.critters.length);
        runtime.populationRendered = runtime.critters.length;
        runtime.populationDiagnosticsList = Object.freeze(Array.from(runtime.populationDiagnosticsById?.values() ?? []));
        runtime.trails = Array.from(runtime.populations?.values() ?? []).flatMap(population => population.sharedState?.trails ?? []);
      }
    }
    for (const child of state.published?.services ?? []) {
      if (Array.from(runtime.populations?.values?.() ?? []).some(population => getPopulationTrailEcologyService(population?.sharedState, runtime) === child)) continue;
      if (service?.stateOwner === child.runtime) service.releasePopulationState(state.published.sharedState);
      child.clear(); child.installRevisionBridge(null); service?.populationServices?.delete(child);
    }
    for (const owned of state.published?.containers ?? []) {
      const key = owned.ambientCrittersContainerKey;
      if (!current && runtime.populations?.has(owned.ambientCrittersPopulationId)) continue;
      if (runtime.renderLayerContainers?.[key] !== owned) continue;
      destroyPartiallyCreatedPopulation(owned, []);
      owned.parent?.removeChild(owned); owned.destroy?.({children: false, texture: false, baseTexture: false, textureSource: false});
      delete runtime.renderLayerContainers[key];
    }
  } finally {
    state.settled = true; state.releaseBoundary();
    if (creations.get(runtime) === state) creations.delete(runtime);
  }
}

/**
 * Clear all local renderer state from a failed population creation attempt.
 *
 * @param {object} options - Rollback values.
 */
export function rollbackRenderedPopulationCreation({
  runtime,
  container,
  critters
}) {
  destroyPartiallyCreatedPopulation(
    container,
    Array.isArray(
      critters
    )
      ? critters
      : []
  );

  runtime.critters =
    [];

  clearRenderedPopulationRuntimeBinding(
    runtime
  );

  runtime.populationRendered =
    0;

  runtime.populationDiagnostics =
    null;

  runtime.warmupResult =
    null;
  runtime.warmupResultsByPopulationId = new Map();
  runtime.populationDiagnosticsById = new Map();
  runtime.populationDiagnosticsList = Object.freeze([]);

  clearRenderedPopulationSharedState(
    runtime,
    {
      clearDebugSnapshot:
        true
    }
  );

  setRenderedPopulationRuntimeBinding(
    runtime,
    0
  );
}
