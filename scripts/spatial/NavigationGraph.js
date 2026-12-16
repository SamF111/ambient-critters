// scripts/spatial/NavigationGraph.js
// Purpose: Retain navigation nodes and directed connections across wall edits.
// Exact collision rules and candidate generation are supplied by the planner.
import {createPointNeighbourhoodSteps} from './pointNeighbourhood.js';
import {selectWallSegmentCandidates} from './wallSegmentCandidates.js';
import {replaceWallSnapshotEntries} from './wallSnapshotChanges.js';

const MAX_EDGES = 32768, MAX_POLICIES = 8, MAX_JOURNAL = 64;
let nextGraphId = 1;
const pointKey = point => `${point.x}:${point.y}`;
const shapeKey = wall => `${wall.x1}:${wall.y1}:${wall.x2}:${wall.y2}:${wall.isDoor === true}`;
const bounds = (a,b) => {
  const padding=1+0.000001*Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  return {left:Math.min(a.x,b.x)-padding,right:Math.max(a.x,b.x)+padding,
    top:Math.min(a.y,b.y)-padding,bottom:Math.max(a.y,b.y)+padding};
};
const wallBounds = wall => bounds({x:wall.x1,y:wall.y1},{x:wall.x2,y:wall.y2});
// Conservative padding includes the exact collision test's endpoint tolerance.
const overlaps = (a,b) => a.left<=b.right+1 && a.right>=b.left-1 && a.top<=b.bottom+1 && a.bottom>=b.top-1;

export class NavigationGraph {
  constructor({isClear, isWallClear = null, preparePoints, prepareSegments = () => {}, schedule = () => {}}) {
    this.id = `graph-${nextGraphId++}`;
    this.isClear = isClear;
    this.isWallClear = isWallClear;
    this.preparePoints = preparePoints;
    this.prepareSegments = prepareSegments;
    this.schedule = schedule;
    this.revision = 0;
    this.topologyRevision = 0;
    this.walls = new Map();
    this.topology = Object.freeze([]);
    this.edges = new Map();
    this.policies = new Map();
    this.localPolicies = new Map();
    this.nodes = new Map();
    this.journal = [];
    this.journalFloor = 0;
    this.routeJournal = [];
    this.routeJournalFloor = 0;
    this.routeCache = new Map();
    this.stats = {edgeBuilds:0, edgeHits:0, pointBuilds:0};
  }

  /** Door state changes only update active blockers, never topology or edges. */
  update(segments) {
    const next = new Map(), changed = [], gates = [];
    let stateChanged = false;
    let index=0;
    for (const source of segments) {
      if (![source.x1,source.y1,source.x2,source.y2].every(Number.isFinite)) continue;
      const id = String(source.wallId ?? source.id ?? `wall-${index++}`);
      const previous = this.walls.get(id);
      const same = previous && shapeKey(previous.segment) === shapeKey(source);
      const segment = same ? previous.segment : Object.freeze({...source,wallId:id});
      const active = source.blocksMovement !== false && source.isOpenDoor !== true;
      next.set(id,{segment,active,singleton:same ? previous.singleton : Object.freeze([segment])});
      if (!same) {
        if (previous) changed.push(wallBounds(previous.segment));
        changed.push(wallBounds(segment));
      }
      if (previous?.active !== active) {
        stateChanged = true;
        gates.push(wallBounds(segment));
        if (same && !segment.isDoor) changed.push(wallBounds(segment));
      }
    }
    for (const [id,old] of this.walls) if (!next.has(id)) changed.push(wallBounds(old.segment));
    this.walls = next;
    return this.publishChanges(changed,stateChanged,gates);
  }

  /** Apply known changed IDs without comparing every wall in the scene. */
  updateWalls(changes) {
    const changed=[],gates=[],replacements=new Map();let stateChanged=false;
    for(const {wallId,segment:source} of changes) {
      const previous=this.walls.get(wallId);
      if(!source) {
        if(previous) {this.walls.delete(wallId);changed.push(wallBounds(previous.segment));replacements.set(wallId,null);}
        continue;
      }
      const same=previous && shapeKey(previous.segment)===shapeKey(source);
      const segment=same ? previous.segment : Object.freeze({...source,wallId});
      if(!same)replacements.set(wallId,segment);
      const active=source.blocksMovement!==false && source.isOpenDoor!==true;
      this.walls.set(wallId,{segment,active,singleton:same ? previous.singleton : Object.freeze([segment])});
      if(!same) {
        if(previous)changed.push(wallBounds(previous.segment));
        changed.push(wallBounds(segment));
      }
      if(previous?.active!==active) {
        stateChanged=true;
        gates.push(wallBounds(segment));
        if(same && !segment.isDoor)changed.push(wallBounds(segment));
      }
    }
    return this.publishChanges(changed,stateChanged,gates,replacements);
  }

