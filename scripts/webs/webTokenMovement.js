// Purpose: Keep physical web-crossing history separate from optional token threat policy.
// Receives the existing sampler's immutable plain snapshots; never reads canvas or documents.
const histories = new WeakMap();
const EMPTY = Object.freeze([]);
const LIFETIME_MS = 900;
const MAXIMUM_SEGMENTS = 4096;

export function recordWebTokenMovementSample(runtime, snapshots, currentTime) {
  let enabled = false;
  for (const population of runtime.populations?.values?.() ?? []) {
    if (population.renderCreationPending !== true && population.configuration?.websEnabled === true &&
        population.sharedState?.metadata?.localWebs?.length > 0) {enabled = true; break;}
  }
  if (!enabled) {histories.delete(runtime); return;}
  let history = histories.get(runtime);
  if (!history || history.sceneId !== runtime.sceneId || history.generationId !== runtime.generationId || currentTime < history.sampledAt) {
    history = {sceneId: runtime.sceneId, generationId: runtime.generationId, previous: new Map(), segments: EMPTY};
  }
  const segments = history.segments.filter(segment => segment.expiresAt > currentTime);
  const next = new Map();
  for (const snapshot of snapshots) {
    next.set(snapshot.tokenId, snapshot);
    const previous = history.previous.get(snapshot.tokenId);
    if (!previous || (previous.centerX === snapshot.centerX && previous.centerY === snapshot.centerY)) continue;
    if (![previous.centerX, previous.centerY, snapshot.centerX, snapshot.centerY].every(Number.isFinite)) continue;
    segments.push(Object.freeze({tokenId: snapshot.tokenId,
      previousCenterX: previous.centerX, previousCenterY: previous.centerY,
      centerX: snapshot.centerX, centerY: snapshot.centerY, radiusPx: snapshot.radiusPx,
      hidden: snapshot.hidden, elevationBand: snapshot.elevationBand, previousElevationBand: previous.elevationBand,
      movedAt: currentTime, expiresAt: currentTime + LIFETIME_MS}));
  }
  history.previous = next; history.segments = Object.freeze(segments.slice(-MAXIMUM_SEGMENTS)); history.sampledAt = currentTime;
  histories.set(runtime, history);
}

/** Null means physical sampling has not been primed; adapters may use a legacy supplied context. */
export function getWebTokenMovements(runtime) {
  const history = histories.get(runtime);
  return history && history.sceneId === runtime.sceneId && history.generationId === runtime.generationId ? history.segments : null;
}
export function resetWebTokenMovements(runtime) {histories.delete(runtime);}
