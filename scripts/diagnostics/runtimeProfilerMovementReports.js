// Purpose: Aggregate sampled movement, scheduling and species diagnostics into reports.

import {
  normaliseNonNegativeInteger,
  normaliseNonNegativeNumber,
  deepFreezeProfilerValue,
  normaliseOptionalString,
  normaliseProfilerSpeciesPhaseName
} from "./runtimeProfilerValues.js";

import {
  createProfilerStatistics
} from "./profilerStatistics.js";

import {
  RUNTIME_PROFILER_MOVEMENT_PHASES,
  WORST_FRAME_LIMIT,
  MAXIMUM_SPECIES_DIAGNOSTIC_EXAMPLES_PER_GROUP
} from "./runtimeProfilerConstants.js";

import {
  createRuntimeProfilerDynamicWebsReport
} from "./runtimeProfilerWebReports.js";

import {
  copyRuntimeProfilerDiagnosticValue,
  areRuntimeProfilerDiagnosticValuesEqual
} from "./runtimeProfilerFrames.js";

export function createRuntimeProfilerMovementSchedulingReport(
  samples
) {
  const safeSamples =
    Array.isArray(
      samples
    )
      ? samples
      : [];

  const logicalStepValues =
    safeSamples.map(
      sample =>
        normaliseNonNegativeInteger(
          sample?.context?.movementLogicalSteps ??
          sample?.context?.movementSteps
        )
    );

  const behaviourPassValues =
    safeSamples.map(
      sample =>
        normaliseNonNegativeInteger(
          sample?.context?.movementBehaviourPasses
        )
    );

  const coalescedDeltaValues =
    safeSamples.map(
      sample =>
        normaliseNonNegativeNumber(
          sample?.context?.movementCoalescedDeltaMs
        )
    );

  const logicalStepTotal =
    logicalStepValues.reduce(
      (
        total,
        value
      ) =>
        total +
        value,
      0
    );

  const behaviourPassTotal =
    behaviourPassValues.reduce(
      (
        total,
        value
      ) =>
        total +
        value,
      0
    );

  return deepFreezeProfilerValue({
    logicalSteps:
      createProfilerStatistics(
        logicalStepValues
      ),
    behaviourPasses:
      createProfilerStatistics(
        behaviourPassValues
      ),
    coalescedDeltaMs:
      createProfilerStatistics(
        coalescedDeltaValues
      ),
    totals: {
      logicalSteps:
        logicalStepTotal,
      behaviourPasses:
        behaviourPassTotal,
      avoidedBehaviourPasses:
        Math.max(
          0,
          logicalStepTotal -
          behaviourPassTotal
        ),
      coalescedFrames:
        logicalStepValues.filter(
          (
            logicalSteps,
            index
          ) =>
            logicalSteps >
              behaviourPassValues[
                index
              ]
        ).length
    }
  });
}

