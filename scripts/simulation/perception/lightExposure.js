// scripts/simulation/perception/lightExposure.js
// Purpose: Measure light exposure without choosing behaviour. Preserve existing exposure falloff, source adapters, and occlusion semantics.
import {lineSegmentsIntersect} from "./wallSightGeometry.js";

import {selectWallSegmentCandidates} from "../../spatial/wallSegmentCandidates.js";
import {prepareImmutableWallSnapshot} from "./preparedWallSnapshots.js";
const lightWallSnapshots = new WeakMap();
import {clamp, normaliseNonNegativeNumber} from "./lightPerceptionValues.js";
import {collectLightCandidates, buildLightTargetSnapshot, resolveLightPerceptionSnapshot} from "./lightPerceptionSnapshots.js";
import {createPerceivedLightSnapshotCacheKey, isLightSourceCompatibleWithPerceivedLevel, resolvePerceivedLevelContext} from './lightSourceDetection.js';
export function calculateLightExposure({
  critter,
  updateContext,
  radiusPx,
  comfortRadiusPx
}) {
  const lightTargets =
    resolveExposureLightTargets(
      updateContext,
      critter
    );

  const wallSegments =
    resolveLightOcclusionWallSegments(
      updateContext
    );

  let lightCount =
    0;

  let visibleLightCount =
    0;

  let blockedLightCount =
    0;

  let totalWeight =
    0;

  let weightedX =
    0;

  let weightedY =
    0;

  let bestScore =
    0;

  let nearestLightId =
    null;

  let nearestLightDistancePx =
    null;

  for (
    const lightTarget of
    lightTargets
  ) {
    lightCount +=
      1;

    if (
      isLightTargetBlockedByWalls({
        critter,
        lightTarget,
        wallSegments
      })
    ) {
      blockedLightCount +=
        1;

      continue;
    }

    visibleLightCount +=
      1;

    const distancePx =
      Math.hypot(
        lightTarget.x -
          critter.x,
        lightTarget.y -
          critter.y
      );

    if (
      nearestLightDistancePx ===
        null ||
      distancePx <
        nearestLightDistancePx
    ) {
      nearestLightDistancePx =
        distancePx;

      nearestLightId =
        lightTarget.id;
    }

    const effectiveRadiusPx =
      resolveLightInfluenceRadius(
        lightTarget,
        radiusPx
      );

    if (
      effectiveRadiusPx <=
        0 ||
      distancePx >
        effectiveRadiusPx
    ) {
      continue;
    }

    const score =
      calculateLightLevel({
        distancePx,
        lightTarget,
        effectiveRadiusPx,
        comfortRadiusPx
      });

    if (
      score <=
        0
    ) {
      continue;
    }

    const weight =
      score *
      Math.max(
        normaliseNonNegativeNumber(
          lightTarget.intensity,
          1
        ),
        0.25
      );

    totalWeight +=
      weight;

    weightedX +=
      lightTarget.x *
      weight;

    weightedY +=
      lightTarget.y *
      weight;

    bestScore =
      Math.max(
        bestScore,
        score
      );
  }

  return Object.freeze({
    active:
      totalWeight >
      0,

    lightCount,

    visibleLightCount,

    blockedLightCount,

    nearestLightId,

    nearestLightDistancePx,

    weightedX:
      totalWeight >
        0
        ? weightedX /
          totalWeight
        : null,

    weightedY:
      totalWeight >
        0
        ? weightedY /
          totalWeight
        : null,

    score:
      clamp(
        bestScore,
        0,
        1,
        0
      )
  });
}

function resolveLightInfluenceRadius(
  lightTarget,
  maxRadiusPx
) {
  const sourceRadiusPx =
    normaliseNonNegativeNumber(
      lightTarget.radiusPx,
      0
    );

  if (
    sourceRadiusPx <=
      0
  ) {
    return 0;
  }

  const configuredRadiusPx =
    normaliseNonNegativeNumber(
      maxRadiusPx,
      0
    );

  if (
    configuredRadiusPx <=
      0
  ) {
    return sourceRadiusPx;
  }

  return Math.min(
    sourceRadiusPx,
    configuredRadiusPx
  );
}

