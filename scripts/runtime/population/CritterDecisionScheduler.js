/**
 * Population-scoped scheduler for infrequent critter decisions.
 *
 * Continuous movement remains outside this service. Species use independent
 * decision IDs for expensive environment scans, target validation, path
 * refreshes, and similar work.
 */
export class CritterDecisionScheduler {
  constructor() {
    this.stateByCritter =
      new WeakMap();

    this.decisionCount =
      0;

    this.dueCount =
      0;

    this.resetCount =
      0;

    Object.seal(
      this
    );
  }

  /**
   * Advance one decision timer and report whether the decision is due.
   *
   * Large deltas are coalesced into one due decision. The timer keeps its phase
   * instead of requesting several catch-up decisions in the same update.
   *
   * @param {object} options - Decision request.
   * @param {object} options.critter - Mutable critter state.
   * @param {string} options.decisionId - Species-owned decision identifier.
   * @param {number} options.deltaMS - Elapsed simulation time.
   * @param {number} options.intervalMs - Interval after the first decision.
   * @param {number} [options.initialStaggerMs=intervalMs] - Initial spread.
   * @param {boolean} [options.force=false] - Force a due result.
   * @returns {boolean} True when the decision should run once.
   */
  isDue(
    options = {}
  ) {
    const critter =
      requireCritter(
        options.critter
      );

    const decisionId =
      requireDecisionIdentifier(
        options.decisionId
      );

    const deltaMS =
      normaliseNonNegativeNumber(
        options.deltaMS,
        0
      );

    const intervalMs =
      normalisePositiveNumber(
        options.intervalMs,
        "intervalMs"
      );

    const initialStaggerMs =
      options.initialStaggerMs ===
        undefined
        ? intervalMs
        : normaliseNonNegativeNumber(
            options.initialStaggerMs,
            0
          );

    const critterState =
      this.resolveCritterState(
        critter
      );

    const lifecycle =
      normaliseLifecycle(
        critter.lifecycle
      );

    let decisionState =
      critterState.get(
        decisionId
      );

    if (
      !decisionState ||
      decisionState.lifecycle !==
        lifecycle
    ) {
      decisionState = {
        lifecycle,
        remainingMs:
          resolveInitialStagger({
            critter,
            decisionId,
            initialStaggerMs
          })
      };

      critterState.set(
        decisionId,
        decisionState
      );
    }

    this.decisionCount +=
      1;

    if (
      options.force ===
        true
    ) {
      decisionState.remainingMs =
        intervalMs;

      this.dueCount +=
        1;

      return true;
    }

    const nextRemainingMs =
      decisionState.remainingMs -
      deltaMS;

    if (
      nextRemainingMs >
        0
    ) {
      decisionState.remainingMs =
        nextRemainingMs;

      return false;
    }

    const overshootMs =
      Math.max(
        0,
        -nextRemainingMs
      );

    const phaseRemainder =
      overshootMs %
      intervalMs;

    decisionState.remainingMs =
      phaseRemainder ===
        0
        ? intervalMs
        : intervalMs -
          phaseRemainder;

    this.dueCount +=
      1;

    return true;
  }

  /**
   * Remove all decision timers for one critter.
   *
   * @param {object} critter - Critter state.
   * @returns {boolean} True when state existed.
   */
  resetCritter(
    critter
  ) {
    const validCritter =
      requireCritter(
        critter
      );

    const removed =
      this.stateByCritter.delete(
        validCritter
      );

    if (removed) {
      this.resetCount +=
        1;
    }

    return removed;
  }

  /**
   * Remove every scheduler state.
   */
  clear() {
    this.stateByCritter =
      new WeakMap();

    this.resetCount +=
      1;
  }

  /**
   * Return compact scheduler diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      decisionCount:
        this.decisionCount,
      dueCount:
        this.dueCount,
      resetCount:
        this.resetCount
    });
  }

  resolveCritterState(
    critter
  ) {
    let state =
      this.stateByCritter.get(
        critter
      );

    if (!state) {
      state =
        new Map();

      this.stateByCritter.set(
        critter,
        state
      );
    }

    return state;
  }
}

function resolveInitialStagger({
  critter,
  decisionId,
  initialStaggerMs
}) {
  if (
    initialStaggerMs <=
      0
  ) {
    return 0;
  }

  const identity = [
    critter.id ??
      "",
    critter.populationId ??
      "",
    critter.index ??
      "",
    decisionId
  ].join(
    "|"
  );

  return hashUnitInterval(
    identity
  ) *
    initialStaggerMs;
}

function hashUnitInterval(
  text
) {
  let hash =
    2166136261;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash ^=
      text.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  return (
    hash >>>
    0
  ) /
    4294967296;
}

function requireCritter(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    throw new TypeError(
      "Ambient Critters | Critter decision scheduling requires a critter object."
    );
  }

  return value;
}

function requireDecisionIdentifier(
  value
) {
  const text =
    value ===
      null ||
    value ===
      undefined
      ? ""
      : String(
          value
        ).trim();

  if (
    text.length ===
      0
  ) {
    throw new TypeError(
      "Ambient Critters | Critter decision scheduling requires a decisionId."
    );
  }

  return text;
}

function normalisePositiveNumber(
  value,
  label
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    throw new RangeError(
      `Ambient Critters | Critter decision scheduler ${label} must be positive.`
    );
  }

  return numericValue;
}

function normaliseNonNegativeNumber(
  value,
  fallback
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
    : fallback;
}

function normaliseLifecycle(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
  numericValue >=
    0
    ? numericValue
    : 0;
}
