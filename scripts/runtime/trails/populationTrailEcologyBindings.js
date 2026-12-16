// Purpose: Associate immutable shared population snapshots with isolated ecology services.
// Weak keys keep retired snapshots and runtimes out of module-owned lifetime roots.
const bindings = new WeakMap();

export function getPopulationTrailEcologyService(sharedState, runtime) {
  return sharedState && typeof sharedState === 'object' && runtime && typeof runtime === 'object'
    ? bindings.get(sharedState)?.get(runtime) ?? null : null;
}

export function bindPopulationTrailEcologyService(sharedState, runtime, service) {
  let owners = bindings.get(sharedState);
  if (!owners) {owners = new WeakMap(); bindings.set(sharedState, owners);}
  owners.set(runtime, service);
}

/** Preserve legacy runtime fields as a view of the selected population owner. */
export function installTrailEcologyCompatibilityView(runtime, resolveOwner) {
  for (const field of ['trailEcology', 'trailEcologySummary', 'trailEcologySignature']) {
    const descriptor = Object.getOwnPropertyDescriptor(runtime, field);
    let stored = runtime[field];
    Object.defineProperty(runtime, field, {
      configurable: true, enumerable: descriptor?.enumerable ?? true,
      get() {
        const owner = resolveOwner();
        return owner !== runtime ? owner[field] : descriptor?.get ? descriptor.get.call(runtime) : stored;
      },
      set(value) {
        const owner = resolveOwner();
        if (owner !== runtime) owner[field] = value;
        else if (descriptor?.set) descriptor.set.call(runtime, value);
        else stored = value;
      }
    });
  }
}