export function createRuntimeProfilerMovementReport(
  samples,
  movementStatistics
) {
  const safeSamples =
    Array.isArray(
      samples
    )
      ? samples
      : [];

  const phaseStatistics =
    {};

  for (const phaseName of RUNTIME_PROFILER_MOVEMENT_PHASES) {
    phaseStatistics[
      phaseName
    ] =
      createProfilerStatistics(
        safeSamples.map(
          sample =>
            sample?.movement?.phases?.[
              phaseName
            ]
        )
      );
  }

  const accountedByFrame =
    safeSamples.map(
      sample =>
        RUNTIME_PROFILER_MOVEMENT_PHASES.reduce(
          (
            total,
            phaseName
          ) =>
            total +
            normaliseNonNegativeNumber(
              sample?.movement?.phases?.[
                phaseName
              ]
            ),
          0
        )
    );

  const schedulerResidualValues =
    safeSamples.map(
      (
        sample,
        index
      ) =>
        Math.max(
          0,
          normaliseNonNegativeNumber(
            sample?.phases?.movement
          ) -
          normaliseNonNegativeNumber(
            accountedByFrame[
              index
            ]
          )
        )
    );

  const counters =
    createRuntimeProfilerMovementCounterReport(
      safeSamples
    );

  const dynamicWebs =
    createRuntimeProfilerDynamicWebsReport(
      safeSamples
    );

  const byType =
    createRuntimeProfilerMovementGroupedReport(
      safeSamples,
      "byType"
    );

  const byPopulation =
    createRuntimeProfilerMovementGroupedReport(
      safeSamples,
      "byPopulation"
    );

  const worstCritterUpdates =
    safeSamples
      .map(
        sample => ({
          sequence:
            sample.sequence,
          capturedAt:
            sample.capturedAt,
          frameDeltaMs:
            sample.frameDeltaMs,
          context:
            sample.context,
          update:
            sample?.movement?.slowestUpdate ??
            null
        })
      )
      .filter(
        entry =>
          entry.update
      )
      .sort(
        (
          first,
          second
        ) =>
          normaliseNonNegativeNumber(
            second.update?.totalMs
          ) -
          normaliseNonNegativeNumber(
            first.update?.totalMs
          )
      )
      .slice(
        0,
        WORST_FRAME_LIMIT
      );

  const movementMean =
    normaliseNonNegativeNumber(
      movementStatistics?.mean
    );

  const accountedMean =
    RUNTIME_PROFILER_MOVEMENT_PHASES.reduce(
      (
        total,
        phaseName
      ) =>
        total +
        normaliseNonNegativeNumber(
          phaseStatistics[
            phaseName
          ]?.mean
        ),
      0
    );

  return deepFreezeProfilerValue({
    phases:
      phaseStatistics,
    accountedMs:
      createProfilerStatistics(
        accountedByFrame
      ),
    schedulerResidualMs:
      createProfilerStatistics(
        schedulerResidualValues
      ),
    accountedSharePercent:
      movementMean >
        0
        ? Math.min(
            100,
            accountedMean /
              movementMean *
              100
          )
        : 0,
    counters,
    dynamicWebs,
    byType,
    byPopulation,
    worstCritterUpdates
  });
}

function createRuntimeProfilerMovementCounterReport(
  samples
) {
  const counterNames = [
    "populationVisits",
    "foregroundPopulationVisits",
    "backgroundPopulationVisits",
    "backgroundPopulationBatches",
    "critterCount",
    "foregroundUpdates",
    "backgroundCritterUpdates",
    "backgroundPopulationUpdates",
    "throttledCritters",
    "skippedTimeSensitivity",
    "skippedLifecycle",
    "skippedUnusable",
    "resourceBuilds",
    "updateCount",
    "foregroundUpdateCount",
    "backgroundUpdateCount"
  ];

  const report =
    {};

  for (const name of counterNames) {
    const values =
      samples.map(
        sample =>
          normaliseNonNegativeInteger(
            sample?.movement?.counters?.[
              name
            ]
          )
      );

    report[
      name
    ] = {
      total:
        values.reduce(
          (
            sum,
            value
          ) =>
            sum +
            value,
          0
        ),
      perFrame:
        createProfilerStatistics(
          values
        )
    };
  }

  return report;
}

