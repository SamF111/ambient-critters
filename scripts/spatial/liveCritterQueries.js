// scripts/spatial/liveCritterQueries.js
// Purpose: Shortlist live neighbours during a synchronous simulation step.
// The scheduler owns membership and refreshes positions after each update. Queries
// outside that scope scan normally; no positions or eligibility survive a step.
const MINIMUM_SIZE = 384;
const CELL_SIZE = 256;
const MAX_MASKED_ROSTER_SIZE = 2048;
let activeScope = null;
const scopeStates = new WeakMap();

export function beginLiveCritterQueries(collections) {
  const previous = activeScope;
  const state = {previous, closed: false};
  const allowed = new Set(collections.filter(Array.isArray));
  const indexes = new Map();
  let scanOnly = new WeakSet();
  const scope = {
    select(sources, x, y, radius) {
      if (state.closed) return sources;
      if (scanOnly.has(sources)) return sources;
      if (!allowed.has(sources) || sources.length < MINIMUM_SIZE ||
          ![x, y, radius].every(Number.isFinite) || radius < 0 ||
          Math.max(Math.abs(x), Math.abs(y), radius) > 1e8) return sources;
      let index = indexes.get(sources);
      if (index === undefined || (index && index.length !== sources.length)) {
        // A dense school is cheaper to scan. This heuristic only selects the
        // exact scan, so it can never cache an old position or omit a neighbour.
        index = isDenseSample(sources, x, y, radius) ? null : buildIndex(sources);
        if (index) indexes.set(sources, index);
        else scanOnly.add(sources);
      }
      if (!index) return sources;
      const left = Math.floor((x - radius - 1e-6) / CELL_SIZE);
      const right = Math.floor((x + radius + 1e-6) / CELL_SIZE);
      const top = Math.floor((y - radius - 1e-6) / CELL_SIZE);
      const bottom = Math.floor((y + radius + 1e-6) / CELL_SIZE);
      if ((right - left + 1) * (bottom - top + 1) > Math.max(16, sources.length / 2)) return sources;
      if (index.orderMask) return selectFromCellMasks(sources, index, left, right, top, bottom);
      const matches = [];
      for (let cx = left; cx <= right; cx++) {
        for (let cy = top; cy <= bottom; cy++) {
          const bucket = index.cells.get(`${cx}:${cy}`);
          if (bucket) for (const entry of bucket) matches.push(entry);
        }
      }
      if (matches.length >= sources.length / 2) return sources;
      matches.sort((a, b) => a.order - b.order);
      return matches.map(entry => entry.source);
    },
    refresh(critter) {
      if (state.closed) return;
      for (const [sources, index] of indexes) {
        if (!index) continue;
        // Population membership is normally stable inside a step. Rebuild after
        // additions/removals; explicit invalidate also supports bulk relocation.
        if (sources.length !== index.length) { indexes.delete(sources); continue; }
        const entries = index.bySource.get(critter);
        if (!entries) {
          // Rare same-length replacements are not in the old index. The
          // scheduler's refresh of their new record must rebuild membership.
          if (sources.includes(critter)) indexes.delete(sources);
          continue;
        }
        if (entries.some(entry => sources[entry.order] !== critter)) {
          indexes.delete(sources);
          continue;
        }
        const key = cellKey(critter);
        if (key === null) { indexes.delete(sources); continue; }
        for (const entry of entries) {
          if (entry.key === key) continue;
          removeEntry(index, entry);
          entry.key = key;
          addEntry(index, entry);
        }
      }
    },
    invalidate() { indexes.clear(); scanOnly = new WeakSet(); },
    close() {
      if (state.closed) return;
      state.closed = true;
      indexes.clear();
      allowed.clear();
      while (activeScope && scopeStates.get(activeScope)?.closed) {
        activeScope = scopeStates.get(activeScope).previous;
      }
    }
  };
  scopeStates.set(scope, state);
  activeScope = scope;
  return scope;
}

