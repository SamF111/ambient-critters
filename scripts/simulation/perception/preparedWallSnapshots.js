// scripts/simulation/perception/preparedWallSnapshots.js
// Purpose: Cache policy-specific wall normalization only for immutable plain data.
// Mutable documents and accessor-backed inputs must be read on each query.
import {linkWallSegmentCandidates} from '../../spatial/wallSegmentCandidates.js';
import {isKnownWallObjectArray} from '../../spatial/wallSnapshotChanges.js';
const normalizers=new WeakMap(),immutableObjects=new WeakSet(),denseArrays=new WeakSet(),filterPolicies=new WeakMap();

export function prepareImmutableWallSnapshot(value, normaliseSegment, cache) {
  if (!Array.isArray(value)) return null;
  const cached = cache.get(value);
  if (cached) return cached;
  if (!isImmutablePlainData(value, new Set())) return null;
  let normalized=normalizers.get(normaliseSegment);
  if(!normalized)normalizers.set(normaliseSegment,normalized=new WeakMap());
  const segments = [],translations=new Map();
  for (let index=0;index<value.length;index++) {
    const candidate=value[index];
    const object=candidate && typeof candidate==='object';
    // Some normalizers assign fallback IDs from the source position. Reuse a
    // segment only at the same position, including rejected (null) segments.
    const previous=object && normalized.get(candidate);
    let segment=previous?.index===index ? previous.segment : normaliseSegment(candidate,index);
    if(segment)segment=Object.freeze(segment);
    if(object && previous?.index!==index)normalized.set(candidate,{index,segment});
    if (segment) {segments.push(segment);translations.set(candidate,segment);}
  }
  const snapshot = Object.freeze(segments);
  denseArrays.add(snapshot);
  cache.set(value, snapshot);
  // Callers can pass prepared snapshots through the same policy repeatedly.
  cache.set(snapshot, snapshot);
  linkWallSegmentCandidates(value,snapshot,translations);
  return snapshot;
}

/** Filtering preserves geometry and source order, so it can share the source
 * index. Mutable/custom inputs retain a fresh, uncached array on every call.
 * A policyKey opts into element-only decisions: predicate(segment, policy).
 * Callers must include every policy-dependent value in that key. */
export function filterWallSnapshot(value,predicate,options={}) {
  const {policy,policyKey}=options;
  const immutable=isImmutablePlainData(value);
  let decisions=null;
  if(immutable && policyKey!==undefined) {
    let policies=filterPolicies.get(predicate);
    if(!policies)filterPolicies.set(predicate,policies=new Map());
    decisions=policies.get(policyKey);
    if(!decisions) {
      if(policies.size>=16)policies.delete(policies.keys().next().value);
      policies.set(policyKey,decisions=new WeakMap());
    }
  }
  let filtered;
  if(decisions) {
    // Runtime snapshots are often already level-filtered. Avoid another array
    // copy when every segment is accepted under the more specific policy.
    filtered=null;
    for(let index=0;index<value.length;index++) {
      const segment=value[index];let accepted=decisions.get(segment);
      if(accepted===undefined) {
        accepted=Boolean(predicate(segment,policy));
        if(segment && typeof segment==='object')decisions.set(segment,accepted);
      }
      if(!accepted) {if(filtered===null)filtered=value.slice(0,index);}
      else filtered?.push(segment);
    }
    if(filtered===null)return value;
  } else filtered=policyKey===undefined && !Object.hasOwn(options,'policy')
    ? value.filter(predicate) : value.filter(segment=>predicate(segment,policy));
  if(!immutable)return filtered;
  if(filtered.length===value.length)return value;
  Object.freeze(filtered);
  denseArrays.add(filtered);
  linkWallSegmentCandidates(value,filtered,new Map(filtered.map(segment=>[segment,segment])));
  return filtered;
}

export function isImmutablePlainData(value, seen = new Set()) {
  const valid=validateImmutablePlainData(value,seen);
  // Cache only after the whole graph succeeds, including cyclic references.
  if(valid)for(const object of seen)immutableObjects.add(object);
  return valid;
}

function validateImmutablePlainData(value,seen) {
  if (value === null || typeof value !== 'object') return typeof value !== 'function';
  if(immutableObjects.has(value))return true;
  // These arrays were constructed here or by the wall snapshot builder. Their
  // dense data slots need no repeated descriptor inspection; elements still
  // undergo the full immutable-data check, including nested metadata.
  if(denseArrays.has(value) || isKnownWallObjectArray(value)) {
    if(seen.has(value))return true;
    seen.add(value);
    for(const entry of value)if(!validateImmutablePlainData(entry,seen))return false;
    return true;
  }
  if (!Object.isFrozen(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (Array.isArray(value) ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) return false;
  // Holes may read mutable inherited array slots even when the array is frozen.
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      if (!Object.hasOwn(value, index)) return false;
    }
  }
  if (seen.has(value)) return true;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol') return false;
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (!Object.hasOwn(property, 'value') || !validateImmutablePlainData(property.value, seen)) return false;
  }
  return true;
}
