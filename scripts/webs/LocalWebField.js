// Purpose: Portable owner-scoped web destruction/capture state. Stores plain values only.
import {findWebContact} from './webGeometry.js';

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const identity = value => typeof value === 'string' && value.trim() ? value.trim() : null;
const entityKey = (id, lifecycle) => JSON.stringify([id, lifecycle]);
const band = value => {
  const bottom = finite(value?.bottom), top = finite(value?.top, bottom);
  return Object.freeze({bottom: Math.min(bottom, top), top: Math.max(bottom, top)});
};
const compatible = (a, b) => a.bottom <= b.top && b.bottom <= a.top;

/** Each runtime adapter owns one field; no Scene/PIXI/Actor/critter references enter it. */
export class LocalWebField {
  #webs; #captures; #immunity; #events; #revision; #immunityMs; #captureDurationMs;
  #spatialRoot = null; #spatialDirty = false;
  get revision() {return this.#revision;}
  get captureCount() {return this.#captures.size;}
  get webCount() {return this.#webs.size;}
  getCaptures() {return Object.freeze([...this.#captures.values()]);}
  constructor({captureDurationMs = 60000, immunityMs = 3000} = {}) {
    this.#captureDurationMs = Math.min(3600000, Math.max(1, finite(captureDurationMs, 60000)));
    this.#immunityMs = Math.min(60000, Math.max(0, finite(immunityMs, 3000)));
    this.#webs = new Map();
    this.#captures = new Map();
    this.#immunity = new Map();
    this.#events = [];
    this.#revision = 0;
  }

  /** Reconcile committed owner geometry, retaining unchanged broken webs and captures. */
  replaceOwner(ownerId, plans, {currentTime = 0, elevationBand = null} = {}) {
    ownerId = identity(ownerId);
    if (!ownerId) throw new TypeError('A web owner requires a nonempty string identity.');
    if (!Array.isArray(plans)) throw new TypeError('Web plans must be an array.');
    const prepared = new Map(), elevation = band(elevationBand);
    for (const plan of plans) {
      if (!identity(plan?.id) || !Array.isArray(plan.polygon) || plan.polygon.length < 3 ||
          plan.polygon.some(p => !Number.isFinite(p?.x) || !Number.isFinite(p?.y)) ||
          !Number.isFinite(plan.centre?.x) || !Number.isFinite(plan.centre?.y)) {
        throw new TypeError('A web plan requires an identity and finite polygon/centre.');
      }
      const id = `ambient-web:${encodeURIComponent(ownerId)}:${plan.id}`;
      if (prepared.has(id)) throw new TypeError('An owner cannot repeat a web identity.');
      const geometry = Object.freeze({id: plan.id, category: String(plan.category ?? 'wall-corner'),
        polygon: Object.freeze(plan.polygon.map(p => Object.freeze({x: p.x, y: p.y}))),
        centre: Object.freeze({x: plan.centre.x, y: plan.centre.y}),
        radiusPx: Math.max(0, finite(plan.radiusPx)),
        wallIds: Object.freeze(Array.isArray(plan.wallIds) ? plan.wallIds.map(String) : [])});
      prepared.set(id, {id, ownerId, geometry, elevationBand: elevation,
        bounds: {left: Math.min(...geometry.polygon.map(p => p.x)), right: Math.max(...geometry.polygon.map(p => p.x)),
          top: Math.min(...geometry.polygon.map(p => p.y)), bottom: Math.max(...geometry.polygon.map(p => p.y))},
        signature: JSON.stringify([geometry, elevation]), createdAt: finite(currentTime), destroyedAt: null});
    }
    // Validate the whole replacement before retiring any currently live state.
    for (const [id, old] of this.#webs) if (old.ownerId === ownerId &&
        (!prepared.has(id) || prepared.get(id).signature !== old.signature)) {
      this.#releaseWebCaptures(id, 'web-replaced', finite(currentTime), false);
      this.#webs.delete(id); this.#revision++; this.#invalidateSpatialIndex();
    }
    for (const [id, candidate] of prepared) if (!this.#webs.has(id)) {
      this.#webs.set(id, candidate); this.#revision++; this.#invalidateSpatialIndex();
    }
    return Object.freeze(this.snapshot().filter(web => web.ownerId === ownerId));
  }

  removeOwner(ownerId, currentTime = 0) {return this.replaceOwner(ownerId, [], {currentTime});}

  /** First contacts are ordered by trajectory time, then stable web identity. */
  queryMovement({start, end, radiusPx = 0, elevationBand = null} = {}) {
    const elevation = band(elevationBand), hits = [];
    if (![start?.x, start?.y, end?.x, end?.y].every(Number.isFinite)) return Object.freeze(hits);
    const radius = Math.max(0, finite(radiusPx));
    const left = Math.min(start.x, end.x) - radius, right = Math.max(start.x, end.x) + radius;
    const top = Math.min(start.y, end.y) - radius, bottom = Math.max(start.y, end.y) + radius;
    if (this.#spatialDirty) {
      this.#spatialRoot = createWebBoundsHierarchy([...this.#webs.values()].filter(web => web.destroyedAt === null));
      this.#spatialDirty = false;
    }
    const nodes = this.#spatialRoot ? [this.#spatialRoot] : [];
    while (nodes.length) {
      const node = nodes.pop();
      if (!compatible(node.elevationBand, elevation)) continue;
      if (right < node.bounds.left - 0.000001 || left > node.bounds.right + 0.000001 ||
          bottom < node.bounds.top - 0.000001 || top > node.bounds.bottom + 0.000001) continue;
      if (!node.web) {nodes.push(node.left, node.right); continue;}
      const web = node.web;
      if (web.destroyedAt !== null) continue;
      const contact = findWebContact(web.geometry, start, end, radiusPx);
      if (contact) hits.push(Object.freeze({webId: web.id, ownerId: web.ownerId, ...contact}));
    }
    return Object.freeze(hits.sort((a, b) => a.t - b.t || (a.webId < b.webId ? -1 : a.webId > b.webId ? 1 : 0)));
  }

  /** Small entities stick; large entities break every touched web; spiders are immune. */
  move({entityId, lifecycle = 0, role, start, end, radiusPx = 0, currentTime = 0, elevationBand = null} = {}) {
    entityId = identity(entityId);
    if (!entityId || !['capture', 'break', 'ignore'].includes(role)) return null;
    currentTime = finite(currentTime);
    lifecycle = Math.max(0, Math.floor(finite(lifecycle)));
    const key = entityKey(entityId, lifecycle);
    if (role === 'ignore') return null;
    if (role === 'capture' && this.#captures.has(key)) return this.#captures.get(key);
    if (role === 'capture' && (this.#immunity.get(key) ?? -Infinity) > currentTime) return null;
    const hits = this.queryMovement({start, end, radiusPx, elevationBand});
    if (role === 'break') {
      for (const hit of hits) this.destroy(hit.webId, currentTime);
      return hits;
    }
    if (!hits.length) return null;
    const hit = hits[0];
    const capture = Object.freeze({entityId, lifecycle, webId: hit.webId, point: hit.point,
      capturedAt: currentTime, expiresAt: currentTime + this.#captureDurationMs});
    this.#captures.set(key, capture);
    this.#events.push(Object.freeze({type: 'captured', capture}));
    this.#revision++;
    return capture;
  }

  destroy(webId, currentTime = 0) {
    const web = this.#webs.get(webId);
    if (!web || web.destroyedAt !== null) return false;
    web.destroyedAt = finite(currentTime);
    // Cached leaves share this record; skip its tombstone without rebuilding after every break.
    this.#releaseWebCaptures(webId, 'web-destroyed', finite(currentTime), true);
    this.#events.push(Object.freeze({type: 'destroyed', webId, ownerId: web.ownerId}));
    this.#revision++;
    return true;
  }

  getCapture(entityId, lifecycle = 0) {
    return this.#captures.get(entityKey(entityId, lifecycle)) ?? null;
  }

  release(entityId, lifecycle = 0, {reason = 'released', currentTime = 0, immunity = false} = {}) {
    const key = entityKey(entityId, lifecycle), capture = this.#captures.get(key);
    if (!capture) return false;
    this.#captures.delete(key);
    if (immunity) this.#immunity.set(key, finite(currentTime) + this.#immunityMs);
    this.#events.push(Object.freeze({type: 'released', reason, capture}));
    this.#revision++;
    return true;
  }

  /** Expiry and entity/lifecycle retirement release only their own plain records. */
  advance(currentTime, activeEntities = null) {
    currentTime = finite(currentTime);
    const active = activeEntities === null ? null : new Set(activeEntities.map(entity =>
      entityKey(entity.entityId, entity.lifecycle ?? 0)));
    for (const capture of this.#captures.values()) {
      const present = !active || active.has(entityKey(capture.entityId, capture.lifecycle));
      if (!present || currentTime >= capture.expiresAt) this.release(capture.entityId, capture.lifecycle,
        {reason: present ? 'escaped' : 'entity-retired', currentTime, immunity: present});
    }
    for (const [key, until] of this.#immunity) if (until <= currentTime || (active && !active.has(key))) this.#immunity.delete(key);
  }

  drainEvents() {const events = Object.freeze(this.#events); this.#events = []; return events;}

  snapshot() {
    return Object.freeze([...this.#webs.values()].map(web => Object.freeze({id: web.id, ownerId: web.ownerId,
      geometry: web.geometry, elevationBand: web.elevationBand, createdAt: web.createdAt, destroyedAt: web.destroyedAt})));
  }

  clear(currentTime = 0) {
    for (const capture of this.#captures.values()) this.release(capture.entityId, capture.lifecycle,
      {reason: 'field-cleared', currentTime});
    if (this.#webs.size) this.#revision++;
    this.#webs.clear(); this.#immunity.clear();
    this.#spatialRoot = null; this.#spatialDirty = false;
  }

  #invalidateSpatialIndex() {this.#spatialRoot = null; this.#spatialDirty = true;}

  #releaseWebCaptures(webId, reason, currentTime, immunity) {
    for (const capture of this.#captures.values()) if (capture.webId === webId) {
      this.release(capture.entityId, capture.lifecycle, {reason, currentTime, immunity});
    }
  }
}

/** Balanced bounds over live plain records. Rebuilt lazily only after spatial changes. */
function createWebBoundsHierarchy(webs) {
  if (!webs.length) return null;
  if (webs.length === 1) return {web: webs[0], bounds: webs[0].bounds, elevationBand: webs[0].elevationBand};
  const bounds = {left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity};
  const elevationBand = {bottom: Infinity, top: -Infinity};
  for (const web of webs) {
    bounds.left = Math.min(bounds.left, web.bounds.left); bounds.right = Math.max(bounds.right, web.bounds.right);
    bounds.top = Math.min(bounds.top, web.bounds.top); bounds.bottom = Math.max(bounds.bottom, web.bounds.bottom);
    elevationBand.bottom = Math.min(elevationBand.bottom, web.elevationBand.bottom);
    elevationBand.top = Math.max(elevationBand.top, web.elevationBand.top);
  }
  const [low, high] = bounds.right - bounds.left >= bounds.bottom - bounds.top ? ['left', 'right'] : ['top', 'bottom'];
  webs.sort((a, b) => (a.bounds[low] / 2 + a.bounds[high] / 2) - (b.bounds[low] / 2 + b.bounds[high] / 2));
  const middle = Math.floor(webs.length / 2);
  return {bounds, elevationBand, left: createWebBoundsHierarchy(webs.slice(0, middle)), right: createWebBoundsHierarchy(webs.slice(middle))};
}