export function selectNearbyCritters(sources, x, y, radius) {
  return sources.length < MINIMUM_SIZE ? sources : activeScope?.select(sources, x, y, radius) ?? sources;
}

function cellKey(source) {
  // Accessors/custom prototypes are not safe to index as live scalar records.
  if (!source || typeof source !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(source))) return null;
  const x = Object.getOwnPropertyDescriptor(source, 'x');
  const y = Object.getOwnPropertyDescriptor(source, 'y');
  if (!x || !y || !Object.hasOwn(x, 'value') || !Object.hasOwn(y, 'value') ||
      !Number.isFinite(x.value) || !Number.isFinite(y.value) ||
      Math.max(Math.abs(x.value), Math.abs(y.value)) > 1e8) return null;
  return `${Math.floor(x.value / CELL_SIZE)}:${Math.floor(y.value / CELL_SIZE)}`;
}

function buildIndex(sources) {
  if (Object.getPrototypeOf(sources) !== Array.prototype || Object.hasOwn(sources, Symbol.iterator)) return null;
  const words = sources.length <= MAX_MASKED_ROSTER_SIZE ? Math.ceil(sources.length / 32) : 0;
  const index = {
    length: sources.length, cells: new Map(), bySource: new Map(),
    orderMask: words ? new Uint32Array(words) : null,
    orderedSources: words ? [] : null
  };
  for (let order = 0; order < sources.length; order++) {
    const slot = Object.getOwnPropertyDescriptor(sources, order);
    if (!slot || !Object.hasOwn(slot, 'value')) return null;
    const source = slot.value, key = cellKey(source);
    if (key === null) return null;
    const entry = {source, order, key};
    let entries = index.bySource.get(source);
    if (!entries) index.bySource.set(source, entries = []);
    entries.push(entry);
    index.orderedSources?.push(source);
    addEntry(index, entry);
  }
  return index;
}

function addEntry(index, entry) {
  let bucket = index.cells.get(entry.key);
  if (index.orderMask) {
    if (!bucket) {
      bucket = {count: 0, words: new Uint32Array(index.orderMask.length)};
      index.cells.set(entry.key, bucket);
    }
    bucket.words[entry.order >>> 5] |= 1 << (entry.order & 31);
    bucket.count++;
  } else {
    if (!bucket) index.cells.set(entry.key, bucket = new Set());
    bucket.add(entry);
  }
}

function removeEntry(index, entry) {
  const bucket = index.cells.get(entry.key);
  if (index.orderMask) {
    bucket.words[entry.order >>> 5] &= ~(1 << (entry.order & 31));
    if (--bucket.count === 0) index.cells.delete(entry.key);
  } else {
    bucket.delete(entry);
  }
}

function selectFromCellMasks(sources, index, left, right, top, bottom) {
  // A bit represents the original roster slot. Union nearby cells and visit
  // their bits in roster order, preserving duplicates and distance ties.
  const mask = index.orderMask;
  mask.fill(0);
  let count = 0;
  for (let cx = left; cx <= right; cx++) {
    for (let cy = top; cy <= bottom; cy++) {
      const bucket = index.cells.get(`${cx}:${cy}`);
      if (!bucket) continue;
      count += bucket.count;
      if (count >= sources.length / 2) return sources;
      for (let word = 0; word < mask.length; word++) mask[word] |= bucket.words[word];
    }
  }
  const matches = [];
  for (let word = 0; word < mask.length; word++) {
    let bits = mask[word];
    while (bits) {
      const lowestBit = bits & -bits;
      const order = word * 32 + 31 - Math.clz32(lowestBit);
      matches.push(index.orderedSources[order]);
      bits ^= lowestBit;
    }
  }
  return matches;
}

function isDenseSample(sources, x, y, radius) {
  let nearby = 0;
  const count = Math.min(16, sources.length);
  for (let i = 0; i < count; i++) {
    const source = sources[Math.floor(i * sources.length / count)];
    if (Math.abs(source?.x - x) <= radius && Math.abs(source?.y - y) <= radius) nearby++;
  }
  return nearby >= count * 0.75;
}
