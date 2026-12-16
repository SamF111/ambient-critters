// scripts/simulation/movement/wallCollisionCandidates.js
// Purpose: Preserve the movement candidate API while sharing the conservative wall index.
export {
  selectWallSegmentCandidates as selectWallCollisionCandidates,
  WALL_SEGMENT_INDEX_MINIMUM_SEGMENTS as WALL_COLLISION_INDEX_MINIMUM_SEGMENTS
} from "../../spatial/wallSegmentCandidates.js";
