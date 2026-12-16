// scripts/spatial/wallSegmentCandidates.js
// Purpose: conservatively narrow exact movement and sight scans using immutable wall snapshots.
// Owns no collision decisions, wall policy, or temporal visibility cache.
import {scheduleRuntimeWork,cancelRuntimeWork} from '../runtime/CooperativeWorkScheduler.js';
import {getWallSnapshotChanges,isKnownWallObjectArray} from './wallSnapshotChanges.js';
import {WallSegmentMembership} from './WallSegmentMembership.js';
const indexes = new WeakMap(), runtimeJobs=new WeakMap();
const EMPTY = Object.freeze([]);
export const WALL_SEGMENT_INDEX_MINIMUM_SEGMENTS = 16;
const LEAF_SIZE = 8;
const SEGMENT_EPSILON = 0.000001;

/** Register module-owned snapshots before any behaviour query. Reuse a ready
 * tree plus fresh entries; never defer the collision meaning of an edit. */
export function prepareRuntimeWallSegmentIndex(runtime,segments,previousSegments=null) {
  if(!runtime || !Array.isArray(segments) || !Object.isFrozen(segments) || indexes.has(segments))return;
  if(segments.length<WALL_SEGMENT_INDEX_MINIMUM_SEGMENTS) {
    cancelRuntimeWallSegmentIndex(runtime,previousSegments);return;
  }
  if(Object.getPrototypeOf(segments)!==Array.prototype || Object.hasOwn(segments,Symbol.iterator))return;
  const previous=indexes.get(previousSegments);
  let owner=previous?.owner;
  if(!owner || owner.cancelled || owner.sceneId!==runtime.sceneId || owner.generation!==runtime.generationId)
    owner={base:null,latest:null,running:false,cancelled:false,sceneId:runtime.sceneId,generation:runtime.generationId};
  const base=owner.base;
  const changes=getWallSnapshotChanges(segments,previousSegments);
  const incremental=changes && previous?.owner===owner && previous.base===base;
  const state={managed:true,base,order:incremental ? previous.order.fork() : new WallSegmentMembership(),
    additions:[],owner,segments,nextOrder:incremental ? previous.nextOrder : segments.length};
  if(incremental) {
    const additions=new Map(previous.additions.map(entry=>[entry.segment,entry]));
    for(const change of changes)if(change.previous) {
      state.order.delete(change.previous);additions.delete(change.previous);
    }
    for(const change of changes)if(change.next) {
      if(state.order.has(change.next))return;
      const rank=change.previous ? previous.order.get(change.previous) : undefined;
      state.order.set(change.next,rank ?? state.nextOrder++);
      if(!base || base.members.has(change.next))continue;
      const entry=createIndexEntry(change.next,rank ?? 0);
      if(!entry)return;
      additions.set(change.next,entry);
    }
    if(state.order.size!==segments.length)return;
    state.additions=[...additions.values()];
  } else {
    // Source order and membership are snapshot-specific; the old tree stays immutable.
    const known=isKnownWallObjectArray(segments);
    for(let order=0;order<segments.length;order++) {
      const segment=known ? segments[order] : Object.getOwnPropertyDescriptor(segments,String(order))?.value;
      if(!segment || typeof segment!=='object' || state.order.has(segment))return;
      state.order.set(segment,order);
      if(!base || base.members.has(segment))continue;
      const entry=createIndexEntry(segment,order);
      if(!entry)return;
      state.additions.push(entry);
    }
  }
  state.overlay=createOverlay(state.additions);
  indexes.set(segments,state);
  owner.latest=state;
  // Finish the fixed snapshot already being built. New snapshots keep their
  // own immediate additions/removals and adopt completed trees on publication.
  if(owner.running)return;
  const removed=base ? base.members.size-(segments.length-state.additions.length) : 0;
  if(base && state.additions.length<=64 && removed<=128)return;
  let jobs=runtimeJobs.get(runtime);
  if(!jobs)runtimeJobs.set(runtime,jobs=new Set());
  jobs.add(owner);owner.running=true;
  const current=()=>!owner.cancelled && runtime.sceneId===owner.sceneId && runtime.generationId===owner.generation;
  scheduleRuntimeWork(runtime,owner,(function*(){
    try {
      while(current()) {
        const target=owner.latest,entries=[],members=new Map();
        for(let i=0;i<target.segments.length;i++) {
          const segment=target.segments[i];
          const entry=owner.base?.members.get(segment) ?? createIndexEntry(segment,i);
          if(!entry) {indexes.set(target.segments,null);return;}
          entries.push(entry);members.set(segment,entry);
          if(i%32===31)yield;
          if(!current())return;
        }
        const builder=buildNodeSteps(entries);let root;
        while(current()) {
          const step=builder.next();
          if(step.done){root=step.value;break;}
          yield;
        }
        if(!current())return;
        owner.base=target.base={root,members};target.additions=[];target.overlay=null;
        if(owner.latest===target)return;
        // If editing stopped mid-build, also compact the last published snapshot.
        // No old snapshot's membership or source order is changed.
        yield;
      }
    } finally {owner.running=false;jobs.delete(owner);}
  })());
}

