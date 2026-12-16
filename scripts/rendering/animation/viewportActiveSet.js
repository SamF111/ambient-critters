// Purpose: Maintain the reused active-render collection and apply membership transitions.

import {
  renderActiveStateByRuntime,
  renderLodSelectionStateByRuntime,
  renderLodPendingRevealByRuntime
} from "./viewportStateCaches.js";

import {
  isUsableCritter
} from "./validation.js";

import {
  applyCritterRenderState
} from "./renderState.js";

import {
  normaliseRenderLodTimestamp
} from "./viewportAdaptiveBudget.js";

import {
  RENDER_LOD_REVEAL_DURATION_MS
} from "./viewportStateConstants.js";

import {
  isClientDensitySuppressed
} from "./clientPopulationPolicy.js";

/**
 * Resolve or create the stable active-render collection for one runtime.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object[]} critters - Current runtime critters.
 * @returns {object} Mutable active-render state.
 */
export function resolveRuntimeRenderActiveState(
  runtime,
  critters
) {
  let state =
    runtime &&
    typeof runtime ===
      "object"
      ? renderActiveStateByRuntime.get(
          runtime
        )
      : null;

  if (state) {
    return state;
  }

  const activeCritters =
    [];

  const activeSet =
    new Set();

  for (const critter of critters) {
    if (
      isUsableCritter(critter) &&
      isCritterRenderActiveForScheduling(
        critter
      )
    ) {
      activeCritters.push(
        critter
      );

      activeSet.add(
        critter
      );
    }
  }

  state = {
    activeCritters,
    activeSet
  };

  if (
    runtime &&
    typeof runtime ===
      "object"
  ) {
    renderActiveStateByRuntime.set(
      runtime,
      state
    );

    assignRuntimeRenderActiveCritters(
      runtime,
      activeCritters
    );
  }

  return state;
}

/**
 * Refresh the stable active array and apply only membership transitions.
 *
 * @param {object} options - Active collection values.
 */
export function synchroniseRuntimeRenderActiveCritters({
  runtime,
  usableCritters,
  renderActiveState,
  currentTime
}) {
  const previousActiveSet =
    renderActiveState.activeSet;

  const activeCritters =
    renderActiveState.activeCritters;

  const pendingRevealMembers =
    renderLodPendingRevealByRuntime.get(
      runtime
    ) ??
    null;

  let activeCount = 0;
  let rosterChanged = false;
  for (const critter of usableCritters) {
    if (
      !isCritterRenderActiveForScheduling(
        critter
      )
    ) {
      continue;
    }

    if (activeCritters[activeCount] !== critter) {
      activeCritters[activeCount] = critter;
      rosterChanged = true;
    }
    activeCount++;
  }

  if (activeCritters.length !== activeCount) {
    activeCritters.length = activeCount;
    rosterChanged = true;
  }

  // Recheck eligibility after movement, but keep the existing membership
  // when every active critter is still in the same place in the roster.
  if (!rosterChanged && !pendingRevealMembers) {
    assignRuntimeRenderActiveCritters(runtime, activeCritters);
    return;
  }

  const nextActiveSet = rosterChanged ? new Set(activeCritters) : previousActiveSet;
  const cohortState = renderLodSelectionStateByRuntime.get(runtime) ?? null;

  for (const critter of previousActiveSet) {
    if (
      nextActiveSet.has(critter) ||
      !isUsableCritter(critter)
    ) {
      continue;
    }

    applyCritterRenderState(
      runtime,
      critter,
      currentTime
    );
  }

  for (const critter of nextActiveSet) {
    const newlyAdmittedCohortMember =
      pendingRevealMembers?.has(
        critter
      ) ===
        true;

    if (newlyAdmittedCohortMember) {
      pendingRevealMembers.delete(
        critter
      );
    }

    if (previousActiveSet.has(critter)) {
      continue;
    }

    const returningCohortMember =
      Boolean(
        cohortState?.selected instanceof Set &&
        cohortState.selected.has(
          critter
        ) &&
        !newlyAdmittedCohortMember
      );

    if (!returningCohortMember) {
      critter.renderLodRevealStartedAt =
        normaliseRenderLodTimestamp(
          currentTime
        );

      critter.renderLodRevealDurationMs =
        RENDER_LOD_REVEAL_DURATION_MS;
    }

    runtime.textureRefreshRequested =
      true;
  }

  if (
    pendingRevealMembers &&
    pendingRevealMembers.size ===
      0
  ) {
    renderLodPendingRevealByRuntime.delete(
      runtime
    );
  }

  renderActiveState.activeSet =
    nextActiveSet;

  assignRuntimeRenderActiveCritters(
    runtime,
    activeCritters
  );
}

/** @returns {boolean} True when the critter belongs in render-only passes. */
function isCritterRenderActiveForScheduling(
  critter
) {
  return Boolean(
    !isClientDensitySuppressed(critter) &&
    critter?.viewportVisible ===
      true &&
    critter?.renderLodVisible !==
      false &&
    critter?.visibleByLevel !==
      false
  );
}

/** Store the shared active array without breaking sealed transitional owners. */
function assignRuntimeRenderActiveCritters(
  runtime,
  activeCritters
) {
  if (
    !runtime ||
    typeof runtime !==
      "object" ||
    (
      !Object.isExtensible(
        runtime
      ) &&
      !Object.prototype.hasOwnProperty.call(
        runtime,
        "renderActiveCritters"
      )
    )
  ) {
    return;
  }

  runtime.renderActiveCritters =
    activeCritters;
}
