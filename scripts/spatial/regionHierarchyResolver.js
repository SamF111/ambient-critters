// scripts/spatial/regionHierarchyResolver.js

import {
  doesRegionTagMatchConfiguredTag,
  normaliseRegionRoleTags,
  normaliseStoredRegionTags
} from "../config/regionTagConfiguration.js";

const DEFAULT_REGION_PRIORITY =
  0;

const PROTECTED_TERRAIN_TAG_ALIASES =
  Object.freeze({
    _land:
      "land",
    land:
      "land",
    _water:
      "water",
    water:
      "water"
  });

/**
 * Resolve overlapping Ambient Critters Region records into one active surface.
 *
 * The resolver deliberately consumes plain Region records only. Foundry
 * document access, Region geometry, and level compatibility are resolved before
 * this class is called by the spatial index.
 */
export class RegionHierarchyResolver {
  /**
   * Resolve one point against overlapping, level-compatible Region records.
   *
   * @param {object} [options={}] - Resolution inputs.
   * @param {object|null} [options.point=null] - Point being resolved.
   * @param {readonly object[]} [options.regions=[]] - Overlapping Regions.
   * @param {unknown} [options.restrictedTags=[]] - Restricted/Confine tags.
   * @param {unknown} [options.excludedTags=[]] - Excluded tags.
   * @param {unknown} [options.hardExcludedTags=[]]
   *   Protected veto tags on active or occluding Regions.
   * @param {unknown} [options.occludedTags=[]] - Occluded tags.
   * @param {unknown} [options.spawnTags=[]] - Spawn tags.
   * @returns {Readonly<object>} Plain diagnostic result.
   */
  resolve(
    options = {}
  ) {
    const point =
      normalisePoint(
        options?.point
      );

    const restrictedTags =
      normaliseRegionRoleTags(
        options?.restrictedTags ??
        []
      );

    const excludedTags =
      normaliseRegionRoleTags(
        options?.excludedTags ??
        []
      );

    const hardExcludedTags =
      normaliseRegionRoleTags(
        options?.hardExcludedTags ??
        []
      );

    const occludedTags =
      normaliseRegionRoleTags(
        options?.occludedTags ??
        []
      );

    const spawnTags =
      normaliseRegionRoleTags(
        options?.spawnTags ??
        []
      );

    const regions =
      normaliseHierarchyRegions(
        options?.regions
      );

    const diagnosticRegions =
      regions.map(
        createPendingDiagnosticRegion
      );

    const diagnosticRegionsByKey =
      new Map(
        diagnosticRegions.map(
          (
            diagnosticRegion,
            index
          ) => [
            createDiagnosticRegionKey(
              diagnosticRegion,
              index
            ),
            diagnosticRegion
          ]
        )
      );

    const occludingRegions = [];
    const occludingRegionRecords = [];
    let activeRegion =
      null;
    let activeRecords =
      Object.freeze([]);
    let conflictRecords =
      Object.freeze([]);
    let conflict =
      null;

    for (
      const group of groupRegionsByPriority(
        regions
      )
    ) {
      const groupConflict =
        createProtectedTerrainConflict(
          group
        );

      if (groupConflict) {
        conflict =
          groupConflict;

        conflictRecords =
          Object.freeze([
            ...group.records
          ]);

        setDiagnosticRegionStatus({
          diagnosticRegionsByKey,
          group,
          status:
            "conflict"
        });

        markLowerPriorityRegions({
          diagnosticRegionsByKey,
          regions,
          priority:
            group.priority
        });

        break;
      }

      const occludingGroupRecords =
        group.records.filter(
          (
            region
          ) =>
            tagsIntersect(
              region.tags,
              occludedTags
            )
        );

      if (
        occludingGroupRecords.length >
          0
      ) {
        for (
          const region of
          occludingGroupRecords
        ) {
          occludingRegionRecords.push(
            region
          );

          occludingRegions.push(
            createRegionSummary(
              region
            )
          );
        }

        setDiagnosticRegionStatus({
          diagnosticRegionsByKey,
          group:
            {
              records:
                occludingGroupRecords
            },
          status:
            "occluding"
        });
      }

      const candidateRecords =
        group.records.filter(
          (
            region
          ) =>
            !occludingGroupRecords.includes(
              region
            )
        );

      if (
        candidateRecords.length ===
          0
      ) {
        continue;
      }

      activeRecords =
        Object.freeze(
          candidateRecords
        );

      activeRegion =
        createActiveRegionSummary(
          activeRecords
        );

      setDiagnosticRegionStatus({
        diagnosticRegionsByKey,
        group:
          {
            records:
              activeRecords
          },
        status:
          "active"
      });

      markLowerPriorityRegions({
        diagnosticRegionsByKey,
        regions,
        priority:
          group.priority
      });

      break;
    }

    const overlappingRegions =
      Object.freeze(
        diagnosticRegions.map(
          (
            diagnosticRegion
          ) =>
            Object.freeze({
              ...diagnosticRegion,
              status:
                diagnosticRegion.status ===
                  "pending"
                  ? "lower-priority"
                  : diagnosticRegion.status
            })
        )
      );

    const restricted =
      createTagEvaluation({
        configuredTags:
          restrictedTags,
        records:
          activeRecords
      });

    const excluded =
      createTagEvaluation({
        configuredTags:
          excludedTags,
        records:
          activeRecords
      });

    const hardExcluded =
      createTagEvaluation({
        configuredTags:
          hardExcludedTags,
        records:
          conflictRecords.length >
            0
            ? conflictRecords
            : [
                ...occludingRegionRecords,
                ...activeRecords
              ]
      });

    const spawn =
      createTagEvaluation({
        configuredTags:
          spawnTags,
        records:
          activeRecords
      });

    const restrictedSatisfied =
      restrictedTags.length ===
        0 ||
      restricted.matched;

    const allowedByExclusion =
      conflict ===
        null &&
      !hardExcluded.matched &&
      !excluded.matched;

    const allowed =
      allowedByExclusion &&
      restrictedSatisfied;

    const spawnSatisfied =
      spawnTags.length ===
        0 ||
      spawn.matched;

    // Tagged sources may bypass Confine, but not hierarchy or exclusion rules.
    const spawnable =
      allowedByExclusion &&
      activeRegion !==
        null &&
      spawnSatisfied &&
      (
        restrictedSatisfied ||
        spawn.matched
      );

    return deepFreeze({
      point:
        point ??
        Object.freeze({
          x:
            null,
          y:
            null
        }),
      overlappingRegions,
      activeRegion,
      occludingRegions:
        Object.freeze(
          occludingRegions.map(
            (
              region
            ) =>
              region.regionId
          )
        ),
      occludingRegionDetails:
        Object.freeze(
          occludingRegions
        ),
      restricted,
      excluded,
      hardExcluded,
      spawn,
      allowed,
      spawnable,
      occluded:
        occludingRegions.length >
          0,
      conflict
    });
  }
}