/** Normalizers may share their source's geometry index without sharing policy. */
export function linkWallSegmentCandidates(source,prepared,translations) {
  if(source===prepared || !indexes.has(source))return;
  for(const [original,normalised] of translations) {
    if(original.x1!==normalised.x1 || original.y1!==normalised.y1 ||
        original.x2!==normalised.x2 || original.y2!==normalised.y2)return;
  }
  indexes.set(prepared,{source,translations});
}

export function clearRuntimeWallSegmentIndexes(runtime) {
  const jobs=runtime && runtimeJobs.get(runtime);
  if(!jobs)return;
  for(const owner of jobs) {
    owner.cancelled=true;owner.running=false;owner.latest=null;
    cancelRuntimeWork(runtime,owner);
  }
  jobs.clear();runtimeJobs.delete(runtime);
}

/** Drop one owner's unfinished index without cancelling other scene indexes. */
export function cancelRuntimeWallSegmentIndex(runtime,segments) {
  const state=indexes.get(segments);
  if(!state?.managed)return;
  const owner=state.owner;
  owner.cancelled=true;owner.running=false;owner.latest=null;
  cancelRuntimeWork(runtime,owner);
  runtimeJobs.get(runtime)?.delete(owner);
}

// Index pending changes too. Long walls use a separate list so a huge bounding
// box cannot allocate millions of cells. Broad queries scan the changes once.
const OVERLAY_CELL_SIZE=256,MAX_OVERLAY_CELLS=64;
function createOverlay(entries) {
  if(entries.length<=LEAF_SIZE)return null;
  const cells=new Map(),long=[];
  for(const entry of entries) {
    const x1=Math.floor(entry.left/OVERLAY_CELL_SIZE),x2=Math.floor(entry.right/OVERLAY_CELL_SIZE);
    const y1=Math.floor(entry.top/OVERLAY_CELL_SIZE),y2=Math.floor(entry.bottom/OVERLAY_CELL_SIZE);
    if((x2-x1+1)*(y2-y1+1)>MAX_OVERLAY_CELLS) {long.push(entry);continue;}
    for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++) {
      const key=`${x}:${y}`;let bucket=cells.get(key);
      if(!bucket)cells.set(key,bucket=[]);
      bucket.push(entry);
    }
  }
  return {cells,long};
}

function overlayCandidates(index,left,top,right,bottom) {
  if(!index.overlay)return index.additions;
  const x1=Math.floor(left/OVERLAY_CELL_SIZE),x2=Math.floor(right/OVERLAY_CELL_SIZE);
  const y1=Math.floor(top/OVERLAY_CELL_SIZE),y2=Math.floor(bottom/OVERLAY_CELL_SIZE);
  if((x2-x1+1)*(y2-y1+1)>MAX_OVERLAY_CELLS)return index.additions;
  const entries=new Set(index.overlay.long);
  for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)
    for(const entry of index.overlay.cells.get(`${x}:${y}`) ?? EMPTY)entries.add(entry);
  return entries;
}

function createIndexEntry(segment,order) {
  if(!segment || !Object.isFrozen(segment))return null;
  for(const key of ['x1','y1','x2','y2']) {
    const slot=Object.getOwnPropertyDescriptor(segment,key);
    if(!slot || !Object.hasOwn(slot,'value') || !Number.isFinite(slot.value) || Math.abs(slot.value)>1e8)return null;
  }
  const {x1,y1,x2,y2}=segment;
  const padding=SEGMENT_EPSILON*Math.max(Math.abs(x2-x1),Math.abs(y2-y1))+0.00001;
  return {segment,order,left:Math.min(x1,x2)-padding,right:Math.max(x1,x2)+padding,
    top:Math.min(y1,y2)-padding,bottom:Math.max(y1,y2)+padding};
}

