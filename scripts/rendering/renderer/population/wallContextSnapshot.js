// scripts/rendering/renderer/population/wallContextSnapshot.js
// Purpose: Filter immutable wall snapshots for a population, rechecking only changed walls when possible.

import {
  createBaseCritterLevel,
  filterSegmentsForPopulationLevel
} from "../../../spatial/levelAwareness.js";
import {getWallSnapshotChanges,replaceWallSnapshotEntries} from '../../../spatial/wallSnapshotChanges.js';

/**
 * Build a population-specific wall context from runtime wall geometry.
 *
 * This helper is intentionally pure. It accepts plain cached wall geometry and
 * a resolved population level, then returns the filtered collections that
 * behaviour code should consume. It does not inspect Foundry documents, resolve
 * providers or mutate runtime state.
 *
 * Behaviour should consume the filtered `wallSegments` and
 * `visionWallSegments` collections. Debug/API code may inspect the unfiltered
 * and ignored collections.
 *
 * @param {object} [options={}] - Snapshot options.
 * @param {object|null} [options.wallGeometry=null] - Runtime wall geometry.
 * @param {readonly object[]|null} [options.wallSegments=null] - Movement walls.
 * @param {readonly object[]|null} [options.visionWallSegments=null] - Vision walls.
 * @param {object|null} [options.populationLevel=null] - Population level.
 * @param {number} [options.levelTolerance=0] - Elevation overlap tolerance.
 * @param {number|null} [options.levelRevision=null] - Level-awareness revision.
 * @param {number|null} [options.wallGeometryRevision=null] - Wall revision.
 * @returns {Readonly<object>} Population-specific wall context.
 */
