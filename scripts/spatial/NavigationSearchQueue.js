// scripts/spatial/NavigationSearchQueue.js
// Purpose: Order pending route candidates by cost without rescanning the frontier.
// Equal scores retain insertion order, preserving deterministic route choices.
export class NavigationSearchQueue {
  #entries = [];
  #sequence = 0;

  get length() { return this.#entries.length; }

  push(node) {
    const entry = {node, score: node.score, order: this.#sequence++};
    const entries = this.#entries;
    let index = entries.length;
    entries.push(entry);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!precedes(entry, entries[parent])) break;
      entries[index] = entries[parent];
      index = parent;
    }
    entries[index] = entry;
  }

  pop() {
    const entries = this.#entries;
    if (!entries.length) return undefined;
    const first = entries[0];
    const last = entries.pop();
    if (entries.length) {
      let index = 0;
      while (index * 2 + 1 < entries.length) {
        let child = index * 2 + 1;
        if (child + 1 < entries.length && precedes(entries[child + 1], entries[child])) child++;
        if (!precedes(entries[child], last)) break;
        entries[index] = entries[child];
        index = child;
      }
      entries[index] = last;
    }
    return first.node;
  }
}

function precedes(first, second) {
  return first.score < second.score || (first.score === second.score && first.order < second.order);
}
