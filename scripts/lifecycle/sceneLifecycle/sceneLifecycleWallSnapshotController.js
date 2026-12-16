// scripts/lifecycle/sceneLifecycle/sceneLifecycleWallSnapshotController.js
// Purpose: Publish full or incremental immutable wall snapshots for the active scene.
import {logDebug} from '../../diagnostics/loggingPolicy.js';

import {createWallSnapshotRecord} from './wallSnapshotRecords.js';
import {finishIterator} from '../../util/finishIterator.js';
import {scheduleRuntimeWork} from '../../runtime/CooperativeWorkScheduler.js';
import {replaceWallSnapshotEntries} from '../../spatial/wallSnapshotChanges.js';
import {clearRuntimeWallSegmentIndexes} from '../../spatial/wallSegmentCandidates.js';
import {incrementWallGeometryRuntimeRevision} from '../../runtime/walls/wallGeometryRuntimeState.js';
const snapshotOwners=new WeakMap(), buildVersions=new WeakMap(), pendingBuilds=new WeakMap(), runtimeWallRebuildHooks=new WeakMap();

import {updateRuntimeNavigationGraphs, clearRuntimeNavigationGraphs} from "../../runtime/walls/navigationGraphRuntime.js";

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  getSceneCritterConfiguration
} from "../../config/sceneCritterConfiguration.js";

import {
  clearRuntimeBlockingWallSegments,
  getRuntime,
  setRuntimeBlockingWallSegments
} from "./sceneLifecycleRuntimeBinding.js";

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

import {
  createWallSnapshotConfiguration,
  getSceneWallDocuments,
  reportInvalidWallConfigurationCount,
  setRuntimeWallSnapshotSegments
} from "./sceneLifecycleWallSnapshots.js";

/**
 * Rebuild the active Scene wall snapshot in runtime.
 *
 * This does not mutate WallDocuments. It reads the active Scene's WallDocuments,
 * resolves module wall policy, and stores plain immutable segment data through
 * the runtime binding and WallGeometryRuntimeService.
 *
 * Movement segments and vision segments are deliberately built as separate
 * collections. Movement walls answer whether critters can cross a wall. Vision
 * walls answer whether cockroaches can perceive token movement through a wall.
 * Ambient Critters wall behaviour flags affect movement only and must not be
 * reused for vision occlusion.
 *
 * @param {string} reason - Diagnostic rebuild reason.
 * @param {object} [services={}] - Lifecycle services.
 * @param {Function} [services.refreshDebugOverlaySafely] - Safe overlay refresh helper.
 * @returns {ReadonlyArray<Readonly<object>>} Stored movement wall segments.
 */
export function rebuildActiveSceneWallSnapshot(reason,services={}) {
  return finishIterator(rebuildActiveSceneWallSnapshotSteps(reason,services));
}

