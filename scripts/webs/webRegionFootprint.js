// Purpose: Prove complete web placement against native Region boundaries and the existing point policy.
import {resolveRegionDocumentShapes} from '../foundry/foundryCompatibility.js';
import {doesRegionContainPoint} from '../spatial/regionRestrictionContainment.js';

const cross = (a, b) => a.x * b.y - a.y * b.x;
const delta = (a, b) => ({x: a.x - b.x, y: a.y - b.y});
const line = (a, b) => ({kind: 'line', a, b, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x),
  top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y)});
const overlap = (a, b) => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;
const finitePoint = point => Number.isFinite(point?.x) && Number.isFinite(point?.y);
const sorted = values => [...new Set(values)].filter(Number.isFinite).sort((a, b) => a - b);
const midpoints = values => values.flatMap((value, index) => index ? [(values[index - 1] + value) / 2, value] : [value]);

/** Snapshot only boundary geometry; native documents remain owned by the Region index. */
export function* createWebRegionFootprintValidatorSteps({index, isAllowed, roleSignature = null}) {
  if (index?.active !== true) return null;
  const curves = [], unresolved = [], byRegion = new Map();
  const records = (index.regions ?? []).filter(record => record.levelCompatible === true);
  for (const record of records) {
    const ownCurves = []; byRegion.set(record, ownCurves);
    const document = record.regionDocument;
    let tree;
    try {tree = record.containmentStrategy?.polygonTree ?? document?.polygonTree;} catch {unresolved.push(record); yield; continue;}
    if (tree) {
      let nodes;
      try {nodes = treeNodes(tree);} catch {unresolved.push(record); yield; continue;}
      let found = false;
      for (const node of nodes) {
        let points;
        try {points = polygonPoints(node.points ?? node.path ?? node.polygon?.points ?? node.polygon?.path);} catch {
          unresolved.push(record); continue;
        }
        if (points.length >= 3) {found = true; for (const edge of polygonEdges(points)) {curves.push(edge); ownCurves.push(edge); yield;}}
        else if (node !== tree) unresolved.push(record);
      }
      // An explicitly empty native tree has constant empty membership. Opaque
      // native trees require a testCircle certificate for each candidate.
      if (!found && !(nodes.complete && Array.isArray(tree.children) && tree.children.length === 0)) unresolved.push(record);
    } else {
      const shapes = resolveRegionDocumentShapes(document);
      if (!shapes.length) unresolved.push(record);
      for (const shape of shapes) {
        const boundary = shapeCurves(shape);
        if (!boundary) unresolved.push(record);
        else for (const curve of boundary) {curves.push(curve); ownCurves.push(curve); yield;}
      }
    }
    yield;
  }
  const opaque = new Set(unresolved);
  const completeRoles = record => Number.isFinite(record?.priority) && Array.isArray(record.tags) && Array.isArray(record.hierarchyTags);
  // A native capability summarizes the exact immutable policy. Other callers
  // retain full tag identity. Compute native keys cooperatively, once per record.
  const nativeSignatures = new Map();
  if (typeof roleSignature === 'function') for (const record of records) {
    const key = completeRoles(record) ? roleSignature(record) : null;
    if (typeof key === 'string') nativeSignatures.set(record, key);
    yield;
  }
  const signature = record => nativeSignatures.get(record) ??
    JSON.stringify([record.priority, [...record.tags].sort(), [...record.hierarchyTags].sort()]);
  const equivalentRoles = candidates => {
    const firstSignature = completeRoles(candidates[0]) ? signature(candidates[0]) : null;
    return firstSignature !== null && candidates.every(record => completeRoles(record) && signature(record) === firstSignature);
  };
  const equivalent = equivalentRoles(records);
  const validate = function* (web) {
    // Complete boundaries disjoint from the connected footprint's bounds prove
    // constant membership there. A false centre test then proves no membership.
    // Keep opaque geometry and every possible boundary contact conservative.
    const candidateBounds = polygonBounds(web.polygon);
    const candidates = equivalent ? records : records.filter(record => opaque.has(record) ||
      byRegion.get(record).some(curve => overlap(candidateBounds, curve)) ||
      doesRegionContainPoint(record, web.centre.x, web.centre.y));
    /* The boolean hierarchy depends on which priority/tag groups are present,
     * not how many identical records are present. Full coverage by one member
     * fixes that group's presence. Its other boundaries cannot change policy;
     * different groups still use the exact scan and authoritative point policy. */
    const fixed = new Set();
    if (isAllowed(web.centre) === true) {
      const uniform = equivalent || equivalentRoles(candidates), groups = new Map();
      for (const record of candidates) if (completeRoles(record)) {
        const role = signature(record);
        if (!groups.has(role)) groups.set(role, []);
        groups.get(role).push(record);
      }
      for (const group of groups.values()) {
        if (!uniform && group.length < 2) continue;
        for (const record of group) {
          const radius = Math.max(...web.polygon.map(point => Math.hypot(point.x - web.centre.x, point.y - web.centre.y)));
          let relation;
          try {relation = record.containmentStrategy?.polygonTree?.testCircle?.(web.centre, radius);} catch {relation = null;}
          const covered = relation === 1 || (!opaque.has(record) && (yield* isWebFootprintAllowedSteps({
            polygon: web.polygon, curves: byRegion.get(record), isAllowed: point => doesRegionContainPoint(record, point.x, point.y)})));
          if (!covered) {yield; continue;}
          if (uniform) return true;
          for (const member of group) fixed.add(member);
          break;
        }
        yield;
      }
    }
    for (const record of unresolved) {
      const bounds = record.containmentBounds;
      const box = polygonBounds(web.polygon);
      if (bounds?.length && bounds.every(bound => !overlap(box, {
        left: bound.x, top: bound.y, right: bound.x + bound.width, bottom: bound.y + bound.height
      }))) continue;
      const radius = Math.max(...web.polygon.map(point => Math.hypot(point.x - web.centre.x, point.y - web.centre.y)));
      let relation;
      try {relation = record.containmentStrategy?.polygonTree?.testCircle?.(web.centre, radius);} catch {relation = null;}
      if (relation !== -1 && relation !== 1) return false;
    }
    const varyingCurves = fixed.size ? records.flatMap(record => fixed.has(record) ? [] : byRegion.get(record)) : curves;
    return yield* isWebFootprintAllowedSteps({polygon: web.polygon, curves: varyingCurves, isAllowed});
  };
  validate.opaqueRegionIds = Object.freeze([...new Set(unresolved.map(record => record.regionId))]);
  return validate;
}

