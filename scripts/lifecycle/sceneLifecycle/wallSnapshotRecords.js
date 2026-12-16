// scripts/lifecycle/sceneLifecycle/wallSnapshotRecords.js
// Purpose: Resolve one WallDocument into reusable immutable segments and diagnostic counters.
import {normaliseWallGeometrySegments} from '../../runtime/walls/wallGeometryRuntimeState.js';
import {resolveWallGeometrySource} from '../../foundry/foundryCompatibility.js';
import {getWallCritterConfiguration} from '../../config/wallBehaviourConfiguration.js';
import {createBlockingWallSegment,createVisionWallSegment,createWallLevelMetadata} from './sceneLifecycleWallSnapshots.js';

export function createWallSnapshotCounters() {
  return {wallDocumentCount:0,invalidGeometryCount:0,movementPassThroughCount:0,openDoorCount:0,
    policyIgnoredCount:0,invalidWallConfigurationCount:0,blockingSegmentCreationFailureCount:0,
    blockingSegmentCount:0,visionSegmentCount:0};
}

export function createWallSnapshotRecord(wallDocument,wallSnapshotConfiguration) {
  const snapshotDiagnostics=createWallSnapshotCounters();
  snapshotDiagnostics.wallDocumentCount=1;
  const record={movement:null,vision:null,navigation:null,counters:snapshotDiagnostics};
    const wallSource =
      resolveWallGeometrySource(
        wallDocument
      );

    if (!wallSource) {
      snapshotDiagnostics.invalidGeometryCount +=
        1;

      return record;
    }

    if (
      wallSource.isOpenDoor ===
        true
    ) {
      snapshotDiagnostics.openDoorCount +=
        1;
    }

    if (
      wallSource.blocksMovement !==
        true
    ) {
      snapshotDiagnostics.movementPassThroughCount +=
        1;
    }

    const wallLevelMetadata =
      createWallLevelMetadata(
        wallDocument
      );

    if (
      wallSource.blocksVision ===
        true
    ) {
      const visionSegment =
        createVisionWallSegment({
          wallSource,
          wallLevelMetadata
        });

      if (visionSegment) {
        record.vision = visionSegment;

        snapshotDiagnostics.visionSegmentCount +=
          1;
      }
    }

    let wallConfiguration;

    try {
      wallConfiguration =
        getWallCritterConfiguration(
          wallDocument,
          wallSnapshotConfiguration.wallPolicy
        );
    } catch (error) {
      void error;

      snapshotDiagnostics.invalidWallConfigurationCount +=
        1;

      return record;
    }

    if (
      wallConfiguration.blocking !==
        true
    ) {
      snapshotDiagnostics.policyIgnoredCount +=
        1;

      return record;
    }

    // Keep door geometry even while open; graph connections gate on its live
    // movement state instead of rebuilding doorway nodes on each toggle.
    let blockingSegment = null;
    if (wallSource.blocksMovement === true || wallSource.isDoor === true) {
      blockingSegment = createBlockingWallSegment({wallSource,wallConfiguration,wallLevelMetadata});
      if (blockingSegment) record.navigation = blockingSegment;
    }

    if (
      wallSource.blocksMovement !==
        true
    ) {
      return record;
    }

    if (blockingSegment) {
      record.movement = normaliseWallGeometrySegments([blockingSegment])[0];

      snapshotDiagnostics.blockingSegmentCount +=
        1;
    } else {
      snapshotDiagnostics.blockingSegmentCreationFailureCount +=
        1;
    }
  return record;
}
