// Purpose: Portable deterministic wall-web layout, silk paths and swept-footprint contacts.
// No Foundry, PIXI, documents, runtime state or random global state is used here.
const EPSILON = 0.000001;
const MAXIMUM_WALLS = 20000;
const MAXIMUM_CANDIDATES = 1024;
const point = (x, y) => Object.freeze({x, y});
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const subtract = (a, b) => ({x: a.x - b.x, y: a.y - b.y});
const key = p => `${Math.round(p.x * 10000)},${Math.round(p.y * 10000)}`;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const validPoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);

function stableHash(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return hash >>> 0;
}

/** Return the first contact of a swept circular footprint with a web polygon. */
export function findWebContact(web, start, end, radiusPx = 0) {
  const polygon = web?.polygon;
  if (!validPoint(start) || !validPoint(end) || !Array.isArray(polygon) || polygon.length < 3 ||
      !polygon.every(validPoint)) return null;
  const radius = Math.max(0, finite(radiusPx, 0));
  const velocity = subtract(end, start), speedSquared = velocity.x ** 2 + velocity.y ** 2;
  let earliest = pointInsidePolygon(start, polygon) ? 0 : Infinity;
  const accept = t => {if (Number.isFinite(t) && t >= -EPSILON && t <= 1 + EPSILON) earliest = Math.min(earliest, clamp(t, 0, 1));};
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index], b = polygon[(index + 1) % polygon.length];
    const edge = subtract(b, a), length = Math.hypot(edge.x, edge.y);
    if (length > EPSILON) {
      const ux = edge.x / length, uy = edge.y / length;
      const distance = (start.x - a.x) * -uy + (start.y - a.y) * ux;
      const change = velocity.x * -uy + velocity.y * ux;
      const projection = t => (start.x + velocity.x * t - a.x) * ux + (start.y + velocity.y * t - a.y) * uy;
      if (Math.abs(distance) <= radius + EPSILON && projection(0) >= 0 && projection(0) <= length) accept(0);
      if (Math.abs(change) > EPSILON) for (const side of [-1, 1]) {
        const t = (side * radius - distance) / change;
        const along = projection(t);
        if (along >= -EPSILON && along <= length + EPSILON) accept(t);
      }
    }
    const offset = subtract(start, a), constant = offset.x ** 2 + offset.y ** 2 - radius ** 2;
    if (constant <= EPSILON ** 2) accept(0);
    if (speedSquared > EPSILON ** 2) {
      const linear = 2 * (offset.x * velocity.x + offset.y * velocity.y);
      const discriminant = linear ** 2 - 4 * speedSquared * constant;
      if (discriminant >= -EPSILON) accept((-linear - Math.sqrt(Math.max(0, discriminant))) / (2 * speedSquared));
    }
  }
  return Number.isFinite(earliest) ? Object.freeze({t: earliest,
    point: point(start.x + velocity.x * earliest, start.y + velocity.y * earliest)}) : null;
}

function pointInsidePolygon(p, polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[index], b = polygon[previous];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Check strict interior intersection; support edges and endpoint touches are permitted. */
function crossesInterior(wall, polygon) {
  const velocity = subtract(wall.b, wall.a);
  let first = 0, last = 1;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index], edge = subtract(polygon[(index + 1) % polygon.length], a);
    const margin = EPSILON * Math.hypot(edge.x, edge.y);
    const initial = cross(edge, subtract(wall.a, a)) - margin;
    const change = cross(edge, velocity);
    if (Math.abs(change) < EPSILON ** 2) {if (initial < 0) return false; continue;}
    const t = -initial / change;
    if (change > 0) first = Math.max(first, t); else last = Math.min(last, t);
    if (first > last) return false;
  }
  return last - first > EPSILON;
}

function* normaliseWalls(walls) {
  const result = [], seen = new Set();
  for (const source of Array.isArray(walls) ? walls : []) {
    if (!source || ![source.x1, source.y1, source.x2, source.y2].every(Number.isFinite) ||
        (source.blocksMovement === false && source.isDoor !== true)) continue;
    let a = point(source.x1, source.y1), b = point(source.x2, source.y2);
    if (compare(key(a), key(b)) > 0) [a, b] = [b, a];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 16) continue;
    const id = String(source.wallId ?? source.id ?? [key(a), key(b)].sort(compare).join(':'));
    if (seen.has(id)) continue;
    seen.add(id); result.push({id, a, b, length, anchorEligible: source.isDoor !== true && source.isOpenDoor !== true});
    if (result.length % 64 === 0) yield;
  }
  return result.sort((a, b) => compare(a.id, b.id)).slice(0, MAXIMUM_WALLS);
}