function calculateLightLevel({
  distancePx,
  lightTarget,
  effectiveRadiusPx,
  comfortRadiusPx
}) {
  const radiusPx =
    normaliseNonNegativeNumber(
      effectiveRadiusPx,
      0
    );

  if (
    radiusPx <=
      0 ||
    distancePx >
      radiusPx
  ) {
    return 0;
  }

  const brightRadiusPx =
    normaliseNonNegativeNumber(
      lightTarget.brightRadiusPx,
      0
    );

  const fullStrengthRadiusPx =
    Math.min(
      radiusPx,
      brightRadiusPx >
        0
        ? brightRadiusPx
        : normaliseNonNegativeNumber(
            comfortRadiusPx,
            0
          )
    );

  if (
    distancePx <=
      fullStrengthRadiusPx
  ) {
    return 1;
  }

  return clamp(
    (
      radiusPx -
      distancePx
    ) /
      Math.max(
        radiusPx -
          fullStrengthRadiusPx,
        1
      ),
    0,
    1,
    0
  );
}

export function resolveExposureLightTargets(updateContext, critter = null) {
  const level = resolvePerceivedLevelContext(critter, updateContext);
  return resolveLightPerceptionSnapshot({context: updateContext, cacheKey: 'exposure:'+createPerceivedLightSnapshotCacheKey(level),
    useFrameIdentity: true,
    build: () => buildLightTargetSnapshot({
      candidates: collectLightCandidates(resolveLightCandidateCollections(updateContext).map(value => ({value})),
        {isPotentialSource: isPotentialLightSource, includeNestedSources: false, acceptUnclassified: true}),
      normaliseTarget: (source, index) => normaliseLightTarget(source, index, level)
    }).targets});
}



function resolveLightCandidateCollections(
  updateContext
) {
  if (
    Array.isArray(
      updateContext?.frame?.lightSources
    )
  ) {
    return [
      updateContext.frame.lightSources
    ];
  }

  if (
    Array.isArray(
      updateContext?.lightSources
    )
  ) {
    return [
      updateContext.lightSources
    ];
  }

  return [
    updateContext?.environment?.lightSources,
    updateContext?.environment?.lights,
    typeof updateContext?.environment?.getLightSources ===
      "function"
      ? updateContext.environment.getLightSources()
      : null,
    updateContext?.population?.lightSources,
    updateContext?.population?.lights,
    updateContext?.population?.environment?.lightSources,
    typeof updateContext?.population?.environment?.getLightSources ===
      "function"
      ? updateContext.population.environment.getLightSources()
      : null,
    updateContext?.runtime?.lightSources,
    updateContext?.runtime?.lights,
    updateContext?.runtime?.lighting?.sources,
    updateContext?.runtime?.canvas?.effects?.lightSources,
    updateContext?.runtime?.canvas?.lighting?.sources,
    updateContext?.runtime?.canvas?.tokens?.placeables,
    updateContext?.runtime?.canvas?.tokens?.objects?.children,
    updateContext?.runtime?.canvas?.scene?.tokens,
    updateContext?.canvas?.effects?.lightSources,
    updateContext?.canvas?.lighting?.sources,
    updateContext?.canvas?.lighting?.placeables,
    updateContext?.canvas?.lights?.placeables,
    updateContext?.canvas?.tokens?.placeables,
    updateContext?.canvas?.tokens?.objects?.children,
    updateContext?.canvas?.scene?.tokens,
    updateContext?.canvas?.scene?.lights,
    globalThis.canvas?.effects?.lightSources,
    globalThis.canvas?.lighting?.sources,
    globalThis.canvas?.lighting?.placeables,
    globalThis.canvas?.lights?.placeables,
    globalThis.canvas?.tokens?.placeables,
    globalThis.canvas?.tokens?.objects?.children,
    globalThis.canvas?.scene?.tokens,
    globalThis.canvas?.scene?.lights
  ];
}



function normaliseLightTarget(
  source,
  index,
  level
) {
  if (
    !source ||
    typeof source !==
      "object" ||
    isLightSourceDisabled(source) ||
    !isLightSourceCompatibleWithPerceivedLevel(source, level)
  ) {
    return null;
  }

  const point =
    resolveLightPoint(
      source
    );

  if (!point) {
    return null;
  }

  const radii =
    resolveLightRadii(
      source
    );

  if (
    radii.radiusPx <=
      0
  ) {
    return null;
  }

  return Object.freeze({
    id:
      normaliseLightIdentifier(
        source.id ??
          source.sourceId ??
          source.document?.id ??
          source.documentId ??
          source.name,
        `light-${index}`
      ),

    x:
      point.x,

    y:
      point.y,

    radiusPx:
      radii.radiusPx,

    brightRadiusPx:
      radii.brightRadiusPx,

    dimRadiusPx:
      radii.dimRadiusPx,

    intensity:
      resolveLightIntensity(
        source
      )
  });
}

function isPotentialLightSource(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    (
      Number.isFinite(
        Number(
          value.x
        )
      ) ||
      Number.isFinite(
        Number(
          value.center?.x
        )
      ) ||
      Number.isFinite(
        Number(
          value.object?.center?.x
        )
      ) ||
      Number.isFinite(
        Number(
          value.document?.x
        )
      )
    )
  );
}

