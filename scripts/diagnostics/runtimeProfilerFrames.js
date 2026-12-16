// Purpose: Create bounded frame/group state and copy species diagnostics without retaining live values.

import {
  RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES,
  RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS,
  RUNTIME_PROFILER_MOVEMENT_PHASES,
  MAXIMUM_SPECIES_DIAGNOSTICS_PER_UPDATE,
  MAXIMUM_SPECIES_DIAGNOSTIC_EXAMPLES_PER_GROUP
} from "./runtimeProfilerConstants.js";

import {
  normaliseNonNegativeNumber,
  normaliseNonNegativeInteger,
  deepFreezeProfilerValue,
  normaliseOptionalString,
  normaliseProfilerSpeciesPhaseName
} from "./runtimeProfilerValues.js";

function createRuntimeProfilerDynamicWebsFrameState() {
  const phases =
    Object.create(
      null
    );

  for (
    const phaseName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES
  ) {
    phases[
      phaseName
    ] =
      0;
  }

  const counters =
    Object.create(
      null
    );

  for (
    const counterName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS
  ) {
    counters[
      counterName
    ] =
      0;
  }

  return {
    phases,
    counters,
    apiCallMs: 0,
    apiCallCount: 0
  };
}

function createRuntimeProfilerDynamicWebsFrameSnapshot(
  dynamicWebs
) {
  const safe =
    dynamicWebs ??
    createRuntimeProfilerDynamicWebsFrameState();

  const phases =
    {};

  for (
    const phaseName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES
  ) {
    phases[
      phaseName
    ] =
      normaliseNonNegativeNumber(
        safe.phases?.[
          phaseName
        ]
      );
  }

  const counters =
    {};

  for (
    const counterName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS
  ) {
    counters[
      counterName
    ] =
      normaliseNonNegativeInteger(
        safe.counters?.[
          counterName
        ]
      );
  }

  return {
    phases,
    counters,
    apiCallMs: normaliseNonNegativeNumber(safe.apiCallMs),
    apiCallCount: normaliseNonNegativeInteger(safe.apiCallCount)
  };
}

export function createRuntimeProfilerMovementFrameState() {
  return {
    phases:
      Object.create(
        null
      ),
    counters: {
      populationVisits:
        0,
      foregroundPopulationVisits:
        0,
      backgroundPopulationVisits:
        0,
      backgroundPopulationBatches:
        0,
      critterCount:
        0,
      foregroundUpdates:
        0,
      backgroundCritterUpdates:
        0,
      backgroundPopulationUpdates:
        0,
      throttledCritters:
        0,
      skippedTimeSensitivity:
        0,
      skippedLifecycle:
        0,
      skippedUnusable:
        0,
      resourceBuilds:
        0,
      updateCount:
        0,
      foregroundUpdateCount:
        0,
      backgroundUpdateCount:
        0
    },
    dynamicWebs:
      createRuntimeProfilerDynamicWebsFrameState(),
    updateTotalMs:
      0,
    byType:
      Object.create(
        null
      ),
    byPopulation:
      Object.create(
        null
      ),
    slowestUpdate:
      null
  };
}