function* rebuildActiveSceneWallSnapshotSteps(
  reason,
  {
    refreshDebugOverlaySafely,
    isCurrent=()=>true
  } = {}
) {
  const runtime =
    getRuntime();

  const scene =
    globalThis.canvas?.scene;

  const sceneId =
    normaliseIdentifier(
      scene?.id
    );

  if (
    !runtime ||
    !scene ||
    !sceneId
  ) {
    clearRuntimeWallSnapshot({
      refreshDebugOverlaySafely
    });

    return Object.freeze(
      []
    );
  }

  let configuration;

  try {
    configuration =
      getSceneCritterConfiguration(
        scene
      );
  } catch (error) {
    clearRuntimeWallSnapshot({
      refreshDebugOverlaySafely
    });

    reportDiagnostic({
      code:
        "lifecycle.wall-snapshot.scene-configuration-invalid",
      severity:
        "warn",
      message:
        `Could not resolve Scene wall policy during ${reason}. Wall snapshot was cleared.`,
      context: {
        reason,
        sceneId
      },
      nextAction:
        "Open Scene Configuration and save Ambient Critters settings again before rebuilding wall snapshots.",
      error
    });

    return Object.freeze(
      []
    );
  }

  if (
    configuration.enabled !==
      true
  ) {
    clearRuntimeWallSnapshot({
      refreshDebugOverlaySafely
    });

    return Object.freeze(
      []
    );
  }

  const wallSnapshotConfiguration =
    createWallSnapshotConfiguration(
      configuration
    );

  const navigationSegments = [];
  const blockingSegments = [];
  const visionWallSegments = [];

  const wallDocuments =
    getSceneWallDocuments(
      scene
    );

  const snapshotDiagnostics = {
    reason,
    sceneId,
    wallPolicy:
      wallSnapshotConfiguration.wallPolicy,
    wallDocumentCount:
      wallDocuments.length,
    invalidGeometryCount:
      0,
    movementPassThroughCount:
      0,
    openDoorCount:
      0,
    policyIgnoredCount:
      0,
    invalidWallConfigurationCount:
      0,
    blockingSegmentCreationFailureCount:
      0,
    blockingSegmentCount:
      0,
    visionSegmentCount:
      0
  };

  const records = new Map();
  for (const [index,wallDocument] of wallDocuments.entries()) {
    const record=createWallSnapshotRecord(wallDocument,wallSnapshotConfiguration);
    records.set(wallDocument.id ?? wallDocument._id ?? `anonymous-${index}`,record);
    for (const [key,value] of Object.entries(record.counters)) {
      if(key!=='wallDocumentCount')snapshotDiagnostics[key]+=value;
    }
    if(record.movement)blockingSegments.push(record.movement);
    if(record.vision)visionWallSegments.push(record.vision);
    if(record.navigation)navigationSegments.push(record.navigation);
    yield;
  }
  if(!isCurrent())return null;

  reportInvalidWallConfigurationCount(
    snapshotDiagnostics.invalidWallConfigurationCount,
    reason
  );

  setRuntimeBlockingWallSegments(
    runtime,
    sceneId,
    blockingSegments
  );

  setRuntimeWallSnapshotSegments({
    runtime,
    sceneId,
    configuration:
      wallSnapshotConfiguration,
    blockingSegments,
    visionWallSegments
  });

  runtime.wallGeometry.navigationSegments = Object.freeze(navigationSegments);
  runtime.wallGeometry.changeSet=null;
  snapshotOwners.set(runtime,{scene,configuration:wallSnapshotConfiguration,records,
    geometry:runtime.wallGeometry});
  updateRuntimeNavigationGraphs(runtime);

  storeRuntimeWallSnapshotDiagnostics(
    runtime,
    snapshotDiagnostics
  );

  snapshotOwners.get(runtime).geometry=runtime.wallGeometry;

  reportEmptyRespectingWallSnapshot(
    snapshotDiagnostics
  );

  if (
    typeof refreshDebugOverlaySafely ===
      "function"
  ) {
    refreshDebugOverlaySafely(
      runtime,
      `wall-snapshot-${reason}`
    );
  }

  logDebug(
    `${MODULE_ID} | Rebuilt wall snapshot for Scene ${sceneId} during ${reason}: ${blockingSegments.length} blocking wall segment${blockingSegments.length === 1 ? "" : "s"}, ${visionWallSegments.length} vision wall segment${visionWallSegments.length === 1 ? "" : "s"}, ${snapshotDiagnostics.movementPassThroughCount} movement-pass-through, ${snapshotDiagnostics.policyIgnoredCount} policy-ignored, ${snapshotDiagnostics.invalidGeometryCount} invalid geometry, ${snapshotDiagnostics.invalidWallConfigurationCount} invalid configuration, wall policy "${String(wallSnapshotConfiguration.wallPolicy)}".`
  );

  return Object.freeze(
    blockingSegments
  );
}

/** Mark a hook immediately, including while a full scene build is yielding. */
export function invalidateWallSnapshotBuild() {
  const runtime=getRuntime();
  if(runtime)buildVersions.set(runtime,(buildVersions.get(runtime) ?? 0)+1);
}

/** Prepare full snapshots atomically; diagnostic callers can reject cancellation. */
export function rebuildActiveSceneWallSnapshotCooperatively(reason,services={}) {
  const runtime=getRuntime(),scene=globalThis.canvas?.scene,generation=runtime?.generationId;
  if(!runtime || !scene)return Promise.resolve(rebuildActiveSceneWallSnapshot(reason,services));
  pendingBuilds.get(runtime)?.cancel();
  return new Promise((resolve,reject)=>{
    const request={cancel:()=>{
      if(services.rejectOnCancellation===true)reject(new Error(`${MODULE_ID} | Wall geometry rebuild was cancelled.`));
      else resolve(Object.freeze([]));
    }};pendingBuilds.set(runtime,request);
    const current=()=>getRuntime()===runtime && globalThis.canvas?.scene===scene &&
      runtime.generationId===generation && pendingBuilds.get(runtime)===request;
    scheduleRuntimeWork(runtime,'wall-snapshot',(function*(){
      let version,iterator;
      while(current()) {
        if(!iterator || version!==(buildVersions.get(runtime) ?? 0)) {
          version=buildVersions.get(runtime) ?? 0;
          iterator=rebuildActiveSceneWallSnapshotSteps(reason,{...services,
            isCurrent:()=>current() && version===(buildVersions.get(runtime) ?? 0)});
        }
        const step=iterator.next();
        if(step.done) {
          if(!current())break;
          if(step.value===null){iterator=null;yield;continue;}
          pendingBuilds.delete(runtime);resolve(step.value);return;
        }
        yield;
      }
      if(pendingBuilds.get(runtime)===request)pendingBuilds.delete(runtime);
      request.cancel();
    })(),{onError:error=>{
      if(pendingBuilds.get(runtime)===request)pendingBuilds.delete(runtime);
      reject(error);
    }});
  });
}

