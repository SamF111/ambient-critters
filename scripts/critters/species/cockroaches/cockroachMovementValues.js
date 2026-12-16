// Purpose: Normalize movement frame/time values and classify blocking or suppression state.

/**
 * Resolve a usable frame count.
 *
 * @param {unknown} frameCount - Candidate frame count.
 * @returns {number} Positive integer or one.
 */
export function normaliseFrameCount(
  frameCount
) {
  const numericFrameCount =
    Number(
      frameCount
    );

  return Number.isInteger(
    numericFrameCount
  ) &&
    numericFrameCount >
      0
    ? numericFrameCount
    : 1;
}

/**
 * Resolve the current frame time for render-local visual scheduling.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {number} Non-negative time in milliseconds.
 */
export function resolveCockroachCurrentTimeMs(
  updateContext
) {
  const candidate =
    updateContext.frame?.currentTime ??
    updateContext.currentTime;

  const numericCandidate =
    Number(
      candidate
    );

  return Number.isFinite(
    numericCandidate
  ) &&
    numericCandidate >=
      0
    ? numericCandidate
    : Date.now();
}

/**
 * Determine whether a value is a finite non-negative number.
 *
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True when the value is finite and non-negative.
 */
export function hasFiniteNonNegativeNumber(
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
      0;
}

/**
 * Resolve a safe frame index.
 *
 * @param {unknown} value - Candidate frame index.
 * @param {unknown} frameCount - Candidate frame count.
 * @returns {number} Safe frame index.
 */
export function normaliseFrameIndex(
  value,
  frameCount
) {
  const numericFrameCount =
    Number(
      frameCount
    );

  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericFrameCount
    ) &&
    numericFrameCount >
      0 &&
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0 &&
    numericValue <
      numericFrameCount
  ) {
    return numericValue;
  }

  return 0;
}

/**
 * Resolve a finite number with fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite value.
 */
export function normaliseFiniteNumber(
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

/**
 * Determine whether the cockroach is temporarily ignoring token threats after
 * a Region boundary recovery.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {boolean} True when threat reacquisition should be skipped.
 */
export function isCockroachRegionBoundaryThreatSuppressed(
  critter,
  updateContext
) {
  const suppressedUntilMs =
    Number(
      critter?.cockroachRegionBoundaryThreatSuppressedUntilMs
    );

  if (
    !Number.isFinite(
      suppressedUntilMs
    )
  ) {
    return false;
  }

  const currentTimeMs =
    resolveCockroachCurrentTimeMs(
      updateContext
    );

  if (
    currentTimeMs <
      suppressedUntilMs
  ) {
    return true;
  }

  if (critter) {
    critter.cockroachRegionBoundaryThreatSuppressedUntilMs =
      null;
  }

  return false;
}

/**
 * Determine whether a movement result represents a Region boundary veto.
 *
 * @param {object} movementResult - Movement result from movement.js.
 * @returns {boolean} True when blocked by the active Region restriction.
 */
export function isMovementBlockedByRegion(
  movementResult
) {
  return movementResult?.blockedByRegion ===
    true;
}

/**
 * Determine whether a movement result represents a blocking wall collision.
 *
 * Region restrictions deliberately are not walls. Treating blockedByRegion as
 * an ordinary wall collision makes fleeing cockroaches try wall-following or
 * harbourage logic at an invisible administrative boundary, which leaves them
 * stuck pushing into the same edge.
 *
 * @param {object} movementResult - Movement result from movement.js.
 * @returns {boolean} True when blocked by a wall.
 */
export function isMovementBlockedByWall(
  movementResult
) {
  if (
    movementResult?.blockedByRegion ===
      true &&
    movementResult?.blockedByWall !==
      true
  ) {
    return false;
  }

  return movementResult?.blockedByWall ===
    true ||
    (
      movementResult?.blocked ===
        true &&
      movementResult?.blockedByRegion !==
        true
    );
}
