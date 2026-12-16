/**
 * Purpose
 *
 * This module owns render-only interpolation between authoritative critter
 * poses. Behaviour, collision, Region restriction, lifecycle, and integrations
 * continue to read and write critter.x, critter.y, and critter.rotation. The
 * renderer may sample a delayed presentation pose without feeding it back into
 * simulation.
 */

const MAXIMUM_INTERPOLATION_DURATION_MS = 250;
const MAXIMUM_INTERPOLATION_DISTANCE_PX = 128;
const POSITION_EPSILON_PX = 0.000001;
const ROTATION_EPSILON_RADIANS = 0.000001;
const FULL_ROTATION = Math.PI * 2;

const renderPoseStateByCritter =
  new WeakMap();

/**
 * Capture one finite authoritative pose before a simulation update.
 *
 * @param {object|null} critter - Mutable critter state.
 * @returns {Readonly<{x:number,y:number,rotation:number}>|null} Pose or null.
 */
export function captureCritterAuthoritativePose(
  critter
) {
  const pose =
    normaliseCritterPose(
      critter
    );

  return pose;
}

/**
 * Record one render-only transition after simulation has committed a new pose.
 *
 * The transition starts from the pose currently being presented, not blindly
 * from the last authoritative endpoint. Retargeting therefore remains
 * continuous when a new simulation update arrives before the previous visual
 * interpolation has completed.
 *
 * Large, stale, or unusually delayed changes snap to the authoritative pose.
 * This protects respawns, teleports, long hidden-background updates, and other
 * discontinuities from becoming slow visible glides.
 *
 * @param {object} options - Transition values.
 * @param {object|null} options.critter - Mutable critter state.
 * @param {object|null} options.previousPose - Authoritative pre-update pose.
 * @param {number} options.currentTime - Transition timestamp.
 * @param {number} options.durationMs - Intended presentation duration.
 * @param {boolean} [options.enabled=true] - Whether smoothing is eligible.
 * @param {boolean} [options.forceSnap=false] - Force authoritative rendering.
 * @returns {boolean} True when an interpolated transition was stored.
 */
export function recordCritterRenderPoseTransition({
  critter,
  previousPose,
  currentTime,
  durationMs,
  enabled = true,
  forceSnap = false
} = {}) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return false;
  }

  const previous =
    normaliseCritterPose(
      previousPose
    );

  const current =
    normaliseCritterPose(
      critter
    );

  const now =
    normaliseRenderPoseTimestamp(
      currentTime
    );

  const safeDurationMs =
    Number(
      durationMs
    );

  if (
    enabled !==
      true ||
    forceSnap ===
      true ||
    !previous ||
    !current ||
    !Number.isFinite(
      safeDurationMs
    ) ||
    safeDurationMs <=
      0 ||
    safeDurationMs >
      MAXIMUM_INTERPOLATION_DURATION_MS ||
    resolvePoseDistance(
      previous,
      current
    ) >
      MAXIMUM_INTERPOLATION_DISTANCE_PX
  ) {
    renderPoseStateByCritter.delete(
      critter
    );

    return false;
  }

  const positionChanged =
    Math.abs(
      current.x -
      previous.x
    ) >
      POSITION_EPSILON_PX ||
    Math.abs(
      current.y -
      previous.y
    ) >
      POSITION_EPSILON_PX;

  const rotationChanged =
    Math.abs(
      normaliseRotationDelta(
        current.rotation -
        previous.rotation
      )
    ) >
      ROTATION_EPSILON_RADIANS;

  const existingState =
    renderPoseStateByCritter.get(
      critter
    ) ??
    null;

  if (
    !positionChanged &&
    !rotationChanged
  ) {
    if (
      !existingState ||
      !doesPoseMatchValues(
        current.x,
        current.y,
        current.rotation,
        existingState
      )
    ) {
      renderPoseStateByCritter.delete(
        critter
      );
    }

    return false;
  }

  const existingTargetsPrevious =
    existingState &&
    doesPoseMatchValues(
      previous.x,
      previous.y,
      previous.rotation,
      existingState
    );

  const presentedPose =
    existingTargetsPrevious
      ? resolveStoredRenderPose(
          existingState,
          now
        )
      : previous;

  const state =
    existingState ??
    {
      fromX:
        previous.x,
      fromY:
        previous.y,
      fromRotation:
        previous.rotation,
      toX:
        current.x,
      toY:
        current.y,
      toRotation:
        current.rotation,
      rotationDelta: 0,
      startedAt:
        now,
      durationMs:
        safeDurationMs,
      lifecycle:
        null,
      lifecycleState:
        null,
      resolvedPose: {
        x:
          previous.x,
        y:
          previous.y,
        rotation:
          previous.rotation
      }
    };

  state.fromX =
    presentedPose.x;

  state.fromY =
    presentedPose.y;

  state.fromRotation =
    presentedPose.rotation;

  state.toX =
    current.x;

  state.toY =
    current.y;

  state.toRotation =
    current.rotation;

  state.rotationDelta =
    normaliseRotationDelta(
      state.toRotation - state.fromRotation
    );

  state.startedAt =
    now;

  state.durationMs =
    safeDurationMs;

  state.lifecycle =
    critter.lifecycle ??
    null;

  state.lifecycleState =
    critter.lifecycleState ??
    null;

  state.resolvedPose.x =
    presentedPose.x;

  state.resolvedPose.y =
    presentedPose.y;

  state.resolvedPose.rotation =
    presentedPose.rotation;

  renderPoseStateByCritter.set(
    critter,
    state
  );

  return true;
}