/**
 * Convert Region tags into the public tags used by hierarchy evaluation.
 *
 * Existing protected Water metadata may be stored as the internal tag
 * "_water". Land follows the same protected-tag pattern. The resolver exposes
 * both as ordinary public terrain tags for matching and conflict checks.
 *
 * @param {unknown} value - Candidate Region tag collection.
 * @returns {readonly string[]} Canonical hierarchy tags.
 */
export function normaliseRegionHierarchyTags(
  value
) {
  const storedTags =
    normaliseStoredRegionTags(
      value
    );

  const tags = [];
  const seen =
    new Set();

  for (
    const storedTag of
    storedTags
  ) {
    const hierarchyTag =
      PROTECTED_TERRAIN_TAG_ALIASES[
        storedTag
      ] ??
      storedTag;

    if (
      seen.has(
        hierarchyTag
      )
    ) {
      continue;
    }

    seen.add(
      hierarchyTag
    );

    tags.push(
      hierarchyTag
    );
  }

  return Object.freeze(
    tags
  );
}

/** Boolean-policy equivalence; diagnostic names, IDs and unmatched tags do not affect it. */
export function createRegionHierarchyRoleSignature(region, options = {}) {
  const tags = normaliseRegionHierarchyTags(region?.hierarchyTags ?? region?.tags ?? []);
  return JSON.stringify([normaliseRegionHierarchyPriority(region?.priority),
    ...['restrictedTags', 'spawnTags', 'occludedTags', 'excludedTags', 'hardExcludedTags']
      .map(role => tagsIntersect(tags, options?.[role] ?? [])),
    collectProtectedTerrainTags(tags).sort()]);
}