function createRuntimeProfilerMovementGroupedReport(
  samples,
  collectionName
) {
  const keys =
    new Set();

  for (const sample of samples) {
    for (const key of Object.keys(
      sample?.movement?.[
        collectionName
      ] ??
      {}
    )) {
      keys.add(
        key
      );
    }
  }

  const report =
    [];

  for (const key of keys) {
    const entries =
      samples.map(
        sample =>
          sample?.movement?.[
            collectionName
          ]?.[
            key
          ] ??
          null
      );

    const updateCount =
      entries.reduce(
        (
          total,
          entry
        ) =>
          total +
          normaliseNonNegativeInteger(
            entry?.updateCount
          ),
        0
      );

    const totalMs =
      entries.reduce(
        (
          total,
          entry
        ) =>
          total +
          normaliseNonNegativeNumber(
            entry?.totalMs
          ),
        0
      );

    const sharedMs =
      entries.reduce(
        (
          total,
          entry
        ) =>
          total +
          normaliseNonNegativeNumber(
            entry?.sharedMs
          ),
        0
      );

    const phaseTotals =
      {};

    for (const phaseName of RUNTIME_PROFILER_MOVEMENT_PHASES) {
      phaseTotals[
        phaseName
      ] =
        entries.reduce(
          (
            total,
            entry
          ) =>
            total +
            normaliseNonNegativeNumber(
              entry?.phases?.[
                phaseName
              ]
            ),
          0
        );
    }

    const speciesPhaseNames =
      new Set();

    for (const entry of entries) {
      for (const phaseName of Object.keys(
        entry?.speciesPhases ??
        {}
      )) {
        speciesPhaseNames.add(
          phaseName
        );
      }
    }

    const speciesPhases =
      {};

    let speciesAccountedMs =
      0;

    for (const phaseName of speciesPhaseNames) {
      const frameValues =
        entries.map(
          entry =>
            normaliseNonNegativeNumber(
              entry?.speciesPhases?.[
                phaseName
              ]
            )
        );

      const phaseTotalMs =
        frameValues.reduce(
          (
            sum,
            value
          ) =>
            sum +
            value,
          0
        );

      speciesAccountedMs +=
        phaseTotalMs;

      speciesPhases[
        phaseName
      ] = {
        totalMs:
          phaseTotalMs,
        meanMsPerSampledFrame:
          samples.length >
            0
            ? phaseTotalMs /
              samples.length
            : 0,
        meanMsPerUpdate:
          updateCount >
            0
            ? phaseTotalMs /
              updateCount
            : 0,
        frameCostMs:
          createProfilerStatistics(
            frameValues
          )
      };
    }

    const speciesDetails =
      createRuntimeProfilerSpeciesDetailReport({
        entries,
        sampledFrameCount:
          samples.length,
        updateCount
      });

    const speciesCounters =
      createRuntimeProfilerSpeciesCounterReport({
        entries,
        sampledFrameCount:
          samples.length,
        updateCount
      });

    const speciesDiagnostics =
      createRuntimeProfilerSpeciesDiagnosticReport(
        entries
      );

    const maxEntry =
      entries
        .filter(
          Boolean
        )
        .sort(
          (
            first,
            second
          ) =>
            normaliseNonNegativeNumber(
              second.maxUpdateMs
            ) -
            normaliseNonNegativeNumber(
              first.maxUpdateMs
            )
        )[0] ??
        null;

    report.push({
      id:
        key,
      updateCount,
      foregroundUpdateCount:
        sumRuntimeProfilerMovementGroupCounter(
          entries,
          "foregroundUpdateCount"
        ),
      backgroundUpdateCount:
        sumRuntimeProfilerMovementGroupCounter(
          entries,
          "backgroundUpdateCount"
        ),
      backgroundPopulationBatches:
        sumRuntimeProfilerMovementGroupCounter(
          entries,
          "backgroundPopulationBatches"
        ),
      throttledCritters:
        sumRuntimeProfilerMovementGroupCounter(
          entries,
          "throttledCritters"
        ),
      resourceBuilds:
        sumRuntimeProfilerMovementGroupCounter(
          entries,
          "resourceBuilds"
        ),
      totalMs,
      sharedMs,
      critterUpdateMs:
        Math.max(
          0,
          totalMs -
          sharedMs
        ),
      meanMsPerSampledFrame:
        samples.length >
          0
          ? totalMs /
            samples.length
          : 0,
      meanMsPerUpdate:
        updateCount >
          0
          ? totalMs /
            updateCount
          : 0,
      frameCostMs:
        createProfilerStatistics(
          entries.map(
            entry =>
              normaliseNonNegativeNumber(
                entry?.totalMs
              )
          )
        ),
      maxUpdateMs:
        normaliseNonNegativeNumber(
          maxEntry?.maxUpdateMs
        ),
      maxCritterId:
        normaliseOptionalString(
          maxEntry?.maxCritterId
        ),
      phaseTotalsMs:
        phaseTotals,
      speciesAccountedMs,
      speciesAccountedSharePercent:
        phaseTotals.speciesUpdate >
          0
          ? Math.min(
              100,
              speciesAccountedMs /
                phaseTotals.speciesUpdate *
                100
            )
          : 0,
      speciesPhases,
      speciesDetails,
      speciesCounters,
      speciesDiagnostics
    });
  }

  return Object.freeze(
    report.sort(
      (
        first,
        second
      ) =>
        second.totalMs -
        first.totalMs
    )
  );
}

