// scripts/spatial/navigationConnections.js
// Purpose: Reuse directed wall-clearance results between fixed navigation candidates.
// Callers supply prepared immutable wall geometry and own exact collision rules.
import {isImmutablePlainData} from '../simulation/perception/preparedWallSnapshots.js';
const snapshots=new WeakMap();
const MAXIMUM_POINTS=2048;
const MAXIMUM_CONNECTIONS=32768;

// Callback identity owns the default policy. A stable object/function token may
// share answers across fresh closures only when their collision rules are identical.
export function createNavigationConnectionQuery(walls,points,isClear,cachePolicy=isClear) {
  if (!Array.isArray(walls)) return isClear;
  let policies=snapshots.get(walls);
  if (!policies) {
    if (!isImmutablePlainData(walls)) return isClear;
    policies=new WeakMap();
    snapshots.set(walls,policies);
  }
  const policy=cachePolicy!==null && (typeof cachePolicy==='object' || typeof cachePolicy==='function')
    ? cachePolicy : isClear;
  let state=policies.get(policy);
  if (!state) {
    state={ids:new Map(),pointIds:new WeakMap(),edges:new Map()};
    policies.set(policy,state);
  }
  for (const point of points) {
    const key=`${point.x}:${point.y}`;
    if (state.ids.has(key)) continue;
    if (state.ids.size===MAXIMUM_POINTS) {
      state={ids:new Map(),pointIds:new WeakMap(),edges:new Map()};
      policies.set(policy,state);
    }
    state.ids.set(key,state.ids.size);
  }
  const pointId=point=>{
    const cached=state.pointIds.get(point);
    if (cached!==undefined) return cached;
    const id=state.ids.get(`${point.x}:${point.y}`);
    if (id!==undefined && Object.isFrozen(point) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(point,'x') ?? {},'value') &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(point,'y') ?? {},'value')) state.pointIds.set(point,id);
    return id;
  };
  return (start,end)=>{
    const from=pointId(start),to=pointId(end);
    if (from===undefined || to===undefined) return isClear(start,end);
    // Direction matters: exact collision rules permit leaving a wall contact
    // but can reject arriving at the same contact from the other direction.
    const key=from*MAXIMUM_POINTS+to;
    if (state.edges.has(key)) return state.edges.get(key);
    const clear=isClear(start,end);
    if (state.edges.size>=MAXIMUM_CONNECTIONS) state.edges.delete(state.edges.keys().next().value);
    state.edges.set(key,clear);
    return clear;
  };
}
