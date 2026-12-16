// scripts/spatial/wallAttachments.js
// Purpose: Validate a stationary wall attachment after wall geometry changes.
const wallIndexes = new WeakMap();

export function isWallAttachmentCurrent({wallId, x, y}, segments) {
  if (!wallId || !Number.isFinite(x) || !Number.isFinite(y)) return true;
  let index = wallIndexes.get(segments);
  if (!index) {
    index = new Map(segments.map(segment => [segment.wallId ?? segment.id, segment]));
    if (Object.isFrozen(segments) && segments.every(Object.isFrozen)) wallIndexes.set(segments, index);
  }
  const wall = index.get(wallId);
  if (!wall || wall.blocksMovement === false || wall.isOpenDoor === true) return false;
  const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1;
  const lengthSquared = dx * dx + dy * dy;
  if (!(lengthSquared > 0)) return false;
  const t = Math.max(0, Math.min(1, ((x - wall.x1) * dx + (y - wall.y1) * dy) / lengthSquared));
  return Math.hypot(x - wall.x1 - t * dx, y - wall.y1 - t * dy) <= 0.01;
}
