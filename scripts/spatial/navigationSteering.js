// scripts/spatial/navigationSteering.js
// Purpose: Constrain a proposed heading to a reachable waypoint near obstacles.
// Species retain speed, animation and open-space motion; this owns wall clearance.
import {isNavigationSegmentClear, normaliseNavigationWallSegments} from './navigationRoutePlanner.js';

/** Follow a previously known path while its replacement is pending. Every
 * selected waypoint must still be reachable from the current position; the
 * caller retains its pending state and owns speed and arrival behaviour. */
export function resolveSafeNavigationWaypoint({start,waypoints,waypointIndex=0,
  arrivalDistancePx=2,maximumAdvances=4,wallSegments}) {
  if(!Array.isArray(waypoints) || !Number.isInteger(waypointIndex) || waypointIndex<0)return null;
  const walls=normaliseNavigationWallSegments(wallSegments);
  const clear=point=>point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
    isNavigationSegmentClear({startX:start.x,startY:start.y,endX:point.x,endY:point.y,wallSegments:walls});
  let index=waypointIndex,point=waypoints[index];
  if(!clear(point))return null;
  for(let advance=0;advance<maximumAdvances && index+1<waypoints.length;advance++) {
    if(Math.hypot(point.x-start.x,point.y-start.y)>arrivalDistancePx || !clear(waypoints[index+1]))break;
    point=waypoints[++index];
  }
  return {x:point.x,y:point.y,waypointIndex:index};
}

export function resolveNavigationHeading({start, target, heading, stepPx, wallSegments}) {
  const dx=target.x-start.x, dy=target.y-start.y, distance=Math.hypot(dx,dy);
  if (!Number.isFinite(distance) || distance<=1e-6 || !Number.isFinite(heading) || stepPx<=0) return heading;
  const walls=normaliseNavigationWallSegments(wallSegments);
  if (!walls.length) return heading;
  const clear=(from,to)=>isNavigationSegmentClear({startX:from.x,startY:from.y,endX:to.x,endY:to.y,wallSegments:walls});
  if (!clear(start,target)) return heading;
  const lookahead=Math.min(distance,Math.max(24,stepPx*3));
  const safe=angle=>{
    const probe={x:start.x+Math.cos(angle)*lookahead,y:start.y+Math.sin(angle)*lookahead};
    return clear(start,probe) && clear(probe,target);
  };
  if (safe(heading)) return heading;
  const direct=Math.atan2(dy,dx);
  const difference=Math.atan2(Math.sin(direct-heading),Math.cos(direct-heading));
  // Retain as much momentum as the passage permits. The final direct heading
  // follows the already validated route segment when a corner requires it.
  for (const fraction of [0.25,0.5,0.75]) {
    const adjusted=heading+difference*fraction;
    if (safe(adjusted)) return adjusted;
  }
  return direct;
}
