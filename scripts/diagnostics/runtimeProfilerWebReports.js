// Purpose: Aggregate Dynamic Webs API/query telemetry without retaining per-query records.

import {
  normaliseNonNegativeInteger,
  normaliseNonNegativeNumber,
  deepFreezeProfilerValue
} from "./runtimeProfilerValues.js";

import {
  RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES,
  RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS
} from "./runtimeProfilerConstants.js";

import {
  createProfilerStatistics
} from "./profilerStatistics.js";

export function createRuntimeProfilerDynamicWebsReport(
  samples
) {
  const safeSamples =
    Array.isArray(
      samples
    )
      ? samples
      : [];

  const queryCountTotal =
    safeSamples.reduce(
      (
        total,
        sample
      ) =>
        total +
        normaliseNonNegativeInteger(
          sample?.movement?.dynamicWebs?.counters?.queryCount
        ),
      0
    );

  const phases =
    {};

  for (
    const phaseName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES
  ) {
    const values =
      safeSamples.map(
        sample =>
          normaliseNonNegativeNumber(
            sample?.movement?.dynamicWebs?.phases?.[
              phaseName
            ]
          )
      );

    const totalMs =
      values.reduce(
        (
          total,
          value
        ) =>
          total +
          value,
        0
      );

    phases[
      phaseName
    ] = {
      ...createProfilerStatistics(
        values
      ),
      totalMs,
      meanMsPerQuery:
        queryCountTotal >
          0
          ? totalMs /
            queryCountTotal
          : 0
    };
  }

  const counters =
    {};

  for (
    const counterName of
    RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS
  ) {
    const values =
      safeSamples.map(
        sample =>
          normaliseNonNegativeInteger(
            sample?.movement?.dynamicWebs?.counters?.[
              counterName
            ]
          )
      );

    counters[
      counterName
    ] = {
      total:
        values.reduce(
          (
            total,
            value
          ) =>
            total +
            value,
          0
        ),
      perFrame:
        createProfilerStatistics(
          values
        )
    };
  }

  const ambientWrapperValues =
    safeSamples.map(
      sample =>
        Math.max(
          0,
          normaliseNonNegativeNumber(
            sample?.movement?.phases?.webAfter
          ) -
          normaliseNonNegativeNumber(
            sample?.movement?.dynamicWebs?.phases?.queryTotal
          )
        )
    );

  // The legacy residual subtracts DW's internal query timer, which stops before
  // frozen diagnostic delivery and AC's observer run. Keep it for report
  // compatibility, but expose the measured call boundary to avoid misattribution.
  const callSamples = safeSamples.filter(sample =>
    normaliseNonNegativeInteger(sample?.movement?.dynamicWebs?.apiCallCount) > 0);
  const apiCallCount = callSamples.reduce((total, sample) =>
    total + normaliseNonNegativeInteger(sample.movement.dynamicWebs.apiCallCount), 0);
  const callBoundaryValues = {
    apiCallMs: [],
    ambientCrittersOutsideApiMs: [],
    apiOutsideInternalQueryMs: []
  };
  for (const sample of callSamples) {
    const state = sample.movement.dynamicWebs;
    const apiMs = normaliseNonNegativeNumber(state.apiCallMs);
    callBoundaryValues.apiCallMs.push(apiMs);
    callBoundaryValues.ambientCrittersOutsideApiMs.push(Math.max(0,
      normaliseNonNegativeNumber(sample.movement.phases?.webAfter) - apiMs));
    callBoundaryValues.apiOutsideInternalQueryMs.push(Math.max(0,
      apiMs - normaliseNonNegativeNumber(state.phases?.queryTotal)));
  }
  const callBoundary = {
    available: apiCallCount > 0,
    callCount: apiCallCount,
    sampledFramesWithCalls: callSamples.length
  };
  for (const [name, values] of Object.entries(callBoundaryValues)) {
    const totalMs = values.reduce((total, value) => total + value, 0);
    callBoundary[name] = apiCallCount > 0 ? {
      ...createProfilerStatistics(values), totalMs, meanMsPerCall: totalMs / apiCallCount
    } : null;
  }
  callBoundary.note = "Only sampled frames with measured API calls are included. API time includes diagnostic construction, delivery and observer work. Outside-internal-query time also includes dispatch/timing overhead and uninstrumented APIs; it is not pure diagnostic cost. AC outside-API time includes setup, result handling and timing overhead. Timings are profiled, not normal gameplay costs.";

  const componentPhaseNames =
    RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES.filter(
      phaseName =>
        phaseName !==
          "queryTotal"
    );

  const queryResidualValues =
    safeSamples.map(
      sample =>
        Math.max(
          0,
          normaliseNonNegativeNumber(
            sample?.movement?.dynamicWebs?.phases?.queryTotal
          ) -
          componentPhaseNames.reduce(
            (
              total,
              phaseName
            ) =>
              total +
              normaliseNonNegativeNumber(
                sample?.movement?.dynamicWebs?.phases?.[
                  phaseName
                ]
              ),
            0
          )
        )
    );

  const ambientWrapperTotalMs =
    ambientWrapperValues.reduce(
      (
        total,
        value
      ) =>
        total +
        value,
      0
    );

  const queryResidualTotalMs =
    queryResidualValues.reduce(
      (
        total,
        value
      ) =>
        total +
        value,
      0
    );

  const zeroCandidateQueries =
    counters.zeroCellCandidateQueryCount.total;

  const zeroDisplacementQueries =
    counters.zeroDisplacementQueryCount.total;

  const queriesWithoutRecordedMovementCall =
    counters.queryWithoutRecordedMovementCallCount.total;

  const hitQueries =
    counters.hitQueryCount.total;

  const cellCandidateCount =
    counters.cellCandidateCount.total;

  const metadataRejectedCandidateCount =
    counters.metadataRejectedCandidateCount.total;

  const boundsRejectedCandidateCount =
    counters.boundsRejectedCandidateCount.total;

  const acceptedCandidateCount =
    counters.acceptedCandidateCount.total;

  const classifiedCandidateCount =
    metadataRejectedCandidateCount +
    boundsRejectedCandidateCount +
    acceptedCandidateCount;

  const unclassifiedCandidateCount =
    Math.max(
      0,
      cellCandidateCount -
      classifiedCandidateCount
    );

  return deepFreezeProfilerValue({
    active:
      queryCountTotal >
        0,
    queryCount:
      queryCountTotal,
    phases,
    counters,
    callBoundary,
    ambientCrittersWrapperNote: "Legacy residual includes API diagnostic delivery; use callBoundary for measured API versus AC attribution.",
    ambientCrittersWrapperMs: {
      ...createProfilerStatistics(
        ambientWrapperValues
      ),
      totalMs:
        ambientWrapperTotalMs,
      meanMsPerQuery:
        queryCountTotal >
          0
          ? ambientWrapperTotalMs /
            queryCountTotal
          : 0
    },
    queryResidualMs: {
      ...createProfilerStatistics(
        queryResidualValues
      ),
      totalMs:
        queryResidualTotalMs,
      meanMsPerQuery:
        queryCountTotal >
          0
          ? queryResidualTotalMs /
            queryCountTotal
          : 0
    },
    candidateAccounting: {
      cellCandidateCount,
      metadataRejectedCandidateCount,
      boundsRejectedCandidateCount,
      acceptedCandidateCount,
      classifiedCandidateCount,
      unclassifiedCandidateCount,
      duplicateCellReferenceCount:
        counters.duplicateRejectedCandidateCount.total
    },
    rates: {
      zeroDisplacementQueryPercent:
        queryCountTotal >
          0
          ? zeroDisplacementQueries /
            queryCountTotal *
            100
          : 0,
      queryWithoutRecordedMovementCallPercent:
        queryCountTotal >
          0
          ? queriesWithoutRecordedMovementCall /
            queryCountTotal *
            100
          : 0,
      zeroCellCandidateQueryPercent:
        queryCountTotal >
          0
          ? zeroCandidateQueries /
            queryCountTotal *
            100
          : 0,
      hitQueryPercent:
        queryCountTotal >
          0
          ? hitQueries /
            queryCountTotal *
            100
          : 0,
      meanCellCandidatesPerQuery:
        queryCountTotal >
          0
          ? cellCandidateCount /
            queryCountTotal
          : 0,
      metadataRejectedCandidatePercent:
        cellCandidateCount >
          0
          ? metadataRejectedCandidateCount /
            cellCandidateCount *
            100
          : 0,
      boundsRejectedCandidatePercent:
        cellCandidateCount >
          0
          ? boundsRejectedCandidateCount /
            cellCandidateCount *
            100
          : 0,
      acceptedCandidatePercent:
        cellCandidateCount >
          0
          ? acceptedCandidateCount /
            cellCandidateCount *
            100
          : 0,
      unclassifiedCandidatePercent:
        cellCandidateCount >
          0
          ? unclassifiedCandidateCount /
            cellCandidateCount *
            100
          : 0,
      meanVisitedStrandsPerQuery:
        queryCountTotal >
          0
          ? counters.candidateStrandVisitCount.total /
            queryCountTotal
          : 0,
      meanPreciseTestsPerQuery:
        queryCountTotal >
          0
          ? counters.preciseStrandTestCount.total /
            queryCountTotal
          : 0,
      meanHitWebsPerQuery:
        queryCountTotal >
          0
          ? counters.hitWebCount.total /
            queryCountTotal
          : 0
    }
  });
}
