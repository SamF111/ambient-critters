// scripts/simulation/trails/proceduralTrailRepair.js
// Purpose: Cooperatively retain or split established trails after relevant wall changes.

import {
  TRAIL_ENDPOINT_PLACEMENTS
} from "./trailEcology.js";

import {
  buildEcologicalTrail
} from "./proceduralTrailGeometry.js";

import {
  areTrailSamplesValidForWalls
} from "./proceduralTrailWalls.js";

import {
  areTrailSamplesValidForRegion
} from "./proceduralTrailRegionSampling.js";

import {
  MINIMUM_TRAIL_LENGTH_PX
} from "./proceduralTrailDefaults.js";

export function* repairExistingTrailSteps(existing, {wallSegments,regionConstraint,trailEcologyOptions,wallChanges}) {
  const roots=new Map(existing.map(trail=>{
    const root=trail.wallRepair?.source ?? trail;
    return [root.id,root];
  }));
  const previous=new Map(existing.map(trail=>[trail.id,trail])),result=[];
  for (const root of roots.values()) {
    if(Array.isArray(wallChanges)) {
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const point of root.points) {
        left=Math.min(left,point.x);right=Math.max(right,point.x);
        top=Math.min(top,point.y);bottom=Math.max(bottom,point.y);
      }
      // Old and new extents matter: moving/removing a wall can reconnect a cut path.
      const intersects=wallChanges.some(change=>[change.previous,change.next].some(wall=>wall &&
        Math.min(wall.x1,wall.x2)<=right+1 && Math.max(wall.x1,wall.x2)>=left-1 &&
        Math.min(wall.y1,wall.y2)<=bottom+1 && Math.max(wall.y1,wall.y2)>=top-1));
      if(!intersects) {
        result.push(...existing.filter(trail=>(trail.wallRepair?.source ?? trail)===root));
        yield;continue;
      }
    }
    const runs=[];let first=null;
    for(let index=1;index<root.points.length;index++) {
      const pair=[root.points[index-1],root.points[index]];
      const valid=areTrailSamplesValidForWalls(pair,wallSegments) && areTrailSamplesValidForRegion(pair,regionConstraint);
      if(valid && first===null) first=index-1;
      if(!valid && first!==null) {runs.push([first,index-1]);first=null;}
      yield;
    }
    if(first!==null) runs.push([first,root.points.length-1]);
    for(const [begin,end] of runs) {
      if(begin===0 && end===root.points.length-1) {result.push(root);continue;}
      const id=`${root.id}:wall-part:${begin}-${end}`;
      const retained=previous.get(id);
      if(retained) {result.push(retained);continue;}
      const piece=buildEcologicalTrail({id,points:root.points.slice(begin,end+1),trailEcologyOptions,
        sourceEndpointPlacement:begin===0 ? root.sourceEndpoint?.placement : TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE,
        sinkEndpointPlacement:end===root.points.length-1 ? root.sinkEndpoint?.placement : TRAIL_ENDPOINT_PLACEMENTS.ON_SCENE});
      if(!piece || piece.totalLengthPx<MINIMUM_TRAIL_LENGTH_PX) continue;
      // Keep the original path for reopening a door, without nested repair history.
      piece.wallRepair={source:root,startDistancePx:root.cumulativeLengthsPx[begin],
        endDistancePx:root.cumulativeLengthsPx[end]};
      result.push(piece);
    }
    yield;
  }
  return result;
}
