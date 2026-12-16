// scripts/simulation/perception/WallOcclusionService.js
// Purpose: Answer wall sight queries using cached immutable geometry and fresh mutable inputs.
import {lineSegmentsIntersect, OCCLUSION_EPSILON} from "./wallSightGeometry.js";

import {selectWallSegmentCandidates, WALL_SEGMENT_INDEX_MINIMUM_SEGMENTS} from "../../spatial/wallSegmentCandidates.js";
import {prepareImmutableWallSnapshot} from "./preparedWallSnapshots.js";

/**
 * Generic cached wall line-of-sight service.
 *
 * It accepts transitional wall shapes, normalises each immutable collection
 * once, selects nearby walls, rejects non-overlapping wall AABBs, then performs
 * exact segment tests. Mutable inputs are normalized afresh.
 */
export class WallOcclusionService {
  constructor() {
    this.normalisedCollections =
      new WeakMap();

    this.queryCount =
      0;

    this.candidateCount =
      0;

    this.preciseTestCount =
      0;

    Object.seal(
      this
    );
  }

  /**
   * Determine whether any eligible wall blocks a line segment.
   *
   * @param {object} options - Query options.
   * @returns {boolean} True when blocked.
   */
  isLineBlocked(
    options = {}
  ) {
    const startX =
      Number(
        options.startX ??
        options.start?.x
      );

    const startY =
      Number(
        options.startY ??
        options.start?.y
      );

    const endX =
      Number(
        options.endX ??
        options.end?.x
      );

    const endY =
      Number(
        options.endY ??
        options.end?.y
      );

    if (
      !Number.isFinite(
        startX
      ) ||
      !Number.isFinite(
        startY
      ) ||
      !Number.isFinite(
        endX
      ) ||
      !Number.isFinite(
        endY
      )
    ) {
      return false;
    }

    const wallSegments =
      this.normaliseSegments(
        options.wallSegments
      );

    if (
      wallSegments.length ===
        0
    ) {
      return false;
    }

    this.queryCount +=
      1;

    const queryMinX =
      Math.min(
        startX,
        endX
      );

    const queryMinY =
      Math.min(
        startY,
        endY
      );

    const queryMaxX =
      Math.max(
        startX,
        endX
      );

    const queryMaxY =
      Math.max(
        startY,
        endY
      );

    const candidates = wallSegments.length >= WALL_SEGMENT_INDEX_MINIMUM_SEGMENTS && this.normalisedCollections.has(wallSegments)
      ? selectWallSegmentCandidates(wallSegments, startX, startY, endX, endY)
      : wallSegments;
    for (const wallSegment of candidates) {
      this.candidateCount +=
        1;

      if (
        wallSegment.maxX <
          queryMinX -
            OCCLUSION_EPSILON ||
        wallSegment.minX >
          queryMaxX +
            OCCLUSION_EPSILON ||
        wallSegment.maxY <
          queryMinY -
            OCCLUSION_EPSILON ||
        wallSegment.minY >
          queryMaxY +
            OCCLUSION_EPSILON
      ) {
        continue;
      }

      this.preciseTestCount +=
        1;

      if (
        lineSegmentsIntersect({
          ax:
            startX,
          ay:
            startY,
          bx:
            endX,
          by:
            endY,
          cx:
            wallSegment.x1,
          cy:
            wallSegment.y1,
          dx:
            wallSegment.x2,
          dy:
            wallSegment.y2
        })
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Normalise and cache one wall collection.
   *
   * @param {unknown} value - Candidate wall collection.
   * @returns {readonly object[]} Normalised wall segments.
   */
  normaliseSegments(
    value
  ) {
    const collection =
      extractWallCollection(
        value
      );

    if (
      !Array.isArray(
        collection
      ) ||
      collection.length ===
        0
    ) {
      return EMPTY_SEGMENTS;
    }

    const cached = this.normalisedCollections.get(collection);
    if (cached) return cached;
    const prepared = prepareImmutableWallSnapshot(
      collection, normaliseOcclusionSegment, this.normalisedCollections
    );
    if (prepared) return prepared;

    const segments =
      [];

    for (
      const candidate of
      collection
    ) {
      const segment =
        normaliseOcclusionSegment(
          candidate
        );

      if (segment) {
        segments.push(
          segment
        );
      }
    }

    const frozen =
      Object.freeze(
        segments
      );

    return frozen;
  }

  // candidateCount counts wall visits after index selection, not tree nodes.
  getDiagnostics() {
    return Object.freeze({
      queryCount:
        this.queryCount,
      candidateCount:
        this.candidateCount,
      preciseTestCount:
        this.preciseTestCount
    });
  }
}

const EMPTY_SEGMENTS =
  Object.freeze([]);

const DEFAULT_WALL_OCCLUSION_SERVICE =
  new WallOcclusionService();

/**
 * Compatibility helper for callers without a population service.
 *
 * @param {object} options - Query options.
 * @returns {boolean} True when blocked.
 */
export function isLineBlockedByWallSegments(
  options = {}
) {
  return DEFAULT_WALL_OCCLUSION_SERVICE.isLineBlocked(
    options
  );
}

function extractWallCollection(
  value
) {
  if (
    Array.isArray(
      value
    )
  ) {
    return value;
  }

  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return EMPTY_SEGMENTS;
  }

  for (
    const candidate of
    [
      value.visionWallSegments,
      value.threatOcclusionWallSegments,
      value.wallSegments,
      value.segments,
      value.walls?.vision,
      value.walls?.threatOcclusion,
      value.walls?.movement
    ]
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return EMPTY_SEGMENTS;
}

function normaliseOcclusionSegment(
  segment
) {
  if (
    !isOcclusionCandidate(
      segment
    )
  ) {
    return null;
  }

  const coordinates =
    resolveSegmentCoordinates(
      segment
    );

  if (!coordinates) {
    return null;
  }

  return Object.freeze({
    x1:
      coordinates.x1,
    y1:
      coordinates.y1,
    x2:
      coordinates.x2,
    y2:
      coordinates.y2,
    minX:
      resolveFiniteBoundary(
        segment?.minX,
        Math.min(
          coordinates.x1,
          coordinates.x2
        )
      ),
    minY:
      resolveFiniteBoundary(
        segment?.minY,
        Math.min(
          coordinates.y1,
          coordinates.y2
        )
      ),
    maxX:
      resolveFiniteBoundary(
        segment?.maxX,
        Math.max(
          coordinates.x1,
          coordinates.x2
        )
      ),
    maxY:
      resolveFiniteBoundary(
        segment?.maxY,
        Math.max(
          coordinates.y1,
          coordinates.y2
        )
      )
  });
}

function isOcclusionCandidate(
  segment
) {
  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return false;
  }

  if (
    Array.isArray(
      segment
    )
  ) {
    return true;
  }

  if (
    segment.blocking ===
      false ||
    segment.blocksLight ===
      false ||
    segment.blocksSight ===
      false ||
    segment.blocksVision ===
      false ||
    segment.sight ===
      0 ||
    segment.document?.sight ===
      0 ||
    segment.open ===
      true ||
    segment.doorOpen ===
      true ||
    segment.isOpen ===
      true ||
    segment.isOpenDoor ===
      true ||
    segment.document?.open ===
      true ||
    segment.document?.doorOpen ===
      true
  ) {
    return false;
  }

  const explicitlyBlocksPerception =
    segment.blocksLight ===
      true ||
    segment.blocksSight ===
      true ||
    segment.blocksVision ===
      true ||
    Number(
      segment.sight ??
      segment.document?.sight
    ) >
      0;

  if (
    !explicitlyBlocksPerception &&
    segment.blocksMovement ===
      false
  ) {
    return false;
  }

  return true;
}

function resolveSegmentCoordinates(
  segment
) {
  let x1;
  let y1;
  let x2;
  let y2;

  const arrayCoordinates =
    Array.isArray(
      segment
    )
      ? segment
      : Array.isArray(
          segment.c
        )
        ? segment.c
        : Array.isArray(
            segment.document?.c
          )
          ? segment.document.c
          : Array.isArray(
              segment.object?.document?.c
            )
            ? segment.object.document.c
            : Array.isArray(
                segment.coords
              )
              ? segment.coords
              : Array.isArray(
                  segment.coordinates
                )
                ? segment.coordinates
                : null;

  if (arrayCoordinates) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      arrayCoordinates;
  } else {
    x1 =
      segment.x1 ??
      segment.startX ??
      segment.a?.x ??
      segment.start?.x ??
      segment.from?.x ??
      segment.p1?.x;

    y1 =
      segment.y1 ??
      segment.startY ??
      segment.a?.y ??
      segment.start?.y ??
      segment.from?.y ??
      segment.p1?.y;

    x2 =
      segment.x2 ??
      segment.endX ??
      segment.b?.x ??
      segment.end?.x ??
      segment.to?.x ??
      segment.p2?.x;

    y2 =
      segment.y2 ??
      segment.endY ??
      segment.b?.y ??
      segment.end?.y ??
      segment.to?.y ??
      segment.p2?.y;
  }

  const numericX1 =
    Number(
      x1
    );

  const numericY1 =
    Number(
      y1
    );

  const numericX2 =
    Number(
      x2
    );

  const numericY2 =
    Number(
      y2
    );

  if (
    !Number.isFinite(
      numericX1
    ) ||
    !Number.isFinite(
      numericY1
    ) ||
    !Number.isFinite(
      numericX2
    ) ||
    !Number.isFinite(
      numericY2
    ) ||
    (
      Math.abs(
        numericX2 -
          numericX1
      ) <=
        OCCLUSION_EPSILON &&
      Math.abs(
        numericY2 -
          numericY1
      ) <=
        OCCLUSION_EPSILON
    )
  ) {
    return null;
  }

  return {
    x1:
      numericX1,
    y1:
      numericY1,
    x2:
      numericX2,
    y2:
      numericY2
  };
}

function resolveFiniteBoundary(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}