export function createRuntimeProfilerMovementFrameSnapshot(
  movement
) {
  const safeMovement =
    movement ??
    createRuntimeProfilerMovementFrameState();

  return deepFreezeProfilerValue({
    phases:
      copyRuntimeProfilerMovementPhaseCosts(
        safeMovement.phases
      ),
    counters: {
      ...safeMovement.counters
    },
    dynamicWebs:
      createRuntimeProfilerDynamicWebsFrameSnapshot(
        safeMovement.dynamicWebs
      ),
    updateTotalMs:
      normaliseNonNegativeNumber(
        safeMovement.updateTotalMs
      ),
    byType:
      createRuntimeProfilerMovementGroupSnapshot(
        safeMovement.byType
      ),
    byPopulation:
      createRuntimeProfilerMovementGroupSnapshot(
        safeMovement.byPopulation
      ),
    slowestUpdate:
      safeMovement.slowestUpdate
        ? {
            ...safeMovement.slowestUpdate,
            phases:
              copyRuntimeProfilerMovementPhaseCosts(
                safeMovement.slowestUpdate.phases
              ),
            speciesPhases:
              copyRuntimeProfilerSpeciesPhaseCosts(
                safeMovement.slowestUpdate.speciesPhases
              ),
            speciesDetails:
              copyRuntimeProfilerSpeciesPhaseCosts(
                safeMovement.slowestUpdate.speciesDetails
              ),
            speciesCounters:
              copyRuntimeProfilerSpeciesCounters(
                safeMovement.slowestUpdate.speciesCounters
              ),
            speciesDiagnostics:
              copyRuntimeProfilerSpeciesDiagnostics(
                safeMovement.slowestUpdate.speciesDiagnostics
              )
          }
        : null
  });
}

function createRuntimeProfilerMovementGroupSnapshot(
  collection
) {
  const snapshot =
    {};

  for (const [
    key,
    entry
  ] of Object.entries(
    collection ??
    {}
  )) {
    snapshot[
      key
    ] = {
      updateCount:
        normaliseNonNegativeInteger(
          entry.updateCount
        ),
      foregroundUpdateCount:
        normaliseNonNegativeInteger(
          entry.foregroundUpdateCount
        ),
      backgroundUpdateCount:
        normaliseNonNegativeInteger(
          entry.backgroundUpdateCount
        ),
      populationVisits:
        normaliseNonNegativeInteger(
          entry.populationVisits
        ),
      backgroundPopulationBatches:
        normaliseNonNegativeInteger(
          entry.backgroundPopulationBatches
        ),
      critterCount:
        normaliseNonNegativeInteger(
          entry.critterCount
        ),
      foregroundUpdates:
        normaliseNonNegativeInteger(
          entry.foregroundUpdates
        ),
      backgroundCritterUpdates:
        normaliseNonNegativeInteger(
          entry.backgroundCritterUpdates
        ),
      backgroundPopulationUpdates:
        normaliseNonNegativeInteger(
          entry.backgroundPopulationUpdates
        ),
      throttledCritters:
        normaliseNonNegativeInteger(
          entry.throttledCritters
        ),
      skippedTimeSensitivity:
        normaliseNonNegativeInteger(
          entry.skippedTimeSensitivity
        ),
      skippedLifecycle:
        normaliseNonNegativeInteger(
          entry.skippedLifecycle
        ),
      skippedUnusable:
        normaliseNonNegativeInteger(
          entry.skippedUnusable
        ),
      resourceBuilds:
        normaliseNonNegativeInteger(
          entry.resourceBuilds
        ),
      totalMs:
        normaliseNonNegativeNumber(
          entry.totalMs
        ),
      sharedMs:
        normaliseNonNegativeNumber(
          entry.sharedMs
        ),
      maxUpdateMs:
        normaliseNonNegativeNumber(
          entry.maxUpdateMs
        ),
      maxCritterId:
        normaliseOptionalString(
          entry.maxCritterId
        ),
      phases:
        copyRuntimeProfilerMovementPhaseCosts(
          entry.phases
        ),
      speciesPhases:
        copyRuntimeProfilerSpeciesPhaseCosts(
          entry.speciesPhases
        ),
      speciesDetails:
        copyRuntimeProfilerSpeciesPhaseCosts(
          entry.speciesDetails
        ),
      speciesCounters:
        copyRuntimeProfilerSpeciesCounters(
          entry.speciesCounters
        ),
      speciesDiagnostics:
        copyRuntimeProfilerSpeciesDiagnosticGroups(
          entry.speciesDiagnostics
        )
    };
  }

  return snapshot;
}