/**
 * Vertical decomposition of a convex footprint and all Region boundary curves.
 * Boundary vertices, curve intersections and ellipse extrema delimit x slabs.
 * At each event x and slab interior, test every y boundary and interval interior.
 * Region membership is constant in each resulting open cell. Its policy answer
 * therefore applies to the whole cell, while explicit boundary probes retain
 * the authoritative Region policy at tangencies, shared edges and hole borders.
 * No grid spacing, geometric dilation or random samples are used.
 */
export function* isWebFootprintAllowedSteps({polygon, curves = [], isAllowed}) {
  if (!Array.isArray(polygon) || polygon.length < 3 || !polygon.every(finitePoint)) return false;
  const box = polygonBounds(polygon), border = polygonEdges(polygon);
  const relevant = [...border, ...curves.filter(curve => overlap(box, curve))];
  const events = [box.left, box.right];
  for (const curve of relevant) {
    events.push(Math.max(box.left, curve.left), Math.min(box.right, curve.right));
    if (curve.kind === 'line') events.push(curve.a.x, curve.b.x);
  }
  let work = 0;
  for (let first = 0; first < relevant.length; first++) for (let second = first + 1; second < relevant.length; second++) {
    const a = relevant[first], b = relevant[second];
    if (overlap(a, b)) for (const point of intersections(a, b)) {
      if (point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom) events.push(point.x);
    }
    if (++work % 64 === 0) yield;
  }
  for (const x of midpoints(sorted(events.filter(x => x >= box.left && x <= box.right)))) {
    const edgeY = sorted(border.flatMap(edge => verticalY(edge, x)));
    if (!edgeY.length) continue;
    const low = edgeY[0], high = edgeY.at(-1);
    const yEvents = sorted([low, high, ...relevant.flatMap(curve => verticalY(curve, x)).filter(y => y >= low && y <= high)]);
    for (const y of midpoints(yEvents)) if (isAllowed({x, y}) !== true) return false;
    yield;
  }
  return true;
}

