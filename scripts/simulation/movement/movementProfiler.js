// scripts/simulation/movement/movementProfiler.js
/**
 * Purpose
 *
 * This module provides the narrow, optional profiler bridge used by generic
 * movement. It never imports the runtime profiler directly and never writes to
 * movement contexts, decisions, results, critters, or environment snapshots.
 * The bridge is active only when behaviourStep supplies a sampled species
 * profiler facade.
 */

/**
 * Resolve the first usable movement profiler facade.
 *
 * @param {...unknown} candidates - Contexts or profiler candidates.
 * @returns {Readonly<object>|null} Profiler facade or null.
 */
export function resolveMovementProfiler(
  ...candidates
) {
  for (const candidate of candidates) {
    const profiler =
      candidate?.speciesProfiler ??
      candidate;

    if (
      profiler &&
      typeof profiler ===
        "object" &&
      typeof profiler.now ===
        "function"
    ) {
      return profiler;
    }
  }

  return null;
}

/**
 * Begin one diagnostic movement timing phase.
 *
 * @param {object|null} profiler - Profiler facade.
 * @returns {number|null} Monotonic timestamp or null.
 */
export function beginMovementProfilerDetail(
  profiler
) {
  if (!profiler || typeof profiler.recordDetail !== "function") {
    return null;
  }

  const timestamp =
    Number(
      profiler.now()
    );

  return Number.isFinite(
    timestamp
  )
    ? timestamp
    : null;
}

/**
 * Complete one nested diagnostic movement phase.
 *
 * Diagnostic details are reported separately from exclusive species phases so
 * nested timings do not inflate species-accounted share percentages.
 *
 * @param {object|null} profiler - Profiler facade.
 * @param {string} phaseName - Diagnostic phase name.
 * @param {number|null} startedAt - Monotonic start time.
 */
export function completeMovementProfilerDetail(
  profiler,
  phaseName,
  startedAt
) {
  if (
    !profiler ||
    typeof profiler.recordDetail !==
      "function" ||
    typeof phaseName !==
      "string" ||
    !Number.isFinite(
      startedAt
    )
  ) {
    return;
  }

  const completedAt =
    Number(
      profiler.now()
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return;
  }

  profiler.recordDetail(
    phaseName,
    Math.max(
      0,
      completedAt -
        startedAt
    )
  );
}

/**
 * Add one integer-like diagnostic counter.
 *
 * @param {object|unknown} candidate - Profiler facade or owning context.
 * @param {string} counterName - Counter name.
 * @param {number} [amount=1] - Non-negative increment.
 */
export function recordMovementProfilerCounter(
  candidate,
  counterName,
  amount = 1
) {
  const profiler =
    resolveMovementProfiler(
      candidate
    );

  if (
    !profiler ||
    typeof profiler.recordCounter !==
      "function"
  ) {
    return;
  }

  profiler.recordCounter(
    counterName,
    amount
  );
}
