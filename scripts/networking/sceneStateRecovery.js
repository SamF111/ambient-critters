// Recover a newly elected GM's Scene state from connected client caches.
// These cooperative socket snapshots never authorize Foundry document writes.
import {reportDiagnostic} from "../diagnostics/diagnosticReporter.js";
import {getAmbientCrittersRuntime} from "../runtime/runtimeRegistry.js";
import {applyAuthoritativeStatisticsSnapshot, selectRecoveryStatistics} from "./statisticsMessages.js";
import {SOCKET_MESSAGE_TYPES, createSocketMessage, emitSocketMessage,
  getAuthoritativeActiveGM, getCurrentUserId, getSceneById, getWorldUsers,
  isAuthoritativeActiveGM} from "./socketShared.js";

const RECOVERY_TIMEOUT_MS = 1500;
const runtimeRecoveries = new WeakMap();

function recoveryState(runtime) {
  let state = runtimeRecoveries.get(runtime);
  const authorityId = getAuthoritativeActiveGM()?.id;
  const socketId = globalThis.game?.socket?.id;
  if (!state || state.authorityId !== authorityId || state.socketId !== socketId) {
    for (const pending of state?.pending.values() ?? []) pending.cancel();
    state = {authorityId, socketId, ready: new Set(), pending: new Map()};
    runtimeRecoveries.set(runtime, state);
    if (authorityId && authorityId === getCurrentUserId()) {
      applyAuthoritativeStatisticsSnapshot(selectRecoveryStatistics());
    }
  }
  return state;
}

/** Observe elections even when the current client cannot serve Scene state. */
export function observeSceneStateAuthority() {
  const runtime = getAmbientCrittersRuntime();
  if (runtime) recoveryState(runtime);
}

/** Null means no recovery is needed; otherwise callers must await readiness. */
export function ensureSceneStateRecovered(sceneId, {runtime, takeSnapshot, normaliseSnapshot, applySnapshot}) {
  if (!runtime || !getSceneById(sceneId)) return null;
  const state = recoveryState(runtime);
  if (!state.authorityId || state.authorityId !== getCurrentUserId()) return null;
  if (state.ready.has(sceneId)) return null;
  const existing = state.pending.get(sceneId);
  if (existing) return existing.promise;
  const peers = getWorldUsers().filter(user => user.active && user.id !== getCurrentUserId());
  if (!peers.length) return null;
  // A populated cache may have missed updates during a disconnect or handoff.

  const message = createSocketMessage(SOCKET_MESSAGE_TYPES.SCENE_STATE_RECOVERY_REQUEST,
    {sceneId, requestingUserId: getCurrentUserId()});
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  const pending = {sceneId, requestId: message.messageId, peers: new Set(peers.map(user => user.id)),
    received: new Set(), snapshots: [], normaliseSnapshot, promise, timer: null, finish: null, cancel: null};
  pending.cancel = () => {clearTimeout(pending.timer); state.pending.delete(sceneId); resolve(false);};
  pending.finish = () => {
    if (state.pending.get(sceneId) !== pending) return;
    if (!getSceneById(sceneId) || getAmbientCrittersRuntime() !== runtime) {
      pending.cancel();
      return;
    }
    if (recoveryState(runtime) !== state) return;
    clearTimeout(pending.timer);
    state.pending.delete(sceneId);
    try {
      // Re-read local state: a due respawn may have advanced it while awaiting peers.
      const own = takeSnapshot(sceneId, getCurrentUserId());
      let best = own, bestIsGM = true;
      for (const {snapshot, isGM} of pending.snapshots) {
        if (snapshot.revision > best.revision || (snapshot.revision === best.revision && isGM && !bestIsGM)) {
          // Player lifecycle caches can recover a sole GM, but their cached
          // statistics must not replace totals restored from World storage.
          best = isGM ? snapshot : {...snapshot, statistics: own.statistics};
          bestIsGM = isGM;
        }
      }
      if (!pending.received.size && best.revision === 0) {
        reportDiagnostic({code: "authority.scene-state-recovery-unavailable", severity: "warn",
          message: "The incoming GM could not recover critter state from the connected clients.",
          context: {sceneId, authorityId: state.authorityId},
          nextAction: "Refresh connected clients to the same module build and request Scene state again."});
        resolve(false); return;
      }
      const applied = applySnapshot(best);
      if (applied && pending.received.size) state.ready.add(sceneId);
      resolve(applied);
    } catch (error) {
      reportDiagnostic({code: "authority.scene-state-recovery-failed", severity: "warn",
        message: "Critter state could not be recovered by the incoming GM.", context: {sceneId},
        nextAction: "Inspect the recovery error and request Scene state again.", error});
      resolve(false);
    }
  };
  state.pending.set(sceneId, pending);
  pending.timer = setTimeout(pending.finish, RECOVERY_TIMEOUT_MS);
  try { emitSocketMessage(message); }
  catch (error) {
    clearTimeout(pending.timer);
    state.pending.delete(sceneId);
    resolve(false);
    reportDiagnostic({code: "authority.scene-state-recovery-request-failed", severity: "warn",
      message: "The incoming GM could not request cached critter state.", context: {sceneId},
      nextAction: "Check the module socket connection before retrying.", error});
  }
  return promise;
}

