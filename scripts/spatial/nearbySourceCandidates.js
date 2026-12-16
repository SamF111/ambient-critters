// scripts/spatial/nearbySourceCandidates.js
// Purpose: Reuse conservative spatial queries over immutable source bounds, without choosing behavior.
const EMPTY = Object.freeze([]);
const LEAF_SIZE = 8;
const MAX_COORDINATE = 1e8;
const FIRST_QUERY = Symbol('first-query');
export const NEARBY_SOURCE_INDEX_MINIMUM_SIZE = 32;

/** Create a query for one source shape. readBounds must return immutable-geometry
 * bounds {left,right,top,bottom}, or null for unsafe data. Results preserve source
 * order and identity. Each input snapshot owns its index, including level filters.
 * First-use and dense queries may return the original collection for direct scanning.
 */
export function createNearbySourceQuery(readBounds) {
  const indexes = new WeakMap();
  return function selectNearbySources(sources, x, y, radius) {
    if (!Array.isArray(sources) || sources.length < NEARBY_SOURCE_INDEX_MINIMUM_SIZE ||
        !Object.isFrozen(sources) || !Number.isFinite(x) || !Number.isFinite(y) ||
        !Number.isFinite(radius) || radius < 0) return sources;
    // Conservative allowance for floating-point boundary arithmetic at supported scales.
    const left = x - radius - 0.000001, right = x + radius + 0.000001;
    const top = y - radius - 0.000001, bottom = y + radius + 0.000001;
    if (Math.max(Math.abs(left),Math.abs(right),Math.abs(top),Math.abs(bottom)) > MAX_COORDINATE) return sources;
    let index = indexes.get(sources);
    if (index === undefined) {
      // A snapshot consumed only once cannot amortize tree construction.
      indexes.set(sources,FIRST_QUERY);
      return sources;
    }
    if (index === FIRST_QUERY) {
      index = buildIndex(sources, readBounds);
      indexes.set(sources,index);
    }
    if (!index) return sources;
    const dense = index.denseQuery;
    // This only chooses a full scan; it never reuses a perception result. A nearby
    // observer still evaluates current coordinates and eligibility for every source.
    if (dense && radius >= dense.minimumRadius && x >= dense.left && x <= dense.right &&
        y >= dense.top && y <= dense.bottom) return sources;
    if (left <= index.left && right >= index.right && top <= index.top && bottom >= index.bottom) return sources;
    const matches = [], pending = [index];
    while (pending.length) {
      const node = pending.pop();
      if (node.right < left || node.left > right || node.bottom < top || node.top > bottom) continue;
      if (node.entries) {
        for (const entry of node.entries) {
          if (entry.right >= left && entry.left <= right && entry.bottom >= top && entry.top <= bottom) matches.push(entry);
        }
      } else pending.push(node.a,node.b);
    }
    if (!matches.length) return EMPTY;
    if (matches.length >= sources.length / 2) {
      const span = Math.max(1,radius/4);
      index.denseQuery = {left:x-span,right:x+span,top:y-span,bottom:y+span,minimumRadius:radius};
      return sources;
    }
    matches.sort((a,b)=>a.order-b.order);
    return matches.map(entry=>entry.source);
  };
}

function buildIndex(sources,readBounds) {
  if (Object.getPrototypeOf(sources) !== Array.prototype || Object.hasOwn(sources,Symbol.iterator)) return null;
  const entries=[];
  for (let order=0;order<sources.length;order++) {
    const slot=Object.getOwnPropertyDescriptor(sources,order);
    if (!slot || !Object.hasOwn(slot,'value')) return null;
    const source=slot.value;
    if (!source || typeof source !== 'object' || !Object.isFrozen(source)) return null;
    const bounds=readBounds(source);
    if (!bounds || ![bounds.left,bounds.right,bounds.top,bounds.bottom].every(
      value=>Number.isFinite(value) && Math.abs(value)<=MAX_COORDINATE) ||
      bounds.left>bounds.right || bounds.top>bounds.bottom) return null;
    entries.push({source,order,...bounds});
  }
  return buildNode(entries);
}

function buildNode(entries) {
  const node={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  for (const entry of entries) {
    node.left=Math.min(node.left,entry.left);node.right=Math.max(node.right,entry.right);
    node.top=Math.min(node.top,entry.top);node.bottom=Math.max(node.bottom,entry.bottom);
  }
  if (entries.length<=LEAF_SIZE) return {...node,entries};
  const horizontal=node.right-node.left>=node.bottom-node.top;
  entries.sort(horizontal?(a,b)=>(a.left+a.right)-(b.left+b.right):(a,b)=>(a.top+a.bottom)-(b.top+b.bottom));
  const middle=Math.floor(entries.length/2);
  return {...node,a:buildNode(entries.slice(0,middle)),b:buildNode(entries.slice(middle))};
}
