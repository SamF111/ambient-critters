// scripts/rendering/renderer/population/clientPopulationAllocation.js
// Purpose: divide a client-wide slot ceiling across eligible population demands,
// preserving small populations and stable rounding without constructing critters.
export function allocateClientPopulationSlots(requests, maximum) {
  if (!Number.isSafeInteger(maximum) || maximum < 0) throw new RangeError("Population allocation maximum must be a non-negative safe integer.");
  const allocations = new Map();
  const eligible = [];
  for (const {id, demand} of requests) {
    if (typeof id !== "string" || !id || allocations.has(id)) throw new TypeError("Population allocation requires unique non-empty identifiers.");
    if (!Number.isSafeInteger(demand) || demand < 0) throw new RangeError("Population demand must be a non-negative safe integer.");
    allocations.set(id, 0);
    if (demand > 0) eligible.push({id, demand});
  }
  const total = eligible.reduce((sum, entry) => sum + entry.demand, 0);
  if (total <= maximum) {
    for (const entry of eligible) allocations.set(entry.id, entry.demand);
    return allocations;
  }
  // One stable slot for each eligible population when physically possible.
  // Remaining slots track residual demand rather than giving each species equal density.
  const minimum = maximum >= eligible.length ? 1 : 0;
  const remaining = maximum - minimum * eligible.length;
  const residual = total - minimum * eligible.length;
  let used = minimum * eligible.length;
  const rounding = eligible.map(entry => {
    const exact = (entry.demand - minimum) / residual * remaining;
    const slots = Math.floor(exact);
    allocations.set(entry.id, minimum + slots);
    used += slots;
    return {id: entry.id, fraction: exact - slots, demand: entry.demand};
  }).sort((a,b) => b.fraction - a.fraction || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const entry of rounding) {
    if (used >= maximum) break;
    if (allocations.get(entry.id) >= entry.demand) continue;
    allocations.set(entry.id, allocations.get(entry.id) + 1);
    used++;
  }
  return allocations;
}
