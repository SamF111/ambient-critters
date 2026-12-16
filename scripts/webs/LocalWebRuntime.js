// Purpose: Adapt committed populations, critter lifecycles and Actor token movement to local webs.
import {LocalWebField} from './LocalWebField.js';
import {LocalWebRenderer} from './LocalWebRenderer.js';
import {MAXIMUM_RUNTIME_WEBS} from './webConfiguration.js';
import {getWebTokenMovements} from './webTokenMovement.js';
import {resolveCritterCollisionRadiusPx, resolveCritterElevation} from '../integrations/dynamicWebs/webMovementValues.js';

const lifecycle = critter => Number.isInteger(critter?.lifecycle) && critter.lifecycle >= 0 ? critter.lifecycle : 0;
const alive = critter => critter && Number.isFinite(critter.x) && Number.isFinite(critter.y) &&
  critter.clientDensitySuppressed !== true && critter.hidden !== true && critter.timeSensitivityActive !== false &&
  critter.squashPending !== true && !critter.deathRecord && !['dead-hold', 'fading'].includes(critter.lifecycleState);
const elevationBand = critter => {
  const elevation = resolveCritterElevation(critter) ?? 0;
  return critter?.elevationBand ?? critter?.populationLevel?.elevationBand ?? {bottom: elevation, top: elevation};
};
const point = critter => ({x: critter.x, y: critter.y});
const typeId = critter => critter?.typeId ?? critter?.preset?.typeId;
const role = critter => typeId(critter) === 'spider' || typeId(critter) === 'fish' ? 'ignore' :
  ['bat', 'bird'].includes(typeId(critter)) ? 'break' : critter?.preset?.webCaptureEligible === true ? 'capture' : 'ignore';
const key = critter => JSON.stringify([critter.id, lifecycle(critter)]);
const savedFields = ['animationPaused', 'paused', 'pauseRemainingMs', 'currentSpeed', 'steeringRate', 'steeringRemainingMs'];

/** No document writes. The pure field retains no critter, token, population or PIXI references. */
export class LocalWebRuntime {
  #runtime; #field = new LocalWebField(); #renderer = new LocalWebRenderer();
  #owners = new Map(); #records = new Map(); #snapshot = []; #spatialApi; #externalApi = null;
  #homeLifecycles = new WeakMap();
  #disabledHomePopulations = new WeakMap();
  constructor(runtime) {
    this.#runtime = runtime;
    this.#spatialApi = Object.freeze({
      findPerches: options => this.#findPerches(options),
      queryNearby: options => this.#findPerches(options, true),
      getState: () => ({ready: true}),
      interactions: Object.freeze({getState: () => this.#getDestructionState()})
    });
  }