function* makeGrid(walls, size) {
  const cells = new Map(), long = [];
  for (const wall of walls) {
    const left = Math.floor(Math.min(wall.a.x, wall.b.x) / size), right = Math.floor(Math.max(wall.a.x, wall.b.x) / size);
    const top = Math.floor(Math.min(wall.a.y, wall.b.y) / size), bottom = Math.floor(Math.max(wall.a.y, wall.b.y) / size);
    if ((right - left + 1) * (bottom - top + 1) > 64) {long.push(wall); yield; continue;}
    for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) {
      const cell = `${x}:${y}`;
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(wall);
    }
    yield;
  }
  return (p, radius) => {
    const found = new Set(long);
    for (let x = Math.floor((p.x - radius) / size); x <= Math.floor((p.x + radius) / size); x++) {
      for (let y = Math.floor((p.y - radius) / size); y <= Math.floor((p.y + radius) / size); y++) {
        for (const wall of cells.get(`${x}:${y}`) ?? []) found.add(wall);
      }
    }
    return [...found];
  };
}

/**
 * Immutable candidates at wall junctions and between nearby parallel walls.
 * Density selects a stable fraction of eligible locations; a positive density
 * keeps at least one available web. Spacing/count/candidate limits bound output.
 * isAllowed is a placement predicate sampled on vertices, mesh paths and centre.
 * validateFootprintSteps optionally certifies the complete footprint before selection.
 */
export function createWebLayout(options = {}) {
  const steps = createWebLayoutSteps(options);
  let result;
  do {result = steps.next();} while (!result.done);
  return result.value;
}