function isLightSourceDisabled(
  source
) {
  return Boolean(
    source.disabled ===
      true ||
    source.active ===
      false ||
    source.emitsLight ===
      false ||
    source.document?.emitsLight ===
      false ||
    source.object?.document?.emitsLight ===
      false ||
    source.hidden ===
      true ||
    source.visible ===
      false ||
    source.object?.visible ===
      false ||
    source.document?.hidden ===
      true ||
    source.document?.disabled ===
      true ||
    source.document?.active ===
      false ||
    source.document?.object?.visible ===
      false ||
    isDarknessSource(
      source
    ) ||
    !hasPositiveLightEmission(
      source
    )
  );
}

function isDarknessSource(
  source
) {
  const typeValues = [
    source.type,
    source.sourceType,
    source.kind,
    source.constructor?.name,
    source.data?.type,
    source.config?.type,
    source.light?.type,
    source.document?.type,
    source.document?.sourceType,
    source.document?.constructor?.name,
    source.document?.light?.type,
    source.document?.config?.type,
    source.object?.document?.type,
    source.object?.document?.constructor?.name,
    source.object?.document?.light?.type,
    source.object?.document?.config?.type
  ];

  if (
    source.darkness ===
      true ||
    source.emitsDarkness ===
      true ||
    source.document?.darkness ===
      true ||
    source.document?.light?.darkness ===
      true ||
    source.document?.light?.emitsDarkness ===
      true ||
    source.document?.emitsDarkness ===
      true ||
    source.object?.document?.darkness ===
      true ||
    source.object?.document?.light?.darkness ===
      true ||
    hasTrueDataFlag(
      source,
      "isDarkness"
    ) ||
    hasTrueDataFlag(
      source.document,
      "isDarkness"
    ) ||
    hasTrueDataFlag(
      source.document?.light,
      "isDarkness"
    )
  ) {
    return true;
  }

  for (
    const value of
    typeValues
  ) {
    if (
      typeof value ===
        "string" &&
      value.toLowerCase().includes(
        "dark"
      )
    ) {
      return true;
    }
  }

  const luminosity =
    resolveFirstFiniteNumber(
      source.luminosity,
    source.config?.luminosity,
    source.light?.luminosity,
    source.data?.luminosity,
    source.document?.luminosity,
    source.document?.light?.luminosity,
    source.document?._source?.light?.luminosity,
    source.document?.config?.luminosity,
    source.object?.document?.light?.luminosity,
    source.object?.document?.config?.luminosity
  );

  return luminosity !==
    null &&
    luminosity <
      0;
}

function hasTrueDataFlag(
  value,
  propertyName
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return false;
  }

  for (
    let owner =
      value;
    owner;
    owner =
      Object.getPrototypeOf(
        owner
      )
  ) {
    const descriptor =
      Object.getOwnPropertyDescriptor(
        owner,
        propertyName
      );

    if (!descriptor) {
      continue;
    }

    return "value" in
      descriptor &&
      descriptor.value ===
        true;
  }

  return false;
}

function hasPositiveLightEmission(
  source
) {
  const radii =
    resolveLightRadii(
      source
    );

  if (
    radii.radiusPx <=
      0
  ) {
    return false;
  }

  const luminosity =
    resolveFirstFiniteNumber(
      source.luminosity,
    source.config?.luminosity,
    source.light?.luminosity,
    source.data?.luminosity,
    source.document?.luminosity,
    source.document?.light?.luminosity,
    source.document?._source?.light?.luminosity,
    source.document?.config?.luminosity,
    source.object?.document?.light?.luminosity,
    source.object?.document?.config?.luminosity
  );

  return luminosity ===
    null ||
    luminosity >
      0;
}

function resolveLightPoint(
  source
) {
  const candidates = [
    source,
    source.center,
    source.position,
    source.object,
    source.object?.center,
    source.object?.position,
    source.document,
    source.document?.center,
    source.document?.object,
    source.document?.object?.center,
    source.data,
    source.config,
    source.document?.config,
    source.document?._source
  ];

  for (
    const candidate of
    candidates
  ) {
    const point =
      normalisePointLike(
        candidate
      );

    if (point) {
      return point;
    }
  }

  return null;
}

