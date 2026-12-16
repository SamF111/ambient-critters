// scripts/runtime/CooperativeWorkScheduler.js
// Purpose: Share one soft CPU budget across resumable scene maintenance jobs.
// One unit per job per round prevents graph preparation from starving route or trail work.
import {reportDiagnostic} from '../diagnostics/diagnosticReporter.js';
const owners=new WeakMap();
export const MAINTENANCE_BUDGET_MS=2;
export const MAINTENANCE_TASK_GAP_MS=16;

export function scheduleRuntimeWork(runtime,key,iterator,{onError=error=>reportDiagnostic({
  code:'runtime.maintenance-failed',severity:'error',message:'Background scene maintenance failed.',
  context:{job:key},error,nextAction:'Reload the scene and include this diagnostic when reporting the issue.'})}={}) {
  let owner=owners.get(runtime);
  if(!owner) {owner={jobs:new Map(),timer:null,running:false,nextAllowedAt:0};owners.set(runtime,owner);}
  owner.jobs.set(key,{iterator,onError});
  if(owner.timer===null && !owner.running) owner.timer=setTimeout(()=>runRuntimeWork(runtime),
    Math.max(0,owner.nextAllowedAt-performance.now()));
}

export function hasRuntimeWork(runtime,key) {
  return Boolean(runtime && owners.get(runtime)?.jobs.has(key));
}

/** Read-only queue health for diagnostics and stress tests; no per-unit profiling. */
export function getRuntimeWorkState(runtime) {
  const owner=runtime && owners.get(runtime);
  return {queuedJobs:owner?.jobs.size ?? 0,running:owner?.running ?? false,
    scheduled:owner?.timer!==null && owner?.timer!==undefined};
}

export function cancelRuntimeWork(runtime,key) {
  const owner=runtime && owners.get(runtime);
  if(!owner) return;
  owner.jobs.delete(key);
  if(!owner.jobs.size) {
    if(owner.timer!==null)clearTimeout(owner.timer);
    owner.timer=null;
  }
}

/** Used by the timer and deterministic offline simulations; never by critter updates. */
export function runRuntimeWork(runtime,{now=()=>performance.now(),budgetMs=MAINTENANCE_BUDGET_MS,maximumUnits=4096}={}) {
  const owner=owners.get(runtime);
  if(!owner) return false;
  if(owner.running)return owner.jobs.size>0;
  if(owner.timer!==null)clearTimeout(owner.timer);
  owner.timer=null;
  if(!owner.jobs.size)return false;
  owner.running=true;
  const deadline=now()+budgetMs;
  let units=0;
  try {do {
    const first=owner.jobs.entries().next();
    if(first.done)break;
    const [key,job]=first.value;
    let done=true;
    try {done=job.iterator.next().done;}
    catch(error) {job.onError(error);}
    finally {
      // A unit can replace/cancel itself. Never resurrect its obsolete iterator.
      if(owner.jobs.get(key)===job) {
        owner.jobs.delete(key);
        if(!done)owner.jobs.set(key,job);
      }
    }
    units++;
  } while(owner.jobs.size && units<maximumUnits && now()<deadline);
  } finally {
    owner.running=false;
    owner.nextAllowedAt=performance.now()+MAINTENANCE_TASK_GAP_MS;
    if(owner.jobs.size) owner.timer=setTimeout(()=>runRuntimeWork(runtime),MAINTENANCE_TASK_GAP_MS);
  }
  return owner.jobs.size>0;
}