/** Drop deleted Scene keys and prevent late replies from recreating their state. */
export function clearSceneStateRecovery(sceneId) {
  const runtime = getAmbientCrittersRuntime();
  const state = runtime && runtimeRecoveries.get(runtime);
  if (!state) return;
  state.pending.get(sceneId)?.cancel();
  state.ready.delete(sceneId);
}

/** A protected reset invalidates outstanding pre-reset snapshots as well. */
export function clearAllSceneStateRecoveries() {
  const runtime = getAmbientCrittersRuntime();
  const state = runtime && runtimeRecoveries.get(runtime);
  if (!state) return;
  for (const pending of [...state.pending.values()]) pending.cancel();
  runtimeRecoveries.delete(runtime);
}

/** Only a currently elected GM may ask a connected client for cached state. */
export function handleSceneStateRecoveryRequest(message, takeSnapshot) {
  const {sceneId, requestingUserId} = message.payload ?? {};
  if (!globalThis.game?.user || message.senderUserId === getCurrentUserId() ||
      requestingUserId !== message.senderUserId || getAuthoritativeActiveGM()?.id !== requestingUserId ||
      !getSceneById(sceneId)) return;
  emitSocketMessage(createSocketMessage(SOCKET_MESSAGE_TYPES.SCENE_STATE_RECOVERY_RESPONSE, {
    sceneId, requestId: message.messageId, targetUserId: requestingUserId,
    snapshot: takeSnapshot(sceneId, requestingUserId)
  }));
}

/** Accept only solicited responses from the clients selected for this recovery. */
export function handleSceneStateRecoveryResponse(message) {
  const runtime = getAmbientCrittersRuntime();
  if (!runtime || !isAuthoritativeActiveGM()) return;
  const state = recoveryState(runtime);
  const payload = message.payload ?? {};
  const pending = state.pending.get(payload.sceneId);
  if (!pending || payload.targetUserId !== getCurrentUserId() || payload.requestId !== pending.requestId ||
      !pending.peers.has(message.senderUserId) || pending.received.has(message.senderUserId) ||
      !getWorldUsers().some(user => user.id === message.senderUserId)) return;
  const snapshot = pending.normaliseSnapshot(payload.snapshot);
  if (!snapshot || snapshot.sceneId !== payload.sceneId || snapshot.targetUserId !== getCurrentUserId()) return;
  pending.snapshots.push({snapshot, isGM: getWorldUsers().some(user => user.id === message.senderUserId && user.isGM)});
  pending.received.add(message.senderUserId);
  if (pending.received.size === pending.peers.size) pending.finish();
}
