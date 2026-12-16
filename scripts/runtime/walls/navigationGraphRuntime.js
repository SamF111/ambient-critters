// scripts/runtime/walls/navigationGraphRuntime.js
// Purpose: Share level-filtered navigation graphs and budget background preparation.
import {scheduleRuntimeWork,cancelRuntimeWork} from '../CooperativeWorkScheduler.js';
import {NavigationGraph} from '../../spatial/NavigationGraph.js';
import {filterSegmentsForPopulationLevel} from '../../spatial/levelAwareness.js';
import {isNavigationWallClear, prepareNavigationGraphPoints} from '../../spatial/navigationRoutePlanner.js';
import {reportDiagnostic} from '../../diagnostics/diagnosticReporter.js';
import {clearRuntimeNavigationRoutes} from './navigationRouteRuntime.js';
import {prepareRuntimeWallSegmentIndex,cancelRuntimeWallSegmentIndex} from '../../spatial/wallSegmentCandidates.js';

const owners = new WeakMap();

export function clearRuntimeNavigationGraphs(runtime) {
  clearRuntimeNavigationRoutes(runtime);
  const owner=runtime && owners.get(runtime);
  if (!owner) return;
  owner.cancelled=true;
  for(const {graph} of owner.graphs.values())cancelRuntimeWallSegmentIndex(runtime,graph.topology);
  cancelRuntimeWork(runtime,'navigation-graph');
  owners.delete(runtime);
}

/** Call at snapshot publication, including diagnostic/manual wall rebuilds. */
export function updateRuntimeNavigationGraphs(runtime) {
  const owner=owners.get(runtime);
  if (!owner) return;
  if (owner.sceneId!==runtime.sceneId) {clearRuntimeNavigationGraphs(runtime);return;}
  for (const entry of owner.graphs.values()) updateGraph(runtime,entry);
}

export function getRuntimeNavigationGraph(context) {
  const runtime=context.runtime;
  if (!runtime || !Array.isArray(runtime.wallGeometry?.navigationSegments)) return null;
  const policy=context.environment?.wallPolicy ?? context.population?.environment?.wallPolicy ?? runtime.wallPolicy;
  if (policy!=='respect') return null;
  let owner=owners.get(runtime);
  if (owner && owner.sceneId!==runtime.sceneId) {clearRuntimeNavigationGraphs(runtime);owner=null;}
  if (!owner) {
    owner={sceneId:runtime.sceneId,graphs:new Map(),cancelled:false};
    owners.set(runtime,owner);
  }
  const level=context.populationLevel ?? context.population?.populationLevel ?? context.environment?.level ?? null;
  const key=JSON.stringify(level);
  let entry=owner.graphs.get(key);
  if (!entry) {
    // Bound transient viewed-level descriptors; scene teardown drops the owner.
    if (owner.graphs.size>=16) {
      const oldest=owner.graphs.keys().next().value;
      cancelRuntimeWallSegmentIndex(runtime,owner.graphs.get(oldest).graph.topology);
      owner.graphs.delete(oldest);
    }
    entry={level,source:null,graph:new NavigationGraph({
      isWallClear:isNavigationWallClear,
      preparePoints:prepareNavigationGraphPoints,
      prepareSegments:(segments,previous)=>{
        prepareRuntimeWallSegmentIndex(runtime,segments,previous);
      },
      schedule:()=>scheduleMaintenance(runtime,owner)
    })};
    owner.graphs.set(key,entry);
  }
  updateGraph(runtime,entry);
  return entry.graph;
}

function updateGraph(runtime,entry) {
  const source=runtime.wallGeometry?.navigationSegments;
  if (source===entry.source) return;
  const changeSet=runtime.wallGeometry?.changeSet;
  if(changeSet && entry.source===changeSet.previousNavigationSegments) {
    entry.source=source;
    entry.graph.updateWalls(changeSet.changes.flatMap(change=>{
      const previous=change.previousNavigation,next=change.nextNavigation;
      const wallId=next?.wallId ?? previous?.wallId;
      if(!wallId)return [];
      const segment=next && filterSegmentsForPopulationLevel({segments:[next],populationLevel:entry.level}).eligibleSegments[0];
      return [{wallId,segment:segment ?? null}];
    }));
    return;
  }
  entry.source=source;
  const eligible=filterSegmentsForPopulationLevel({segments:source ?? [],populationLevel:entry.level}).eligibleSegments;
  entry.graph.update(eligible);
}

function scheduleMaintenance(runtime,owner) {
  if(owner.cancelled)return;
  // Geometry edits replace obsolete work; door toggles leave preparation alone.
  const iterator=(function*(){for(const {graph} of owner.graphs.values()) yield* graph.maintain();})();
  scheduleRuntimeWork(runtime,'navigation-graph',(function*(){
    while(!owner.cancelled && runtime.sceneId===owner.sceneId && runtime.ready!==false) {
      if(iterator.next().done)return;
      yield;
    }
  })(),{onError:error=>reportDiagnostic({code:'navigation.graph-maintenance-failed',severity:'error',
    message:'Navigation graph preparation failed; live collision checks remain active.',
    context:{sceneId:owner.sceneId},error,nextAction:'Reload the scene and include this diagnostic when reporting routing issues.'})});
}
