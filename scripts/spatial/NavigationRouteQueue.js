// scripts/spatial/NavigationRouteQueue.js
// Purpose: Share a cooperative route-search budget across requesters without species state.
import {findNavigationRouteSteps, isNavigationSegmentClear, normaliseNavigationWallSegments} from './navigationRoutePlanner.js';

const PENDING = Object.freeze({status:'pending'});
const CANCELLED = Object.freeze({status:'cancelled'});

export class NavigationRouteQueue {
  constructor({now=()=>performance.now(), createSteps=findNavigationRouteSteps, onError=()=>{}}={}) {
    this.now=now;
    this.createSteps=createSteps;
    this.onError=onError;
    this.requests=new Map();
    this.jobs=[];
  }

  request(requester, options) {
    // Immutable runtime snapshots reuse their prepared copy. Custom mutable
    // callers get a value snapshot so edits cannot change a suspended search.
    options={...options,wallSegments:normaliseNavigationWallSegments(options.wallSegments)};
    const now=this.now();
    const identity=JSON.stringify([options.routeIdSubject, options.graph?.id,
      options.sceneRect, options.config]);
    let entry=this.requests.get(requester);
    const trackChanges=typeof options.graph?.isRouteAffected==='function' &&
      typeof options.graph?.validateRouteSteps==='function';
    const revisionChanged=entry && entry.observedRevision!==options.graph?.revision;
    const wallsChanged=entry && entry.observedWalls!==options.wallSegments;
    const retry=entry?.retry===true;
    const moved=entry && (Math.hypot(options.start.x-entry.options.start.x,options.start.y-entry.options.start.y)>64 ||
      Math.hypot(options.goal.x-entry.options.goal.x,options.goal.y-entry.options.goal.y)>64);
    if (entry && (entry.identity!==identity ||
      (revisionChanged && (!trackChanges || (entry.phase==='search' && entry.scope?.isAffected()))) ||
      (wallsChanged && (!trackChanges || !revisionChanged)) ||
      moved || entry.result.status==='cancelled' ||
      (options.bypassCache && entry.result.status==='ready') ||
      (entry.result.status==='unreachable' && (revisionChanged || now-entry.finishedAt>250)))) {
      this.cancel(requester);
      entry=null;
    }
    if(entry?.result.status==='ready' && entry.revision!==options.graph?.revision) {
      const route=entry.result.route;
      const connections={start:entry.options.start,goal:entry.options.goal,waypoints:route.waypoints};
      if(options.graph.isRouteAffected(connections,entry.revision)) {
        entry.result=PENDING;
        entry.iterator=this.validate(entry,route);
        this.jobs.push(entry);
      } else entry.revision=options.graph.revision;
    }
    if (entry?.result.status==='ready') {
      const route=entry.result.route;
      // Internal legs retain their proof across unrelated edits. Moving ends
      // still need immediate checks before a caller can consume the route.
      const first=route.waypoints[0], last=route.waypoints.at(-1);
      if (!isNavigationSegmentClear({startX:options.start.x,startY:options.start.y,
        endX:first.x,endY:first.y,wallSegments:options.wallSegments}) ||
        !isNavigationSegmentClear({startX:last.x,startY:last.y,endX:options.goal.x,
          endY:options.goal.y,wallSegments:options.wallSegments})) {
        this.cancel(requester);entry=null;
      }
    }
    if (!entry) {
      // Bound references to removed requesters even if no further work is queued.
      if (this.requests.size>=512) this.cancel(this.requests.keys().next().value);
      const snapshot={...options,bypassCache:options.bypassCache || retry,start:{x:options.start.x,y:options.start.y},
        goal:{x:options.goal.x,y:options.goal.y},sceneRect:{...options.sceneRect},config:{...options.config}};
      entry={requester,identity,options:snapshot,revision:options.graph?.revision,
        trackChanges,phase:'search',scope:options.graph?.createSearchScope?.(snapshot),
        iterator:null,result:PENDING,lastSeen:now};
      this.requests.set(requester,entry);
      this.jobs.push(entry);
    }
    entry.observedRevision=options.graph?.revision;
    entry.observedWalls=options.wallSegments;
    entry.lastSeen=now;
    return entry.result;
  }

  *validate(entry,route) {
    entry.phase='validation';
    const graph=entry.options.graph;
    if(entry.trackChanges && !(yield* graph.validateRouteSteps({
      start:entry.options.start,goal:entry.options.goal,waypoints:route.waypoints
    },entry.revision))) {
      return CANCELLED;
    }
    return Object.freeze({status:'ready',route});
  }

  *search(entry) {
    const route=yield* this.createSteps(entry.scope ? {...entry.options,graph:entry.scope.graph} : entry.options);
    if(route)return yield* this.validate(entry,route);
    // A search which straddled edits may have missed a newly opened path.
    // Retry from a fresh snapshot instead of caching a stale negative result.
    if(entry.revision!==entry.options.graph?.revision) {
      entry.retry=true;return CANCELLED;
    }
    return Object.freeze({status:'unreachable'});
  }

  cancel(requester) {
    const entry=this.requests.get(requester);
    if (!entry) return;
    entry.result=CANCELLED;
    entry.iterator=null;
    this.requests.delete(requester);
    this.jobs=this.jobs.filter(job=>job!==entry);
  }

  clear() {
    for (const entry of this.requests.values()) {entry.result=CANCELLED;entry.iterator=null;}
    this.requests.clear();
    this.jobs.length=0;
  }

  /** FIFO lets later compatible requests join the first completed cached route. */
  step({budgetMs=2,maximumUnits=4096}={}) {
    const deadline=this.now()+budgetMs;
    let units=0;
    while (this.jobs.length && units<maximumUnits && this.now()<deadline) {
      const entry=this.jobs[0];
      if ((!entry.trackChanges && entry.revision!==entry.options.graph?.revision) ||
          (entry.phase==='search' && entry.scope?.isAffected()) || this.now()-entry.lastSeen>2000) {
        entry.result=CANCELLED;entry.iterator=null;this.jobs.shift();continue;
      }
      try {
        entry.iterator ??= this.search(entry);
        const result=entry.iterator.next();
        units++;
        if (result.done) {
          entry.result=result.value;
          entry.revision=entry.options.graph?.revision;
          entry.finishedAt=this.now();entry.iterator=null;this.jobs.shift();
        }
      } catch (error) {
        entry.result=CANCELLED;entry.iterator=null;this.jobs.shift();
        this.onError(error);
      }
    }
    return this.jobs.length>0;
  }
}
