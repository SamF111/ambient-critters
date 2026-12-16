// scripts/runtime/walls/navigationRouteRuntime.js
// Purpose: Submit route searches to the shared scene maintenance budget and cancel them on teardown.
import {scheduleRuntimeWork,cancelRuntimeWork,hasRuntimeWork,runRuntimeWork} from '../CooperativeWorkScheduler.js';
import {NavigationRouteQueue} from '../../spatial/NavigationRouteQueue.js';
import {reportDiagnostic} from '../../diagnostics/diagnosticReporter.js';
const owners=new WeakMap();

export function requestRuntimeNavigationRoute(runtime,requester,options) {
  let owner=owners.get(runtime);
  if (owner && owner.sceneId!==runtime.sceneId) {clearRuntimeNavigationRoutes(runtime);owner=null;}
  if (!owner) {
    owner={sceneId:runtime.sceneId,queue:new NavigationRouteQueue({onError:error=>
      reportDiagnostic({code:'navigation.route-search-failed',severity:'error',
        message:'A background navigation search failed.',context:{sceneId:runtime.sceneId},error,
        nextAction:'Reload the scene and include this diagnostic when reporting routing issues.'})})};
    owners.set(runtime,owner);
  }
  const result=owner.queue.request(requester,options);
  if (result.status==='pending' && !hasRuntimeWork(runtime,'navigation-routes')) {
    scheduleRuntimeWork(runtime,'navigation-routes',(function*(){
      while(owners.get(runtime)===owner && owner.sceneId===runtime.sceneId && runtime.ready!==false) {
        if(!owner.queue.step({budgetMs:Infinity,maximumUnits:1}))return;
        yield;
      }
      owner.queue.clear();
    })());
  }
  return result;
}

/** Also used by offline simulations to advance the same bounded production work. */
export function processRuntimeNavigationRoutes(runtime) {
  return runRuntimeWork(runtime);
}

export function cancelRuntimeNavigationRoute(runtime,requester) {
  if (runtime) owners.get(runtime)?.queue.cancel(requester);
}

export function clearRuntimeNavigationRoutes(runtime) {
  const owner=runtime && owners.get(runtime);
  if (!owner) return;
  cancelRuntimeWork(runtime,'navigation-routes');
  owner.queue.clear();owners.delete(runtime);
}