function normalisePointLike(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  const x =
    Number(
      value.x ??
        value.centerX
    );

  const y =
    Number(
      value.y ??
        value.centerY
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

  return {
    x,
    y
  };
}

function resolveLightRadii(
  source
) {
  const directRadiusPx =
    resolveLargestNonNegativeNumber(
      source.radiusPx,
      source.radius,
      source.shape?.radius,
      source.config?.radiusPx,
      source.config?.radius,
      source.light?.radiusPx,
      scaleLightDistanceToPixels(
        source.light?.radius,
        source
      ),
      source.data?.radiusPx,
      source.data?.radius,
      source.document?.radiusPx,
      source.document?.radius,
      source.document?.light?.radiusPx,
      scaleLightDistanceToPixels(
        source.document?.light?.radius,
        source
      ),
      source.document?._source?.light?.radiusPx,
      scaleLightDistanceToPixels(
        source.document?._source?.light?.radius,
        source
      ),
      source.document?.config?.radiusPx,
      source.document?.config?.radius,
      source.object?.document?.radiusPx,
      source.object?.document?.radius,
      source.object?.document?.light?.radiusPx,
      scaleLightDistanceToPixels(
        source.object?.document?.light?.radius,
        source
      ),
      source.object?.document?.config?.radiusPx,
      source.object?.document?.config?.radius
    );

  const brightRadiusPx =
    resolveLargestNonNegativeNumber(
      source.bright,
      source.config?.bright,
      scaleLightDistanceToPixels(
        source.light?.bright,
        source
      ),
      source.data?.bright,
      source.document?.bright,
      scaleLightDistanceToPixels(
        source.document?.light?.bright,
        source
      ),
      scaleLightDistanceToPixels(
        source.document?._source?.light?.bright,
        source
      ),
      source.document?.config?.bright,
      scaleLightDistanceToPixels(
        source.object?.document?.light?.bright,
        source
      ),
      source.object?.document?.bright,
      source.object?.document?.config?.bright
    ) ??
    0;

  const dimRadiusPx =
    resolveLargestNonNegativeNumber(
      source.dim,
      source.config?.dim,
      scaleLightDistanceToPixels(
        source.light?.dim,
        source
      ),
      source.data?.dim,
      source.document?.dim,
      scaleLightDistanceToPixels(
        source.document?.light?.dim,
        source
      ),
      scaleLightDistanceToPixels(
        source.document?._source?.light?.dim,
        source
      ),
      source.document?.config?.dim,
      scaleLightDistanceToPixels(
        source.object?.document?.light?.dim,
        source
      ),
      source.object?.document?.dim,
      source.object?.document?.config?.dim
    ) ??
    0;

  const radiusPx =
    Math.max(
      directRadiusPx ??
        0,
      brightRadiusPx,
      dimRadiusPx
    );

  if (
    radiusPx <=
      0
  ) {
    return Object.freeze({
      radiusPx:
        0,

      brightRadiusPx:
        0,

      dimRadiusPx:
        0
    });
  }

  const clampedBrightRadiusPx =
    Math.min(
      brightRadiusPx,
      radiusPx
    );

  return Object.freeze({
    radiusPx,

    brightRadiusPx:
      clampedBrightRadiusPx,

    dimRadiusPx:
      Math.min(
        Math.max(
          dimRadiusPx,
          clampedBrightRadiusPx
        ),
        radiusPx
      )
  });
}

function scaleLightDistanceToPixels(
  value,
  source
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    return null;
  }

  return numericValue *
    resolveLightDistancePixelScale(
      source
    );
}

function resolveLightDistancePixelScale(
  source
) {
  const canvas =
    source?.canvas ??
    source?.object?.canvas ??
    globalThis.canvas ??
    null;

  const gridSizePx =
    resolveFirstPositiveNumber(
      canvas?.grid?.size,
      canvas?.dimensions?.size,
      canvas?.scene?.grid?.size,
      canvas?.scene?._source?.grid?.size,
      globalThis.canvas?.grid?.size,
      globalThis.canvas?.dimensions?.size,
      globalThis.canvas?.scene?.grid?.size,
      globalThis.canvas?.scene?._source?.grid?.size
    );

  const gridDistance =
    resolveFirstPositiveNumber(
      canvas?.dimensions?.distance,
      canvas?.scene?.grid?.distance,
      canvas?.scene?._source?.grid?.distance,
      globalThis.canvas?.dimensions?.distance,
      globalThis.canvas?.scene?.grid?.distance,
      globalThis.canvas?.scene?._source?.grid?.distance
    );

  if (
    gridSizePx ===
      null ||
    gridDistance ===
      null
  ) {
    return 1;
  }

  return gridSizePx /
    gridDistance;
}

function resolveLargestNonNegativeNumber(
  ...candidates
) {
  let largest =
    null;

  for (
    const candidate of
    candidates
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      ) &&
      value >=
        0
    ) {
      largest =
        largest ===
          null
          ? value
          : Math.max(
              largest,
              value
            );
    }
  }

  return largest;
}

