// Purpose: Resolve roost Region preferences, tagged surfaces and population restriction context.

import {
  isBatRouteTarget
} from "./batRouteTargets.js";

import {
  clamp,
  resolveFiniteNumber
} from "./batBehaviourValues.js";

import {
  REGION_BEHAVIOUR_TAG_IDS,
  normaliseRegionTags
} from "../../../config/regionTagConfiguration.js";

import {
  isPointAllowedByRegionExclusion,
  getRegionRestrictionTagsAtPoint
} from "../../../spatial/regionRestrictionIndex.js";

export function resolveBatRoostCandidatePool({
  critter,
  preset,
  context,
  candidates,
  requireRoostRegion = false
}) {
  const preferenceChance =
    resolveBatRoostPreferenceChance(
      preset
    );

  const regionRoostCandidates =
    resolveBatRegionRoostCandidates({
      preset,
      context,
      candidates
    });

  if (
    regionRoostCandidates.length >
      0
  ) {
    return requireRoostRegion ===
      true ||
      critter.random() <
      preferenceChance
      ? regionRoostCandidates
      : candidates;
  }

  return candidates;
}

function resolveBatRegionRoostCandidates({
  preset,
  context,
  candidates
}) {
  const roostRegionTag =
    resolveBatRoostRegionTag(
      preset
    );

  if (!roostRegionTag) {
    return [];
  }

  const regionRestrictionIndex =
    resolveBatRegionRestrictionIndex(
      context
    );

  if (!regionRestrictionIndex) {
    return [];
  }

  return candidates.filter(
    (segment) =>
      wallSegmentTouchesRegionTag({
        segment,
        regionRestrictionIndex,
        tag:
          roostRegionTag
      })
  );
}

export function isBatWallTargetInRoostRegion({
  target,
  context,
  preset
}) {
  const wallTarget =
    isBatRouteTarget(
      target
    ) &&
    target?.destination?.kind ===
      "wall"
      ? target.destination.target
      : target;

  if (
    !wallTarget ||
    typeof wallTarget !==
      "object" ||
    wallTarget.kind !==
      "wall"
  ) {
    return false;
  }

  const roostRegionTag =
    resolveBatRoostRegionTag(
      preset
    );

  if (!roostRegionTag) {
    return false;
  }

  if (
    wallTarget.roostRegion ===
      true &&
    (
      wallTarget.roostRegionTag ===
        roostRegionTag ||
      typeof wallTarget.roostRegionTag !==
        "string"
    )
  ) {
    return resolveBatRegionRestrictionIndex(
      context
    )
      ? wallTargetTouchesRegionTag({
          target:
            wallTarget,
          context,
          tag:
            roostRegionTag
        })
      : true;
  }

  return wallTargetTouchesRegionTag({
    target:
      wallTarget,
    context,
    tag:
      roostRegionTag
  });
}

function resolveBatRoostPreferenceChance(
  preset
) {
  return clamp(
    resolveFiniteNumber(
      preset.roostPreferenceChance,
      1
    ),
    0,
    1
  );
}

export function resolveBatRoostRegionTag(
  preset
) {
  const rawTag =
    typeof preset?.roostRegionTag ===
      "string"
      ? preset.roostRegionTag.trim()
      : REGION_BEHAVIOUR_TAG_IDS.BAT_ROOST;

  const tag =
    normaliseRegionTags([
      rawTag
    ], {
      preserveInternalTags:
        true
    })[0] ??
    "";

  return tag.length >
    0
    ? tag
    : null;
}

function wallSegmentTouchesRegionTag({
  segment,
  regionRestrictionIndex,
  tag
}) {
  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return false;
  }

  const samplePoints = [
    {
      x:
        segment.x1,
      y:
        segment.y1
    },
    {
      x:
        segment.x1 +
        segment.tangentX *
          segment.length *
          0.5,
      y:
        segment.y1 +
        segment.tangentY *
          segment.length *
          0.5
    },
    {
      x:
        segment.x2,
      y:
        segment.y2
    }
  ];

  return samplePoints.some(
    (point) =>
      pointTouchesRegionTag({
        point,
        regionRestrictionIndex,
        tag
      })
  );
}

export function wallTargetTouchesRegionTag({
  target,
  context,
  tag
}) {
  const regionRestrictionIndex =
    resolveBatRegionRestrictionIndex(
      context
    );

  if (!regionRestrictionIndex) {
    return false;
  }

  const samplePoints = [
    {
      x:
        target?.wallX,
      y:
        target?.wallY
    },
    {
      x:
        target?.x,
      y:
        target?.y
    }
  ];

  return samplePoints.some(
    (point) =>
      pointTouchesRegionTag({
        point,
        regionRestrictionIndex,
        tag
      })
  );
}

function pointTouchesRegionTag({
  point,
  regionRestrictionIndex,
  tag
}) {
  const x =
    Number(
      point?.x
    );

  const y =
    Number(
      point?.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return false;
  }

  if (
    isPointAllowedByRegionExclusion(
      regionRestrictionIndex,
      x,
      y
    ) !==
      true
  ) {
    return false;
  }

  return getRegionRestrictionTagsAtPoint(
    regionRestrictionIndex,
    x,
    y
  ).includes(
    tag
  );
}

function resolveBatRegionRestrictionIndex(
  context
) {
  const services =
    context?.services ??
    context?.population?.services ??
    context?.runtime?.services ??
    null;

  const serviceRegionRestrictions =
    services?.regionRestrictions;

  const candidates = [
    context?.regionRestrictionIndex,
    context?.frame?.regionRestrictionIndex,
    context?.environment?.regionRestrictionIndex,
    context?.population?.regionRestrictionIndex,
    context?.population?.environment?.regionRestrictionIndex,
    context?.frame?.population?.regionRestrictionIndex,
    context?.frame?.population?.environment?.regionRestrictionIndex,
    context?.runtime?.populationRegionRestrictionIndex,
    context?.runtime?.regionRestrictions?.index,
    context?.runtime?.regionRestrictionIndex,
    serviceRegionRestrictions?.index,
    typeof serviceRegionRestrictions?.getRegionRestrictionIndex ===
      "function"
      ? serviceRegionRestrictions.getRegionRestrictionIndex()
      : null,
    typeof services?.getRegionRestrictionIndex ===
      "function"
      ? services.getRegionRestrictionIndex()
      : null
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      Array.isArray(
        candidate.regions
      ) &&
      Array.isArray(
        candidate.matchingRegions
      )
    ) {
      return candidate;
    }
  }

  return null;
}