/**
 * Normalise a Region priority value.
 *
 * @param {unknown} value - Candidate priority.
 * @returns {number} Finite priority, defaulting to zero.
 */
export function normaliseRegionHierarchyPriority(
  value
) {
  const priority =
    Number(
      value
    );

  return Number.isFinite(
    priority
  )
    ? priority
    : DEFAULT_REGION_PRIORITY;
}

/**
 * Determine whether a Region's hierarchy tags match configured role tags.
 *
 * @param {unknown} regionTags - Region tags.
 * @param {unknown} configuredTags - Population role tags.
 * @returns {readonly string[]} Matching tags in Region order.
 */
export function intersectRegionHierarchyTags(
  regionTags,
  configuredTags
) {
  const tags =
    normaliseRegionHierarchyTags(
      regionTags
    );

  const normalisedConfiguredTags =
    normaliseRegionRoleTags(
      configuredTags
    );

  return Object.freeze(
    tags.filter(
      (
        tag
      ) =>
        normalisedConfiguredTags.some(
          (
            configuredTag
          ) =>
            doesRegionTagMatchConfiguredTag(
              tag,
              configuredTag
            )
        )
    )
  );
}

function normaliseHierarchyRegions(
  value
) {
  return Object.freeze(
    (
      Array.isArray(
        value
      )
        ? value
        : []
    )
      .map(
        normaliseHierarchyRegion
      )
      .sort(
        (
          first,
          second
        ) =>
          second.priority -
          first.priority
      )
  );
}

function normaliseHierarchyRegion(
  value,
  index
) {
  const tags =
    normaliseRegionHierarchyTags(
      value?.hierarchyTags ??
      value?.tags ??
      []
    );

  const priority =
    normaliseRegionHierarchyPriority(
      value?.priority
    );

  const regionId =
    normaliseOptionalString(
      value?.regionId ??
      value?.id ??
      value?._id
    ) ??
    `region-${index}`;

  const regionName =
    normaliseOptionalString(
      value?.regionName ??
      value?.name
    ) ??
    regionId;

  return Object.freeze({
    source:
      value,
    regionId,
    regionName,
    tags,
    priority,
    levelProvider:
      normaliseOptionalString(
        value?.levelProvider ??
        value?.levelMetadata?.levelProvider
      ),
    levelId:
      normaliseOptionalString(
        value?.levelId ??
        value?.levelMetadata?.levelId
      ),
    levelLabel:
      normaliseOptionalString(
        value?.levelLabel ??
        value?.levelMetadata?.levelLabel
      ),
    elevationBand:
      value?.elevationBand ??
      value?.levelMetadata?.elevationBand ??
      null
  });
}

function groupRegionsByPriority(
  regions
) {
  const groups = [];

  for (
    const region of regions
  ) {
    const previousGroup =
      groups[
        groups.length -
          1
      ];

    if (
      previousGroup &&
      previousGroup.priority ===
        region.priority
    ) {
      previousGroup.records.push(
        region
      );

      continue;
    }

    groups.push({
      priority:
        region.priority,
      records:
        [
          region
        ]
    });
  }

  return groups.map(
    (
      group
    ) =>
      Object.freeze({
        priority:
          group.priority,
        records:
          Object.freeze(
            group.records
          )
      })
  );
}

