// scripts/simulation/movement/movementWallSegments.js
// Purpose: Normalize movement walls while reusing immutable geometry and its shared collision index.
import {prepareImmutableWallSnapshot} from '../perception/preparedWallSnapshots.js';

const NORMALISED_WALL_SEGMENT_COLLECTION_CACHE =
  new WeakMap();

/**
 * Resolve wall segments from a context object.
 *
 * This accepts both the intended shape:
 *
 *     { wallSegments: [...] }
 *
 * and the wall-geometry owner shape:
 *
 *     { wallGeometry: { segments: [...] } }
 *
 * @param {object} context - Movement context.
 * @returns {unknown} Candidate wall segment collection.
 */
export function resolveContextWallSegments(
  context
) {
  if (
    Object.prototype.hasOwnProperty.call(
      context,
      "wallSegments"
    )
  ) {
    return context.wallSegments;
  }

  if (
    Object.prototype.hasOwnProperty.call(
      context,
      "wallGeometry"
    )
  ) {
    return context.wallGeometry;
  }

  return [];
}

/**
 * Normalise cached plain wall segments supplied by the caller.
 *
 * Invalid, pass-through, and non-blocking entries are skipped. This helper does
 * not read Foundry documents or canvas wall collections.
 *
 * @param {unknown} value - Candidate wall-segment collection.
 * @returns {readonly object[]} Frozen valid wall-segment array.
 */
export function normaliseWallSegmentCollection(
  value
) {
  const segmentCollection =
    extractWallSegmentArray(
      value
    );

  if (
    !Array.isArray(
      segmentCollection
    )
  ) {
    return Object.freeze(
      []
    );
  }

  const prepared=prepareImmutableWallSnapshot(segmentCollection,normaliseWallSegment,
    NORMALISED_WALL_SEGMENT_COLLECTION_CACHE);
  if(prepared)return prepared;

  const validSegments = [];

  for (
    const segment of
    segmentCollection
  ) {
    const validSegment =
      normaliseWallSegment(
        segment
      );

    if (validSegment) {
      validSegments.push(
        validSegment
      );
    }
  }

  const normalised =
    Object.freeze(
      validSegments
    );

  return normalised;
}

/**
 * Extract an array of wall segments from supported caller shapes.
 *
 * A bad value resolves to an empty array instead of throwing. Movement runs
 * inside the animation ticker, so a strict throw here can flood the console
 * once per critter per frame. Bad wall context should degrade to no wall
 * blocking, not break all behaviour updates.
 *
 * @param {unknown} value - Candidate wall segment input.
 * @returns {readonly object[]} Wall segment array or an empty array.
 */
function extractWallSegmentArray(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return [];
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return value;
  }

  if (
    typeof value !==
      "object"
  ) {
    return [];
  }

  const candidateCollections = [
    value.wallSegments,
    value.segments,
    value.blockingWallSegments,
    value.blockingSegments,
    value.walls,
    value.wallGeometry?.segments,
    value.wallGeometry?.blockingWallSegments,
    value.wallGeometry?.blockingSegments
  ];

  for (
    const candidateCollection of
    candidateCollections
  ) {
    if (
      Array.isArray(
        candidateCollection
      )
    ) {
      return candidateCollection;
    }
  }

  return [];
}

/**
 * Normalise one cached plain wall segment.
 *
 * Segments with blocksMovement explicitly false are ignored. Segments without a
 * blocksMovement field are accepted so the movement helper can also be tested
 * with minimal plain segment data.
 *
 * @param {unknown} value - Candidate wall segment.
 * @returns {Readonly<object>|null} Valid segment or null.
 */
function normaliseWallSegment(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    ) ||
    value.blocksMovement ===
      false
  ) {
    return null;
  }

  const coordinates =
    resolveSegmentCoordinates(
      value
    );

  if (!coordinates) {
    return null;
  }

  return Object.freeze({
    wallId:
      normaliseWallIdentifier(
        value.wallId ??
        value.id ??
        value.wall?.id ??
        value.wallSegment?.id
      ),

    x1:
      coordinates.x1,

    y1:
      coordinates.y1,

    x2:
      coordinates.x2,

    y2:
      coordinates.y2,

    wallFollowingAllowed:
      value.wallFollowingAllowed ===
      true
  });
}

/**
 * Resolve wall segment coordinates from every supported cached shape.
 *
 * This accepts the plain x1/y1/x2/y2 format used by the current runtime,
 * Foundry-style coordinate arrays, and common start/end or a/b point objects.
 *
 * @param {object} value - Candidate wall segment.
 * @returns {{x1:number,y1:number,x2:number,y2:number}|null} Coordinates or null.
 */
function resolveSegmentCoordinates(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  const arrayCoordinates =
    Array.isArray(
      value.c
    )
      ? value.c
      : Array.isArray(
          value.coordinates
        )
        ? value.coordinates
        : Array.isArray(
            value.coords
          )
          ? value.coords
          : null;

  const x1 =
    Number(
      value.x1 ??
      value.a?.x ??
      value.start?.x ??
      value.from?.x ??
      arrayCoordinates?.[0]
    );

  const y1 =
    Number(
      value.y1 ??
      value.a?.y ??
      value.start?.y ??
      value.from?.y ??
      arrayCoordinates?.[1]
    );

  const x2 =
    Number(
      value.x2 ??
      value.b?.x ??
      value.end?.x ??
      value.to?.x ??
      arrayCoordinates?.[2]
    );

  const y2 =
    Number(
      value.y2 ??
      value.b?.y ??
      value.end?.y ??
      value.to?.y ??
      arrayCoordinates?.[3]
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    ) ||
    (
      x1 ===
        x2 &&
      y1 ===
        y2
    )
  ) {
    return null;
  }

  return {
    x1,
    y1,
    x2,
    y2
  };
}

/**
 * Normalise a wall identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Normalised identifier or null.
 */
function normaliseWallIdentifier(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const normalisedValue =
    String(
      value
    ).trim();

  return normalisedValue.length > 0
    ? normalisedValue
    : null;
}