/** Same deterministic layout with resumable work for population construction and wall repair. */
export function* createWebLayoutSteps({walls = [], bounds, sizePx = 100, density = 0.25,
  maximumWebs = 64, seed = '', isAllowed = () => true, validateFootprintSteps = null} = {}) {
  sizePx = clamp(finite(sizePx, 100), 1, 40000);
  density = clamp(finite(density, 0), 0, 1);
  maximumWebs = clamp(Math.floor(finite(maximumWebs, 64)), 0, 128);
  const left = bounds?.left ?? bounds?.x, top = bounds?.top ?? bounds?.y;
  const right = bounds?.right ?? (left + bounds?.width), bottom = bounds?.bottom ?? (top + bounds?.height);
  if (!density || !maximumWebs || ![left, top, right, bottom].every(Number.isFinite) || right <= left || bottom <= top) return Object.freeze([]);
  const prepared = yield* normaliseWalls(walls);
  const nearby = yield* makeGrid(prepared, sizePx * 2), junctions = new Map(), candidates = new Map();
  const add = function* (id, polygon, supports, category) {
    if (candidates.size >= MAXIMUM_CANDIDATES || polygon.some(p => p.x < left || p.x > right || p.y < top || p.y > bottom)) return;
    let area = polygon.reduce((sum, p, i) => sum + cross(p, polygon[(i + 1) % polygon.length]), 0);
    if (Math.abs(area) < 64) return;
    if (area < 0) polygon.reverse();
    area = Math.abs(area);
    const centre = point(polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
      polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length);
    const radius = Math.max(...polygon.map(p => Math.hypot(p.x - centre.x, p.y - centre.y)));
    if (nearby(centre, radius).some(wall => !supports.includes(wall.id) && crossesInterior(wall, polygon))) return;
    const plan = Object.freeze({id, category, polygon: Object.freeze(polygon), centre,
      radiusPx: radius, areaPx: area / 2, wallIds: Object.freeze([...supports].sort(compare))});
    const probes = [centre, ...polygon];
    for (const strand of createWebStrands(plan)) for (const p of strand) probes.push(p);
    if (probes.some(p => !isAllowed(p))) return;
    if (validateFootprintSteps && (yield* validateFootprintSteps(plan)) !== true) return;
    candidates.set(id, plan);
  };
  for (const wall of prepared) {
    if (wall.anchorEligible) for (const [a, b] of [[wall.a, wall.b], [wall.b, wall.a]]) {
      const id = key(a);
      if (!junctions.has(id)) junctions.set(id, {origin: a, rays: []});
      junctions.get(id).rays.push({wall, angle: (Math.atan2(b.y - a.y, b.x - a.x) + Math.PI * 2) % (Math.PI * 2),
        x: (b.x - a.x) / wall.length, y: (b.y - a.y) / wall.length, availableLength: wall.length});
    }
    yield;
  }
  for (const [id, junction] of junctions) {
    // A wall endpoint can meet the interior of another wall at a T junction.
    // Keep direct rays and add the two bounded directions of touching supports.
    const seen = new Set(junction.rays.map(ray => `${ray.wall.id}:${ray.angle.toFixed(6)}`));
    for (const wall of nearby(junction.origin, EPSILON).slice(0, 256)) {
      if (!wall.anchorEligible) continue;
      const edge = subtract(wall.b, wall.a), offset = subtract(junction.origin, wall.a);
      const t = (offset.x * edge.x + offset.y * edge.y) / wall.length ** 2;
      if (t < 0 || t > 1 || Math.abs(cross(edge, offset)) / wall.length > EPSILON) continue;
      for (const endpoint of [wall.a, wall.b]) {
        const delta = subtract(endpoint, junction.origin), availableLength = Math.hypot(delta.x, delta.y);
        if (availableLength < 8) continue;
        const angle = (Math.atan2(delta.y, delta.x) + Math.PI * 2) % (Math.PI * 2), rayKey = `${wall.id}:${angle.toFixed(6)}`;
        if (seen.has(rayKey)) continue;
        seen.add(rayKey); junction.rays.push({wall, angle, x: delta.x / availableLength, y: delta.y / availableLength, availableLength});
      }
    }
    const rays = junction.rays.sort((a, b) => a.angle - b.angle || compare(a.wall.id, b.wall.id));
    for (let index = 0; index < rays.length; index++) {
      const first = rays[index], second = rays[(index + 1) % rays.length];
      const angle = (second.angle - first.angle + Math.PI * 2) % (Math.PI * 2);
      if (angle < Math.PI / 6 || angle > Math.PI * 2 / 3) continue;
      const extent = Math.min(sizePx, first.availableLength * 0.45, second.availableLength * 0.45), a = junction.origin;
      const sector = key(point(first.x + second.x, first.y + second.y));
      yield* add(`corner:${id}:${[first.wall.id, second.wall.id].sort(compare).join(':')}:${sector}`, [a,
        point(a.x + first.x * extent, a.y + first.y * extent),
        point(a.x + second.x * extent, a.y + second.y * extent)], [first.wall.id, second.wall.id], 'wall-corner');
      yield;
    }
  }
  for (const wall of prepared) {
    if (candidates.size >= MAXIMUM_CANDIDATES) break;
    if (!wall.anchorEligible) continue;
    const centre = point((wall.a.x + wall.b.x) / 2, (wall.a.y + wall.b.y) / 2);
    const ux = (wall.b.x - wall.a.x) / wall.length, uy = (wall.b.y - wall.a.y) / wall.length;
    for (const other of nearby(centre, sizePx).slice(0, 256)) {
      if (wall.id === other.id || !other.anchorEligible) continue;
      let vx = (other.b.x - other.a.x) / other.length, vy = (other.b.y - other.a.y) / other.length;
      const alignment = ux * vx + uy * vy;
      if (Math.abs(alignment) < 0.98) continue;
      if (alignment < 0) {vx = -vx; vy = -vy;}
      const raw = ((centre.x - other.a.x) * (other.b.x - other.a.x) +
        (centre.y - other.a.y) * (other.b.y - other.a.y)) / other.length ** 2;
      if (raw <= 0 || raw >= 1) continue;
      const projected = point(other.a.x + (other.b.x - other.a.x) * raw, other.a.y + (other.b.y - other.a.y) * raw);
      const width = Math.hypot(projected.x - centre.x, projected.y - centre.y);
      if (width < 8 || width > sizePx) continue;
      const firstExtent = Math.min(sizePx / 2, wall.length / 2);
      const secondExtent = Math.min(sizePx / 2, raw * other.length, (1 - raw) * other.length);
      if (secondExtent < 8) continue;
      const ids = [wall.id, other.id].sort(compare);
      const middle = point((centre.x + projected.x) / 2, (centre.y + projected.y) / 2);
      yield* add(`span:${ids.join(':')}:${key(middle)}`, [point(centre.x - ux * firstExtent, centre.y - uy * firstExtent),
        point(centre.x + ux * firstExtent, centre.y + uy * firstExtent),
        point(projected.x + vx * secondExtent, projected.y + vy * secondExtent),
        point(projected.x - vx * secondExtent, projected.y - vy * secondExtent)], ids, 'wall-span');
      yield;
    }
  }
  const ordered = [...candidates.values()].sort((a, b) => stableHash(`${seed}:${a.id}`) - stableHash(`${seed}:${b.id}`) || compare(a.id, b.id));
  const desired = Math.min(maximumWebs, Math.max(1, Math.ceil(ordered.length * density))), selected = [];
  for (const candidate of ordered) {
    if (selected.length >= desired) break;
    if (selected.some(existing => Math.hypot(existing.centre.x - candidate.centre.x,
      existing.centre.y - candidate.centre.y) < sizePx * 0.8)) continue;
    selected.push(candidate);
    yield;
  }
  return Object.freeze(selected);
}

/** Programmatic radial strands and nested silk rings, independent of a renderer. */
export function createWebStrands(web) {
  const polygon = web?.polygon, centre = web?.centre;
  if (!Array.isArray(polygon) || polygon.length < 3 || !polygon.every(validPoint) || !validPoint(centre)) return Object.freeze([]);
  const perimeter = [];
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index], b = polygon[(index + 1) % polygon.length];
    for (let step = 0; step < 3; step++) perimeter.push(point(a.x + (b.x - a.x) * step / 3, a.y + (b.y - a.y) * step / 3));
  }
  const paths = perimeter.map(p => Object.freeze([centre, p]));
  for (let ring = 1; ring <= 5; ring++) {
    const path = perimeter.map((p, index) => {
      const scale = ring / 5 * (ring === 5 || index % 3 === 0 ? 1 : 0.94);
      return point(centre.x + (p.x - centre.x) * scale, centre.y + (p.y - centre.y) * scale);
    });
    paths.push(Object.freeze([...path, path[0]]));
  }
  return Object.freeze(paths);
}