/** Partition in small units. Avoid an indivisible sort of the whole scene. */
function* buildNodeSteps(entries) {
  const node={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  for(let i=0;i<entries.length;i++) {
    const entry=entries[i];
    node.left=Math.min(node.left,entry.left);node.right=Math.max(node.right,entry.right);
    node.top=Math.min(node.top,entry.top);node.bottom=Math.max(node.bottom,entry.bottom);
    if(i%32===31)yield;
  }
  if(entries.length<=LEAF_SIZE)return {...node,entries};
  const horizontal=node.right-node.left>=node.bottom-node.top;
  const middle=horizontal ? node.left+node.right : node.top+node.bottom;
  let a=[],b=[];
  for(let i=0;i<entries.length;i++) {
    const entry=entries[i],position=horizontal ? entry.left+entry.right : entry.top+entry.bottom;
    (position<middle?a:b).push(entry);if(i%32===31)yield;
  }
  if(!a.length || !b.length) {const half=Math.floor(entries.length/2);a=entries.slice(0,half);b=entries.slice(half);}
  return {...node,a:yield* buildNodeSteps(a),b:yield* buildNodeSteps(b)};
}

/**
 * Keep source order for equal-distance contacts. Mutable/custom inputs retain
 * exhaustive scans, so edits cannot leave stale bounds. New immutable snapshots
 * naturally get a new index after door, wall, or population-level changes.
 */
export function selectWallSegmentCandidates(segments, startX, startY, endX, endY) {
  if (!Array.isArray(segments) || segments.length < WALL_SEGMENT_INDEX_MINIMUM_SEGMENTS ||
      !Object.isFrozen(segments) || !Number.isFinite(startX) || !Number.isFinite(startY) ||
      !Number.isFinite(endX) || !Number.isFinite(endY)) return segments;

  const linked=indexes.get(segments);
  if(linked?.source) {
    const candidates=selectWallSegmentCandidates(linked.source,startX,startY,endX,endY);
    if(candidates===linked.source)return segments;
    const result=[];
    for(const candidate of candidates) {
      const translated=linked.translations.get(candidate);
      if(translated)result.push(translated);
    }
    return result.length ? result : EMPTY;
  }
  // Movement and token sight admit an epsilon beyond wall endpoints.
  // One pixel also encloses movement start-containment and sight tolerances.
  const padding = 1 + SEGMENT_EPSILON * Math.max(Math.abs(endX - startX), Math.abs(endY - startY));
  const left = Math.min(startX, endX) - padding, right = Math.max(startX, endX) + padding;
  const top = Math.min(startY, endY) - padding, bottom = Math.max(startY, endY) + padding;
  // Unusual scales retain the exact scan rather than trusting bounding arithmetic.
  if (Math.max(Math.abs(left), Math.abs(right), Math.abs(top), Math.abs(bottom)) > 1e8) return segments;

  let index = indexes.get(segments);
  if (index === undefined) {
    index = buildIndex(segments);
    indexes.set(segments, index);
  }
  if (!index) return segments;
  // A new scene remains correct before its background index is ready.
  const base=index.base;
  if(index.managed && !base)return segments;
  const root=index.managed ? base.root : index;
  // Broad rays which contain the complete scene gain nothing from tree traversal.
  if (!index.managed && left <= root.left && right >= root.right && top <= root.top && bottom >= root.bottom) return segments;
  const candidates = [];
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (node.right < left || node.left > right || node.bottom < top || node.top > bottom) continue;
    if (node.entries) {
      for (const entry of node.entries) {
        if (entry.right >= left && entry.left <= right && entry.bottom >= top && entry.top <= bottom &&
            (!index.managed || index.order.has(entry.segment))) candidates.push(entry);
      }
    } else {
      pending.push(node.a, node.b);
    }
  }
  if(index.managed)for(const entry of overlayCandidates(index,left,top,right,bottom)) {
    if(entry.right>=left && entry.left<=right && entry.bottom>=top && entry.top<=bottom)candidates.push(entry);
  }
  if (!candidates.length) return EMPTY;
  if (candidates.length === segments.length) return segments;
  candidates.sort(index.managed ? (a,b)=>index.order.get(a.segment)-index.order.get(b.segment) : (a,b)=>a.order-b.order);
  return candidates.map(entry => entry.segment);
}

/** Query a ready index when available without building one on the caller's path. */
export function selectPreparedWallSegmentCandidates(segments, startX, startY, endX, endY) {
  return indexes.has(segments)
    ? selectWallSegmentCandidates(segments, startX, startY, endX, endY)
    : segments;
}

function buildIndex(segments) {
  if (Object.getPrototypeOf(segments) !== Array.prototype || Object.hasOwn(segments, Symbol.iterator)) return null;
  const entries = [];
  for (let order = 0; order < segments.length; order++) {
    const item = Object.getOwnPropertyDescriptor(segments, String(order));
    const segment = item?.value;
    if (!segment || !Object.isFrozen(segment)) return null;
    for (const key of ['x1', 'y1', 'x2', 'y2']) {
      const descriptor = Object.getOwnPropertyDescriptor(segment, key);
      if (!descriptor || !Object.hasOwn(descriptor, 'value') || !Number.isFinite(descriptor.value) || Math.abs(descriptor.value) > 1e8) return null;
    }
    const {x1, y1, x2, y2} = segment;
    const padding = SEGMENT_EPSILON * Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) + 0.00001;
    entries.push({segment, order, left: Math.min(x1, x2) - padding, right: Math.max(x1, x2) + padding,
      top: Math.min(y1, y2) - padding, bottom: Math.max(y1, y2) + padding});
  }
  return buildNode(entries);
}

function buildNode(entries) {
  const node = {left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity};
  for (const entry of entries) {
    node.left = Math.min(node.left, entry.left); node.right = Math.max(node.right, entry.right);
    node.top = Math.min(node.top, entry.top); node.bottom = Math.max(node.bottom, entry.bottom);
  }
  if (entries.length <= LEAF_SIZE) return {...node, entries};
  const horizontal = node.right - node.left >= node.bottom - node.top;
  entries.sort(horizontal ? (a,b) => (a.left + a.right) - (b.left + b.right) : (a,b) => (a.top + a.bottom) - (b.top + b.bottom));
  const middle = Math.floor(entries.length / 2);
  return {...node, a: buildNode(entries.slice(0, middle)), b: buildNode(entries.slice(middle))};
}