function polygonBounds(points) {
  return {left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
    top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y))};
}
function polygonEdges(points) {return points.map((point, index) => line(point, points[(index + 1) % points.length]));}
function polygonPoints(value) {
  if (!Array.isArray(value) && !ArrayBuffer.isView(value)) return [];
  const values = Array.from(value), points = [];
  if (values.every(Number.isFinite)) {
    if (values.length % 2) return [];
    for (let index = 0; index < values.length; index += 2) points.push({x: values[index], y: values[index + 1]});
  } else {
    if (!values.every(finitePoint)) return [];
    for (const point of values) points.push({x: point.x, y: point.y});
  }
  if (points.length > 1 && points[0].x === points.at(-1).x && points[0].y === points.at(-1).y) points.pop();
  return points;
}
function treeNodes(tree) {
  const nodes = [], seen = new Set(); nodes.complete = false;
  const roots = [tree];
  try {
    if (typeof tree[Symbol.iterator] === 'function') {
      for (const node of tree) roots.push(node);
    }
  } catch {roots.length = 1;}
  const stack = roots;
  while (stack.length) {
    const node = stack.pop(); if (!node || seen.has(node)) continue;
    seen.add(node); nodes.push(node);
    if (Array.isArray(node.children)) stack.push(...node.children);
    else if (node === tree && !node.points && !node.path && !node.polygon) return nodes;
  }
  nodes.complete = true; return nodes;
}
function shapeCurves(shape) {
  if (shape.type === 'polygon') {
    const points = polygonPoints(shape.points); return points.length >= 3 ? polygonEdges(points) : null;
  }
  if (shape.type === 'rectangle') {
    const {x, y, width, height} = shape;
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
    return polygonEdges([{x, y}, {x: x + width, y}, {x: x + width, y: y + height}, {x, y: y + height}]);
  }
  if (shape.type === 'ellipse') {
    const rx = (shape.radius === null ? shape.width : shape.radius * 2) / 2;
    const ry = (shape.radius === null ? shape.height : shape.radius * 2) / 2;
    if (![shape.x, shape.y, rx, ry].every(Number.isFinite) || rx <= 0 || ry <= 0) return null;
    return [{kind: 'ellipse', cx: shape.x + rx, cy: shape.y + ry, rx, ry,
      left: shape.x, right: shape.x + rx * 2, top: shape.y, bottom: shape.y + ry * 2}];
  }
  return null;
}
function verticalY(curve, x) {
  if (x < curve.left || x > curve.right) return [];
  if (curve.kind === 'line') {
    if (curve.a.x === curve.b.x) return [curve.a.y, curve.b.y];
    return [curve.a.y + (curve.b.y - curve.a.y) * (x - curve.a.x) / (curve.b.x - curve.a.x)];
  }
  const square = 1 - ((x - curve.cx) / curve.rx) ** 2;
  if (square < 0) return [];
  const y = curve.ry * Math.sqrt(square); return [curve.cy - y, curve.cy + y];
}
function intersections(a, b) {
  if (a.kind === 'ellipse' && b.kind === 'line') return intersections(b, a);
  if (a.kind === 'line' && b.kind === 'line') {
    const u = delta(a.b, a.a), v = delta(b.b, b.a), offset = delta(b.a, a.a), determinant = cross(u, v);
    if (!determinant) return [];
    const t = cross(offset, v) / determinant, s = cross(offset, u) / determinant;
    return t >= 0 && t <= 1 && s >= 0 && s <= 1 ? [{x: a.a.x + t * u.x, y: a.a.y + t * u.y}] : [];
  }
  if (a.kind === 'line') {
    const ox = (a.a.x - b.cx) / b.rx, oy = (a.a.y - b.cy) / b.ry;
    const vx = (a.b.x - a.a.x) / b.rx, vy = (a.b.y - a.a.y) / b.ry;
    return realRoots([ox * ox + oy * oy - 1, 2 * (ox * vx + oy * vy), vx * vx + vy * vy])
      .filter(t => t >= 0 && t <= 1).map(t => ({x: a.a.x + t * (a.b.x - a.a.x), y: a.a.y + t * (a.b.y - a.a.y)}));
  }
  // Rational ellipse parameterization turns the second ellipse equation into
  // a quartic. The omitted infinite parameter is the leftmost point of a.
  const dx = (a.cx - b.cx) / b.rx, dy = (a.cy - b.cy) / b.ry;
  const rx = a.rx / b.rx, ry = a.ry / b.ry;
  const xs = [dx + rx, 0, dx - rx], ys = [dy, 2 * ry, dy];
  const polynomial = Array(5).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) polynomial[i + j] += xs[i] * xs[j] + ys[i] * ys[j];
  polynomial[0]--; polynomial[2] -= 2; polynomial[4]--;
  const points = realRoots(polynomial).map(t => ({x: a.cx + a.rx * (1 - t * t) / (1 + t * t),
    y: a.cy + a.ry * 2 * t / (1 + t * t)}));
  const left = {x: a.left, y: a.cy};
  if (Math.abs(((left.x - b.cx) / b.rx) ** 2 + ((left.y - b.cy) / b.ry) ** 2 - 1) < 1e-12) points.push(left);
  return points;
}

// Derivative root isolation handles quadratic through quartic equations,
// including repeated roots at tangencies, without an arbitrary spatial grid.
function realRoots(coefficients) {
  const scale = Math.max(...coefficients.map(Math.abs)); if (!scale) return [];
  const p = coefficients.map(value => value / scale);
  while (p.length > 1 && Math.abs(p.at(-1)) < 1e-14) p.pop();
  if (p.length === 1) return [];
  if (p.length === 2) return [-p[0] / p[1]];
  const evaluate = x => p.reduceRight((value, coefficient) => value * x + coefficient, 0);
  const radius = 1 + Math.max(...p.slice(0, -1).map(value => Math.abs(value / p.at(-1))));
  const critical = sorted([-radius, ...realRoots(p.slice(1).map((value, index) => value * (index + 1))).filter(x => x > -radius && x < radius), radius]);
  const roots = critical.filter(x => Math.abs(evaluate(x)) < 1e-12);
  for (let index = 1; index < critical.length; index++) {
    let low = critical[index - 1], high = critical[index], leftValue = evaluate(low);
    if ((leftValue < 0) === (evaluate(high) < 0)) continue;
    for (let step = 0; step < 80; step++) {
      const middle = (low + high) / 2; if (middle === low || middle === high) break;
      const value = evaluate(middle);
      if ((value < 0) === (leftValue < 0)) {low = middle; leftValue = value;} else high = middle;
    }
    roots.push((low + high) / 2);
  }
  return sorted(roots);
}