/**
 * Store the immutable rebuild diagnostics beside the wall geometry snapshot.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} diagnostics - Mutable rebuild counters.
 */
function storeRuntimeWallSnapshotDiagnostics(
  runtime,
  diagnostics
) {
  const snapshot =
    Object.freeze({
      ...diagnostics,
      builtAt:
        Date.now()
    });

  runtime.wallSnapshotDiagnostics =
    snapshot;

  const previousWallGeometry =
    runtime.wallGeometry &&
    typeof runtime.wallGeometry ===
      "object" &&
    !Array.isArray(
      runtime.wallGeometry
    )
      ? runtime.wallGeometry
      : {};

  runtime.wallGeometry = {
    ...previousWallGeometry,
    snapshotDiagnostics:
      snapshot
  };
}

/** Apply a coalesced hook batch without reading unrelated WallDocuments. */
export function updateActiveSceneWallSnapshot(changes,reason,services={}) {
  const runtime=getRuntime(),scene=globalThis.canvas?.scene;
  invalidateWallSnapshotBuild();
  const owner=runtime && snapshotOwners.get(runtime);
  if(!owner || owner.scene!==scene || owner.geometry!==runtime.wallGeometry ||
      changes.some(change=>!normaliseIdentifier(change.document?.id ?? change.document?._id))) {
    return rebuildActiveSceneWallSnapshot(reason,services);
  }
  const diagnostics={...runtime.wallSnapshotDiagnostics,reason};
  const replacements=new Map();
  for(const {document,deleted} of changes) {
    const id=document.id ?? document._id;
    const previous=owner.records.get(id);
    const next=deleted ? null : createWallSnapshotRecord(document,owner.configuration);
    for(const key of Object.keys(next?.counters ?? previous?.counters ?? {})) {
      diagnostics[key]+=(next?.counters[key] ?? 0)-(previous?.counters[key] ?? 0);
    }
    replacements.set(id,{previous,next});
    if(next)owner.records.set(id,next);else owner.records.delete(id);
  }
  const replaceSegments=(segments,kind)=>replaceWallSnapshotEntries(segments,
    new Map([...replacements].map(([id,{next}])=>[id,next?.[kind] ?? null])));
  const previousGeometry=runtime.wallGeometry;
  const previousRevision=previousGeometry.revision;
  const blockingSegments=replaceSegments(previousGeometry.segments,'movement');
  const visionWallSegments=replaceSegments(previousGeometry.visionWallSegments,'vision');
  const navigationSegments=replaceSegments(previousGeometry.navigationSegments,'navigation');
  // createWallSnapshotRecord already validated the movement segments. Advance
  // the revision once and publish the immutable replacement array directly.
  incrementWallGeometryRuntimeRevision(runtime);
  setRuntimeWallSnapshotSegments({runtime,sceneId:scene.id,configuration:owner.configuration,
    blockingSegments,visionWallSegments});
  runtime.wallGeometry.navigationSegments=navigationSegments;
  runtime.wallGeometry.changeSet=Object.freeze({previousRevision,previousNavigationSegments:previousGeometry.navigationSegments,
    changes:Object.freeze([...replacements.values()].map(({previous,next})=>Object.freeze({
      previous:previous?.movement ?? null,next:next?.movement ?? null,
      previousVision:previous?.vision ?? null,nextVision:next?.vision ?? null,
      previousNavigation:previous?.navigation ?? null,nextNavigation:next?.navigation ?? null
    })))});
  updateRuntimeNavigationGraphs(runtime);
  storeRuntimeWallSnapshotDiagnostics(runtime,diagnostics);
  owner.geometry=runtime.wallGeometry;
  reportInvalidWallConfigurationCount(diagnostics.invalidWallConfigurationCount,reason);
  services.refreshDebugOverlaySafely?.(runtime,`wall-snapshot-${reason}`);
  return blockingSegments;
}

/**
 * Report a wall-respecting Scene whose complete wall set produced no blockers.
 *
 * @param {object} diagnostics - Rebuild counters.
 */
