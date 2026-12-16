// scripts/simulation/perception/lightSourceVisibility.js
// Purpose: expose source-to-observer wall visibility without choosing an attraction response.
import {resolveStandardVisionWallSegments} from '../movement/MovementResolver.js';
import {isLineBlockedByWallSegments} from './WallOcclusionService.js';

export function resolveLightSourceOcclusionWalls(context) {
  return resolveStandardVisionWallSegments(context, {fallbackToMovementWalls: true, requireNonEmpty: true});
}

export function isLightSourceBlockedByWalls({critter, lightTarget, wallSegments, occlusionService = null}) {
  const query = {startX: critter?.x, startY: critter?.y, endX: lightTarget?.x, endY: lightTarget?.y, wallSegments};
  return typeof occlusionService?.isLineBlocked === 'function'
    ? occlusionService.isLineBlocked(query) : isLineBlockedByWallSegments(query);
}