  publishChanges(changed,stateChanged,gates=[],replacements=null) {
    if (!changed.length && !stateChanged) return false;
    this.revision++;
    // Route validity includes door state; topology preparation does not.
    this.routeJournal.push({revision:this.revision,bounds:[...changed,...gates]});
    if(this.routeJournal.length>MAX_JOURNAL)this.routeJournalFloor=this.routeJournal.shift().revision;
    if (changed.length) {
      this.topologyRevision++;
      const previous=this.topology;
      this.topology = replacements ? replaceWallSnapshotEntries(previous,replacements)
        : Object.freeze([...this.walls.values()].map(entry=>entry.segment));
      this.prepareSegments(this.topology,previous);
      this.journal.push({revision:this.topologyRevision,bounds:changed});
      if (this.journal.length > MAX_JOURNAL) this.journalFloor = this.journal.shift().revision;
      for (const policy of this.policies.values()) policy.dirty = true;
      this.schedule();
    }
    return true;
  }

  hasConnectionChanges(start,end,revision) {
    return this.hasAreaChanges(bounds(start,end),revision);
  }

  hasAreaChanges(area,revision) {
    if(revision===this.revision)return false;
    if(!Number.isFinite(revision) || revision<this.routeJournalFloor || revision>this.revision)return true;
    return this.routeJournal.some(edit=>edit.revision>revision && edit.bounds.some(box=>overlaps(area,box)));
  }

  /** A conservative search area starts around the endpoints and expands with
   * explored connections. It controls restart timing, never collision truth. */
  createSearchScope({start,goal,config={}}) {
    const padding=Number.isFinite(config.portalMaximumGapPx) && config.portalMaximumGapPx>0 ? config.portalMaximumGapPx : 220;
    const area={left:Math.min(start.x,goal.x)-padding,right:Math.max(start.x,goal.x)+padding,
      top:Math.min(start.y,goal.y)-padding,bottom:Math.max(start.y,goal.y)+padding};
    let revision=this.revision;
    const graph=this;
    return {
      isAffected:()=>{
        const affected=this.hasAreaChanges(area,revision);
        if(!affected)revision=this.revision;
        return affected;
      },
      graph:{id:this.id,cacheOwner:this,routeCache:this.routeCache,
        get revision(){return graph.revision;},
        requestPoints:config=>this.requestPoints(config),
        requestRoutePoints:options=>this.requestRoutePoints(options),
        connectionClear:(start,end)=>{
          const query=bounds(start,end);
          area.left=Math.min(area.left,query.left);area.right=Math.max(area.right,query.right);
          area.top=Math.min(area.top,query.top);area.bottom=Math.max(area.bottom,query.bottom);
          return this.connectionClear(start,end);
        }}
    };
  }

  isRouteAffected({start,goal,waypoints},revision) {
    let previous=start;
    for(const point of [...waypoints,goal]) {
      if(this.hasConnectionChanges(previous,point,revision))return true;
      previous=point;
    }
    return false;
  }

  /** Validate only affected legs under the shared work budget. Each leg keeps
   * its own revision so an edit between yields cannot invalidate an earlier
   * check unnoticed. Missing journal history conservatively checks every leg. */
  *validateRouteSteps({start,goal,waypoints},revision) {
    let previous=start;
    const legs=[...waypoints,goal].map(point=>{
      const leg={start:previous,end:point,revision};previous=point;return leg;
    });
    while(true) {
      const passRevision=this.revision;
      for(const leg of legs) {
        if(this.hasConnectionChanges(leg.start,leg.end,leg.revision)) {
          if(!this.connectionClear(leg.start,leg.end))return false;
          leg.revision=this.revision;
          yield;
        } else leg.revision=this.revision;
      }
      if(this.revision===passRevision)return true;
    }
  }

