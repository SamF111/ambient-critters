// scripts/spatial/regionMovementInterior.js
// Purpose: certify small areas with constant native Region membership so shared
// movement can skip detailed probes. This does not cache vision or wall checks.

const CELL_SIZE = 64;
const CELL_RADIUS = Math.SQRT2 * CELL_SIZE / 2 + 0.01;
const MAX_CELLS = 1024;
const MAX_CELLS_PER_SEGMENT = 25;
const certificates = new WeakMap();

/**
 * Prove that a complete segment lies in allowed interior cells.
 * The circle enclosing that cell must not touch ANY compatible Region boundary.
 * This makes the exact hierarchy result at its centre valid everywhere in it,
 * including with exclusions, occlusion, protected terrain and nested holes.
 * Only immutable, runtime-owned indexes may call this helper. Replacing an index
 * after geometry, level or configuration changes also replaces its certificates.
 * Native testCircle returns -1 outside, 0 on a boundary, and 1 inside in v13/v14.
 */
export function isMovementInsideRegionInterior(index, startX, startY, endX, endY, isAllowed, allowMultipleCells = false) {
  if (!Number.isFinite(startX) || !Number.isFinite(startY) ||
      !Number.isFinite(endX) || !Number.isFinite(endY)) return false;
  const startColumn = Math.floor(startX / CELL_SIZE), endColumn = Math.floor(endX / CELL_SIZE);
  const startRow = Math.floor(startY / CELL_SIZE), endRow = Math.floor(endY / CELL_SIZE);
  const singleCell = startColumn === endColumn && startRow === endRow;

  if (!singleCell && (!allowMultipleCells ||
      !Number.isSafeInteger(startColumn) || !Number.isSafeInteger(endColumn) ||
      !Number.isSafeInteger(startRow) || !Number.isSafeInteger(endRow) ||
      (Math.abs(endColumn - startColumn) + 1) * (Math.abs(endRow - startRow) + 1) > MAX_CELLS_PER_SEGMENT)) return false;

  let cells = certificates.get(index);
  if (!cells) {
    cells = new Map();
    certificates.set(index, cells);
  }

  if (singleCell) return isAllowedInteriorCell(index, cells, startColumn, startRow, isAllowed);

  // The segment lies inside its axis-aligned bounding box. Every cell it
  // touches must have its own proof, including cells between the endpoints.
  const lastColumn = Math.max(startColumn, endColumn), lastRow = Math.max(startRow, endRow);
  for (let column = Math.min(startColumn, endColumn); column <= lastColumn; column++) {
    for (let row = Math.min(startRow, endRow); row <= lastRow; row++) {
      if (!isAllowedInteriorCell(index, cells, column, row, isAllowed)) return false;
    }
  }
  return true;
}

function isAllowedInteriorCell(index, cells, column, row, isAllowed) {
  const key = `${column},${row}`;
  const cached = cells.get(key);
  if (cached !== undefined) return cached;

  const centre = {x: (column + 0.5) * CELL_SIZE, y: (row + 0.5) * CELL_SIZE};
  let certified = true;
  for (const region of index.regions) {
    if (region.levelCompatible !== true) continue;
    const tree = region.containmentStrategy?.polygonTree;
    if (typeof tree?.testCircle !== "function") {
      certified = false;
      break;
    }
    try {
      const relation = tree.testCircle(centre, CELL_RADIUS);
      if (relation !== -1 && relation !== 1) {
        certified = false;
        break;
      }
    } catch (_error) {
      // Optional acceleration is unavailable; the authoritative path still runs.
      certified = false;
      break;
    }
  }
  certified = certified && isAllowed(index, centre.x, centre.y) === true;
  if (cells.size >= MAX_CELLS) cells.delete(cells.keys().next().value);
  cells.set(key, certified);
  return certified;
}
