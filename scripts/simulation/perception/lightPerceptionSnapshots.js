// scripts/simulation/perception/lightPerceptionSnapshots.js
// Purpose: share light collection traversal, ordered deduplication, and snapshot caching.
// Callers supply source/exposure compatibility rules; this module owns no species behaviour.
import {normaliseOptionalIdentifier} from './lightPerceptionValues.js';
import {getPopulationPreparationCache} from '../movement/populationMovementContext.js';
const snapshotsByFrame = new WeakMap();

export function resolveLightFrameIdentity(context) {
  return context?.frame && typeof context.frame === 'object' ? context.frame : null;
}

/** Cache keys identify query semantics and level, never the critter species. */
export function resolveLightPerceptionSnapshot({context, cacheKey, build, resourceId = null,
  revision = null, maximumAgeMs = 0, currentTime = null, useFrameIdentity = false}) {
  let frameCache = useFrameIdentity ? null : getPopulationPreparationCache(context, true);
  if (useFrameIdentity) {
    const frame = resolveLightFrameIdentity(context);
    if (frame) {
      frameCache = snapshotsByFrame.get(frame);
      if (!frameCache) snapshotsByFrame.set(frame, frameCache = new Map());
    }
  }
  if (frameCache instanceof Map && frameCache.has(cacheKey)) return frameCache.get(cacheKey);
  const resources = context?.services?.resources ?? context?.population?.services?.resources;
  const result = resourceId && typeof resources?.getOrBuild === 'function'
    ? resources.getOrBuild({resourceId, variantKey: cacheKey, revision, maximumAgeMs, currentTime, build})
    : build();
  if (frameCache instanceof Map) frameCache.set(cacheKey, result);
  return result;
}

/** Preserve collection order and provenance, and tolerate cyclic collection wrappers. */
export function collectLightCandidates(roots, {isPotentialSource, includeNestedSources = true,
  acceptUnclassified = false}) {
  const candidates = [], seen = new Set();
  const visit = (value, origin) => {
    if (!value) return;
    if (typeof value === 'object') {
      if (seen.has(value)) return;
      seen.add(value);
    }
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry, origin);
      return;
    }
    if (value instanceof Map || value instanceof Set) {
      for (const entry of value.values()) visit(entry, origin);
      return;
    }
    if (typeof value?.values === 'function' && !isPotentialSource(value)) {
      try {
        for (const entry of value.values()) visit(entry, origin);
        return;
      } catch (error) {
        // Legacy adapters permit unusable collection views and try the source itself.
        void error;
      }
    }
    if (!acceptUnclassified && !isPotentialSource(value)) {
      if (includeNestedSources) {
        for (const key of ['sources', 'placeables', 'children', 'contents']) {
          if (value?.[key] && value[key] !== value) visit(value[key], origin);
        }
      }
      return;
    }
    candidates.push(Object.freeze({source: value, origin: normaliseOptionalIdentifier(origin) ?? 'unknown'}));
  };
  for (const root of roots) visit(root.value, root.origin);
  return candidates;
}

/** Prefer stronger representations without moving the first occurrence of an ID. */
export function buildLightTargetSnapshot({candidates, normaliseTarget, priority = () => 0, onAccepted = null}) {
  const targets = [], targetsById = new Map(), positions = new Map(), priorities = new Map();
  for (let index = 0; index < candidates.length; index++) {
    const candidate = candidates[index];
    const target = normaliseTarget(candidate.source, index);
    if (!target) continue;
    const rank = priority(candidate.source);
    const previous = priorities.get(target.id);
    if (previous !== undefined && previous >= rank) continue;
    if (previous !== undefined) targets[positions.get(target.id)] = target;
    else {positions.set(target.id, targets.length); targets.push(target);}
    priorities.set(target.id, rank);
    targetsById.set(target.id, target);
    if (onAccepted) onAccepted(candidate, target);
  }
  return Object.freeze({targets: Object.freeze(targets), targetsById});
}