function createProtectedTerrainConflict(
  group
) {
  const terrainTags =
    new Set();

  for (
    const region of group.records
  ) {
    for (
      const tag of collectProtectedTerrainTags(
        region.tags
      )
    ) {
      terrainTags.add(
        tag
      );
    }
  }

  if (
    terrainTags.size <=
      1
  ) {
    return null;
  }

  const conflictingTags =
    Object.freeze(
      Array.from(
        terrainTags
      ).sort()
    );

  return Object.freeze({
    type:
      "equal-priority-protected-terrain",
    reason:
      `Equal-priority Regions contain conflicting protected terrain tags: ${conflictingTags.join(", ")}.`,
    priority:
      group.priority,
    tags:
      conflictingTags,
    regions:
      Object.freeze(
        group.records.map(
          (
            region
          ) =>
            createRegionSummary(
              region
            )
        )
      )
  });
}

function collectProtectedTerrainTags(
  tags
) {
  const terrainTags = [];
  const seen =
    new Set();

  for (
    const tag of Array.isArray(
      tags
    )
      ? tags
      : []
  ) {
    const terrainTag =
      PROTECTED_TERRAIN_TAG_ALIASES[
        tag
      ] ??
      null;

    if (
      !terrainTag ||
      seen.has(
        terrainTag
      )
    ) {
      continue;
    }

    seen.add(
      terrainTag
    );

    terrainTags.push(
      terrainTag
    );
  }

  return terrainTags;
}

function createPendingDiagnosticRegion(
  region
) {
  return {
    ...createRegionSummary(
      region
    ),
    status:
      "pending"
  };
}

function createRegionSummary(
  region
) {
  return Object.freeze({
    regionId:
      region.regionId,
    regionName:
      region.regionName,
    priority:
      region.priority,
    tags:
      region.tags,
    levelProvider:
      region.levelProvider,
    levelId:
      region.levelId,
    levelLabel:
      region.levelLabel,
    elevationBand:
      region.elevationBand
  });
}

function createActiveRegionSummary(
  records
) {
  const tags =
    mergeRegionTags(
      records
    );

  if (
    records.length ===
      1
  ) {
    return Object.freeze({
      ...createRegionSummary(
        records[0]
      ),
      tags,
      regionIds:
        Object.freeze([
          records[0].regionId
        ]),
      regionNames:
        Object.freeze([
          records[0].regionName
        ])
    });
  }

  return Object.freeze({
    regionId:
      null,
    regionName:
      "Equal Priority Region Group",
    regionIds:
      Object.freeze(
        records.map(
          (
            region
          ) =>
            region.regionId
        )
      ),
    regionNames:
      Object.freeze(
        records.map(
          (
            region
          ) =>
            region.regionName
        )
      ),
    priority:
      records[0]?.priority ??
      DEFAULT_REGION_PRIORITY,
    tags,
    levelProvider:
      null,
    levelId:
      null,
    levelLabel:
      null,
    elevationBand:
      null
  });
}

function mergeRegionTags(
  records
) {
  const tags = [];
  const seen =
    new Set();

  for (
    const region of records
  ) {
    for (
      const tag of region.tags
    ) {
      if (
        seen.has(
          tag
        )
      ) {
        continue;
      }

      seen.add(
        tag
      );

      tags.push(
        tag
      );
    }
  }

  return Object.freeze(
    tags
  );
}