export function getOrCreateRuntimeProfilerMovementGroup(
  collection,
  key
) {
  let entry =
    collection[
      key
    ];

  if (entry) {
    return entry;
  }

  entry = {
    updateCount:
      0,
    foregroundUpdateCount:
      0,
    backgroundUpdateCount:
      0,
    populationVisits:
      0,
    backgroundPopulationBatches:
      0,
    critterCount:
      0,
    foregroundUpdates:
      0,
    backgroundCritterUpdates:
      0,
    backgroundPopulationUpdates:
      0,
    throttledCritters:
      0,
    skippedTimeSensitivity:
      0,
    skippedLifecycle:
      0,
    skippedUnusable:
      0,
    resourceBuilds:
      0,
    totalMs:
      0,
    sharedMs:
      0,
    maxUpdateMs:
      0,
    maxCritterId:
      null,
    phases:
      Object.create(
        null
      ),
    speciesPhases:
      Object.create(
        null
      ),
    speciesDetails:
      Object.create(
        null
      ),
    speciesCounters:
      Object.create(
        null
      ),
    speciesDiagnostics:
      Object.create(
        null
      )
  };

  collection[
    key
  ] =
    entry;

  return entry;
}

export function addRuntimeProfilerMovementGroupCost({
  collection,
  key,
  phaseName,
  costMs
}) {
  const entry =
    getOrCreateRuntimeProfilerMovementGroup(
      collection,
      key
    );

  const safeCostMs =
    normaliseNonNegativeNumber(
      costMs
    );

  entry.phases[
    phaseName
  ] =
    normaliseNonNegativeNumber(
      entry.phases[
        phaseName
      ]
    ) +
    safeCostMs;

  entry.sharedMs +=
    safeCostMs;

  entry.totalMs +=
    safeCostMs;
}

export function copyRuntimeProfilerMovementPhaseCosts(
  phases
) {
  const snapshot =
    {};

  for (const phaseName of RUNTIME_PROFILER_MOVEMENT_PHASES) {
    snapshot[
      phaseName
    ] =
      normaliseNonNegativeNumber(
        phases?.[
          phaseName
        ]
      );
  }

  return snapshot;
}

export function copyRuntimeProfilerSpeciesPhaseCosts(
  phases
) {
  const snapshot =
    {};

  if (
    !phases ||
    typeof phases !==
      "object" ||
    Array.isArray(
      phases
    )
  ) {
    return snapshot;
  }

  for (const [
    rawPhaseName,
    rawCostMs
  ] of Object.entries(
    phases
  )) {
    const phaseName =
      normaliseProfilerSpeciesPhaseName(
        rawPhaseName
      );

    const costMs =
      normaliseNonNegativeNumber(
        rawCostMs
      );

    if (
      !phaseName ||
      costMs <=
        0
    ) {
      continue;
    }

    snapshot[
      phaseName
    ] =
      normaliseNonNegativeNumber(
        snapshot[
          phaseName
        ]
      ) +
      costMs;
  }

  return snapshot;
}

export function copyRuntimeProfilerSpeciesCounters(
  counters
) {
  return copyRuntimeProfilerSpeciesPhaseCosts(
    counters
  );
}

export function copyRuntimeProfilerSpeciesDiagnostics(
  diagnostics
) {
  if (
    !Array.isArray(
      diagnostics
    )
  ) {
    return [];
  }

  const snapshot =
    [];

  for (
    const diagnostic of
    diagnostics
  ) {
    if (
      snapshot.length >=
        MAXIMUM_SPECIES_DIAGNOSTICS_PER_UPDATE
    ) {
      break;
    }

    const category =
      normaliseProfilerSpeciesPhaseName(
        diagnostic?.category
      );

    if (!category) {
      continue;
    }

    snapshot.push({
      category,
      details:
        copyRuntimeProfilerDiagnosticValue(
          diagnostic?.details,
          0,
          new WeakSet()
        )
    });
  }

  return snapshot;
}

