/**
 * Purpose
 *
 * Pure statistical helpers for bounded live runtime-profiler samples. These
 * helpers do not read Foundry, PIXI, browser timing state, or mutable runtime
 * objects.
 */

/**
 * Create percentile and spread statistics for finite non-negative timings.
 *
 * @param {unknown[]} values - Candidate numeric samples.
 * @returns {Readonly<object>} Frozen statistics snapshot.
 */
export function createProfilerStatistics(
  values
) {
  const samples =
    Array.isArray(
      values
    )
      ? values
          .map(
            value =>
              Number(
                value
              )
          )
          .filter(
            value =>
              Number.isFinite(
                value
              ) &&
              value >=
                0
          )
          .sort(
            (
              first,
              second
            ) =>
              first -
              second
          )
      : [];

  if (
    samples.length ===
      0
  ) {
    return Object.freeze({
      count:
        0,
      mean:
        0,
      min:
        0,
      p50:
        0,
      p95:
        0,
      p99:
        0,
      max:
        0,
      standardDeviation:
        0
    });
  }

  const total =
    samples.reduce(
      (
        sum,
        value
      ) =>
        sum +
        value,
      0
    );

  const mean =
    total /
    samples.length;

  const variance =
    samples.reduce(
      (
        sum,
        value
      ) => {
        const difference =
          value -
          mean;

        return sum +
          difference *
            difference;
      },
      0
    ) /
    samples.length;

  return Object.freeze({
    count:
      samples.length,
    mean,
    min:
      samples[0],
    p50:
      resolveProfilerPercentile(
        samples,
        0.5
      ),
    p95:
      resolveProfilerPercentile(
        samples,
        0.95
      ),
    p99:
      resolveProfilerPercentile(
        samples,
        0.99
      ),
    max:
      samples[
        samples.length -
          1
      ],
    standardDeviation:
      Math.sqrt(
        variance
      )
  });
}

/**
 * Create timing statistics for every observed phase.
 *
 * Missing phase values are treated as zero for that sampled frame. This keeps
 * optional work such as fixed movement and scheduled ecology represented in
 * the complete frame distribution rather than only on frames where it ran.
 *
 * @param {object[]} samples - Runtime profiler samples.
 * @param {string[]} phaseNames - Canonical phase names.
 * @returns {Readonly<object>} Frozen phase-statistics object.
 */
export function createProfilerPhaseStatistics(
  samples,
  phaseNames
) {
  const safeSamples =
    Array.isArray(
      samples
    )
      ? samples
      : [];

  const names =
    new Set(
      Array.isArray(
        phaseNames
      )
        ? phaseNames.filter(
            name =>
              typeof name ===
                "string" &&
              name.length >
                0
          )
        : []
    );

  for (const sample of safeSamples) {
    for (const name of Object.keys(
      sample?.phases ??
      {}
    )) {
      names.add(
        name
      );
    }
  }

  const statistics =
    {};

  for (const name of names) {
    statistics[
      name
    ] =
      createProfilerStatistics(
        safeSamples.map(
          sample =>
            normaliseProfilerTiming(
              sample?.phases?.[
                name
              ]
            )
        )
      );
  }

  return Object.freeze(
    statistics
  );
}

/**
 * Resolve one linearly interpolated percentile from a sorted numeric array.
 *
 * @param {number[]} sortedValues - Ascending finite values.
 * @param {number} percentile - Unit percentile.
 * @returns {number} Percentile value.
 */
function resolveProfilerPercentile(
  sortedValues,
  percentile
) {
  if (
    sortedValues.length ===
      1
  ) {
    return sortedValues[0];
  }

  const position =
    Math.max(
      0,
      Math.min(
        1,
        percentile
      )
    ) *
    (
      sortedValues.length -
      1
    );

  const lowerIndex =
    Math.floor(
      position
    );

  const upperIndex =
    Math.ceil(
      position
    );

  if (
    lowerIndex ===
      upperIndex
  ) {
    return sortedValues[
      lowerIndex
    ];
  }

  const fraction =
    position -
    lowerIndex;

  return sortedValues[
    lowerIndex
  ] *
      (
        1 -
        fraction
      ) +
    sortedValues[
      upperIndex
    ] *
      fraction;
}

/** @returns {number} Finite non-negative timing. */
function normaliseProfilerTiming(
  value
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
    : 0;
}