  /** Cache every crossed blocker, including open doors, for cheap gating later. */
  connectionClear(start,end) {
    const key = `${pointKey(start)}>${pointKey(end)}`;
    let edge = this.edges.get(key);
    if (edge && edge.revision !== this.topologyRevision) {
      const dirty = edge.revision < this.journalFloor || this.journal.some(edit=>
        edit.revision>edge.revision && edit.bounds.some(box=>overlaps(edge.bounds,box)));
      if (dirty) edge = null;
      else edge.revision = this.topologyRevision;
    }
    if (!edge) {
      const blockers = [];
      for (const segment of selectWallSegmentCandidates(this.topology,start.x,start.y,end.x,end.y)) {
        const entry = this.walls.get(segment.wallId);
        const clear=this.isWallClear ? this.isWallClear(start,end,segment) : this.isClear(start,end,entry.singleton);
        if (!clear) {
          blockers.push(segment.wallId);
          // A static obstruction dominates all door gates. Its removal or
          // restriction change invalidates this edge through the edit journal.
          if (!segment.isDoor && entry.active) break;
        }
      }
      edge = {bounds:bounds(start,end),blockers,revision:this.topologyRevision};
      if (!this.edges.has(key) && this.edges.size>=MAX_EDGES) this.edges.delete(this.edges.keys().next().value);
      this.edges.set(key,edge);
      this.stats.edgeBuilds++;
    } else this.stats.edgeHits++;
    return !edge.blockers.some(id=>this.walls.get(id)?.active);
  }

  requestPoints(config = {},{defer=false}={}) {
    const minimumGapPx = Number.isFinite(config.portalMinimumGapPx) && config.portalMinimumGapPx>0 ? config.portalMinimumGapPx : 8;
    const maximumGapPx = Number.isFinite(config.portalMaximumGapPx) && config.portalMaximumGapPx>0 ? config.portalMaximumGapPx : 220;
    const key = `${minimumGapPx}:${maximumGapPx}`;
    let policy = this.policies.get(key);
    if (!policy) {
      if (this.policies.size>=MAX_POLICIES) this.policies.delete(this.policies.keys().next().value);
      policy = {config:{portalMinimumGapPx:minimumGapPx,portalMaximumGapPx:maximumGapPx},dirty:true,points:null,deferred:defer};
      this.policies.set(key,policy);
      if(!defer)this.schedule();
    } else if(policy.deferred && !defer) {
      policy.deferred=false;this.schedule();
    }
    return policy.points;
  }

  /** Cold searches prepare a bounded region first instead of duplicating the
   * entire scene build. Failure still falls back to the planner's full snapshot.
   * Nearby requests share completed or suspended preparation, capped at 16 areas. */
  *requestRoutePoints({start,goal,config={}}) {
    const full=this.requestPoints(config,{defer:true});
    if(full)return full;
    const minimum=Number.isFinite(config.portalMinimumGapPx) && config.portalMinimumGapPx>0 ? config.portalMinimumGapPx : 8;
    const maximum=Number.isFinite(config.portalMaximumGapPx) && config.portalMaximumGapPx>0 ? config.portalMaximumGapPx : 220;
    const cell=Math.max(256,maximum);
    const area={left:Math.floor((Math.min(start.x,goal.x)-maximum)/cell)*cell,
      right:Math.ceil((Math.max(start.x,goal.x)+maximum)/cell)*cell,
      top:Math.floor((Math.min(start.y,goal.y)-maximum)/cell)*cell,
      bottom:Math.ceil((Math.max(start.y,goal.y)+maximum)/cell)*cell};
    const key=JSON.stringify([minimum,maximum,area]);
    const changed=entry=>entry.revision<this.journalFloor || this.journal.some(edit=>
      edit.revision>entry.revision && edit.bounds.some(box=>overlaps(area,box)));
    let entry=this.localPolicies.get(key);
    if(entry && changed(entry))entry=null;
    if(!entry) {
      if(this.localPolicies.size>=16)this.localPolicies.delete(this.localPolicies.keys().next().value);
      entry={revision:this.topologyRevision,points:null,
        iterator:this.prepareLocalPoints(this.topology,area,{portalMinimumGapPx:minimum,portalMaximumGapPx:maximum})};
      this.localPolicies.set(key,entry);
    }
    while(!entry.points) {
      if(changed(entry)) {
        if(this.localPolicies.get(key)===entry)this.localPolicies.delete(key);
        return null;
      }
      entry.revision=this.topologyRevision;
      const step=entry.iterator.next();
      if(step.done){entry.points=step.value;entry.iterator=null;}
      else yield 'local-points';
    }
    entry.revision=this.topologyRevision;
    return entry.points;
  }