export function addRuntimeProfilerSpeciesDiagnostics(
  entry,
  diagnostics
) {
  if (
    !entry ||
    !Array.isArray(
      diagnostics
    )
  ) {
    return;
  }

  for (
    const diagnostic of
    diagnostics
  ) {
    const category =
      normaliseProfilerSpeciesPhaseName(
        diagnostic?.category
      );

    if (!category) {
      continue;
    }

    let group =
      entry.speciesDiagnostics[
        category
      ];

    if (!group) {
      group = {
        count:
          0,
        examples:
          []
      };

      entry.speciesDiagnostics[
        category
      ] =
        group;
    }

    group.count +=
      1;

    const details =
      copyRuntimeProfilerDiagnosticValue(
        diagnostic?.details,
        0,
        new WeakSet()
      );

    if (
      group.examples.length <
        MAXIMUM_SPECIES_DIAGNOSTIC_EXAMPLES_PER_GROUP &&
      !group.examples.some(
        (example) =>
          areRuntimeProfilerDiagnosticValuesEqual(
            example,
            details
          )
      )
    ) {
      group.examples.push(
        details
      );
    }
  }
}

function copyRuntimeProfilerSpeciesDiagnosticGroups(
  groups
) {
  const snapshot =
    {};

  if (
    !groups ||
    typeof groups !==
      "object" ||
    Array.isArray(
      groups
    )
  ) {
    return snapshot;
  }

  for (
    const [
      rawCategory,
      rawGroup
    ] of Object.entries(
      groups
    )
  ) {
    const category =
      normaliseProfilerSpeciesPhaseName(
        rawCategory
      );

    if (!category) {
      continue;
    }

    snapshot[
      category
    ] = {
      count:
        normaliseNonNegativeInteger(
          rawGroup?.count
        ),
      examples:
        Array.isArray(
          rawGroup?.examples
        )
          ? rawGroup.examples
              .slice(
                0,
                MAXIMUM_SPECIES_DIAGNOSTIC_EXAMPLES_PER_GROUP
              )
              .map(
                (example) =>
                  copyRuntimeProfilerDiagnosticValue(
                    example,
                    0,
                    new WeakSet()
                  )
              )
          : []
    };
  }

  return snapshot;
}

export function copyRuntimeProfilerDiagnosticValue(
  value,
  depth,
  seen
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    typeof value ===
      "boolean" ||
    typeof value ===
      "number"
  ) {
    return value ??
      null;
  }

  if (
    typeof value ===
      "string"
  ) {
    return value.slice(
      0,
      240
    );
  }

  if (
    depth >=
      4 ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  if (
    seen.has(
      value
    )
  ) {
    return "[Circular]";
  }

  seen.add(
    value
  );

  if (
    Array.isArray(
      value
    )
  ) {
    return value
      .slice(
        0,
        24
      )
      .map(
        (entry) =>
          copyRuntimeProfilerDiagnosticValue(
            entry,
            depth +
              1,
            seen
          )
      );
  }

  const snapshot =
    {};

  let copiedPropertyCount =
    0;

  for (
    const [
      rawKey,
      entry
    ] of Object.entries(
      value
    )
  ) {
    if (
      copiedPropertyCount >=
        40
    ) {
      break;
    }

    const key =
      normaliseOptionalString(
        rawKey
      );

    if (
      !key ||
      key ===
        "__proto__" ||
      key ===
        "constructor" ||
      key ===
        "prototype"
    ) {
      continue;
    }

    snapshot[
      key.slice(
        0,
        80
      )
    ] =
      copyRuntimeProfilerDiagnosticValue(
        entry,
        depth +
          1,
        seen
      );

    copiedPropertyCount +=
      1;
  }

  return snapshot;
}

export function areRuntimeProfilerDiagnosticValuesEqual(
  first,
  second
) {
  try {
    return JSON.stringify(
      first
    ) ===
      JSON.stringify(
        second
      );
  } catch (_error) {
    return false;
  }
}