function reportEmptyRespectingWallSnapshot(
  diagnostics
) {
  if (
    diagnostics?.wallPolicy !==
      "respect" ||
    diagnostics.wallDocumentCount <=
      0 ||
    diagnostics.blockingSegmentCount >
      0
  ) {
    return;
  }

  reportDiagnostic({
    code:
      "lifecycle.wall-snapshot.no-blocking-segments",
    severity:
      "warn",
    message:
      `Wall policy is active, but ${diagnostics.wallDocumentCount} Scene wall${diagnostics.wallDocumentCount === 1 ? "" : "s"} produced no blocking wall segments.`,
    context:
      diagnostics,
    nextAction:
      "Inspect movementPassThroughCount and policyIgnoredCount. A high movementPassThroughCount indicates Foundry movement restrictions were read as pass-through; a high policyIgnoredCount indicates Ambient Critters wall configuration rejected the walls."
  });
}

/**
 * Clear blocking and vision-wall runtime snapshots.
 *
 * @param {object} [services={}] - Lifecycle services.
 * @param {Function} [services.refreshDebugOverlaySafely] - Safe overlay refresh helper.
 */
export function clearRuntimeWallSnapshot({
  refreshDebugOverlaySafely
} = {}) {
  const runtime =
    getRuntime();

  invalidateWallSnapshotBuild();
  if(runtime)snapshotOwners.delete(runtime);
  clearRuntimeNavigationGraphs(runtime);
  clearRuntimeWallSegmentIndexes(runtime);

  clearRuntimeBlockingWallSegments(
    runtime
  );

  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  const emptySegments =
    Object.freeze([]);

  runtime.visionWallSegments =
    emptySegments;

  runtime.threatOcclusionWallSegments =
    emptySegments;

  runtime.wallPolicy =
    null;

  runtime.wallSnapshotDiagnostics =
    null;

  const previousWallGeometry =
    runtime.wallGeometry &&
    typeof runtime.wallGeometry ===
      "object"
      ? runtime.wallGeometry
      : {};

  runtime.wallGeometry = {
    ...previousWallGeometry,
    navigationSegments: emptySegments,

    wallPolicy:
      null,

    policy:
      null,

    snapshotDiagnostics:
      null,

    visionWallSegments:
      emptySegments,

    threatOcclusionWallSegments:
      emptySegments,

    sightWallSegments:
      emptySegments,

    occlusionWallSegments:
      emptySegments,

    visionWallCount:
      0,

    threatOcclusionWallCount:
      0,

    builtAt:
      Date.now()
  };

  if (
    typeof refreshDebugOverlaySafely ===
      "function"
  ) {
    refreshDebugOverlaySafely(
      runtime,
      "clear-wall-snapshot"
    );
  }
}

/**
 * Install a runtime-owned diagnostic wall geometry rebuild hook.
 *
 * This is used by api.js. It rebuilds only the module-owned runtime wall
 * snapshot and never mutates WallDocuments.
 *
 * @param {object|null} [runtime=null] - Runtime or null to resolve it.
 * @param {object} [services={}] - Lifecycle services.
 * @param {Function} [services.refreshDebugOverlaySafely] - Safe overlay refresh helper.
 * @returns {boolean} True when the hook is available.
 */
export function installRuntimeWallGeometryRebuildHook(
  runtime = null,
  {
    refreshDebugOverlaySafely
  } = {}
) {
  const targetRuntime =
    runtime ??
    getRuntime();

  if (
    !targetRuntime ||
    typeof targetRuntime !==
      "object"
  ) {
    return false;
  }

  if (
    typeof targetRuntime.rebuildWallGeometry ===
      "function" &&
    targetRuntime.rebuildWallGeometry
      .ambientCrittersLifecycleHook ===
        true &&
    runtimeWallRebuildHooks.get(targetRuntime) ===
      targetRuntime.rebuildWallGeometry
  ) {
    return true;
  }

  const requireActiveRuntime = () => {
    if (getRuntime() !== targetRuntime) {
      throw new Error(`${MODULE_ID} | Cannot rebuild wall geometry for an inactive runtime.`);
    }
  };

  const rebuildWallGeometry =
    async function rebuildWallGeometry(
      options = {}
    ) {
      void options;
      requireActiveRuntime();

      try {
        return await rebuildActiveSceneWallSnapshotCooperatively(
          "api-diagnostic",
          {
            refreshDebugOverlaySafely,
            rejectOnCancellation: true
          }
        );
      } finally {
        requireActiveRuntime();
      }
    };

  Object.defineProperty(
    rebuildWallGeometry,
    "ambientCrittersLifecycleHook",
    {
      value:
        true,

      enumerable:
        false,

      configurable:
        false,

      writable:
        false
    }
  );

  targetRuntime.rebuildWallGeometry =
    rebuildWallGeometry;
  runtimeWallRebuildHooks.set(targetRuntime, rebuildWallGeometry);

  return true;
}