function resolveFirstPositiveNumber(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      ) &&
      value >
        0
    ) {
      return value;
    }
  }

  return null;
}

function resolveLightIntensity(
  source
) {
  const candidates = [
    source.intensity,
    source.alpha,
    source.brightness,
    source.config?.intensity,
    source.config?.alpha,
    source.document?.intensity,
    source.document?.alpha,
    source.document?.config?.intensity,
    source.document?.config?.alpha
  ];

  for (
    const candidate of
    candidates
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      ) &&
      value >=
        0
    ) {
      return value;
    }
  }

  return 1;
}

function resolveFirstFiniteNumber(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      )
    ) {
      return value;
    }
  }

  return null;
}

function isLightTargetBlockedByWalls({
  critter,
  lightTarget,
  wallSegments
}) {
  if (
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length ===
      0
  ) {
    return false;
  }

  const prepared = prepareImmutableWallSnapshot(wallSegments, normaliseLightOcclusionWallSegment, lightWallSnapshots);
  const candidates = prepared
    ? selectWallSegmentCandidates(prepared, critter.x, critter.y, lightTarget.x, lightTarget.y)
    : wallSegments;
  for (const wallSegment of candidates) {
    const segment = prepared ? wallSegment : normaliseLightOcclusionWallSegment(wallSegment);

    if (
      segment &&
      lineSegmentsIntersect({
        ax:
          critter.x,
        ay:
          critter.y,
        bx:
          lightTarget.x,
        by:
          lightTarget.y,
        cx:
          segment.x1,
        cy:
          segment.y1,
        dx:
          segment.x2,
        dy:
          segment.y2
      })
    ) {
      return true;
    }
  }

  return false;
}

function resolveLightOcclusionWallSegments(
  updateContext
) {
  const candidates = [
    updateContext.lightOcclusionWallSegments,
    updateContext.visionWallSegments,
    updateContext.threatOcclusionWallSegments,
    updateContext.frame?.lightOcclusionWallSegments,
    updateContext.frame?.visionWallSegments,
    updateContext.environment?.lightOcclusionWallSegments,
    updateContext.environment?.visionWallSegments,
    updateContext.environment?.threatOcclusionWallSegments,
    typeof updateContext.environment?.getVisionWalls ===
      "function"
      ? updateContext.environment.getVisionWalls()
      : null,
    typeof updateContext.environment?.getThreatOcclusionWalls ===
      "function"
      ? updateContext.environment.getThreatOcclusionWalls()
      : null,
    updateContext.wallSegments
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      ) &&
      candidate.length >
        0
    ) {
      return candidate;
    }
  }

  return [];
}

function normaliseLightOcclusionWallSegment(
  segment
) {
  if (
    !segment ||
    typeof segment !==
      "object" ||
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
    segment.document?.open ===
      true ||
    segment.document?.doorOpen ===
      true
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

  const length =
    Math.hypot(
      coordinates.x2 -
        coordinates.x1,
      coordinates.y2 -
        coordinates.y1
    );

  return length >
    0.000001
    ? coordinates
    : null;
}

function resolveSegmentCoordinates(
  segment
) {
  let x1;
  let y1;
  let x2;
  let y2;

  if (
    Array.isArray(
      segment
    )
  ) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      segment;
  } else if (
    Array.isArray(
      segment.c
    )
  ) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      segment.c;
  } else if (
    Array.isArray(
      segment.document?.c
    )
  ) {
    [
      x1,
      y1,
      x2,
      y2
    ] =
      segment.document.c;
  } else if (
    segment.a &&
    segment.b
  ) {
    x1 =
      segment.a.x;

    y1 =
      segment.a.y;

    x2 =
      segment.b.x;

    y2 =
      segment.b.y;
  } else if (
    segment.from &&
    segment.to
  ) {
    x1 =
      segment.from.x;

    y1 =
      segment.from.y;

    x2 =
      segment.to.x;

    y2 =
      segment.to.y;
  } else {
    x1 =
      segment.x1 ??
      segment.startX;

    y1 =
      segment.y1 ??
      segment.startY;

    x2 =
      segment.x2 ??
      segment.endX;

    y2 =
      segment.y2 ??
      segment.endY;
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
    )
  ) {
    return null;
  }

  return Object.freeze({
    x1:
      numericX1,

    y1:
      numericY1,

    x2:
      numericX2,

    y2:
      numericY2
  });
}




function normaliseLightIdentifier(
  value,
  fallback
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return fallback;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : fallback;
}
