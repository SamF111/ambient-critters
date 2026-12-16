// scripts/rendering/renderer/population/wallMaintenance.js
// Purpose: Refresh wall-dependent population data while retaining sprites and state.
import {PopulationEnvironment} from "../../../runtime/population/PopulationEnvironment.js";
import {prepareRuntimeWallSegmentIndex} from '../../../spatial/wallSegmentCandidates.js';
import {createPopulationWallContextSnapshot} from "./wallContextSnapshot.js";
import {createSharedPopulationStateSteps} from "./sharedPopulationStateResolution.js";
import {reconcileRuntimeTrailEcologyState, refreshRuntimeDebugTrailSnapshot} from "../trails/trailEcologyInitialisation.js";
import {getPopulationTrailEcologyService} from '../../../runtime/trails/populationTrailEcologyBindings.js';

/** Publish new collision, sight and role data before another simulation tick. */
export function refreshPopulationWallEnvironments(runtime) {
  const sharedSnapshots=new Map();
  for (const population of runtime.populations?.values() ?? []) {
    const previous = population.environment;
    const level=population.populationLevel ?? previous?.level ?? population.wallContextSnapshot?.populationLevel;
    const key=JSON.stringify([level ?? null,population.wallContextSnapshot?.levelTolerance ?? 0]);
    const snapshot = sharedSnapshots.get(key) ?? createPopulationWallContextSnapshot({
      wallGeometry: runtime.wallGeometry,
      previousSnapshot:population.wallContextSnapshot,
      populationLevel: level,
      levelRevision: runtime.levelAwareness?.revision,
      levelTolerance: population.wallContextSnapshot?.levelTolerance
    });
    if(!sharedSnapshots.has(key)) {
      prepareRuntimeWallSegmentIndex(runtime,snapshot.wallSegments,population.wallContextSnapshot?.wallSegments);
      prepareRuntimeWallSegmentIndex(runtime,snapshot.visionWallSegments,population.wallContextSnapshot?.visionWallSegments);
      sharedSnapshots.set(key,snapshot);
    }
    const environment = new PopulationEnvironment({
      ...previous,
      walls: {
        movement: previous?.wallPolicy === "respect" ? snapshot.wallSegments : [],
        vision: snapshot.visionWallSegments,
        threatOcclusion: snapshot.threatOcclusionWallSegments
      },
      wallGeometryRevision: snapshot.wallGeometryRevision,
      signatures: {movementWalls: `wall-revision:${snapshot.wallGeometryRevision}`}
    });
    population.wallContextSnapshot = snapshot;
    population.environment = environment;
    const services = population.services;
    if (services) {
      services.environment = environment;
      for (const name of ["movement", "ecology", "regionRestrictions", "renderLayer"]) {
        services[name]?.setEnvironment?.(environment);
      }
    }
    if (runtime.environment === previous) runtime.environment = environment;
  }
}

/**
 * Stage derived data cooperatively. Callers cancel this iterator when the
 * scene, generation or wall revision changes. Live collision checks protect
 * movement while trails rebuild. Publish complete sets atomically.
 */
export function* maintainPopulationWalls(runtime) {
  for (const population of runtime.populations?.values() ?? []) {
    // Types opt into resumable derived data. Ordinary shared behaviour caches
    // remain intact; their immutable wall inputs already invalidate geometry.
    if (typeof population.type?.createSharedPopulationStateSteps !== "function") continue;
    const previous = population.sharedState;
    const sharedState = yield* createSharedPopulationStateSteps({
      runtime, population, preset: population.preset, critterType: population.type,
      previousSharedState: previous,
      repairExistingTrails: true,
      wallChanges: runtime.wallGeometry?.changeSet && previous?.metadata?.wallGeometryRevision===runtime.wallGeometry.changeSet.previousRevision
        ? runtime.wallGeometry.changeSet.changes : null,
      sceneRect: population.environment?.sceneRect ?? runtime.sceneRect,
      renderedPopulation: population.renderedPopulation,
      environment: population.environment, services: population.services
    });
    const trailsChanged=previous.trails.length!==sharedState.trails.length ||
      previous.trails.some((trail,index)=>trail!==sharedState.trails[index]);
    population.sharedState = sharedState;
    if (population.services) {
      population.services.sharedState = sharedState;
      population.services.trails?.setSharedState(sharedState);
    }
    // The compatibility binding represents the last population that supplied
    // runtime trails, which is not necessarily activePopulation.
    const compatibilityOwner = runtime.sharedPopulationState === previous;
    if (compatibilityOwner) {
      runtime.sharedPopulationState = sharedState;
    }
    if (compatibilityOwner || getPopulationTrailEcologyService(previous, runtime)) {
      reconcileRuntimeTrailEcologyState({runtime, preset: population.preset, previousSharedPopulationState: previous,
        sharedPopulationState: sharedState});
      const trails = runtime.populations.size === 1 ? sharedState.trails :
        Array.from(runtime.populations.values()).flatMap(entry => Array.isArray(entry.sharedState?.trails) ? entry.sharedState.trails : []);
      if (!Array.isArray(runtime.trails) || runtime.trails.length !== trails.length || runtime.trails.some((trail, index) => trail !== trails[index])) {
        runtime.trails = trails;
      }
      if (compatibilityOwner && trailsChanged) refreshRuntimeDebugTrailSnapshot(runtime);
    }
    population.type.onSharedPopulationStateChanged?.({population, previous, sharedState});
    yield;
  }
}