export function createPopulationWallContextSnapshot(
  options = {}
) {
  const wallGeometry =
    isPlainObject(
      options.wallGeometry
    )
      ? options.wallGeometry
      : {};

  const populationLevel =
    isPlainObject(
      options.populationLevel
    )
      ? options.populationLevel
      : createBaseCritterLevel();

  const levelTolerance =
    normaliseNonNegativeNumber(
      options.levelTolerance,
      0
    );

  const previous=options.previousSnapshot,changeSet=wallGeometry.changeSet;
  if(previous && changeSet && previous.wallGeometryRevision===changeSet.previousRevision &&
      previous.populationLevel===populationLevel && previous.levelTolerance===levelTolerance) {
    const patchFilter=(eligible,ignored,oldKey,newKey,allSegments,previousAll)=>{
      const knownChanges=getWallSnapshotChanges(allSegments,previousAll);
      if(knownChanges) {
        const eligibleChanges=new Map(),ignoredChanges=new Map();let switched=false;
        for(const {previous:old,next} of knownChanges) {
          const id=next?.wallId ?? old?.wallId;
          if(!id) {switched=true;break;}
          const before=filterSegmentsForPopulationLevel({segments:old?[old]:[],populationLevel,tolerance:levelTolerance});
          const after=filterSegmentsForPopulationLevel({segments:next?[next]:[],populationLevel,tolerance:levelTolerance});
          // Changing level membership inserts into the middle of a filtered
          // list. Retain the full ordering path for that uncommon transition.
          if(old && next && Boolean(before.eligibleSegments.length)!==Boolean(after.eligibleSegments.length)) {
            switched=true;break;
          }
          eligibleChanges.set(id,after.eligibleSegments[0] ?? null);
          ignoredChanges.set(id,after.ignoredSegments[0] ?? null);
        }
        if(!switched)return {
          eligible:replaceWallSnapshotEntries(eligible,eligibleChanges),
          ignored:replaceWallSnapshotEntries(ignored,ignoredChanges,entry=>entry.segment.wallId)
        };
      }
      const eligibleById=new Map(eligible.map(entry=>[entry.wallId,entry]));
      const ignoredById=new Map(ignored.map(entry=>[entry.segment.wallId,entry]));
      for(const change of changeSet.changes) {
        const next=change[newKey],id=next?.wallId ?? change[oldKey]?.wallId;
        if(!id)continue;
        const filtered=filterSegmentsForPopulationLevel({segments:next?[next]:[],populationLevel,tolerance:levelTolerance});
        eligibleById.delete(id);ignoredById.delete(id);
        if(filtered.eligibleSegments.length)eligibleById.set(id,filtered.eligibleSegments[0]);
        if(filtered.ignoredSegments.length)ignoredById.set(id,filtered.ignoredSegments[0]);
      }
      const nextEligible=[],nextIgnored=[];
      for(const segment of allSegments) {
        const eligibleEntry=eligibleById.get(segment.wallId),ignoredEntry=ignoredById.get(segment.wallId);
        if(eligibleEntry)nextEligible.push(eligibleEntry);
        else if(ignoredEntry)nextIgnored.push(ignoredEntry);
      }
      return {eligible:Object.freeze(nextEligible),ignored:Object.freeze(nextIgnored)};
    };
    const movement=patchFilter(previous.wallSegments,previous.ignoredWallSegmentsByLevel,'previous','next',wallGeometry.segments,previous.allWallSegments);
    const vision=patchFilter(previous.visionWallSegments,previous.ignoredVisionWallSegmentsByLevel,'previousVision','nextVision',wallGeometry.visionWallSegments,previous.allVisionWallSegments);
    return Object.freeze({...previous,wallSegments:movement.eligible,visionWallSegments:vision.eligible,
      threatOcclusionWallSegments:vision.eligible,levelEligibleWallSegments:movement.eligible,
      levelEligibleVisionWallSegments:vision.eligible,ignoredWallSegmentsByLevel:movement.ignored,
      ignoredVisionWallSegmentsByLevel:vision.ignored,allWallSegments:wallGeometry.segments,
      allVisionWallSegments:wallGeometry.visionWallSegments,wallGeometryRevision:wallGeometry.revision,
      levelRevision:normaliseNullableNonNegativeInteger(options.levelRevision)});
  }

  const allWallSegments =
    normaliseSegmentArray(
      options.wallSegments ??
      wallGeometry.segments ??
      wallGeometry.wallSegments ??
      wallGeometry.blockingWallSegments ??
      wallGeometry.blockingSegments
    );

  const allVisionWallSegments =
    normaliseSegmentArray(
      options.visionWallSegments ??
      wallGeometry.visionWallSegments ??
      wallGeometry.threatOcclusionWallSegments ??
      wallGeometry.sightWallSegments ??
      wallGeometry.occlusionWallSegments
    );

  const wallFilter =
    filterSegmentsForPopulationLevel({
      segments:
        allWallSegments,
      populationLevel,
      tolerance:
        levelTolerance
    });

  const visionFilter =
    filterSegmentsForPopulationLevel({
      segments:
        allVisionWallSegments,
      populationLevel,
      tolerance:
        levelTolerance
    });

  return Object.freeze({
    wallSegments:
      wallFilter.eligibleSegments,

    visionWallSegments:
      visionFilter.eligibleSegments,

    threatOcclusionWallSegments:
      visionFilter.eligibleSegments,

    allWallSegments,

    allVisionWallSegments,

    levelEligibleWallSegments:
      wallFilter.eligibleSegments,

    levelEligibleVisionWallSegments:
      visionFilter.eligibleSegments,

    ignoredWallSegmentsByLevel:
      wallFilter.ignoredSegments,

    ignoredVisionWallSegmentsByLevel:
      visionFilter.ignoredSegments,

    wallGeometryRevision:
      normaliseNullableNonNegativeInteger(
        options.wallGeometryRevision ??
        wallGeometry.revision
      ),

    levelRevision:
      normaliseNullableNonNegativeInteger(
        options.levelRevision
      ),

    populationLevel,

    levelTolerance
  });
}

/**
 * Normalise a candidate segment collection.
 *
 * @param {unknown} value - Candidate segment array.
 * @returns {readonly object[]} Frozen segment array.
 */
function normaliseSegmentArray(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      []
    );
  }

  return Object.freeze(
    value.filter(
      isPlainObject
    )
  );
}

/** @param {unknown} value - Candidate object. */
function isPlainObject(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  );
}

/**
 * Normalise a non-negative finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback number.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
  numericValue >=
    0
    ? numericValue
    : fallback;
}

/**
 * Normalise an optional non-negative integer.
 *
 * @param {unknown} value - Candidate revision.
 * @returns {number|null} Non-negative integer or null.
 */
function normaliseNullableNonNegativeInteger(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
  numericValue >=
    0
    ? numericValue
    : null;
}
