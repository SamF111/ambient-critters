// scripts/simulation/ecology/ecologyPreparation.js
// Purpose: Share node collection/normalisation within a simulation pass, while
// preserving live source changes and the uncached path for externally mutable nodes.
import {isOwnedEcologyNode, normaliseEcologyNodeCollection} from './ecologyNodes.js';

const preparedByScope = new WeakMap();
export const EMPTY_ECOLOGY_NODES = Object.freeze([]);

/** Collect common query inputs. Time, targeting and level filtering stay live. */
export function prepareEcologyNodes({runtime, environment, preparationScope}) {
  // Read every source on every query, including dynamic environment providers.
  // Runtime sources precede older environment snapshots when IDs overlap.
  const candidates = [runtime?.ecology?.nodes, runtime?.ecologyNodes,
    runtime?.resourceNodes, runtime?.resources,
    typeof environment?.getEcologyNodes === 'function' ? environment.getEcologyNodes() : null,
    environment?.ecologyNodes, environment?.ecology?.nodes];
  const canShare = preparationScope !== null && typeof preparationScope === 'object';
  const previous = canShare ? preparedByScope.get(preparationScope) : null;
  if (previous && matchesSources(candidates, previous.sources)) return previous.nodes;

  const byId = new Map();
  const sources = [];
  let reusable = canShare;
  for (const candidate of candidates) {
    if (!Array.isArray(candidate) || candidate.length === 0) {
      sources.push({source: candidate, entries: EMPTY_ECOLOGY_NODES});
      continue;
    }
    // Snapshot identities before normalisation, including array order. An in-place
    // replacement/removal or push must invalidate even without a revision bump.
    const entries = canShare ? snapshotOwnedEntries(candidate) : null;
    if (!entries) reusable = false;
    sources.push({source: candidate, entries});
    for (const node of normaliseEcologyNodeCollection(entries ?? candidate)) {
      if (!byId.has(node.id)) byId.set(node.id, node);
    }
  }
  const nodes = byId.size ? Object.freeze(Array.from(byId.values())) : EMPTY_ECOLOGY_NODES;
  if (canShare) {
    if (reusable) preparedByScope.set(preparationScope, {sources, nodes});
    else preparedByScope.delete(preparationScope);
  }
  return nodes;
}

function matchesSources(candidates, sources) {
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const previous = sources[i];
    if (candidate !== previous.source) return false;
    if (!Array.isArray(candidate)) continue;
    if (candidate.length !== previous.entries.length) return false;
    if (candidate.length && (Object.getPrototypeOf(candidate) !== Array.prototype ||
        candidate.map !== Array.prototype.map || candidate.constructor !== Array)) return false;
    for (let j = 0; j < candidate.length; j++) {
      const descriptor = Object.getOwnPropertyDescriptor(candidate, j);
      if (!descriptor || !Object.hasOwn(descriptor, 'value') ||
          descriptor.value !== previous.entries[j]) return false;
    }
  }
  return true;
}

function snapshotOwnedEntries(candidate) {
  if (Object.getPrototypeOf(candidate) !== Array.prototype ||
      candidate.map !== Array.prototype.map || candidate.constructor !== Array) return null;
  const entries = [];
  for (let i = 0; i < candidate.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(candidate, i);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') ||
        !isOwnedEcologyNode(descriptor.value)) return null;
    entries.push(descriptor.value);
  }
  return entries;
}