/**
 * Resolve the current render-only pose for one critter.
 *
 * A missing result means the renderer should use the authoritative critter
 * pose directly. External pose changes, lifecycle transitions, and stale
 * interpolation targets automatically discard the cached presentation state.
 *
 * @param {object|null} critter - Mutable critter state.
 * @param {number} currentTime - Render timestamp.
 * @returns {{x:number,y:number,rotation:number}|null} Reused pose object or null.
 */
export function resolveCritterRenderPose(
  critter,
  currentTime
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return null;
  }

  const state =
    renderPoseStateByCritter.get(
      critter
    ) ??
    null;

  if (!state) {
    return null;
  }

  const x = Number(critter.x);
  const y = Number(critter.y);
  const rotation = Number(critter.rotation);

  if (
    state.lifecycle !==
      (
        critter.lifecycle ??
        null
      ) ||
    state.lifecycleState !==
      (
        critter.lifecycleState ??
        null
      ) ||
    !doesPoseMatchValues(
      x,
      y,
      rotation,
      state
    )
  ) {
    renderPoseStateByCritter.delete(
      critter
    );

    return null;
  }

  return resolveStoredRenderPose(
    state,
    normaliseRenderPoseTimestamp(
      currentTime
    )
  );
}

/** Remove any render-only pose state for one critter. */
export function resetCritterRenderPoseState(
  critter
) {
  if (
    critter &&
    typeof critter ===
      "object"
  ) {
    renderPoseStateByCritter.delete(
      critter
    );
  }
}

/** @returns {{x:number,y:number,rotation:number}|null} Finite pose. */
function normaliseCritterPose(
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
      value.x
    );

  const y =
    Number(
      value.y
    );

  const rotation =
    Number(
      value.rotation
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      rotation
    )
  ) {
    return null;
  }

  return {
    x,
    y,
    rotation
  };
}

/** @returns {{x:number,y:number,rotation:number}} Mutable cached pose. */
function resolveStoredRenderPose(
  state,
  currentTime
) {
  const progress =
    clampUnit(
      (
        currentTime -
        state.startedAt
      ) /
        state.durationMs
    );

  state.resolvedPose.x =
    state.fromX +
    (
      state.toX -
      state.fromX
    ) *
      progress;

  state.resolvedPose.y =
    state.fromY +
    (
      state.toY -
      state.fromY
    ) *
      progress;

  state.resolvedPose.rotation =
    normaliseRotation(
      state.fromRotation +
      state.rotationDelta *
        progress
    );

  return state.resolvedPose;
}

/** @returns {boolean} True when a pose matches stored target values. */
function doesPoseMatchValues(
  x,
  y,
  rotation,
  state
) {
  // Stored targets are finite. Exact live values are the usual render path;
  // the tolerance also accepts wrapped angles and floating-point drift.
  return (x === state.toX && y === state.toY && rotation === state.toRotation) ||
    (Math.abs(x - state.toX) <= POSITION_EPSILON_PX &&
      Math.abs(y - state.toY) <= POSITION_EPSILON_PX &&
      Number.isFinite(rotation) &&
      Math.abs(normaliseRotationDelta(rotation - state.toRotation)) <= ROTATION_EPSILON_RADIANS);
}

/** @returns {number} Euclidean pose displacement. */
function resolvePoseDistance(
  first,
  second
) {
  return Math.hypot(
    second.x -
      first.x,
    second.y -
      first.y
  );
}

/** @returns {number} Timestamp suitable for render interpolation. */
function normaliseRenderPoseTimestamp(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : Date.now();
}

/** @returns {number} Rotation in the range [-PI, PI). */
function normaliseRotation(
  rotation
) {
  return normaliseRotationDelta(
    rotation
  );
}

/** @returns {number} Shortest signed rotation delta. */
function normaliseRotationDelta(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      (
        rotation +
        Math.PI
      ) %
        FULL_ROTATION +
      FULL_ROTATION
    ) %
      FULL_ROTATION
  ) -
    Math.PI;
}

/** @returns {number} Finite value clamped to [0, 1]. */
function clampUnit(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return 1;
  }

  return Math.min(
    1,
    Math.max(
      0,
      numericValue
    )
  );
}