function createTagEvaluation({
  configuredTags,
  records
}) {
  const matchingRegionIds = [];
  const matchingRegionNames = [];

  const configuredTagSet =
    new Set(
      configuredTags
    );

  if (
    configuredTagSet.size >
      0
  ) {
    for (
      const region of records
    ) {
      if (
        !tagsIntersect(
          region.tags,
          configuredTags
        )
      ) {
        continue;
      }

      matchingRegionIds.push(
        region.regionId
      );

      matchingRegionNames.push(
        region.regionName
      );
    }
  }

  return Object.freeze({
    configuredTags,
    matched:
      matchingRegionIds.length >
        0,
    matchingRegionIds:
      Object.freeze(
        matchingRegionIds
      ),
    matchingRegionNames:
      Object.freeze(
        matchingRegionNames
      )
  });
}

function setDiagnosticRegionStatus({
  diagnosticRegionsByKey,
  group,
  status
}) {
  for (
    const [
      index,
      region
    ] of group.records.entries()
  ) {
    const diagnosticRegion =
      diagnosticRegionsByKey.get(
        createDiagnosticRegionKey(
          region,
          index
        )
      ) ??
      findDiagnosticRegion(
        diagnosticRegionsByKey,
        region
      );

    if (diagnosticRegion) {
      diagnosticRegion.status =
        status;
    }
  }
}

function markLowerPriorityRegions({
  diagnosticRegionsByKey,
  regions,
  priority
}) {
  for (
    const [
      index,
      region
    ] of regions.entries()
  ) {
    if (
      region.priority >=
        priority
    ) {
      continue;
    }

    const diagnosticRegion =
      diagnosticRegionsByKey.get(
        createDiagnosticRegionKey(
          region,
          index
        )
      ) ??
      findDiagnosticRegion(
        diagnosticRegionsByKey,
        region
      );

    if (
      diagnosticRegion &&
      diagnosticRegion.status ===
        "pending"
    ) {
      diagnosticRegion.status =
        "lower-priority";
    }
  }
}

function createDiagnosticRegionKey(
  region,
  index
) {
  return `${region.regionId}::${String(region.priority)}::${String(index)}`;
}

function findDiagnosticRegion(
  diagnosticRegionsByKey,
  region
) {
  for (
    const diagnosticRegion of
    diagnosticRegionsByKey.values()
  ) {
    if (
      diagnosticRegion.regionId ===
        region.regionId &&
      diagnosticRegion.priority ===
        region.priority
    ) {
      return diagnosticRegion;
    }
  }

  return null;
}

function tagsIntersect(
  firstTags,
  secondTags
) {
  if (
    !Array.isArray(
      firstTags
    ) ||
    !Array.isArray(
      secondTags
    ) ||
    firstTags.length ===
      0 ||
    secondTags.length ===
      0
  ) {
    return false;
  }

  const normalisedFirstTags =
    normaliseRegionHierarchyTags(
      firstTags
    );

  const normalisedSecondTags =
    normaliseRegionRoleTags(
      secondTags
    );

  return normalisedFirstTags.some(
    (
      tag
    ) =>
      normalisedSecondTags.some(
        (
          configuredTag
        ) =>
          doesRegionTagMatchConfiguredTag(
            tag,
            configuredTag
          )
      )
  );
}

function normalisePoint(
  value
) {
  const x =
    Number(
      value?.x
    );

  const y =
    Number(
      value?.y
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
    x,
    y
  });
}

function normaliseOptionalString(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

function deepFreeze(
  value,
  seen = new WeakSet()
) {
  if (
    value === null ||
    typeof value !== "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  if (
    seen.has(
      value
    )
  ) {
    return value;
  }

  seen.add(
    value
  );

  if (
    Array.isArray(
      value
    )
  ) {
    for (
      const item of value
    ) {
      deepFreeze(
        item,
        seen
      );
    }

    return Object.freeze(
      value
    );
  }

  if (
    Object.getPrototypeOf(
      value
    ) !== Object.prototype &&
    Object.getPrototypeOf(
      value
    ) !== null
  ) {
    return value;
  }

  for (
    const child of Object.values(
      value
    )
  ) {
    deepFreeze(
      child,
      seen
    );
  }

  return Object.freeze(
    value
  );
}