  *prepareLocalPoints(topology,area,config) {
    const walls=[];
    for(let i=0;i<topology.length;i++) {
      const wall=topology[i];
      if(overlaps(area,wallBounds(wall)))walls.push(wall);
      if(i%32===31)yield 'local-walls';
    }
    const prepared=yield* this.preparePoints(Object.freeze(walls),config);
    const doors=yield* collectDoorPoints(walls,point=>Object.freeze(point));
    return Object.freeze({portals:Object.freeze([...prepared.portals,...doors]),
      corners:prepared.corners,doors:Object.freeze(doors)});
  }

  /** A caller resumes these small units within its UI work budget. */
  *maintain() {
    const revision = this.topologyRevision;
    for (const policy of this.policies.values()) {
      if (!policy.dirty || policy.deferred) continue;
      const prepared = yield* this.preparePoints(this.topology,policy.config,policy.prepared);
      if (revision !== this.topologyRevision) return;
      const intern = point => {
        const key = pointKey(point);
        let node = this.nodes.get(key);
        if (!node) this.nodes.set(key,node=Object.freeze({x:point.x,y:point.y}));
        return node;
      };
      const doors=yield* collectDoorPoints(this.topology,intern);
      if (revision !== this.topologyRevision) return;
      const previousNodes=new Set([...(policy.points?.portals ?? []),...(policy.points?.corners ?? [])]);
      policy.prepared = prepared;
      policy.points = Object.freeze({portals:Object.freeze([...prepared.portals.map(intern),...doors]),
        corners:Object.freeze(prepared.corners.map(intern)),doors:Object.freeze(doors)});
      policy.dirty = false;
      this.stats.pointBuilds++;
      // Precompute nearby directed roads. Longer connections remain available
      // on demand; avoid quadratic all-pairs geometry work on a large scene.
      const points = Object.freeze([...new Set([...policy.points.portals,...policy.points.corners])]);
      const nearbyNodes=yield* createPointNeighbourhoodSteps(points,policy.config.portalMaximumGapPx*2);
      let warmed=0;
      for (const from of points) {
        if (previousNodes.has(from) || warmed>=2048) continue;
        warmed++;
        const neighbours=[];
        const radius=policy.config.portalMaximumGapPx*2;
        for (const to of nearbyNodes(from.x,from.y)) {
          const distance=Math.hypot(to.x-from.x,to.y-from.y);
          if (to===from || distance>radius) continue;
          let index=0;
          while (index<neighbours.length && neighbours[index].distance<=distance) index++;
          if (index<8) {neighbours.splice(index,0,{to,distance});if(neighbours.length>8)neighbours.pop();}
        }
        for (const {to} of neighbours) {
          if (revision !== this.topologyRevision) return;
          this.connectionClear(from,to);
          yield "new-connections";
        }
      }
    }
    // connectionClear validates a cached edge against the edit journal before
    // use. Leave unused connections alone when preparing new navigation points.
    if (revision !== this.topologyRevision) return;
    const retained = new Set();
    for (const policy of this.policies.values()) for (const point of
      [...(policy.points?.portals ?? []),...(policy.points?.corners ?? [])]) retained.add(pointKey(point));
    for (const key of this.nodes.keys()) if (!retained.has(key)) this.nodes.delete(key);
  }
}

function* collectDoorPoints(walls,intern) {
  const points=[];
  for(let i=0;i<walls.length;i++) {
    const wall=walls[i];
    if(wall.isDoor) {
      const dx=wall.x2-wall.x1,dy=wall.y2-wall.y1,length=Math.hypot(dx,dy);
      if(length) {
        const offset=Math.min(2,length/8);
        for(const t of [0.25,0.5,0.75])for(const side of [-1,1])points.push(intern({
          x:wall.x1+dx*t-dy/length*offset*side,y:wall.y1+dy*t+dx/length*offset*side}));
      }
    }
    if(wall.isDoor || i%32===31)yield 'door-nodes';
  }
  return points;
}
