// scripts/simulation/perception/currentTokenPositions.js
// Purpose: Combine current token centres (including stationary tokens) in source
// priority order. Cache only immutable inputs; callers choose avoidance behaviour.
import {isImmutablePlainData} from './preparedWallSnapshots.js';
const cache = new WeakMap(), safeSnapshots = new WeakSet();
function isSafeSnapshot(source) {
  if (safeSnapshots.has(source)) return true;
  if (!isImmutablePlainData(source)) return false;
  safeSnapshots.add(source);
  return true;
}

export function collectCurrentTokenPositions(
  context
) {
  const tokenMovementContext =
    context?.tokenMovementContext ??
    context?.frame?.tokenMovementContext;

  const sources = [
    tokenMovementContext?.tokens,
    tokenMovementContext?.tokenSnapshots,
    tokenMovementContext?.currentTokens,
    tokenMovementContext?.tokenPositions,
    context?.tokens,
    context?.tokenSnapshots,
    context?.frame?.tokens,
    tokenMovementContext?.segments
  ];

  const owner = sources.find(Array.isArray);
  const cached = owner && cache.get(owner);
  if (cached && sources.every((source,index)=>source === cached.sources[index])) return cached.entries;
  const cacheable = sources.every(source => !Array.isArray(source) || isSafeSnapshot(source));
  const entries = [];
  const seenIds =
    new Set();

  for (const source of sources) {
    appendCurrentTokenPositions({
      source,
      entries,
      seenIds
    });
  }


  const result = Object.freeze(entries);
  if (owner && cacheable) cache.set(owner,{sources,entries:result});
  return result;
}

function appendCurrentTokenPositions({
  source,
  entries,
  seenIds
}) {
  if (
    !Array.isArray(
      source
    )
  ) {
    return;
  }

  for (const value of source) {
    const tokenEntry =
      normaliseCurrentTokenPosition(
        value
      );

    if (!tokenEntry) {
      continue;
    }

    const dedupeId =
      tokenEntry.tokenId ??
      `${tokenEntry.x}:${tokenEntry.y}`;

    if (
      seenIds.has(
        dedupeId
      )
    ) {
      continue;
    }

    seenIds.add(
      dedupeId
    );

    entries.push(
      tokenEntry
    );
  }
}

function normaliseCurrentTokenPosition(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    value.hidden ===
      true ||
    value.visible ===
      false
  ) {
    return null;
  }

  const x =
    Number(
      value.centerX ??
        value.x ??
        value.center?.x ??
        value.currentCenter?.x
    );

  const y =
    Number(
      value.centerY ??
        value.y ??
        value.center?.y ??
        value.currentCenter?.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return Object.freeze({
    tokenId:
      typeof value.tokenId ===
        "string"
        ? value.tokenId
        : (
            typeof value.id ===
              "string"
              ? value.id
              : null
          ),
    x,
    y,
    radiusPx:
      resolveNonNegativeNumber(
        value.radiusPx ??
          value.radius,
        0
      )
  });
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  const fallbackValue =
    Number(
      fallback
    );

  return Number.isFinite(
    fallbackValue
  ) &&
    fallbackValue >=
      0
    ? fallbackValue
    : 0;
}