  beginStep(currentTime) {
    const populations = this.#runtime.populations instanceof Map ? this.#runtime.populations : new Map();
    const activeOwners = new Map(); let remaining = MAXIMUM_RUNTIME_WEBS;
    // Pending replacements retain committed geometry regardless of population order.
    for (const [id, population] of populations) if (population.renderCreationPending === true) {
      remaining = Math.max(0, remaining - (this.#owners.get(id)?.count ?? 0));
    }
    for (const [id, population] of populations) {
      if (population.renderCreationPending === true) {
        const previous = this.#owners.get(id);
        if (previous) activeOwners.set(id, previous.population);
        continue;
      }
      if (population.configuration?.websEnabled !== true || population.preset?.typeId !== 'spider') continue;
      const plans = population.sharedState?.metadata?.localWebs ?? [];
      const owner = this.#owners.get(id), count = Math.min(remaining, plans.length);
      remaining -= count; activeOwners.set(id, population);
      if (!owner || owner.plans !== plans || owner.count !== count || owner.band !== population.populationLevel?.elevationBand) {
        this.#field.replaceOwner(id, plans.slice(0, count), {currentTime, elevationBand: population.populationLevel?.elevationBand});
        this.#owners.set(id, {plans, count, band: population.populationLevel?.elevationBand, population});
      } else if (owner.population !== population) owner.population = population;
    }
    for (const id of this.#owners.keys()) if (!activeOwners.has(id)) {
      this.#field.removeOwner(id, currentTime); this.#owners.delete(id);
    }
    if (!this.#owners.size && !this.#records.size) {
      this.#renderer.dispose(); this.#snapshot = []; this.#prepareHomes(populations, activeOwners, currentTime); return;
    }
    const critters = this.#runtime.critters ?? [];
    if (this.#records.size) {
      // Rebuilt populations may reuse an ID/lifecycle with a fresh mutable object.
      const members = new Set(critters);
      for (const record of this.#records.values()) if (!members.has(record.critter)) {
        this.#field.release(record.capture.entityId, record.lifecycle, {reason: 'entity-retired', currentTime});
      }
    }
    this.#field.advance(currentTime, critters.filter(alive).map(critter => ({entityId: critter.id, lifecycle: lifecycle(critter)})));
    this.#breakForActors(currentTime);
    this.#restoreReleased();
    this.#snapshot = this.#field.snapshot();
    this.#prepareHomes(populations, activeOwners, currentTime);
    this.#renderer.sync(this.#snapshot, this.#field.getCaptures(), activeOwners, currentTime);
  }

  beforeCritterUpdate(critter) {
    if (!critter) return false;
    const record = this.#records.get(key(critter));
    if (!record || record.critter !== critter || !this.#field.getCapture(critter.id, lifecycle(critter))) return false;
    this.#pin(record); return true;
  }

  afterCritterUpdate(critter, previousPosition, currentTime) {
    if (!this.#owners.size || !alive(critter) || critter.webCaptured === true) return null;
    const previous = this.#records.get(key(critter));
    if (previous && previous.critter !== critter) return null;
    const result = this.#field.move({entityId: critter.id, lifecycle: lifecycle(critter), role: role(critter),
      start: previousPosition, end: point(critter), radiusPx: resolveCritterCollisionRadiusPx(critter),
      currentTime, elevationBand: elevationBand(critter)});
    if (result?.webId) {
      const record = {critter, lifecycle: lifecycle(critter), webId: result.webId, capture: result,
        saved: Object.fromEntries(savedFields.map(field => [field, critter[field]]))};
      this.#records.set(key(critter), record);
      critter.webCaptured = true; critter.webCaptureId = `local:${key(critter)}`;
      critter.webCaptureSourceWebId = result.webId; critter.webCapturePoint = result.point;
      critter.webCaptureStartedAt = result.capturedAt; critter.webCaptureExpiresAt = result.expiresAt;
      this.#pin(record);
    }
    this.#restoreReleased();
    return result?.webId ? result : null;
  }

  getCaptureRecords() {return this.#records.values();}
  clearCritterCapture(critter, currentTime, reason = 'released') {
    if (!critter || this.#records.get(key(critter))?.critter !== critter) return false;
    const released = this.#field.release(critter?.id, lifecycle(critter), {currentTime, reason});
    this.#restoreReleased(); return released;
  }
  getSpatialApi(externalApi = null) {
    this.#externalApi = externalApi;
    return this.#owners.size ? this.#spatialApi : externalApi;
  }
  snapshot() {return this.#field.snapshot();}
  dispose() {
    this.#field.clear(); this.#restoreReleased(); this.#renderer.dispose(); this.#owners.clear();
    this.#snapshot = []; this.#externalApi = null; this.#homeLifecycles = new WeakMap();
    this.#disabledHomePopulations = new WeakMap();
  }

  #prepareHomes(populations, activeOwners, currentTime) {
    for (const [id, candidate] of populations) {
      const population = activeOwners.get(id) ?? (candidate.renderCreationPending === true ? null : candidate);
      if (population?.preset?.typeId !== 'spider' || typeof population.type?.prepareInitialPopulationState !== 'function') continue;
      const critters = population.critters ?? [], version = population.type.localWebPreparationVersion;
      const enabled = population.configuration?.websEnabled === true, previous = this.#disabledHomePopulations.get(population);
      if (!enabled && previous?.critters === critters && previous.length === critters.length &&
          previous.type === population.type && previous.version === version) continue;
      if (enabled) this.#disabledHomePopulations.delete(population);
      let plans;
      let index = -1, deferred = false;
      for (const critter of critters) {
        index++;
        const home = this.#homeLifecycles.get(critter);
        if (!alive(critter)) {
          if (critter?.localWebHomeLifecycle !== undefined && (home?.lifecycle !== lifecycle(critter) || home.version !== version)) deferred = true;
          continue;
        }
        if ((home?.lifecycle === lifecycle(critter) && home.version === version) ||
            (population.configuration?.websEnabled !== true && critter.localWebHomeLifecycle === undefined && !critter.localWebHome)) continue;
        plans ??= this.#snapshot.filter(web => web.ownerId === id && web.destroyedAt === null).map(web => web.geometry);
        population.type.prepareInitialPopulationState({critters: [critter], preset: population.preset,
          populationEntry: population.configuration, sharedPopulationState: {metadata: {localWebs: plans}},
          environment: population.environment, populationLevel: population.populationLevel, currentTime,
          localWebsCommitted: true, localWebHomeIndex: index});
        this.#homeLifecycles.set(critter, {lifecycle: lifecycle(critter), version});
      }
      if (!enabled) {
        if (deferred) this.#disabledHomePopulations.delete(population);
        else this.#disabledHomePopulations.set(population, {critters, length: critters.length, type: population.type, version});
      }
    }
  }

  #pin(record) {
    const critter = record.critter;
    critter.x = record.capture.point.x; critter.y = record.capture.point.y;
    critter.animationPaused = true; critter.paused = true; critter.currentSpeed = 0;
    critter.steeringRate = 0; critter.steeringRemainingMs = 0;
    critter.sprite?.position?.set?.(critter.x, critter.y);
  }
  #restoreReleased() {
    for (const [id, record] of this.#records) if (!this.#field.getCapture(record.critter.id, record.lifecycle)) {
      const critter = record.critter;
      // A stable slot may already be a new lifecycle. Never restore its predecessor's state.
      if (lifecycle(critter) === record.lifecycle && critter.webCaptureId === `local:${id}`) {
        for (const field of savedFields) critter[field] = record.saved[field];
        critter.webCaptured = false; critter.webCaptureId = null; critter.webCaptureSourceWebId = null;
        critter.webCapturePoint = null; critter.webCaptureStartedAt = null; critter.webCaptureExpiresAt = null;
      }
      this.#records.delete(id);
    }
    this.#field.drainEvents();
  }
  #breakForActors(currentTime) {
    const actorIds = new Set((globalThis.canvas?.tokens?.placeables ?? []).filter(token => token.actor?.id || token.document?.actorId).map(token => token.id ?? token.document?.id));
    const segments = getWebTokenMovements(this.#runtime) ??
      this.#runtime.unfilteredTokenMovementContext?.segments ?? this.#runtime.tokenMovementContext?.segments ?? [];
    // Geometry/creation times cannot change during this loop. Build its lookup
    // only when a segment hits a web, then reuse it for the rest of this step.
    let webs;
    for (const segment of segments) {
      if (!actorIds.has(segment.tokenId) || (segment.hidden === true && globalThis.game?.user?.isGM !== true)) continue;
      if (segment.previousElevationBand && segment.elevationBand &&
          (segment.previousElevationBand.bottom !== segment.elevationBand.bottom || segment.previousElevationBand.top !== segment.elevationBand.top)) continue;
      const hits = this.#field.queryMovement({start: {x: segment.previousCenterX, y: segment.previousCenterY},
        end: {x: segment.centerX, y: segment.centerY}, radiusPx: segment.radiusPx, elevationBand: segment.elevationBand});
      if (hits.length && !webs) webs = new Map(this.#field.snapshot().map(web => [web.id, web]));
      for (const hit of hits) if (segment.movedAt > webs.get(hit.webId).createdAt && segment.movedAt <= currentTime) {
        this.#field.destroy(hit.webId, currentTime);
      }
    }
  }
  #findPerches(options = {}, nearby = false) {
    let external;
    try {external = nearby ? this.#externalApi?.queryNearby?.(options) : this.#externalApi?.findPerches?.(options);} catch {external = [];}
    const bottom = options.elevationBand?.bottom ?? options.elevation ?? -Infinity;
    const top = options.elevationBand?.top ?? options.elevation ?? Infinity;
    const local = this.#snapshot.filter(web => web.destroyedAt === null &&
      web.elevationBand.bottom <= top && bottom <= web.elevationBand.top &&
      (!options.point || !Number.isFinite(options.maximumDistancePx) ||
        Math.hypot(web.geometry.centre.x - options.point.x, web.geometry.centre.y - options.point.y) <= options.maximumDistancePx) &&
      (!options.categories || options.categories.includes(web.geometry.category))).map(web => ({
      id: `${web.id}:centre`, webId: web.id, category: web.geometry.category,
      x: web.geometry.centre.x, y: web.geometry.centre.y, elevationBand: web.elevationBand
    }));
    return [...local, ...(Array.isArray(external) ? external : [])].slice(0, options.limit ?? 512);
  }
  #getDestructionState() {
    let external;
    try {external = this.#externalApi?.interactions?.getState?.();} catch {external = null;}
    const externalIds = external?.destroyedWebIds ?? external?.state?.destroyedWebIds ?? external?.mutableState?.destroyedWebIds;
    return {destroyedWebIds: [...this.#snapshot.filter(web => web.destroyedAt !== null).map(web => web.id),
      ...(Array.isArray(externalIds) ? externalIds : [])]};
  }
}
