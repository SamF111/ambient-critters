// scripts/simulation/movement/populationMovementContext.js
// Purpose: register immutable update contexts and own population-step/pass preparation caches.
// Collision results, positions, and per-critter profiler ownership are never shared.
const populationBaseByContext = new WeakMap();
const preparedByPopulationBase = new WeakMap();
const cachesBySimulationPass = new WeakMap();
const MAX_PREPARED_VARIANTS = 4;
const INDIVIDUAL_INPUT = Symbol("individualMovementInput");
const IGNORED_INPUT = Symbol("contextOrProfiler");
const NO_OPTION_KEYS = Object.freeze([]);
const WALL_INPUT = 1;
const PREDICATE_INPUT = 2;
const SAMPLER_INPUT = 4;

/** Register only contexts constructed by the animation adapter, not arbitrary caller objects. */
export function registerPopulationMovementContext(context, base) {
  // Mutable/caller-owned records retain the compatibility path. Only the
  // animation adapter's immutable context and base can promise stable inputs.
  if (context && base && typeof context === "object" && typeof base === "object" &&
      Object.isFrozen(context) && Object.isFrozen(base) &&
      context.preset === base.preset) populationBaseByContext.set(context, base);
  return context;
}

/**
 * Population-step storage comes from the registered owner. Legacy integrations
 * can explicitly opt into a supplied Map; they own its invalidation/lifetime.
 */
export function getPopulationPreparationCache(context, allowExternal = false) {
  const base = populationBaseByContext.get(context);
  const cache = base ? base.speciesFrameCache : allowExternal ? context?.speciesFrameCache : null;
  return cache instanceof Map ? cache : null;
}

/**
 * Share pass-invariant preparation across populations and timestep variants.
 * The scheduler supplies one base-frame owner per work pass; no source state
 * is retained when that owner expires. Warm-up falls back to its frame owner.
 */
export function getSimulationPreparationCache(context) {
  const base = populationBaseByContext.get(context);
  if (!base) return null;
  const scope = base.simulationPreparationScope;
  if (!scope || typeof scope !== "object") return getPopulationPreparationCache(context);
  let cache = cachesBySimulationPass.get(scope);
  if (!cache) cachesBySimulationPass.set(scope, cache = new Map());
  return cache;
}

/**
 * Reuse standard preparation for identical inputs within one population step.
 * Structural overrides are part of the key. Direct wall arrays and callbacks
 * are attached per call after preparation, preserving their identity. Custom/
 * accessor options use the ordinary builder. Species do not manage this cache.
 */
export function preparePopulationMovementContext(context, options, speciesProfiler, build) {
  const base = populationBaseByContext.get(context);
  if (!base) return build(options, context, speciesProfiler);

  const directContext = options === context;
  const prototype = directContext ? null : Object.getPrototypeOf(options);
  if (prototype !== Object.prototype && prototype !== null) return build(options, context, speciesProfiler);
  const keys = directContext ? NO_OPTION_KEYS : Reflect.ownKeys(options);
  let variants = preparedByPopulationBase.get(base);
  if (variants) {
    for (let index = 0; index < variants.length; index++) {
      const entry = variants[index];
      if (matchesPreparationInputs(options, keys, entry)) {
        return attachIndividualInputs(entry, options, speciesProfiler);
      }
    }
  }

  // Snapshot comparison values only when a new variant can actually be stored.
  // Hits retain descriptor checks, but allocate no tuple arrays or callbacks.
  const inputs = !variants || variants.length < MAX_PREPARED_VARIANTS
    ? readPreparationInputs(options, keys) : null;
  const prepared = build(options, context, speciesProfiler);
  if (inputs && !variants) {
    variants = [];
    preparedByPopulationBase.set(base, variants);
  }
  // Unique structural overrides must not grow a population cache without bound.
  if (inputs) variants.push({...inputs, keys, prepared});
  return prepared;
}

/** Only adapter-owned contexts have already normalised update timing and bounds. */
export function isPopulationMovementContext(context) {
  return populationBaseByContext.has(context);
}

function matchesPreparationInputs(options, keys, entry) {
  if (keys.length !== entry.keys.length) return false;
  for (let index = 0; index < keys.length; index++) {
    const key = keys[index];
    if (key !== entry.keys[index]) return false;
    const descriptor = Object.getOwnPropertyDescriptor(options, key);
    if (!descriptor || !Object.hasOwn(descriptor, "value")) return false;
    const expected = entry.values[index];
    if (expected === IGNORED_INPUT) continue;
    if (expected === INDIVIDUAL_INPUT) {
      if (!individualInputKind(key, descriptor.value)) return false;
    } else if (!Object.is(expected, descriptor.value)) return false;
  }
  return true;
}

function readPreparationInputs(options, keys) {
  const values = new Array(keys.length);
  let individualInputs = 0;
  for (let index = 0; index < keys.length; index++) {
    const key = keys[index];
    const descriptor = Object.getOwnPropertyDescriptor(options, key);
    if (!descriptor || !Object.hasOwn(descriptor, "value")) return null;
    if (key === "context" || key === "speciesProfiler") {
      values[index] = IGNORED_INPUT;
      continue;
    }
    const kind = individualInputKind(key, descriptor.value);
    individualInputs |= kind;
    values[index] = kind ? INDIVIDUAL_INPUT : descriptor.value;
  }
  return {values, individualInputs};
}

function individualInputKind(key, value) {
  if (key === "wallSegments" && Array.isArray(value)) return WALL_INPUT;
  if (typeof value !== "function") return 0;
  if (key === "isMovementPointAllowed") return PREDICATE_INPUT;
  return key === "sampleAllowedRegionPoint" ? SAMPLER_INPUT : 0;
}

function attachIndividualInputs(entry, options, speciesProfiler) {
  const {prepared, individualInputs} = entry;
  const wallSegments = (individualInputs & WALL_INPUT) && prepared.wallPolicy === "respect"
    ? options.wallSegments : prepared.wallSegments;
  const isMovementPointAllowed = individualInputs & PREDICATE_INPUT
    ? options.isMovementPointAllowed : prepared.isMovementPointAllowed;
  const sampleAllowedRegionPoint = individualInputs & SAMPLER_INPUT
    ? options.sampleAllowedRegionPoint : prepared.sampleAllowedRegionPoint;
  if (prepared.speciesProfiler === speciesProfiler && prepared.wallSegments === wallSegments &&
      prepared.isMovementPointAllowed === isMovementPointAllowed &&
      prepared.sampleAllowedRegionPoint === sampleAllowedRegionPoint) {
    return prepared;
  }
  return Object.freeze({...prepared, speciesProfiler, wallSegments, isMovementPointAllowed, sampleAllowedRegionPoint});
}