function createRuntimeProfilerSpeciesDetailReport({
  entries,
  sampledFrameCount,
  updateCount
}) {
  const report =
    {};

  for (const name of collectRuntimeProfilerSpeciesValueNames(
    entries,
    "speciesDetails"
  )) {
    const frameValues =
      entries.map(
        entry =>
          normaliseNonNegativeNumber(
            entry?.speciesDetails?.[
              name
            ]
          )
      );

    const totalMs =
      frameValues.reduce(
        (
          total,
          value
        ) =>
          total +
          value,
        0
      );

    report[
      name
    ] = {
      totalMs,
      meanMsPerSampledFrame:
        sampledFrameCount >
          0
          ? totalMs /
            sampledFrameCount
          : 0,
      meanMsPerUpdate:
        updateCount >
          0
          ? totalMs /
            updateCount
          : 0,
      frameCostMs:
        createProfilerStatistics(
          frameValues
        )
    };
  }

  return report;
}

function createRuntimeProfilerSpeciesCounterReport({
  entries,
  sampledFrameCount,
  updateCount
}) {
  const report =
    {};

  for (const name of collectRuntimeProfilerSpeciesValueNames(
    entries,
    "speciesCounters"
  )) {
    const frameValues =
      entries.map(
        entry =>
          normaliseNonNegativeNumber(
            entry?.speciesCounters?.[
              name
            ]
          )
      );

    const total =
      frameValues.reduce(
        (
          sum,
          value
        ) =>
          sum +
          value,
        0
      );

    report[
      name
    ] = {
      total,
      meanPerSampledFrame:
        sampledFrameCount >
          0
          ? total /
            sampledFrameCount
          : 0,
      meanPerUpdate:
        updateCount >
          0
          ? total /
            updateCount
          : 0,
      frameValue:
        createProfilerStatistics(
          frameValues
        )
    };
  }

  return report;
}

function collectRuntimeProfilerSpeciesValueNames(
  entries,
  propertyName
) {
  const names =
    new Set();

  for (const entry of entries) {
    for (const name of Object.keys(
      entry?.[
        propertyName
      ] ??
      {}
    )) {
      names.add(
        name
      );
    }
  }

  return names;
}

function sumRuntimeProfilerMovementGroupCounter(
  entries,
  key
) {
  return entries.reduce(
    (
      total,
      entry
    ) =>
      total +
      normaliseNonNegativeInteger(
        entry?.[
          key
        ]
      ),
    0
  );
}

function createRuntimeProfilerSpeciesDiagnosticReport(
  entries
) {
  const report =
    {};

  for (
    const entry of
    entries
  ) {
    for (
      const [
        rawCategory,
        group
      ] of Object.entries(
        entry?.speciesDiagnostics ??
        {}
      )
    ) {
      const category =
        normaliseProfilerSpeciesPhaseName(
          rawCategory
        );

      if (!category) {
        continue;
      }

      let reportGroup =
        report[
          category
        ];

      if (!reportGroup) {
        reportGroup = {
          count:
            0,
          examples:
            []
        };

        report[
          category
        ] =
          reportGroup;
      }

      reportGroup.count +=
        normaliseNonNegativeInteger(
          group?.count
        );

      for (
        const example of
        Array.isArray(
          group?.examples
        )
          ? group.examples
          : []
      ) {
        if (
          reportGroup.examples.length >=
            MAXIMUM_SPECIES_DIAGNOSTIC_EXAMPLES_PER_GROUP
        ) {
          break;
        }

        const copiedExample =
          copyRuntimeProfilerDiagnosticValue(
            example,
            0,
            new WeakSet()
          );

        if (
          !reportGroup.examples.some(
            (existingExample) =>
              areRuntimeProfilerDiagnosticValuesEqual(
                existingExample,
                copiedExample
              )
          )
        ) {
          reportGroup.examples.push(
            copiedExample
          );
        }
      }
    }
  }

  return report;
}
